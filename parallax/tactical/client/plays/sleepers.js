// Flight Deck, stops 1 and 2: people asleep under the stars, and three embers for the four of them. A slow
// opening over one leaves it by their head as a small lamp. A throw only stirs them.
import { LINES } from '../places.js'

// x, z = the sleeper's chest; lamp = where theirs is set down (the near side of them). stand = where you go.
export const at = [
  { place: 'flight-deck', stop: 0, deed: false, stand: { x: 4.5, z: -1.7 }, look: { x: 4.6, z: -5.7, y: .45 },
    sleepers: [{ x: 5.2, z: -5.45, lamp: { x: 5.55, z: -4.95 } }, { x: 3.6, z: -6.1, lamp: { x: 3.1, z: -5.6 } }] },
  { place: 'flight-deck', stop: 1, stand: { x: -1.1, z: -7 }, look: { x: -.6, z: -11.2, y: .4 },
    sleepers: [{ x: -2.95, z: -12.05, lamp: { x: -2.35, z: -11.85 } }, { x: 2.45, z: -10.4, lamp: { x: 1.9, z: -10.2 } }] },
]
const EMBERS = 3, NEAR = 15 * Math.PI / 180, END = 45
const purses = new WeakMap()
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function create(ctx, spot) {
  // Three for both stops together.
  if (spot.stop === 0 || !purses.has(ctx.save)) purses.set(ctx.save, { left: EMBERS })
  const purse = purses.get(ctx.save)
  const asleep = spot.sleepers.map(s => ({ ...s, lantern: null, gutter: 0 }))
  let t = 0, over = 0, stir = 0, glow = 0
  if (spot.stop === 0) ctx.say(LINES.f1)
  const off = (s, aim) => Math.abs(wrap(ctx.pose.yaw - Math.atan2(ctx.pose.x - s.x, ctx.pose.z - s.z) - aim.yaw))
  const under = (aim, list = asleep.filter(s => !s.lantern)) =>
    list.map(s => [off(s, aim), s]).filter(([gap]) => gap < NEAR).sort((a, b) => a[0] - b[0])[0]?.[1]

  function give(s) {
    purse.left--
    s.lantern = ctx.lamp(s.lamp.x, .24, s.lamp.z, .72, 2.4)
    glow = 3
    ctx.flash.caught?.({ x: s.x, y: .5, z: s.z })
    ctx.sound.ting?.((EMBERS - purse.left) / EMBERS)
    if (purse.left === 1) ctx.say(LINES.f2)
    if (!purse.left) ctx.say(LINES.f3)
    if (!purse.left) ctx.earn('Window earned. You warmed three.')
  }

  const play = {
    ghost: purse.left ? 'give' : undefined,
    look: spot.look,
    restful: false,
    get cold() { return purse.left ? asleep.filter(s => !s.lantern) : [] },
    receiver: aim => !!(purse.left && under(aim)),
    filter(event) {
      if (event.type === 'give') return true
      if (event.type !== 'burst') return false
      // Seen and heard, and nobody is hurt by it: they turn over, and a lamp you left gutters.
      ctx.flare(event)
      stir = 2.5
      const s = under(event.aim, asleep)
      if (s?.lantern) s.gutter = 2.5
      return true
    },
    update(dt, { events, light }) {
      t += dt
      stir = Math.max(0, stir - dt)
      glow = Math.max(0, glow - dt)
      // A few steps closer, to kneel among them.
      const b = ctx.body, far = Math.hypot(spot.stand.x - b.x, spot.stand.z - b.z)
      if (far > .05 && t > .4) {
        const step = Math.min(far, dt * 1.1)
        b.x += (spot.stand.x - b.x) / far * step
        b.z += (spot.stand.z - b.z) / far * step
      }
      let gift = null
      for (const e of events) if (e.type === 'give' && e.open >= .9 && purse.left) gift = under(e.aim) || gift
      if (gift) {
        give(gift)
        play.ghost = undefined
      }
      for (const s of asleep) {
        if (!s.lantern) continue
        s.gutter = Math.max(0, s.gutter - dt)
        s.lantern.glass.emissiveIntensity = s.gutter ? .25 + Math.random() * .5 : 2.4
      }
      // The one spare lamp: over whoever your fist is above (brighter the longer you hold), else on the last one
      // warmed; left alone a while, it breathes over one who is still cold.
      let lit = null, want = 0
      for (const h of [light.left, light.right]) {
        const s = h && (h.charge > 0 || h.open < 1 && h.open > 0) && purse.left ? under(h.aim) : null
        if (s) { lit = s; want = .8 + Math.min(1.6, (h.charge || 0) * 1.4) }
      }
      if (!lit && glow) { lit = asleep.filter(s => s.lantern).at(-1); want = 2.6 }
      if (!lit && t > 9 && purse.left) { lit = asleep.find(s => !s.lantern); want = lit ? .7 + .5 * Math.sin(t * 3) : 0 }
      if (ctx.beacon) {
        if (lit) ctx.beacon.position.set(lit.x + (ctx.pose.x - lit.x) * .12, 1.1, lit.z + (ctx.pose.z - lit.z) * .12)
        ctx.beacon.intensity += (want - ctx.beacon.intensity) * Math.min(1, dt * 7)
      }
      if (!over && (!purse.left || asleep.every(s => s.lantern))) over = t
      if (!over && t >= END && !asleep.some(s => s.lantern)) ctx.say({ who: '', text: 'They sleep on in the cold.' })
      if (over ? t < over + 4 : t < END) return false
      if (ctx.beacon) ctx.beacon.intensity = 0
      return true
    },
    goal() {
      if (over) return ''
      if (stir) return "Softly. They're asleep."
      return ctx.camera ? 'Open slowly over one.' : 'Hold E: open slowly.'
    },
  }
  return play
}
