// Flight Deck, stops 1 and 2: who is asleep. Hammocks on both sides, each with a lamp that is not lit, and three
// embers for the six of them. A closed hand carried past wakes nobody; opened slowly beside a sleeper it lights
// their lamp; a throw, or a bright fist held high, makes them stir and a lamp you lit goes out.
import { words } from '../hand-help.js'
import { LINES } from '../places.js'
import { BEDS, deck } from '../places-art/flight-deck.js'
import { createBody, loadBodies, coals } from '../crew-body.js'

// The hammocks are drawn by the place; this is where its people come from.
let cast = false
loadBodies().then(() => { cast = true })
deck.coals = coals
deck.make = (who, child) => {
  if (!cast) return null
  const body = createBody('stripped', child ? { who, scale: .77, head: 1.28, short: .85 } : { who })
  return body.fallback ? null : body
}

export const at = [
  { place: 'flight-deck', stop: 0, deed: false, beds: [0, 1, 2], stand: { x: 5.4, z: -1.4 }, look: { x: 5.5, z: -5, y: .8 } },
  { place: 'flight-deck', stop: 1, beds: [3, 4, 5], stand: { x: -1.4, z: -6.3 }, look: { x: -1.05, z: -10, y: .65 } },
]
const EMBERS = 3, NEAR = 17 * Math.PI / 180, END = 45, IDLE = 10
const purses = new WeakMap()
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function create(ctx, spot) {
  // Three for both stops together.
  if (spot.stop === 0 || !purses.has(ctx.save)) {
    purses.set(ctx.save, { left: EMBERS })
    deck.reset()
  }
  const purse = purses.get(ctx.save)
  deck.stop = spot.stop
  deck.face = deck.held = null
  // x, z = their chest, towards the head: what a hand aims at.
  const asleep = spot.beds.map(n => ({ n, x: BEDS[n].at[0] + BEDS[n].head[0] * .45, y: BEDS[n].at[1] + .2, z: BEDS[n].at[2] + BEDS[n].head[1] * .45 }))
  let t = 0, over = 0, stir = 0, glow = 0, progress = 0, loud = 0
  if (spot.stop === 0) ctx.say(LINES.f1)
  const off = (s, aim) => Math.abs(wrap(ctx.pose.yaw - Math.atan2(ctx.pose.x - s.x, ctx.pose.z - s.z) - aim.yaw))
  const under = (aim, list = asleep.filter(s => !deck.lit[s.n])) =>
    list.map(s => [off(s, aim), s]).filter(([gap]) => gap < NEAR).sort((a, b) => a[0] - b[0])[0]?.[1]

  function give(s) {
    purse.left--
    deck.lit[s.n] = true
    deck.last = s.n
    glow = 2.5
    progress = t
    ctx.flash.caught?.({ x: s.x, y: s.y, z: s.z })
    ctx.sound.ting?.((EMBERS - purse.left) / EMBERS)
    if (purse.left === 1) ctx.say(LINES.f2)
    if (!purse.left) {
      ctx.say(LINES.f3)
      ctx.earn('Window earned. You warmed three.')
    }
  }
  // Too much light: everyone near it turns over, and the lamp you lit nearest to it goes out.
  function wake(aim) {
    stir = 2.5
    for (const s of asleep) deck.stir[s.n] = 3
    const lit = asleep.filter(s => deck.lit[s.n]).sort((a, b) => off(a, aim) - off(b, aim))[0]
    if (lit) deck.lit[lit.n] = false
  }

  const play = {
    ghost: purse.left ? 'give' : undefined,
    look: spot.look,
    restful: false,
    get cold() { return purse.left ? asleep.filter(s => !deck.lit[s.n]) : [] },
    receiver: aim => !!(purse.left && under(aim)),
    filter(event) {
      if (event.type === 'give') return true
      if (event.type !== 'burst') return false
      // Seen and heard, and nobody is hurt by it.
      ctx.flare(event)
      wake(event.aim)
      return true
    },
    update(dt, { events, light }) {
      t += dt
      stir = Math.max(0, stir - dt)
      glow = Math.max(0, glow - dt)
      loud = Math.max(0, loud - dt)
      // A few steps closer, to stand among them.
      const b = ctx.body, far = Math.hypot(spot.stand.x - b.x, spot.stand.z - b.z)
      if (far > .05 && t > .2) {
        const step = Math.min(far, dt * 1.3)
        b.x += (spot.stand.x - b.x) / far * step
        b.z += (spot.stand.z - b.z) / far * step
      }
      let gift = null
      for (const e of events) if (e.type === 'give' && e.open >= .9 && purse.left) gift = under(e.aim) || gift
      if (gift) {
        give(gift)
        play.ghost = undefined
      }
      // A closed hand is a small light that moves with it: it throws the ropes on the walls.
      deck.fist = null
      let over_ = null
      for (const h of [light.left, light.right]) {
        if (!h || !(h.charge > 0 || h.open < .9 && h.open > 0)) continue
        const d = ctx.aimDir(h.aim)
        // carried low past the beds, so the ropes are thrown up the canvas
        deck.fist = { x: ctx.pose.x + d.x * .5, y: ctx.pose.y - .75 + d.y * .5, z: ctx.pose.z + d.z * .5, dx: d.x, dy: d.y, dz: d.z, k: Math.min(1, .45 + (h.charge || 0) * .5) }
        over_ = purse.left ? under(h.aim) || over_ : null
        // Held up high and bright, it wakes them as a throw does.
        if ((h.charge || 0) > .9 && d.y > .08 && !loud) {
          loud = 3
          wake(h.aim)
          ctx.sound.ting?.(0)
        }
      }
      // Nothing for a while: the nearest dark lamp catches the eye. Nothing finishes by itself.
      const cold = asleep.filter(s => !deck.lit[s.n])
      deck.glint = purse.left && t - progress > IDLE && cold.length
        ? cold.reduce((a, s) => Math.hypot(s.x - b.x, s.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? s : a).n : -1
      // The one spare lamp: on whoever your closed hand is beside, else on the last one warmed.
      let lit = over_, want = over_ ? .55 : 0
      if (!lit && glow) { lit = asleep.find(s => s.n === deck.last); want = lit ? 1.1 : 0 }
      if (ctx.beacon) {
        if (lit) ctx.beacon.position.set(lit.x + (ctx.pose.x - lit.x) * .2, 1.25, lit.z + (ctx.pose.z - lit.z) * .2)
        ctx.beacon.intensity += (want - ctx.beacon.intensity) * Math.min(1, dt * 7)
      }
      if (!over && (!purse.left || !cold.length)) over = t
      // With nothing left to give you only look, and walk on.
      const last = purse.left ? END : 6
      if (!over && t >= last && purse.left === EMBERS) ctx.say({ who: '', text: 'They sleep on in the dark.' })
      if (over ? t < over + 4 : t < last) return false
      deck.fist = null
      deck.glint = -1
      deck.stop = spot.stop + 1
      if (ctx.beacon) ctx.beacon.intensity = 0
      return true
    },
    goal() {
      if (over || !purse.left) return ''
      if (stir) return "Softly. They're asleep."
      return words('give', ctx.camera)
    },
    dispose() { deck.fist = null; deck.glint = -1 },
  }
  return play
}
