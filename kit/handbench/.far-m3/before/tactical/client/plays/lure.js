// Concourse, stop 3: three people who hid from every lamp walk to the one you hold still. A closed fist draws
// whoever it is nearest; move it fast and they shy; throw and they bolt. Stop 2 is a rest, where Neri reads.
import { LINES } from '../places.js'

export const at = [
  { place: 'concourse', stop: 1, use: 'rest', seconds: 16, lines: [LINES.c1, LINES.c2, LINES.c3] },
  { place: 'concourse', stop: 2 },
]

// Where each stands, who they are, and where they sit down: fanned out 3.6 m off, so none hides another.
export const LOST = [
  { x: 11.2, z: -10, look: 'child', to: { x: 15, z: -12.2 } },
  { x: 12.2, z: -7.3, look: 'nurse', to: { x: 15.7, z: -11.4 } },
  { x: 15.3, z: -6.7, look: 'oldman', to: { x: 16.7, z: -10.9 } },
]
const WALK = .45, DRAW = 30 * Math.PI / 180, FAST = 40 * Math.PI / 180, SHY = 1.5
// after PATIENT the hand may move as it likes; after ALONE they slip away: the jars go out and nobody was brought
const PATIENT = 48, ALONE = 64, END = 72
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function create(ctx) {
  const who = LOST.map(p => ({ ...p, id: ctx.spawn('frightened', p.x, p.z, { look: p.look }), home: false, drawn: false }))
  const hands = { left: { v: 0, aim: null, on: null, drew: false }, right: { v: 0, aim: null, on: null, drew: false } }
  let t = 0, idle = 0, shy = 0, brought = 0, scared = 0, alone = false, over = 0
  // Candle jars set down beside the three ways in: they walk to you between them.
  const jars = []
  who.forEach((p, i) => {
    const dx = p.to.x - p.x, dz = p.to.z - p.z, far = Math.hypot(dx, dz)
    for (let k = 0; k < 4; k++) {
      const u = .12 + k * .27 + i * .05, side = ((k + i) % 2 ? 1 : -1) * (.5 + (k * 7 + i * 3) % 4 * .09)
      const jar = ctx.lamp(p.x + dx * u - dz / far * side, .15, p.z + dz * u + dx / far * side, .45)
      if (jar.glass) jar.glass.emissiveIntensity = 1.6
      jars.push(jar)
      // the glass, its foot and the flame: nothing of the lantern's ironwork
      for (const part of jar.lamp?.children.filter((_, n) => n !== 0 && n !== 1 && n !== 3) || []) part.visible = false
    }
  })
  ctx.join(false)
  ctx.say(LINES.c4)
  const off = (m, aim) => Math.abs(wrap(ctx.pose.yaw - Math.atan2(ctx.pose.x - m.x, ctx.pose.z - m.z) - aim.yaw))
  const member = p => ctx.crew.members().find(m => m.id === p.id)

  function arrive(p) {
    p.home = true
    // Nothing thrown afterwards, the lamp's big one included, can frighten who has come.
    ctx.crew.tune(p.id, { untouchable: true })
    if (alone) return
    ctx.crew.ember(p.id)
    brought++
    ctx.sound.ting?.(brought / who.length)
    if (brought === 1) ctx.say(LINES.c5)
  }

  const play = {
    ghost: 'fist',
    look: { x: 13, z: -8.6 },
    get waiting() { return who.filter(p => !p.home) },
    // A throw while a lamp is held, or the letting go of one, is not a throw at them.
    filter(event) {
      if (event.type === 'give') return true
      if (event.type !== 'burst') return false
      const hand = hands[event.hand]
      const other = hands[event.hand === 'left' ? 'right' : 'left']
      return !!(hand?.drew && event.charge >= .8) || !!other.on
    },
    receiver: () => false,
    update(dt, { light, crewEvents }) {
      t += dt
      shy = Math.max(0, shy - dt)
      for (const e of crewEvents) if (e.type === 'scared' && who.some(p => p.id === e.id)) scared = 2.5
      scared = Math.max(0, scared - dt)
      const up = who.filter(p => !p.home).map(p => [p, member(p)]).filter(([, m]) => m)
      // Everyone stands their ground unless drawn (and gets up again after a fright).
      for (const [p, m] of up) ctx.crew.lure(p.id, m.x, m.z, 0)
      let drawn = null
      for (const side of ['left', 'right']) {
        const h = light[side], s = hands[side]
        const held = !!h && h.charge > 0 && h.present !== false
        if (!held) {
          s.aim = null
          s.v = 0
          s.on = null
          // kept until the burst of letting go has been seen by filter()
          if (s.idle) s.drew = false
          s.idle = true
          continue
        }
        s.idle = false
        // How fast the hand is really going, not how much it trembles: the speed of a smoothed aim.
        const was0 = s.aim || h.aim, k = Math.min(1, dt * 5)
        const next = { yaw: was0.yaw + wrap(h.aim.yaw - was0.yaw) * k, pitch: was0.pitch + (h.aim.pitch - was0.pitch) * k }
        s.v = dt > 0 ? Math.hypot(wrap(next.yaw - was0.yaw), next.pitch - was0.pitch) / dt : 0
        s.aim = next
        let best = DRAW
        const was = s.on
        s.on = null
        for (const [p, m] of up) {
          const gap = off(m, h.aim)
          if (m.state !== 'hidden' && m.state !== 'lit' && gap < best) { best = gap; s.on = p }
        }
        if (!s.on) continue
        s.drew = true
        // Snatched about while it has someone: they flinch and stop.
        if (s.v > FAST && was === s.on && t < PATIENT && !shy) {
          shy = SHY
          const m = member(s.on)
          if (m) m.jolt = .35
          ctx.sound.fizzle?.()
        }
        drawn = s.on
        if (!shy) ctx.crew.lure(s.on.id, s.on.to.x, s.on.to.z, WALK)
      }
      if (t > ALONE && !alone) {
        alone = true
        ctx.say({ who: 'Iri', text: "We've left somebody back there in the dark." })
        for (const jar of jars) if (jar.glass) jar.glass.emissiveIntensity = 0
        over = t
        for (const [p] of up) ctx.crew.tune(p.id, { untouchable: true })
      }
      for (const [p, m] of up) {
        if (!alone && Math.hypot(m.x - p.to.x, m.z - p.to.z) < .4) arrive(p)
      }
      idle = drawn ? 0 : idle + dt
      if (drawn) play.ghost = undefined
      // Your light on them: the one spare lamp stands just short of whoever is coming; left waiting, it breathes
      // over the nearest of those still out.
      const lit = drawn || (idle > 8 ? up.find(([, m]) => m.state !== 'hidden')?.[0] : null)
      const m = lit && member(lit)
      if (ctx.beacon) {
        if (m) {
          const far = Math.hypot(ctx.pose.x - m.x, ctx.pose.z - m.z) || 1
          ctx.beacon.position.set(m.x + (ctx.pose.x - m.x) / far * .9, 1.7, m.z + (ctx.pose.z - m.z) / far * .9)
        }
        const want = !m ? 0 : drawn ? shy ? .6 : 3.2 : 1 + Math.sin(t * 4)
        ctx.beacon.intensity += (want - ctx.beacon.intensity) * Math.min(1, dt * 8)
      }
      if (alone) play.ghost = undefined
      if (!over && who.every(p => p.home)) {
        over = t
        if (brought === who.length) {
          ctx.say(LINES.c6)
          ctx.earn('Window earned. You brought them in.')
          ctx.windows(3)
          ctx.photo(3.5)
        }
      }
      if (over ? t < over + 3.5 : t < END) return false
      for (const p of who) ctx.crew.tune(p.id, { untouchable: true })
      if (ctx.beacon) ctx.beacon.intensity = 0
      return true
    },
    goal() {
      if (over || alone) return ''
      if (scared) return "Don't throw. Hold still."
      if (shy) return 'Slower. Hold it still.'
      return ctx.camera ? 'Hold still. Let them come.' : 'Hold the button on them.'
    },
  }
  return play
}
