// Carry it home: the director. Camera along the stops, waves, restart, lean, tracking pause, save.
// No DOM here: the caller hands in the light source, the crew and the flash.
import { Group, PointLight } from 'three'
import { activateMap, mapId } from '../shared/arena.js'
import { botRoute } from '../shared/bots.js'
import { clearPath } from '../shared/physics.js'
import { createIntro, PIA, QUAY } from './intro.js'
import { TIERS } from './light-events.js'
import { OSEI } from './places.js'
import { setLampMask } from './blackout-light.js'
import { createEnding, createPerson, lightWindows, PEOPLE } from './lamp-set.js'
import { createPhotos } from './photos.js'

export const SAVE_KEY = 'parallax.blackout.v1'
const EYE = 1.55, SPEED = 2.4, TURN = 40 * Math.PI / 180, LEAN = .6, ROLL = 5 * Math.PI / 180
const LOST_MS = 700, DIP = .8, HITS = 3, DWELL = 1.2, PATIENCE = 12
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const count = list => Array.isArray(list) ? list.length : Number(list) || 0

export function freshSave() {
  // place 9 = the great lamp is next, 10 = she is home.
  return { v: 1, place: 0, windows: Array(9).fill(0), seenIntro: false, F: null, O: null, osei: null, ending: null }
}

export function loadSave(storage) {
  const save = freshSave()
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY))
    if (data?.v !== 1) return save
    if (Number.isInteger(data.place) && data.place >= 0) save.place = data.place
    if (Array.isArray(data.windows)) save.windows = save.windows.map((_, i) => data.windows[i] & 7)
    save.seenIntro = !!data.seenIntro
    if (data.osei === 'give' || data.osei === 'pass') save.osei = data.osei
    if (data.ending === 'wide' || data.ending === 'narrow') save.ending = data.ending
    if (Number.isFinite(data.F) && Number.isFinite(data.O)) { save.F = data.F; save.O = data.O }
  } catch (err) {
    console.warn('Could not read the saved night.', err)
  }
  return save
}

export function writeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)) }
  catch (err) { console.warn('Could not save the night.', err) }
}

// World direction of a camera-relative aim (yaw + = right, pitch + = up).
export function aimDir(pose, aim) {
  const yaw = pose.yaw - aim.yaw, pitch = pose.pitch + aim.pitch, flat = Math.cos(pitch)
  return { x: -Math.sin(yaw) * flat, y: Math.sin(pitch), z: -Math.cos(yaw) * flat }
}

// One polyline per stop, from the spawn onwards. An empty leg means no route.
export function routeLegs(place) {
  activateMap(place.map)
  let from = place.spawn
  return place.stops.map(stop => {
    const leg = botRoute(from, stop.at)
    from = stop.at
    return leg
  })
}

