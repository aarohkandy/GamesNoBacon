// Carry it home: the director. Camera along the stops, waves, restart, lean, tracking pause, save.
// No DOM and no three here: the caller hands in the light source, the crew and the flash.
import { activateMap, mapId } from '../shared/arena.js'
import { botRoute } from '../shared/bots.js'
import { clearPath } from '../shared/physics.js'
import { createIntro } from './intro.js'
import { TIERS } from './light-events.js'

export const SAVE_KEY = 'parallax.blackout.v1'
const EYE = 1.55, SPEED = 2.2, TURN = 40 * Math.PI / 180, LEAN = .6, ROLL = 5 * Math.PI / 180
const LOST_MS = 700, DIP = .8, HITS = 3, DWELL = 2, PATIENCE = 12
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const count = list => Array.isArray(list) ? list.length : Number(list) || 0

export function freshSave() {
  return { v: 1, place: 0, windows: Array(9).fill(0), seenIntro: false, F: null, O: null }
}

export function loadSave(storage) {
  const save = freshSave()
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY))
    if (data?.v !== 1) return save
    if (Number.isInteger(data.place) && data.place >= 0) save.place = data.place
    if (Array.isArray(data.windows)) save.windows = save.windows.map((_, i) => data.windows[i] & 7)
    save.seenIntro = !!data.seenIntro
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

export function createCampaign({ places, storage, source, crew, flash, camera = false, say = _line => {}, sound = /** @type {any} */ ({}), onReload = _place => {}, onDone = () => {} }) {
  const save = loadSave(storage)
  if (save.place >= places.length) Object.assign(save, freshSave(), { seenIntro: save.seenIntro, F: save.F, O: save.O })
  const map = mapId
  let index, place, legs, stop, path, phase, clock, wave, hits, restarts, dip, fade, stride, lean, shielded, flags, shake
  const pose = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0 }
  const body = { x: 0, z: 0 }
  let card = '', done = false, intro = null, goal = null, offered = false

  function enter(i) {
    index = i
    place = places[i]
    if (place.map !== map) {
      done = true
      onReload(place)
      return false
    }
    legs = routeLegs(place)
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
      intro = createIntro({ crew, say })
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
    turn(dt, path[0] || s.look)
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
    clock = hits = restarts = wave = 0
    if (place.stops[i].line) say(place.stops[i].line)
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
    if (place.end) say(place.end)
  }

  function eye() { return { x: pose.x, y: pose.y, z: pose.z } }

  function shot(hand, tier, aim) {
    const rule = TIERS[tier]
    const dir = aimDir(pose, aim)
    const side = hand === 'left' ? -.22 : hand === 'right' ? .22 : 0
    const origin = {
      x: pose.x + Math.cos(pose.yaw) * side - Math.sin(pose.yaw) * .35, y: pose.y - .18,
      z: pose.z - Math.sin(pose.yaw) * side - Math.cos(pose.yaw) * .35
    }
    const full = flash.burst?.({ origin, dir, cone: rule.cone, range: rule.range, big: tier === 'big' })
    crew.burst({ origin, dir, cone: rule.cone, range: rule.range, tier, full: full !== false })
  }

  function act(event) {
    if (event.type !== 'close' && event.type !== 'shield') sound.event?.(event)
    if (event.type === 'close') {
      if (crew.tryCatch?.(aimDir(pose, event.aim), camera ? .4 : .3)) {
        flags.caught = true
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
    }
  }

  function fight(dt) {
    clock += dt
    const here = place.stops[stop]
    const waves = here.waves || []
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
    if (stop + 1 < place.stops.length) walk(stop + 1)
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
      } else if (phase === 'intro') {
        speed = path.length ? SPEED : 0
        taught = lesson(dt, events, light)
      } else {
        clock += dt
        if (clock > 3.2) fade = Math.min(1, (clock - 3.2) / .8)
        if (clock >= 4) {
          crew.reset()
          if (index + 1 < places.length) enter(index + 1)
          else { done = true; onDone() }
        }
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
    return { pose, light, dim: Math.min(1, dim), card: fade > .2 ? card : '', waiting, speed, ghost: taught?.ghost || null }
  }

  // The camera source asks: is someone there to give to, and which chests can a shot snap to?
  function receiver(aim) { return !!(intro?.receiver(aim, pose) || crew.receiver?.(eye(), aimDir(pose, aim))) }
  function targets() {
    return (crew.members?.() || []).filter(m => m.kind !== 'frightened' && m.state !== 'stopped').map(m => {
      const x = m.x - pose.x, z = m.z - pose.z
      return { yaw: angle(pose.yaw - Math.atan2(-x, -z)), pitch: Math.atan2(1.2 - pose.y, Math.hypot(x, z)) - pose.pitch }
    })
  }

  crew.reset()
  enter(save.place)
  return {
    update, receiver, targets,
    get state() { return { place: index, id: place.id, stop, phase, wave, hits, restarts, done } },
    get save() { return save }
  }
}
