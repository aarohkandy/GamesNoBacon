// Needle Lane: three wet sheets hang across the lane, and behind each somebody. A palm held out blows the sheet
// aside (one palm is enough, two are quicker); it stays where it is when you let go. First one with a crowbar, who
// lowers it; then two grown people and a child; last the way out, and the lamp-lit street.
// Nothing can be lost here. With nobody pushing it asks, and in the end the wind takes the sheet.
// The mouse: hold a button. Off: SHEETS = false in places-art/needle-lane.js.
import * as THREE from 'three'
import { words } from '../hand-help.js'
import { holdTool } from '../crew-body.js'
import { SHEETS, WET } from '../places-art/needle-lane.js'

export const at = SHEETS ? WET.map((_, sheet) => ({ place: 'needle-lane', stop: sheet, sheet })) : []

// one palm's share of two palms' force; seconds a lost hand goes on pushing
const ONE = .7, GRACE = 1
// seconds of two palms from hanging to aside; with no push for HELP it asks, for ALONE it goes by itself, as it does at MOST
const FULL = 2.2, ALONE_TAKES = 3, HELP = 12, ALONE = 25, MOST = 36
// seconds after the sheet is aside before the lane goes on
const AFTER = [6, 6, 7.5]

// Heavy wet cloth: the drag and flap of it while it moves, and the slap as it fills and as it is flung aside.
function clothSound() {
  const Context = globalThis.AudioContext
  if (!Context) return { move() {}, slap() {}, dispose() {} }
  let volume = .65
  try { volume = JSON.parse(localStorage.getItem('parallax.tactical.preferences.v1'))?.volume ?? volume } catch { /* the default */ }
  const air = new Context(), noise = air.createBuffer(1, air.sampleRate * 2, air.sampleRate), data = noise.getChannelData(0)
  let brown = 0
  for (let i = 0; i < data.length; i++) data[i] = (brown = (brown + .08 * (Math.random() * 2 - 1)) / 1.02) * 3
  const drag = air.createBufferSource(), band = air.createBiquadFilter(), gain = air.createGain(), flap = air.createGain(), beat = air.createOscillator(), depth = air.createGain()
  drag.buffer = noise
  drag.loop = true
  band.type = 'lowpass'
  band.frequency.value = 900
  gain.gain.value = 0
  flap.gain.value = .6
  beat.frequency.value = 6.5
  depth.gain.value = .4
  beat.connect(depth).connect(flap.gain)
  drag.connect(band).connect(flap).connect(gain).connect(air.destination)
  drag.start()
  beat.start()
  const burst = (type, hz, level, long, at) => {
    const source = air.createBufferSource(), cut = air.createBiquadFilter(), env = air.createGain()
    source.buffer = noise
    cut.type = type
    cut.frequency.value = hz
    env.gain.setValueAtTime(.0004, at)
    env.gain.exponentialRampToValueAtTime(level * volume, at + .012)
    env.gain.exponentialRampToValueAtTime(.0004, at + long)
    source.connect(cut).connect(env).connect(air.destination)
    source.start(at, Math.random())
    source.stop(at + long + .05)
  }
  return {
    /** Every frame, 0..1 how hard it is moving. It dies by itself if the frames stop (a pause). */
    move(k) {
      air.resume?.()
      const now = air.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(.5 * k * volume, now, .05)
      gain.gain.setTargetAtTime(0, now + .25, .12)
    },
    slap(k = 1) {
      air.resume?.()
      const now = air.currentTime
      burst('lowpass', 520, .9 * k, .3, now)
      burst('bandpass', 1500, .3 * k, .09, now)
      burst('lowpass', 160, .8 * k, .45, now + .02)
      // the water it shakes off
      for (let i = 0; i < 7; i++) burst('bandpass', 2600 + Math.random() * 2200, .09 * k, .035, now + .12 + Math.random() * .6)
    },
    dispose() {
      drag.stop()
      beat.stop()
      setTimeout(() => air.close().catch(() => {}), 1200)
    }
  }
}

