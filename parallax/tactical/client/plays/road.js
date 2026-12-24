// Port Meridian, stop 2: the road to the great lamp, in a gale. One flame, in a shut fist. Keep that fist shut,
// carry the flame to five dark lamps, and stop or throw at them with the other hand. Each lamp lit brings more of
// them, and the last two stand in the worst of the wind: cup them with the other palm. Opening the carrying hand
// or a blow puts the flame out; lamps already lit stay lit, and what you do not light stays dark.
import { Vector3 } from 'three'
import { LINES } from '../places.js'

export const at = { place: 'port-meridian', stop: 1, deed: false }

const HELD = .6, GRACE = 1.5, DWELL = 4.6, LAST = 76
const HANDS = /** @type {const} */ (['left', 'right'])
// [who, x, z, lamps lit, seconds after]: they come for each lamp you light.
const FOES = /** @type {[string, number, number, number, number][]} */ ([['thrower', 23, -12.7, 1, 1], ['prybar', 20.3, -10.4, 2, .5], ['thrower', 26.4, -12.9, 3, .5], ['prybar', 23, -12.7, 4, .5], ['prybar', 20.3, -10.4, 4, 2.5]])
// where the five stand: how far round from where you look, and how far off
const SPOTS = [[-.55, 3.4], [.5, 3.4], [-.2, 5.4], [.75, 5], [.05, 4]]

