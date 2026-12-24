// Relay Club: you conduct the band. Four sit in the dark, each with a lantern. An open hand on one (mouse: hold the
// button) lights the lantern and they play: their part really comes into the music. Keep the hand there and raise
// it for louder, lower it for softer. All four: the mirror ball, the colours, the people dancing, the doors open.
// No foe and no way to fail. The band plays on, softly, through Osei's choice and until you leave.
import { words } from '../hand-help.js'
import { createBand, gainOf, samples } from '../band-audio.js'
import { SEATS, spot } from '../band-stage.js'

export const at = { place: 'relay-club', stop: 2, deed: false }

// a part joins after this long under your hand (the lantern and a first note answer at once)
export const JOIN = .3, ENTRY = .66
// radians of hand pitch from the softest to the loudest
const REACH = .34
// no hand for this long brings help; this long and they begin on their own
export const HELP = 12, ALONE = 20
export const LEAST = 45, MOST = 60, PARTY = 12
// seconds to step up to the band, and back again for Osei's question; where you stand to conduct
const WALK = 2.4, BACK = 2.2, STAGE = { x: 31.2, z: 1 }
const WIDE = 16 * Math.PI / 180, STICK = 3 * Math.PI / 180
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))

/** Which player a hand aimed `yaw` (+ right) is on, of those seen at `yaws`; `was` is kept until another is clearly nearer. */
export function pick(yaw, yaws, was = -1) {
  let best = -1, near = WIDE
  yaws.forEach((y, i) => {
    const gap = Math.abs(angle(y - yaw)) - (i === was ? STICK : 0)
    if (gap < near) near = gap, best = i
  })
  return best
}

/** The rules alone. step(dt, hands) with a hand per side: { on: player or -1, pitch } or null. */
export function createRules() {
  const players = [0, 1, 2, 3].map(() => ({ on: false, level: 0, held: 0, sent: -1 }))
  const hands = [{ on: -1, pitch: 0, from: 0 }, { on: -1, pitch: 0, from: 0 }]
  let t = 0, quiet = 0, all = null, next = 0, touched = false
  const join = (i, by, out) => {
    Object.assign(players[i], { on: true, level: by === 'hand' ? ENTRY : .5, held: 0 })
    out.push({ type: 'join', i, by })
    if (all === null && players.every(p => p.on)) all = t, out.push({ type: 'all' })
  }
  return {
    players, hands,
    get t() { return t },
    get all() { return all },
    get touched() { return touched },
    get help() { return quiet >= HELP && all === null },
    step(dt, input) {
      const out = [], taken = new Set()
      t += dt
      input.forEach((hand, side) => {
        const h = hands[side], on = hand && !taken.has(hand.on) ? hand.on : -1
        if (hand) quiet = -dt
        if (on < 0) {
          if (h.on >= 0) players[h.on].held = 0
          h.on = -1
          return
        }
        taken.add(on)
        touched = true
        const p = players[on]
        if (h.on !== on) {
          if (h.on >= 0) players[h.on].held = 0
          Object.assign(h, { on, pitch: hand.pitch, from: p.level })
          out.push({ type: 'touch', i: on })
        }
        if (!p.on) {
          if ((p.held += dt) >= JOIN) join(on, 'hand', out), Object.assign(h, { pitch: hand.pitch, from: p.level })
        } else p.level = Math.max(.15, Math.min(1, h.from + (hand.pitch - h.pitch) / REACH))
      })
      quiet = Math.max(0, quiet + dt)
      // Nobody is there, or the night is running out: they come in one by one on their own.
      const i = players.findIndex(p => !p.on)
      if (i >= 0 && (quiet >= ALONE && t >= next || t >= LEAST && t >= next)) next = t + (t >= LEAST ? 1 : 4), join(i, 'own', out)
      return out
    },
    /** Long enough, with everybody playing. */
    done() { return t >= MOST || t >= LEAST && all !== null && t >= all + PARTY }
  }
}