export function create(ctx, at) {
  const { beacon, camera } = ctx
  const i = at.sheet, place = WET[i], side = place.side
  /** @type {any} */
  let art = null
  ctx.stage?.traverse?.(o => { if (o.userData?.sheets) art = o.userData.sheets })
  const cloth = clothSound()
  ctx.join(false)
  art?.set(i, 0, 0, 1)
  const eye = { x: place.eye[0], z: place.eye[1] }
  const facing = p => Math.atan2(eye.x - p.x, eye.z - p.z)
  const eyes = new THREE.Vector3(eye.x, 1.55, eye.z)

  // who is behind it: cast names are only handles here, the bodies are given outright
  const people = []
  /** @param {any} [options] */
  const stand = (name, far, aside, options = { pose: 'stand', glow: null }) => {
    const p = place.spot(far, aside)
    const person = ctx.meet(name, p, { face: facing(p), ...options })
    if (!person) return null
    if (person.body?.expression) person.body.expression.look = eyes
    people.push(person)
    return person
  }
  let bar = null, child = null, man = null, woman = null, toma = null
  const lamps = [], posts = []
  if (i === 0) {
    bar = stand('Marek', 3.25, 0, { pose: 'stand', glow: null, spec: { who: 'teo', tool: 'prybar' } })
    const tool = bar?.body?.tool
    if (tool) {
      tool.scale.set(1.8, 1.15, 1.8)
      tool.traverse(node => { if (node.isMesh && art?.red) node.material = art.red, node.castShadow = node.receiveShadow = false })
      bar.body.group.add(tool)
    }
  } else if (i === 1) {
    man = stand('Neri', 3.45, -.55, { pose: 'stand', glow: null, spec: { who: 'company_4' } })
    woman = stand('Sena', 3.45, .5, { pose: 'stand', glow: null, spec: { who: 'townsfolk_6' } })
    child = stand('Pia', 3.12, -.02)
    child?.body?.group?.getObjectByName('held')?.removeFromParent()
  } else {
    toma = stand('Toma', 4.2, -.75, { pose: 'lantern' })
    // the street to the foundry: lamps on posts down both sides, dark until the sheet is gone
    for (const [far, aside] of [[3.7, 1.3], [3.9, -1.5], [5.2, 1.3], [5.4, -1.45], [6.7, 1.2], [6.9, -1.3], [8.1, .95], [8.2, -.95]]) {
      const p = place.spot(far, aside)
      const lamp = ctx.lamp?.(p.x, 2.05, p.z, 1.7)
      if (!lamp) continue
      lamps.push(lamp)
      if (!art?.wood) continue
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.03, .05, 1.8, 6), art.wood)
      post.position.set(p.x, .9, p.z)
      ctx.stage.add(post)
      posts.push(post)
    }
  }

  // one arm's pose eased towards what is asked
  const ease = (from, to, k) => from ? from.map((v, n) => v + (to[n] - v) * k) : [...to]
  function pose(person, want, rate, dt) {
    const state = person?.pose
    if (!state) return
    const k = dt ? 1 - Math.exp(-rate * dt) : 1
    for (const [arm, w] of [['armR', 'wR'], ['armL', 'wL']]) {
      if (want[arm]) state[arm] = [ease(state[arm]?.[0], want[arm][0], k), ease(state[arm]?.[1], want[arm][1], k)]
      state[w] = (state[w] || 0) + ((want[arm] ? 1 : 0) - (state[w] || 0)) * k
    }
    for (const part of ['spine', 'head']) if (want[part]) state[part] = ease(state[part], want[part], k)
    state.body = 1
  }
  let tool = [.06, .95, -.2]
  // What each of them does, `seen` seconds after the light got through to them (below 0: not yet).
  function act(dt, seen) {
    const dazzled = seen >= 0 && seen < 2.7, after = seen >= 2.7
    if (bar) {
      pose(bar, after ? { armR: [[-.2, -1, .12], [-.08, -.9, .42]], spine: [0, 1, .08], head: [0, .9, .42] }
        : dazzled ? { armR: [[-.4, .25, .7], [-.05, .9, .35]], armL: [[.3, .05, .9], [-.75, .6, .3]], spine: [0, .95, -.3], head: [-.3, .95, -.1] }
          : { armR: [[-.55, .2, .45], [-.1, .98, .15]], armL: [[.35, -.55, .75], [-.55, .25, .8]], spine: [0, .99, -.1], head: [0, 1, .05] },
      after ? 3 : 7, dt)
      const k = dt ? 1 - Math.exp(-(after ? 2.6 : 7) * dt) : 1
      tool = ease(tool, after ? [-.05, -1, .3] : dazzled ? [.06, .95, .15] : [.06, .95, -.2], k)
      holdTool(bar.body, tool)
      if (bar.body.expression) bar.body.expression.brow = .8, bar.body.expression.mouth = after ? 0 : .12
    }
    if (man) {
      pose(man, dazzled ? { armR: [[-.25, .2, .95], [.6, .65, .45]], spine: [0, .98, -.15] } : after ? { armL: [[.2, -.97, .1], [-.2, -.95, .25]], spine: [.05, 1, .03] } : { spine: [0, 1, 0] }, 5, dt)
      pose(woman, dazzled ? { armL: [[.3, -.1, .95], [-.6, .7, .35]], armR: [[-.45, -.85, .25], [-.75, -.55, .3]], head: [-.3, .95, 0] }
        : { armR: [[-.45, -.86, .22], [-.7, -.65, .25]], spine: [-.06, 1, after ? .1 : 0] }, 5, dt)
      pose(child, dazzled ? { armR: [[-.25, -.1, .97], [.55, .75, .35]] } : after && seen > 3.6 ? { armR: [[-.55, -.3, .78], [-.15, .85, .5]] } : {}, 5, dt)
    }
    if (toma && after) pose(toma, { armR: [[-.3, .35, .9], [.05, .95, .3]] }, 3, dt)
  }
  act(0, -1)

  let t = 0, p = 0, v = 0, gust = 0, pushed = false, pushing = false, lastTwo = -9, lastAny = -9, last = 0, land = 0, said = 0, lit = 0
  const palm = h => !!h?.present && (h.shield || h.open >= .55)
  // What the two hands do: both push, one alone, or neither (as the gangway, plays/gangway.js).
  function read(light) {
    const l = light.left, r = light.right
    if (!l || !r) return { two: false, one: false }
    // (the mouse's two hands share one aim: its open palms mean nothing, its two buttons do)
    if (l.aim === r.aim) {
      const two = !!(l.shield && r.charge > 0 || r.shield && l.charge > 0)
      return { two, one: !two && !!(l.shield || r.shield || l.charge > 0 || r.charge > 0) }
    }
    const two = palm(l) && palm(r)
    return { two, one: !two && (palm(l) || palm(r)) }
  }
  // the one spare lamp: raking the cloth from your side, then on whoever it hid
  function light(push) {
    if (!beacon) return
    const k = Math.max(0, Math.min(1, (p - .25) / .6))
    // (the last one goes on down the street, high, and lays a warm floor under the lamps)
    const front = place.spot(1.35, -side * 1.15), in2 = i === 2 ? place.spot(4.6, .2) : place.spot(2.3, -side * (i === 1 ? 1.3 : .9))
    beacon.position.set(front.x + (in2.x - front.x) * k, 2.45 + (i === 2 ? .55 : -.25) * k, front.z + (in2.z - front.z) * k)
    beacon.intensity = (2.4 + (push ? 1.6 : 0)) * (1 - k) + (i === 2 ? 9 : 5) * k
  }
  light(false)

  const api = {
    restful: true,
    ghost: /** @type {string | undefined} */ (undefined),
    get p() { return p },
    get landed() { return land },
    get since() { return land ? t - land : 0 },
    look: { x: place.middle.x, z: place.middle.z, y: 1.42 },
    // nothing is thrown, caught, given or blocked here
    filter: () => true,
    receiver: () => true,
    // (nothing to aim at: the whole cloth takes the wind, wherever the hand points)
    targets: () => [],
    hurt: () => true,
    update(dt, { light: hands }) {
      t += dt
      const { two, one } = read(hands)
      if (two) lastTwo = t
      if (two || one) lastAny = t
      // (a moment to see it hanging first: hands are often already up as you walk in)
      const force = land || t <= .9 ? 0 : t - lastTwo < GRACE ? 1 : t - lastAny < GRACE ? ONE : 0
      const push = force > 0
      if (push !== pushing && !land) {
        pushing = push
        // the cloth answers at once: it fills and slaps
        if (push) p = Math.min(.999, p + .025), gust = Math.max(gust, .8), pushed = true, cloth.slap(.55)
      }
      if (push) last = t
      const alone = !land && (t - last > ALONE || t > MOST)
      // the game's own help, as anywhere: the place does not go dark for it
      if (alone) ctx.carried()
      const want = land ? 0 : push ? force / FULL : alone ? 1 / ALONE_TAKES : t - last > HELP && p < .08 ? .012 : 0
      v += (want - v) * Math.min(1, dt * (want ? 8 : 12))
      if (!want && v < .002) v = 0
      if (!land) p = Math.min(1, p + v * dt)
      if (!land && p >= 1) {
        land = t
        v = 0
        pushing = false
        gust = 1
        cloth.slap(1)
        if (i === 2) {
          ctx.setLampMask?.()
          ctx.windows?.(4)
          ctx.earn('You let the lane see out: a window wakes.')
        }
      }
      gust += ((push ? .55 : alone ? .4 : 0) - gust) * Math.min(1, dt * (push ? 14 : 3))
      // (let go and it swings once, as heavy cloth does)
      art?.set(i, p, gust, i === 2 ? 1.25 : 1)
      cloth.move(Math.min(1, v * FULL + (push ? .25 : 0)))

      // they are seen as soon as the sheet is well aside
      if (!lit && p > .6) lit = t
      act(dt, lit ? t - lit : -1)
      if (i === 2) lamps.forEach((lamp, n) => {
        const k = land ? Math.max(0, Math.min(1, (t - land - .15 - n * .22) * 4)) : .06
        if (lamp.glass) lamp.glass.emissiveIntensity = .12 + 3.2 * k
      })
      if (push) for (const hand of [hands.left, hands.right]) if (hand?.present) hand.shield = true

      // (the family says nothing: the child's hand does)
      if (lit && !said && t - lit > (i === 0 ? 1.4 : .9)) {
        said = 1
        if (i !== 1) ctx.say(ctx.place.stops[i].after)
        ctx.photo(i === 2 ? 8 : 5)
      }
      light(push)
      api.ghost = land ? undefined : !pushed && i === 0 && t > 2 || t - last > HELP ? 'palm' : undefined

      const done = !!land && t - land > AFTER[i]
      if (done) {
        ctx.join(true)
        // (the last one leaves the street lit)
        if (beacon && i !== 2) beacon.intensity = 0
      }
      return done
    },
    goal: () => (land ? '' : words(t - last > HELP ? 'sheetHelp' : 'sheet', camera)),
    dispose() {
      ctx.join(true)
      cloth.dispose()
      art?.set(i, 0, 0, 1)
      for (const post of posts) post.removeFromParent(), post.geometry.dispose()
      if (beacon) beacon.intensity = 0
    }
  }
  return api
}
