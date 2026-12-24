// Port Meridian: the gangway to the great lamp hangs in the air. Two palms held forward push it down (one palm
// pushes too, slower: far from the camera often only one is found). It stays where it is when you let go. Then people walk up it, over the roof, to the lamp.
// Nothing can be lost here. With nobody pushing it asks, and in the end it lets itself down.
// The mouse: both buttons held (one is slower). (The block is off here: two palms forward are the push.)
import { words } from '../hand-help.js'
import { GANG, GANGWAY } from '../places-art/port-meridian.js'

export const at = GANGWAY ? { place: 'port-meridian', stop: 0, deed: false } : []

// one palm's share of two palms' force; seconds a lost hand goes on pushing
const ONE = .7, GRACE = 1
// seconds of pushing from hung to down; with no push for HELP it asks, for ALONE it goes by itself, as it does at MOST
const FULL = 5, ALONE_TAKES = 7, HELP = 12, ALONE = 25, MOST = 36
const PACE = 2.2 // metres a second over the gangway
const [HX, HY, HZ] = GANG.hinge, [AX, AZ] = GANG.along, RUN = GANG.run
// a point `d` metres from the hinge toward the free end, `w` to the side of the middle line, on the lowered gangway
const spot = (d, w = 0) => ({ x: HX + AX * d + AZ * w, z: HZ + AZ * d - AX * w, y: d >= RUN ? 0 : GANG.foot[1] + (HY - GANG.foot[1]) * (RUN - d) / RUN })
// who waits: their name, where by the free end (d, w), and where they end up on the roof
const WAITING = /** @type {[string, number, number, number, number][]} */ ([
  ['Sena', RUN - .1, -2.1, 33.4, -10], ['Aurel', RUN, 2.1, 34, -8.2], ['Neri', RUN - 1.2, -1.9, 32.6, -9],
  ['Pia', RUN - 1.2, 2.1, 33.2, -6.4], ['Lio', RUN + 1, -2.2, 32.3, -7.6]])
const LAMP = { x: 46, z: -20 }

// The deep sound of it: a groan while it moves, chain over a wheel, and the iron landing. Its own small synth.
function ironSound() {
  const Context = globalThis.AudioContext
  if (!Context) return { move() {}, clank() {}, boom() {}, dispose() {} }
  let volume = .65
  try { volume = JSON.parse(localStorage.getItem('parallax.tactical.preferences.v1'))?.volume ?? volume } catch { /* the default */ }
  const air = new Context(), groan = air.createGain(), soft = air.createBiquadFilter()
  const noise = air.createBuffer(1, air.sampleRate, air.sampleRate), data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  soft.type = 'lowpass'
  soft.frequency.value = 340
  groan.gain.value = 0
  soft.connect(groan).connect(air.destination)
  const reeds = [41, 43.6, 61.5].map(hz => {
    const reed = air.createOscillator()
    reed.type = 'sawtooth'
    reed.frequency.value = hz
    reed.connect(soft)
    reed.start()
    return reed
  })
  const hit = (node, level, long, at = air.currentTime) => {
    const gain = air.createGain()
    gain.gain.setValueAtTime(level * volume, at)
    gain.gain.exponentialRampToValueAtTime(.0004, at + long)
    node.connect(gain).connect(air.destination)
    node.start(at)
    node.stop(at + long + .05)
  }
  const tone = (hz, to, level, long, type = /** @type {OscillatorType} */ ('sine')) => {
    const osc = air.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(hz, air.currentTime)
    osc.frequency.exponentialRampToValueAtTime(to, air.currentTime + long)
    hit(osc, level, long)
  }
  const rush = (type, hz, level, long) => {
    const source = air.createBufferSource(), band = air.createBiquadFilter()
    source.buffer = noise
    band.type = type
    band.frequency.value = hz
    source.connect(band)
    const gain = air.createGain()
    gain.gain.setValueAtTime(level * volume, air.currentTime)
    gain.gain.exponentialRampToValueAtTime(.0004, air.currentTime + long)
    band.connect(gain).connect(air.destination)
    source.start()
    source.stop(air.currentTime + long + .05)
  }
  return {
    /** Every frame, 0..1 how hard it is moving. It dies by itself if the frames stop (a pause). */
    move(k) {
      air.resume?.()
      const now = air.currentTime
      groan.gain.cancelScheduledValues(now)
      groan.gain.setTargetAtTime(.15 * k * volume, now, .06)
      groan.gain.setTargetAtTime(0, now + .25, .1)
    },
    clank(k = 1) {
      rush('bandpass', 2100 + Math.random() * 900, .36 * k, .09)
      tone(410 + Math.random() * 60, 380, .05 * k, .16, 'triangle')
      tone(96, 60, .16 * k, .18)
    },
    boom() {
      tone(72, 30, .55, 1.6)
      tone(148, 70, .2, .7, 'triangle')
      rush('lowpass', 420, .4, .8)
      rush('bandpass', 2400, .18, .35)
    },
    dispose() {
      for (const reed of reeds) reed.stop()
      // the last boom rings out first
      setTimeout(() => air.close().catch(() => {}), 2000)
    }
  }
}