export function create(ctx) {
  const rules = createRules()
  const spots = SEATS.map(s => ({ x: s.x, y: 1.2, z: s.z }))
  const io = ctx.sound?.band?.()
  if (io) samples()
  const band = io ? createBand(io.ctx, io.out, () => io.duck(false)) : null
  io?.duck(true)
  spot.reset()
  spot.on = true
  if (band) spot.clock = band.beat
  let said = 0, swelled = false, paid = false, ghost = /** @type {'open' | undefined} */ ('open')
  const beacon = { x: STAGE.x, z: 4, k: 0 }
  // Up close to them: Osei is behind you until you step back.
  const home = { x: ctx.body.x, z: ctx.body.z }
  let t = 0, back = 0
  const stand = () => {
    const k = Math.min(1, t / WALK), j = Math.min(1, back / BACK), s = k * k * (3 - 2 * k) * (1 - j * j * (3 - 2 * j))
    ctx.body.x = home.x + (STAGE.x - home.x) * s
    ctx.body.z = home.z + (STAGE.z - home.z) * s
  }
  const yaws = () => spots.map(p => angle(ctx.pose.yaw - Math.atan2(ctx.pose.x - p.x, ctx.pose.z - p.z)))
  // an open hand; on the mouse, the button held
  const open = hand => !!hand?.present && hand.open > .5 && (ctx.camera || hand.charge > 0)

  return {
    players: rules.players, spots,
    look: { x: STAGE.x, z: 4.2, y: 1.38 },
    restful: true,
    get ghost() { return ghost },
    // every hand event is for the band: nothing is thrown, given or caught here, and a resting hand never fires
    filter: () => true,
    receiver: () => true,
    targets: () => [],
    goal: () => rules.all === null ? words('band', ctx.camera) : '',
    update(dt, { light }) {
      t += dt
      stand()
      const seen = yaws()
      const input = ['left', 'right'].map((side, i) => {
        const hand = light?.[side]
        // nobody is picked while you are still walking up
        return t > WALK * .7 && open(hand) ? { on: pick(hand.aim.yaw, seen, rules.hands[i].on), pitch: hand.aim.pitch } : null
      })
      const events = rules.step(dt, input)
      for (const e of events) {
        if (e.type === 'touch') band?.hello(e.i, rules.players[e.i].on ? .35 : .8)
        else if (e.type === 'join') {
          ghost = undefined
          // soft when they come in under your hand, softer still on their own
          band?.set(e.i, gainOf(rules.players[e.i].level), .22)
          if (e.by === 'own') band?.hello(e.i, .5)
        }
      }
      rules.players.forEach((p, i) => {
        spot.level[i] = p.on ? p.level : 0
        const held = rules.hands.some(h => h.on === i)
        spot.touch[i] = held ? 1 : 0
        if (p.on && !events.some(e => e.type === 'join' && e.i === i)) {
          if (Math.abs(p.sent - p.level) > .01) band?.set(i, gainOf(p.level), p.sent < 0 ? .22 : .04), p.sent = p.level
        }
      })
      // Help: the next one in the dark beckons, with a note now and then.
      spot.call = rules.help ? rules.players.findIndex(p => !p.on) : -1
      if (rules.help) ghost = 'open'
      if (spot.call >= 0 && rules.t >= said) said = rules.t + 3, band?.hello(spot.call, .55)
      // All four: a breath, then the whole of it.
      if (rules.all !== null) {
        if (!swelled) swelled = true, spot.party = true, band?.swell(true), rules.players.forEach((_p, i) => band?.hello(i, .5))
        if (!paid && rules.t > rules.all + 3 && rules.touched) {
          paid = true
          ctx.earn?.('You conducted the band: a window wakes.')
          ctx.keep?.('pia')
          ctx.photo?.(5)
        }
      }
      // The spare lamp goes where the light is: by whoever is under your hand, then over them all.
      const lamp = ctx.beacon
      if (lamp) {
        const held = rules.hands.find(h => h.on >= 0)?.on ?? spot.call
        let x = 0, z = 0, sum = 0, loud = 0
        rules.players.forEach((p, i) => {
          const w = p.on ? p.level * p.level : 0
          x += spots[i].x * w; z += spots[i].z * w; sum += w
          loud += p.on ? p.level / 4 : 0
        })
        const to = held >= 0 && rules.all === null ? spots[held] : sum ? { x: x / sum, z: z / sum } : spots[1]
        const k = Math.min(1, dt * 9)
        beacon.x += (to.x - beacon.x) * k
        beacon.z += (to.z - beacon.z) * k
        // (low once all play: its warm white would wash out the colours)
        const want = rules.all !== null ? 1.2 : held >= 0 ? 2.2 + 3.4 * rules.players[held].level : sum ? 2 + 5 * loud : .5
        beacon.k += (want - beacon.k) * Math.min(1, dt * 14)
        lamp.position.set(beacon.x, 1.6, beacon.z - .9)
        lamp.intensity = beacon.k
      }
      // A mouse button still down would answer Osei's question by itself: let go first.
      const holding = !ctx.camera && ['left', 'right'].some(side => light?.[side]?.charge > 0)
      if (!back && (!rules.done() || holding && rules.t < MOST)) return false
      // Step back to see them all: Osei is standing there.
      back += dt
      stand()
      if (back < BACK) return false
      // still playing, quietly, under what comes next, and the light holds still for his question
      band?.duck(.4, 2.5)
      spot.soft = true
      spot.call = -1
      spot.touch.fill(0)
      return true
    },
    dispose() {
      band?.stop(2.5)
      spot.reset()
    }
  }
}