export function createCampaign({ places, storage, source, crew, flash, camera = false, say = _line => {}, sound = /** @type {any} */ ({}), onReload = _place => {}, onDone = () => {},
  scene = /** @type {any} */ (null), photos = createPhotos(typeof document === 'undefined' ? storage : localStorage) }) {
  const save = loadSave(storage)
  // A night already brought home starts again; the windows stay lit.
  const again = save.place > places.length
  if (again) Object.assign(save, { place: 0, osei: null })
  const map = mapId
  let index, place, legs, stop, path, phase, clock, wave, hits, restarts, dip, fade, stride, lean, shielded, flags, shake
  const pose = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0 }
  const body = { x: 0, z: 0 }
  let card = '', done = false, intro = null, goal = null, offered = false
  // Seconds spent fighting at this stop, across restarts: nobody stays stuck.
  let spent = 0
  let person = null, guide = null, choosing = null, ending = null, windowAt = null, bursts = 0
  let stage = scene, candle = null

  // main.js hands over no scene, but the crew's bodies hang on it.
  function theatre() {
    if (stage || !crew.members) return stage
    if (!crew.members().length) crew.spawn('prybar', place?.spawn.x || 0, place?.spawn.z || 0)
    stage = crew.members()[0]?.body?.group.parent?.parent || null
    crew.reset()
    // One warm light for whoever is holding a lamp, added before anything is drawn.
    if (stage) stage.add(candle = new PointLight(0xff9440, 0, 5, 1.8))
    return stage
  }
  const dismiss = () => {
    person?.dispose()
    guide?.dispose()
    if (choosing?.falling) stage.remove(choosing.falling)
    person = guide = choosing = null
  }
  // A point `far` metres from the stop towards what it looks at, pulled in if a wall is in the way.
  function facing(here, far) {
    const d = Math.hypot(here.look.x - here.at.x, here.look.z - here.at.z) || 1
    const ux = (here.look.x - here.at.x) / d, uz = (here.look.z - here.at.z) / d
    while (far > 1.6 && !clearPath(here.at.x, here.at.z, here.at.x + ux * far, here.at.z + uz * far, .3)) far -= .3
    return { x: here.at.x + ux * far, z: here.at.z + uz * far }
  }
  function meet(name, at, options = {}) {
    if (!PEOPLE[name] || !theatre()) return null
    const p = createPerson(stage, PEOPLE[name], { ...at, face: Math.atan2(body.x - at.x, body.z - at.z), pose: name === 'Pia' ? 'cup' : 'lantern', glow: candle, ...options })
    p.x = at.x
    p.z = at.z
    return p
  }

  function atLamp() {
    index = places.length
    place = null
    dismiss()
    crew.reset()
    card = 'The great lamp'
    fade = 1
    phase = 'lamp'
    clock = 0
    ending = createEnding(theatre() || new Group(), { save, say })
    return true
  }

  function enter(i) {
    dismiss()
    if (i >= places.length) return atLamp()
    index = i
    place = places[i]
    if (place.map !== map) {
      done = true
      onReload(place)
      return false
    }
    legs = routeLegs(place)
    setLampMask(place)
    theatre()
    Object.assign(body, { x: place.spawn.x, z: place.spawn.z })
    Object.assign(pose, { x: body.x, y: EYE, z: body.z, yaw: place.spawn.yaw, pitch: 0, roll: 0 })
    flags = { safe: true, kind: true, caught: false }
    stride = lean = shake = dip = 0
    fade = 1
    shielded = {}
    card = place.card ? place.card + ' · ' + place.name : place.name
    intro = null
    // The first night starts with the two-minute lesson in place of South Quay's stops.
    if (!i && !save.seenIntro) {
      card = ''
      fade = 0
      stop = wave = hits = restarts = clock = 0
      path = []
      goal = null
      phase = 'intro'
      pose.yaw = heading(body, QUAY)
      // A mouse player arrives with the fist already lit: one click throws it.
      if (!camera) source.fill?.('right')
      intro = createIntro({ crew, say, warm: !camera })
    } else walk(0)
    return true
  }

  function lesson(dt, events, light) {
    const s = intro.update(dt, { events, light, pose, alive: count(crew.alive()) })
    if (s.at !== goal) {
      goal = s.at
      path = botRoute(body, goal)
    }
    if (path.length) move(dt)
    // The first window in town: find it, look up at it, and stay with it.
    if (s.window && !windowAt && theatre()) {
      windowAt = lightWindows(stage, { x: s.at.x, y: EYE, z: s.at.z }, heading(s.at, PIA), 1, .9)[0]?.position || null
    }
    const up = windowAt && (s.beat === 'window' || s.beat === 'ours')
    turn(dt, path[0] || (up ? windowAt : s.look))
    const tilt = up ? Math.min(.42, Math.atan2(windowAt.y - EYE, Math.hypot(windowAt.x - body.x, windowAt.z - body.z))) * .8 : 0
    pose.pitch += (tilt - pose.pitch) * Math.min(1, dt * 1.6)
    step(dt, (camera ? 1.25 : 1) * s.slow)
    if (s.offerMouse && camera && !offered) {
      offered = true
      say({ who: '', text: 'Trouble with the camera? Press Escape and play with the mouse.' })
    }
    if (s.done) finish()
    return s
  }

  function walk(i) {
    stop = i
    path = [...legs[i]]
    // No route: cut to the stop rather than stand still for ever.
    if (!path.length) path = [{ x: place.stops[i].at.x, z: place.stops[i].at.z }], Object.assign(body, path[0])
    phase = 'walk'
    clock = hits = restarts = wave = spent = 0
    const line = place.stops[i].line
    if (line) say(line)
    // Pia walks ahead with what you gave her.
    if (line?.who === 'Pia') guide = meet('Pia', ahead(2.6))
  }

  // The point `far` metres ahead along the walk.
  function ahead(far) {
    let from = body
    for (const to of path) {
      const d = Math.hypot(to.x - from.x, to.z - from.z)
      if (d >= far) return { x: from.x + (to.x - from.x) * far / d, z: from.z + (to.z - from.z) * far / d }
      far -= d
      from = to
    }
    return { x: from.x, z: from.z }
  }

  function finish() {
    const bits = (flags.safe ? 1 : 0) | (flags.kind ? 2 : 0) | (flags.caught ? 4 : 0)
    save.windows[index] |= bits
    save.seenIntro = true
    save.place = index + 1
    if (Number.isFinite(source.calibration?.F)) { save.F = source.calibration.F; save.O = source.calibration.O }
    writeSave(storage, save)
    phase = 'end'
    clock = 0
    const last = place.stops.at(-1)
    // The one who was given to in the first lesson is still standing there.
    if (place.end && !person && !intro) person = meet(place.end.who, facing(last, 3.2))
    if (place.end && !place.choice) say(place.end)
  }

  // Osei takes his helmet off. Give him light, or walk past.
  function meetOsei() {
    phase = 'choice'
    clock = 0
    crew.reset()
    const at = facing(place.stops[stop], 3.2)
    person = meet('Osei', at, { pose: 'stand' })
    choosing = { at: person || at, helmet: null, told: false, asked: 0, chosen: null }
    const head = person?.body.group.getObjectByName('head')
    choosing.helmet = head?.children.find(c => c.isGroup) || null
  }

  const towards = (to, aim, within) => Math.abs(angle(pose.yaw - heading(pose, to) - aim.yaw)) < within * Math.PI / 180

  function choice(dt, events) {
    clock += dt
    const c = choosing
    turn(dt, c.chosen === 'pass' ? path[0] || c.at : c.at)
    if (c.helmet && clock > 1.4) {
      stage.attach(c.helmet)
      c.falling = c.helmet
      c.helmet = null
    }
    // Down off his head and into his left hand, where it hangs: on the cobbles it read as a ball.
    const hand = c.falling && person?.body.group.getObjectByName('hand_l')
    if (hand) {
      const to = hand.getWorldPosition(c.falling.position.clone())
      to.y -= .1
      c.falling.position.lerp(to, Math.min(1, dt * 4))
    }
    if (clock > 2 && !c.told) {
      c.told = true
      say(place.end)
      say(OSEI.ask)
    }
    if (!c.chosen) {
      if (c.told && events.some(e => e.type === 'give' && e.open >= .9 && towards(c.at, e.aim, 16))) c.chosen = 'give'
      // Time runs only once the question has been heard.
      else if (clock > 17) c.chosen = 'pass'
      if (!c.chosen) return
      c.asked = clock
      save.osei = c.chosen
      say(OSEI[c.chosen])
      if (c.chosen === 'give' && person) {
        photos.take(place.name, 3)
        const at = { x: c.at.x, z: c.at.z }
        person.dispose()
        person = meet('Osei', at, { pose: 'cup' })
        // Bare-headed now: the helmet stays off, and his hands are full of light.
        person?.body.group.getObjectByName('head')?.children.filter(o => o.isGroup).forEach(o => { o.visible = false })
        if (c.falling) c.falling.visible = false
      } else {
        const d = Math.hypot(c.at.x - body.x, c.at.z - body.z) || 1
        const side = { x: c.at.x + (c.at.z - body.z) / d * 1.1, z: c.at.z - (c.at.x - body.x) / d * 1.1 }
        path = clearPath(body.x, body.z, side.x, side.z, .25) ? [side] : []
      }
      return
    }
    if (c.chosen === 'pass' && path.length) move(dt * .55)
    if (clock - c.asked > 4.5) {
      finish()
      clock = 3
    }
  }

  function eye() { return { x: pose.x, y: pose.y, z: pose.z } }

  // Three under a tarp need both fists, and say so while any of them stands.
  const tarp = () => phase === 'fight' && !!crew.members?.().some(m => m.kind === 'line' && m.state !== 'stopped')
  // A second try at the tarp, three failures anywhere, or most of a minute: any burst does the job of the big one.
  const assisted = () => phase === 'fight' && (restarts >= 3 || spent > 45 || restarts >= 1 && !!place.stops[stop].waves?.some(w => w[0] === 'line'))

  function shot(hand, tier, aim) {
    const rule = TIERS[tier]
    const dir = aimDir(pose, aim)
    const side = hand === 'left' ? -.22 : hand === 'right' ? .22 : 0
    const origin = {
      x: pose.x + Math.cos(pose.yaw) * side - Math.sin(pose.yaw) * .35, y: pose.y - .18,
      z: pose.z - Math.sin(pose.yaw) * side - Math.cos(pose.yaw) * .35
    }
    const full = flash.burst?.({ origin, dir, cone: rule.cone, range: rule.range, big: tier === 'big' })
    const count = crew.burst({ origin, dir, cone: rule.cone, range: rule.range, tier: assisted() ? 'big' : tier, full: full !== false }) || 0
    // With no thrown lamp to catch here, two stopped by one burst lights the third window.
    if (count > 1 && !place.stops.some(st => st.waves.some(w => w[0] === 'thrower'))) flags.caught = true
    // Keep this frame if it caught someone: nearer faces and more of them make a better picture.
    const near = count && (crew.members?.() || []).some(m => m.t === 0 && Math.hypot(m.x - pose.x, m.z - pose.z) < 8)
    if (full !== false && (count || !bursts)) photos.take(place.name, !bursts ? 4 : 1 + (count > 1 ? 1.5 : 0) + (near ? 1 : 0))
    bursts++
    if (!count && phase !== 'intro') sound.miss?.()
  }

  function act(event) {
    if (event.type !== 'close' && event.type !== 'shield') sound.event?.(event)
    if (event.type === 'close') {
      if (crew.tryCatch?.(aimDir(pose, event.aim), camera ? .4 : .3)) {
        flags.caught = true
        photos.take(place.name, 3)
        source.fill?.(event.hand)
        sound.catch?.(event.aim.yaw)
      }
    } else if (event.type === 'burst') shot(event.hand, event.tier, event.aim)
    else if (event.type === 'give') crew.give?.({ origin: eye(), dir: aimDir(pose, event.aim) }, event.open)
  }

  function shields(light) {
    for (const hand of ['left', 'right']) {
      const on = !!light[hand]?.shield
      if (!on && !shielded[hand]) continue
      if (on !== !!shielded[hand]) sound.event?.({ type: 'shield', hand, on })
      shielded[hand] = on
      crew.shield?.(on, aimDir(pose, light[hand].aim))
    }
  }

  function hurt(event) {
    if (event.type === 'lamp-hit') flags.safe = false
    hits++
    shake = .35
    if (hits >= HITS && !dip && phase !== 'intro') dip = DIP
  }

  function step(dt, slow) {
    const events = crew.update(dt, { player: eye(), slow }) || []
    sound.crew?.(events)
    for (const event of events) {
      if (event.type === 'hit' || event.type === 'lamp-hit') hurt(event)
      else if (event.type === 'scared') flags.kind = false
      else if (event.type === 'lit') photos.take(place.name, 3.5)
    }
  }

  function fight(dt) {
    clock += dt
    spent += dt
    const here = place.stops[stop]
    const waves = here.waves || []
    // Nobody left to wait for: the next one comes now, not on the clock.
    if (wave && wave < waves.length && !count(crew.alive())) clock = Math.max(clock, waves[wave][3] - .6)
    while (wave < waves.length && clock >= waves[wave][3]) {
      const [type, x, z] = waves[wave++]
      crew.spawn(type, x, z)
    }
    const slow = (camera ? 1.25 : 1) * (restarts >= 2 ? 1.35 : 1)
    step(dt, slow)
    // A `calm` stop ends by itself: the crew stops and only watches.
    const calm = here.calm && clock >= here.calm
    if (dip || (!calm && (wave < waves.length || count(crew.alive()))) || clock < DWELL) return
    // Someone still huddled in the dark: give the player a while to give them light.
    if (clock < PATIENCE && (crew.members?.() || []).some(m => m.kind === 'frightened' && m.state === 'walk')) return
    // They stop of their own accord, stand, and only watch.
    if (calm) for (const m of crew.members?.() || []) if (m.state !== 'stopped') Object.assign(m, { kind: 'frightened', state: 'lit', t: 0 })
    if (stop + 1 < place.stops.length) walk(stop + 1)
    else if (place.choice) meetOsei()
    else finish()
  }

  function move(dt) {
    let left = SPEED * dt
    const next = path[0]
    // Slow down while the view swings round, so a turn never reads as sliding.
    if (next) left *= Math.max(.3, Math.cos(angle(heading(body, next) - pose.yaw)))
    stride += left
    while (path.length && left > 0) {
      const to = path[0], d = Math.hypot(to.x - body.x, to.z - body.z)
      if (d <= left) {
        body.x = to.x
        body.z = to.z
        left -= d
        path.shift()
      } else {
        body.x += (to.x - body.x) / d * left
        body.z += (to.z - body.z) / d * left
        left = 0
      }
    }
  }

  function turn(dt, to) {
    if (!to || Math.hypot(to.x - body.x, to.z - body.z) < .05) return
    const d = angle(heading(body, to) - pose.yaw)
    pose.yaw += Math.sign(d) * Math.min(Math.abs(d), TURN * dt)
  }

  function update(dt, now) {
    const { events, light } = source.update(dt, now)
    if (done) return { pose, light, dim: 1, card, waiting: false, speed: 0 }
    if (phase === 'lamp') return lampFrame(dt, events, light)
    const waiting = camera && (phase === 'fight' || phase === 'intro') && light.lostMs > LOST_MS && count(crew.alive()) > 0
    let speed = 0, taught = null
    if (!waiting) {
      for (const event of events) act(event)
      shields(light)
      fade = Math.max(0, fade - dt / 1.2)
      shake = Math.max(0, shake - dt)
      if (dip) {
        const before = dip
        dip = Math.max(0, dip - dt)
        if (before > DIP / 2 && dip <= DIP / 2) {
          crew.reset()
          restarts++
          clock = wave = hits = 0
        }
      }
      if (phase === 'walk') {
        move(dt)
        speed = SPEED
        turn(dt, path[0] || place.stops[stop].look)
        // Hidden people and dark windows still answer a burst on the way.
        step(dt, 1)
        if (!path.length) {
          phase = 'fight'
          clock = 0
        }
      } else if (phase === 'fight') {
        turn(dt, place.stops[stop].look)
        fight(dt)
      } else if (phase === 'choice') {
        choice(dt, events)
      } else if (phase === 'intro') {
        speed = path.length ? SPEED : 0
        taught = lesson(dt, events, light)
      } else {
        clock += dt
        step(dt, 1)
        if (person) turn(dt, person)
        if (clock > 4.4) fade = Math.min(1, (clock - 4.4) / .8)
        if (clock >= 5.2) {
          crew.reset()
          enter(index + 1)
        }
      }
    }
    if (person) person.update(dt)
    if (guide) {
      const to = phase === 'walk' ? ahead(2.6) : null
      if (to) {
        const moved = Math.hypot(to.x - guide.x, to.z - guide.z)
        guide.move(to.x, to.z, moved > .005 ? Math.atan2(to.x - guide.x, to.z - guide.z) : Math.atan2(body.x - to.x, body.z - to.z))
        Object.assign(guide, to)
        guide.update(dt, Math.min(1.4, moved / Math.max(dt, .001)))
      } else {
        guide.dispose()
        guide = null
      }
    }
    // Lean: .6 m sideways and a 5 degree roll in 180 ms, never through a wall.
    const goal = (light.lean || 0) * LEAN
    lean += Math.sign(goal - lean) * Math.min(Math.abs(goal - lean), LEAN / .18 * dt)
    const x = body.x + Math.cos(pose.yaw) * lean, z = body.z - Math.sin(pose.yaw) * lean
    const open = !lean || clearPath(body.x, body.z, x, z, .2)
    pose.x = open ? x : body.x
    pose.z = open ? z : body.z
    pose.y = EYE + (speed ? Math.sin(stride * 4.4) * .022 : 0) - (shake ? Math.sin(shake * 40) * shake * .08 : 0)
    pose.roll = -lean / LEAN * ROLL
    const dim = Math.max(fade, taught?.dim || 0, dip ? 1 - Math.abs(dip - DIP / 2) / (DIP / 2) : 0, shake * 1.2)
    return { pose, light, dim: Math.min(1, dim), card: fade > .2 ? card : '', waiting, speed, ghost: tarp() ? 'join' : taught?.ghost || null, ask: taught?.ask || null, teach: tarp() }
  }

  function lampFrame(dt, events, light) {
    clock += dt
    for (const event of events) if (event.type !== 'close' && event.type !== 'shield') sound.note?.(event)
    const s = ending.update(dt, { events, light })
    if (s.choice && save.ending !== s.choice) {
      save.ending = s.choice
      writeSave(storage, save)
    }
    if (s.done && !done) {
      done = true
      save.place = places.length + 1
      writeSave(storage, save)
      ending.dispose()
      photos.show()
      onDone()
    }
    return { pose: s.pose, light: s.light, dim: s.dim, card: clock < 3 ? card : '', waiting: false, speed: 0, ghost: null }
  }

  // The camera source asks: is someone there to give to, and which chests can a shot snap to?
  function receiver(aim) {
    if (phase === 'lamp') return true
    if (phase === 'choice') return !choosing.chosen && towards(choosing.at, aim, 16)
    return !!(intro?.receiver(aim, pose) || crew.receiver?.(eye(), aimDir(pose, aim)))
  }
  function targets() {
    return (crew.members?.() || []).filter(m => m.kind !== 'frightened' && m.state !== 'stopped').map(m => {
      const x = m.x - pose.x, z = m.z - pose.z
      return { yaw: angle(pose.yaw - Math.atan2(-x, -z)), pitch: Math.atan2(1.2 - pose.y, Math.hypot(x, z)) - pose.pitch }
    })
  }

  crew.reset()
  // A new night starts an empty album; replaying a place keeps it.
  if (again || !save.place && !save.windows.some(Boolean)) photos.clear()
  enter(save.place)
  const api = {
    update, receiver, targets,
    get state() { return { place: index, id: place?.id || 'great-lamp', stop, phase: phase === 'lamp' ? 'lamp-' + ending.phase : phase, wave, hits, restarts, done, pose, choosing: choosing?.at } },
    get save() { return save },
    dispose() {
      dismiss()
      ending?.dispose()
      if (candle) stage.remove(candle)
    }
  }
  // Headless play on this machine reads the run through here.
  if (globalThis.location?.hostname === 'localhost' && /[?&]probe=1/.test(location.search)) Object.assign(globalThis, { __night: api, __crew: crew, __stage: stage })
  return api
}