export function create(ctx) {
  const here = ctx.here
  const lamps = SPOTS.map(([turned, far]) => {
    const spot = ctx.openSpot(here, [far, far - .6, far - 1.2], turned)
    const l = ctx.lamp(spot.x, .34, spot.z, 1.9)
    return { ...l, lit: false, dwell: 0, warm: new Vector3(spot.x, .9, spot.z) }
  })
  // With Osei on your side, his people take the left of the road: two of theirs never come.
  const osei = ctx.save.osei === 'give'
  const foes = FOES.slice(0, osei ? 3 : 5).map(f => ({ f, at: 0, sent: false }))
  const ids = []
  // The street goes down to the one lamp by the far end: the flame is what you see by.
  ctx.setLampDark(here.look)
  ctx.join(false)
  // carry: the hand with the flame. spent: that hand must open before it can take a flame again.
  let t = 0, carry = null, gone = 0, spent = { left: false, right: false }, outs = 0, cupped = 0, done = 0, said = {}
  let flame = 0, idle = 0, threat = null, air = false, windy = false, empty = 0
  const at = new Vector3()

  const speak = (key, line) => { if (!said[key]) { said[key] = true; ctx.say(line) } }
  function out() {
    if (!carry) return
    spent[carry] = true
    carry = null
    outs++
    ctx.sound.fizzle?.()
    ctx.flash.gutter?.(.8)
    speak('p3', LINES.p3)
    // Twice in the dark is enough: the ones still coming put down what they hold and kneel.
    if (outs === 2) for (const id of ids) ctx.crew.ember?.(id)
  }
  function finish(yours) {
    done = .001
    ctx.join(true)
    for (const l of lamps) if (!l.lit) l.glass && (l.glass.emissiveIntensity = 0)
    ctx.setLampMask()
    if (yours) {
      for (const id of ids) ctx.crew.ember?.(id)
      ctx.earn('Window earned. You lit it.')
      ctx.windows(7)
      ctx.sound.wake?.()
      ctx.say(ctx.place.deed.answer)
      ctx.photo(4)
    } else {
      // Not brought home: what you lit stays lit, the rest stays black, no window.
      ctx.say({ who: 'Iri', text: "It's gone out. We'll have to leave it dark." })
    }
  }

  const play = {
    ghost: 'fist',
    look: { x: here.look.x, z: here.look.z, y: .8 },
    lamps,
    get carry() { return carry },
    get done() { return done },
    get outs() { return outs },
    filter(event) {
      if (done) return false
      // Opening the carrying hand spills it: nothing is thrown.
      if (carry && event.type === 'burst' && (event.hand === carry || event.hand === 'both')) return out(), true
      if (carry && event.type === 'give' && event.hand === carry) return out(), true
      return false
    },
    // A blow takes the flame and nothing else: no window, no reeling.
    hurt() {
      if (done) return true
      out()
      ctx.sound.muffle?.(1.1)
      return true
    },
    update(dt, { light }) {
      t += dt
      const count = lamps.filter(l => l.lit).length
      empty = carry ? 0 : empty + dt
      for (const foe of foes) {
        const [type, x, z, after, wait] = foe.f
        if (foe.sent || count < after) continue
        foe.at ||= t + wait
        if (t < foe.at) continue
        foe.sent = true
        if (outs < 2 && !done) ids.push(ctx.spawn(type, x, z))
      }
      if (osei && t >= 12) speak('p2', LINES.p2)
      // The wind works at it all the time, and harder in gusts.
      const gust = Math.max(0, Math.sin(t * .9) ** 8)
      const flick = ctx.still() ? 1 : 1 + .16 * Math.sin(t * 17) + .1 * Math.sin(t * 41) - .35 * gust - (windy ? .4 + .2 * Math.sin(t * 29) : 0)
      for (const h of HANDS) {
        const hand = light[h]
        if (!hand?.charge) spent[h] = false
        if (!carry && !done && !spent[h] && hand?.charge >= HELD) {
          carry = h
          gone = 0
          ctx.sound.ting?.(.3)
          speak('p1', LINES.p1)
        }
      }
      let aim = null
      if (carry) {
        const hand = light[carry]
        if (hand?.charge > 0) {
          gone = 0
          aim = hand.aim
          // In the fist it is one small steady flame, whatever the clock says of its charge.
          hand.charge = .95 + .12 * (flick - 1)
        } else if ((gone += dt) > GRACE && !done) out()
      }
      // A spent fist is a dead one until it opens.
      for (const h of HANDS) if (spent[h] && light[h]?.charge) light[h].charge = .02
      flame += ((carry ? 1 : 0) - flame) * Math.min(1, dt * 6)

      const next = !done && carry && aim && lamps.find(l => !l.lit && ctx.towards(l, aim, ctx.camera ? 13 : 10))
      // The wind takes back what a wick had caught, slowly.
      for (const l of lamps) if (l !== next) l.dwell = Math.max(0, l.dwell - dt * .3)
      cupped = Math.max(0, cupped - dt)
      for (const h of HANDS) if (h !== carry && light[h]?.shield) cupped = .4
      // The last one will not take while the gale is on it.
      windy = !!next && count >= 3 && !cupped
      if (windy) next.dwell = Math.max(0, next.dwell - dt * .3)
      else if (next) {
        next.dwell += dt
        if (next.dwell >= DWELL) {
          next.lit = true
          idle = 0
          next.glass && (next.glass.emissiveIntensity = 2.4)
          ctx.sound.ting?.(lamps.filter(l => l.lit).length / lamps.length)
          ctx.flash.caught?.({ x: next.x, y: .8, z: next.z })
          if (lamps.every(l => l.lit)) finish(true)
        }
      }
      idle += dt
      // The one still dark asks for it, harder the longer it waits.
      const dark = lamps.find(l => !l.lit)
      for (const l of lamps) {
        if (!l.glass) continue
        if (l.lit) l.glass.emissiveIntensity = 2.4
        else if (!done) {
          // ten seconds with no flame in your fist and it flickers by itself: that is where one goes
          const ask = l === dark && (carry && idle > 5 || empty > 10) ? .7 * Math.max(0, Math.sin(t * 5)) : 0
          l.glass.emissiveIntensity = .15 + 1.6 * (l.dwell / DWELL) * (l === next ? 1 + .2 * Math.sin(t * 23) : 1) + ask
        }
        // A lit lamp throws real light, from whichever of the flying lamps' lights is idle.
        if (l.lit) ctx.crew.lamps?.hold(l.warm, 2.6)
      }
      if (ctx.beacon) {
        // The flame's own light: a step ahead of the fist, and leaning to the lamp it is offered to.
        const held = carry && light[carry]?.aim
        if (held) {
          const d = ctx.aimDir(held)
          at.set(ctx.pose.x + d.x * 1.3, ctx.pose.y - .35 + d.y * 1.3, ctx.pose.z + d.z * 1.3)
          if (next) at.lerp(next.warm, next.dwell / DWELL)
          ctx.beacon.position.lerp(at, Math.min(1, dt * 12))
        }
        ctx.beacon.intensity = done ? Math.max(0, 5 - done * 2) : flame * 7 * flick
      }

      const members = ctx.crew.members?.() || []
      threat = members.find(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' &&
        (m.kind === 'thrower' ? idle > 4 : Math.hypot(m.x - ctx.pose.x, m.z - ctx.pose.z) < 6))
      air = !!ctx.crew.lamps?.flying().length
      play.ghost = done ? null : !carry ? 'fist' : air || windy ? 'palm' : null
      if (!done && t >= LAST) finish(false)
      if (done) done += dt
      return done > 3.5
    },
    goal() {
      if (done) return ''
      const mouse = !ctx.camera
      if (!carry) {
        if (outs && (spent.left || spent.right)) return mouse ? 'Let go. Hold Space again.' : 'Open, then close again.'
        return mouse ? 'Hold Space. Keep holding.' : 'Make a fist. Keep it.'
      }
      if (windy) return mouse ? 'Wind. Hold the right button.' : 'Cup it with your palm.'
      if (air) return mouse ? 'Right button stops that lamp.' : 'Other palm stops that lamp.'
      if (threat) return mouse ? carry === 'left' ? 'Click to throw at him.' : 'Space throws at him.' : 'Throw with your other hand.'
      return mouse ? 'Hold it on a lamp.' : 'Hold it to a lamp.'
    },
    dispose() { if (ctx.beacon) ctx.beacon.intensity = 0 }
  }
  return play
}