export function create(ctx) {
  const { beacon, sound, flash, camera } = ctx
  /** @type {any} */
  let art = null
  ctx.stage?.traverse?.(o => { if (o.userData?.gangway) art = o.userData.gangway })
  const iron = ironSound()
  ctx.join(false)
  ctx.end(null)
  art?.set(GANG.up, .2, 0)
  const people = WAITING.map(([name, d, w, x, z], i) => {
    // they wait on the deck beside its foot, not at its height
    const from = { ...spot(d, w), y: 0 }, foot = spot(RUN + .5)
    const person = ctx.meet(name, from, { pose: 'stand', glow: null, face: Math.atan2(HX - from.x, HZ - from.z) })
    const path = [from, foot, spot(RUN), spot(0), { x, z, y: HY }]
    return { person, path, start: .7 + i * .8, done: false }
  }).filter(one => one.person)

  let t = 0, p = 0, v = 0, pushed = false, pushing = false, lastTwo = -9, lastAny = -9, last = 0, jolt = 0, joltAt = 0, clank = 0, land = 0, said = 0
  const shudder = k => { jolt = k; joltAt = t; iron.clank(k) }
  const palm = h => !!h?.present && (h.shield || h.open >= .55)

  // What the two hands do: both push, one alone, or neither.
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

  // The hands show the push and strain at it; the light on them says it is heavy.
  function strain(light) {
    for (const [hand, sign] of /** @type {[any, number][]} */ ([[light.left, 1], [light.right, -1]])) {
      if (!hand?.present) continue
      hand.shield = true
      hand.charge = .5 + .25 * Math.sin(t * 23 + sign)
      hand.aim = { yaw: hand.aim.yaw + sign * Math.sin(t * 37) * .007, pitch: hand.aim.pitch + Math.sin(t * 29 + sign) * .009 }
    }
  }

  function walk() {
    for (const one of people) {
      const { person, path } = one
      let far = (t - land - one.start) * PACE
      if (far <= 0 || one.done) { person.speed = 0; continue }
      let i = 1, a = path[0], b = path[1], long = 0
      for (; i < path.length; i++) {
        a = path[i - 1]
        b = path[i]
        long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
        if (far <= long) break
        far -= long
      }
      if (i === path.length) {
        one.done = true
        person.speed = 0
        person.move(b.x, b.z, Math.atan2(LAMP.x - b.x, LAMP.z - b.z))
        person.group.position.y = b.y
        continue
      }
      const k = far / (long || 1)
      person.speed = PACE
      person.move(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, Math.atan2(b.x - a.x, b.z - a.z))
      person.group.position.y = a.y + (b.y - a.y) * k
    }
    return people.every(one => one.done)
  }

  const api = {
    restful: true,
    ghost: /** @type {string | undefined} */ (undefined),
    get p() { return p },
    get landed() { return land },
    get since() { return land ? t - land : 0 },
    get look() { return { x: 27.6, z: -2.7, y: land ? 2.6 + Math.min(1, (t - land) / 6) : 4 - 1.5 * p } },
    // nothing is thrown, caught, given or blocked here
    filter: () => true,
    receiver: () => true,
    targets: () => (land ? [] : [{ x: (HX + GANG.foot[0]) / 2, y: 2.6, z: (HZ + GANG.foot[2]) / 2 }]),
    hurt: () => true,
    update(dt, { light }) {
      t += dt
      const { two, one } = read(light)
      // (a hand the camera loses for less than GRACE is still pushing)
      if (two) lastTwo = t
      if (two || one) lastAny = t
      const force = land || t <= .8 ? 0 : t - lastTwo < GRACE ? 1 : t - lastAny < GRACE ? ONE : 0
      const push = force > 0
      if (push !== pushing && !land) {
        pushing = push
        shudder(push ? 1 : .6)
        // it gives at once, then comes on with its weight
        if (push) p = Math.min(.999, p + .012), pushed = true, art?.spark('lip', 14, .8)
      }
      if (push) last = t
      const alone = !land && (t - last > ALONE || t > MOST)
      // letting itself down is the game's help, as anywhere: the place does not go dark for it
      if (alone) ctx.carried()
      const want = land ? 0 : push ? force / FULL : alone ? 1 / ALONE_TAKES : t - last > HELP && p < .08 ? .012 : 0
      v += (want - v) * Math.min(1, dt * (want ? 5 : 12))
      if (!want && v < .002) v = 0
      if (!land) p = Math.min(1, p + v * dt)
      if (!land && p >= 1) {
        land = t
        v = 0
        pushing = false
        jolt = 1
        joltAt = t
        iron.boom()
        art?.spark('lip', 44, 1.5)
        art?.spark('hinge', 14)
        flash.caught?.({ x: GANG.foot[0], y: .3, z: GANG.foot[2] })
        sound.thump?.({ x: GANG.foot[0], z: GANG.foot[2] })
        ctx.earn('You brought the gangway down: a window wakes.')
      }

      // weight: it shudders when taken up or let go, trembles while it moves, and bounces once on its sill
      jolt *= Math.exp(-dt * 4.5)
      const moving = Math.min(1, v * FULL)
      const ring = jolt * Math.cos((t - joltAt) * 26)
      const angle = GANG.up + (GANG.down - GANG.up) * p +
        (land ? Math.abs(ring) * .028 : -ring * .016 + moving * (Math.sin(t * 19) * .0035 + Math.sin(t * 47) * .002))
      art?.set(Math.max(GANG.down, angle), land ? .35 * (1 - jolt) + .08 : push ? .05 + .2 * jolt : .22 + .3 * jolt, t)
      iron.move(moving)
      if (moving > .15) {
        if ((clank -= dt) <= 0) { clank = .3 + Math.random() * .12; iron.clank(.55 * moving); art?.spark('wheel', 3, .6); art?.spark('lip', 3, .5) }
        if (Math.random() < dt * 34 * moving) art?.spark('hinge', 1)
      }
      if (push) strain(light)

      if (land) {
        if (!said && t - land > .5) said = 1, ctx.say(ctx.place.stops[1].after)
        if (said === 1 && t - land > 5.5) said = 2, ctx.say(ctx.place.end), ctx.photo(8)
      }
      if (beacon) {
        // the one spare lamp: under the gangway while it is fought down, then up where they are going
        const k = land ? Math.min(1, (t - land) / 2.5) : 0
        beacon.position.set(25.9 + 4.7 * k, 3.2 + 3.9 * k, 1.2 - 7.6 * k)
        beacon.intensity = 5.5 + (push ? 4 * Math.abs(Math.sin(t * 13)) : 0) + jolt * 6
      }
      api.ghost = land ? undefined : !pushed && t < 9 || t - last > HELP ? 'palm' : undefined

      const over = land && walk()
      const done = !!land && (over && t - land > 7.5 || t - land > 15)
      if (done) ctx.join(true)
      return done
    },
    goal: () => (land ? '' : words(t - last > HELP ? 'pushHelp' : 'push', camera)),
    dispose() {
      ctx.join(true)
      iron.dispose()
      if (beacon) beacon.intensity = 0
    }
  }
  return api
}
