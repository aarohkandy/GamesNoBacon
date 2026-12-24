// Concourse, stop 3: three people who hid from every lamp walk to the light you keep on them. Your open hand on one
// draws them; swing it while it has them and they shy. A man with a crowbar walks in on one you are not drawing,
// and later two at once: send your light at him, or that one runs and their jars go out.
import { words } from '../hand-help.js'
import { LINES } from '../places.js'
import { TIERS } from '../light-events.js'

export const at = { place: 'concourse', stop: 2 }

// Where each stands, who they are, and where they sit down: fanned out 3.6 m off, so none hides another.
export const LOST = [
  { x: 11.2, z: -10, look: 'child', to: { x: 15, z: -12.2 } },
  { x: 12.2, z: -7.3, look: 'nurse', to: { x: 15.7, z: -11.4 } },
  { x: 15.3, z: -6.7, look: 'oldman', to: { x: 16.7, z: -10.9 } },
]
const WALK = .45, DRAW = 30 * Math.PI / 180, FAST = 40 * Math.PI / 180, SHY = 1.5
// after PATIENT the hand may move as it likes; after ALONE they slip away: the jars go out and nobody was brought
const PATIENT = 48, ALONE = 64, END = 72
// how long one shot of light goes on drawing: a held palm sends them faster than this, so it draws without a break
const DRAWS = 1.1
// When they come and how many; where from (by whom he is after: all clear paths); how long he stands, how fast
// he walks, first time and second.
const WAVES = [[7, 1], [19, 2]], FROM = [[14.6, -10.6], [9.2, -5.2], [15.2, -10.6]], STANDS = .6, PACE = [1, 1.4]
// The first one you meet steps out 5 m from your eye, whoever he is after.
const FIRST = [15, -9.95]
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function create(ctx) {
  const who = LOST.map(p => ({ ...p, id: ctx.spawn('frightened', p.x, p.z, { look: p.look }), home: false, drawn: false, lost: 0 }))
  const hands = { left: { v: 0, aim: null, on: null, until: 0 }, right: { v: 0, aim: null, on: null, until: 0 } }
  let t = 0, idle = 0, shy = 0, brought = 0, alone = false, over = 0, sent = 0, warned = false
  /** @type {{ id: any, p: any, t: number, speed: number, face: number }[]} */
  let men = []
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
  // Neri has been reading the names; these are the ones she could not find.
  ctx.say(LINES.c1)
  const off = (m, aim) => Math.abs(wrap(ctx.pose.yaw - Math.atan2(ctx.pose.x - m.x, ctx.pose.z - m.z) - aim.yaw))
  const member = p => ctx.crew.members().find(m => m.id === p.id)
  // The men still on their feet.
  const coming = () => men.map(man => ctx.crew.members().find(o => o.id === man.id)).filter(m => m && m.state !== 'stopped' && m.state !== 'lit')
  // He got there first: they run, and the jars along their way go out.
  function lose(p) {
    p.lost = t
    ctx.crew.tune(p.id, { untouchable: true })
    for (const jar of jars.slice(who.indexOf(p) * 4, who.indexOf(p) * 4 + 4)) if (jar.glass) jar.glass.emissiveIntensity = 0
    ctx.flash.gutter?.(.6)
    ctx.sound.muffle?.(.7)
    ctx.say({ who: 'Iri', text: "We've left somebody back there in the dark." })
  }

  function arrive(p) {
    p.home = true
    // Nothing thrown afterwards, the lamp's big one included, can frighten who has come.
    ctx.crew.tune(p.id, { untouchable: true })
    if (alone) return
    ctx.crew.ember(p.id)
    brought++
    ctx.sound.ting?.(brought / who.length)
    if (brought === 1) ctx.say(LINES.c5)
    if (p.look === 'oldman') ctx.say(LINES.c2)
  }

  const play = {
    ghost: 'open',
    look: { x: 13, z: -8.6 },
    get waiting() { return who.filter(p => !p.home && !p.lost) },
    get man() { return coming()[0] || null },
    get brought() { return brought },
    targets: () => play.waiting.map(member).filter(Boolean).map(m => ({ x: m.x, y: 1.1, z: m.z })),
    // Light sent at one of them draws; it never reaches the crew, to whom it would be a fright.
    filter(event) {
      if (event.type !== 'burst') return false
      // Aimed at the man, it is his, even with one of them behind him: they are not frightened by it.
      const m = coming().sort((a, b) => off(a, event.aim) - off(b, event.aim))[0]
      if (m && ctx.towards(m, event.aim, TIERS[event.tier].cone + 7) && play.waiting.every(p => { const o = member(p); return !o || off(o, event.aim) > off(m, event.aim) - .1 })) {
        for (const p of play.waiting) ctx.crew.tune(p.id, { untouchable: true })
        warned = true
        return false
      }
      for (const side of event.hand === 'both' ? ['left', 'right'] : [event.hand]) hands[side].until = t + DRAWS
      ctx.flare(event)
      return true
    },
    receiver: () => false,
    update(dt, { light }) {
      t += dt
      shy = Math.max(0, shy - dt)
      // (the throw at the man is over: they can be frightened again)
      if (warned) { warned = false; for (const p of play.waiting) ctx.crew.tune(p.id, { untouchable: false }) }
      const up = play.waiting.map(p => [p, member(p)]).filter(([, m]) => m)
      // Everyone stands their ground unless drawn (and gets up again after a fright).
      for (const [p, m] of up) ctx.crew.lure(p.id, m.x, m.z, 0)
      let drawn = null
      for (const side of ['left', 'right']) {
        const h = light[side], s = hands[side]
        const held = !!h && h.present !== false && (t < s.until || h.charge > 0)
        if (!held) {
          s.aim = null
          s.v = 0
          s.on = null
          continue
        }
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
      // A man comes for one you are not drawing; the second time, a second for another of them.
      if (sent < WAVES.length && t >= WAVES[sent][0] && !coming().length && !alone && !over) {
        const [, many] = WAVES[sent]
        const after = [...play.waiting].sort((a, b) => +(a === hands.left.on || a === hands.right.on) - +(b === hands.left.on || b === hands.right.on)).slice(0, many)
        men = after.map(p => {
          const [x, z] = sent ? FROM[who.indexOf(p)] : FIRST
          return { id: ctx.spawn('prybar', x, z, sent ? { now: true } : { now: true, stand: 0 }), p, t: 0, speed: PACE[sent] / (ctx.camera ? 1.25 : 1), face: sent ? 0 : 2 }
        })
        if (!sent++ && men.length) ctx.say({ who: 'Iri', text: "Crowbars. Don't hurt them. Just make them look away." })
      }
      for (const man of men) {
        const m = ctx.crew.members().find(o => o.id === man.id)
        if (!m || m.state === 'stopped' || m.state === 'lit') continue
        // whoever he was after has sat down with you: he turns to one who has not
        if (man.p.home || man.p.lost) man.p = play.waiting[0] || man.p
        const o = member(man.p)
        man.t += dt
        if (!o || man.p.home || man.p.lost || alone) ctx.crew.ember?.(man.id)
        // (barely moving at first: a man who is not led anywhere would come for you instead)
        // the first one you meet stands a moment turned to you, where you see his face
        else if (man.t < man.face) ctx.crew.lure(man.id, ctx.pose.x, ctx.pose.z, .01)
        else if (Math.hypot(o.x - m.x, o.z - m.z) > 1) ctx.crew.lure(man.id, o.x, o.z, man.t < man.face + STANDS ? .05 : man.speed)
        else {
          lose(man.p)
          ctx.crew.ember?.(man.id)
        }
      }
      // Whoever ran goes off into the dark.
      for (const p of who) {
        const o = p.lost && member(p)
        if (!o) continue
        ctx.crew.lure(p.id, o.x * 2 - ctx.pose.x, o.z * 2 - ctx.pose.z, 1.6)
        if (t - p.lost > 2) o.body.group.visible = false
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
      else if (coming().length) play.ghost = 'open'
      else if (play.ghost === 'open') play.ghost = undefined
      if (!over && who.every(p => p.home || p.lost)) {
        over = t
        if (brought === who.length) {
          ctx.say(LINES.c6)
          ctx.earn('You brought them in: a window wakes.')
          ctx.windows(3)
          ctx.photo(3.5)
        }
      }
      if (over ? t < over + 3.5 : t < END) return false
      for (const p of who) ctx.crew.tune(p.id, { untouchable: true })
      // Gone is gone: nobody waits on them after this.
      for (const p of who) if (p.lost) ctx.crew.ember?.(p.id)
      if (ctx.beacon) ctx.beacon.intensity = 0
      return true
    },
    goal() {
      if (over || alone) return ''
      if (coming().length) return words('protect', ctx.camera)
      return words(shy ? 'slowly' : hands.right.on || hands.left.on ? 'keep' : 'bring', ctx.camera)
    },
  }
  return play
}
