// Port Meridian, stop 2: the road to the great lamp, in a gale. Five dark lamps: keep your light on one until it
// takes, then the next. Each lamp lit brings more of them: block what they throw and send your light at who comes.
// A blow takes back what the dark wicks had caught; lamps already lit stay lit, and what you do not light stays dark.
import { words } from '../hand-help.js'
import { Vector3 } from 'three'
import { LINES } from '../places.js'

export const at = { place: 'port-meridian', stop: 1, deed: false }

// shots of light a wick needs, and the least time between two that count; the wind takes them back
const NEED = 5, GAP = .35, WIND = .25, LAST = 76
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
  // The street goes down to the one lamp by the far end: what your light is on is what you see.
  ctx.setLampDark(here.look)
  // next: the lamp your light is on, while it is.
  let t = 0, outs = 0, done = 0, said = {}, next = null, counted = -9
  let idle = 0, threat = null, air = false

  const speak = (key, line) => { if (!said[key]) { said[key] = true; ctx.say(line) } }
  function out() {
    outs++
    for (const l of lamps) if (!l.lit) l.dwell = 0
    next = null
    ctx.sound.fizzle?.()
    ctx.flash.gutter?.(.8)
    // Twice in the dark is enough: the ones still coming put down what they hold and kneel.
    if (outs === 2) for (const id of ids) ctx.crew.ember?.(id)
  }
  function finish(yours) {
    done = .001
    for (const l of lamps) if (!l.lit) l.glass && (l.glass.emissiveIntensity = 0)
    ctx.setLampMask()
    if (yours) {
      for (const id of ids) ctx.crew.ember?.(id)
      ctx.earn('Your lamp woke a window in town.')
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
    ghost: 'open',
    look: { x: here.look.x, z: here.look.z, y: .8 },
    lamps,
    get done() { return done },
    get outs() { return outs },
    // The dark lamps are what your light is for.
    targets: () => done ? [] : lamps.filter(l => !l.lit).map(l => l.warm),
    receiver: () => false,
    filter(event) {
      if (done || event.type !== 'burst') return false
      const within = ctx.camera ? 13 : 10
      const lamp = lamps.find(l => !l.lit && ctx.towards(l, event.aim, within))
      if (!lamp) return false
      // Somebody standing in the way is who your light is for first.
      if ((ctx.crew.members?.() || []).some(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' &&
        ctx.towards(m, event.aim, 7) && Math.hypot(m.x - ctx.pose.x, m.z - ctx.pose.z) < Math.hypot(lamp.x - ctx.pose.x, lamp.z - ctx.pose.z))) return false
      ctx.flare(event)
      if (t - counted >= GAP) {
        counted = t
        next = lamp
        speak('p1', LINES.p1)
        if (++lamp.dwell >= NEED) {
          lamp.lit = true
          next = null
          idle = 0
          lamp.glass && (lamp.glass.emissiveIntensity = 2.4)
          ctx.sound.ting?.(lamps.filter(l => l.lit).length / lamps.length)
          ctx.flash.caught?.({ x: lamp.x, y: .8, z: lamp.z })
          if (lamps.every(l => l.lit)) finish(true)
        } else ctx.sound.ting?.(lamp.dwell / NEED * .4)
      }
      return true
    },
    // A blow takes back what was catching and nothing else: no window, no reeling.
    hurt() {
      if (done) return true
      out()
      ctx.sound.muffle?.(1.1)
      return true
    },
    update(dt) {
      t += dt
      const count = lamps.filter(l => l.lit).length
      for (const foe of foes) {
        const [type, x, z, after, wait] = foe.f
        if (foe.sent || count < after) continue
        foe.at ||= t + wait
        if (t < foe.at) continue
        foe.sent = true
        if (outs < 2 && !done) ids.push(ctx.spawn(type, x, z))
      }
      if (osei && t >= 12) speak('p2', LINES.p2)
      // The wind takes back what a wick had caught, slowly.
      const flick = ctx.still() ? 1 : 1 + .16 * Math.sin(t * 17) + .1 * Math.sin(t * 41) - .35 * Math.max(0, Math.sin(t * .9) ** 8)
      for (const l of lamps) if (!l.lit) l.dwell = Math.max(0, l.dwell - dt * WIND)
      if (next && t - counted > 1) next = null
      idle += dt
      // The one still dark asks for it, harder the longer it waits.
      const dark = lamps.find(l => !l.lit)
      for (const l of lamps) {
        if (!l.glass) continue
        if (l.lit) l.glass.emissiveIntensity = 2.4
        else if (!done) {
          // left dark a while, it flickers by itself: that is where one goes
          const ask = l === dark && idle > 8 ? .7 * Math.max(0, Math.sin(t * 5)) : 0
          l.glass.emissiveIntensity = .15 + 1.6 * (l.dwell / NEED) * (l === next ? 1 + .2 * Math.sin(t * 23) : 1) + ask
        }
        // A lit lamp throws real light, from whichever of the flying lamps' lights is idle.
        if (l.lit) ctx.crew.lamps?.hold(l.warm, 2.6)
      }
      if (ctx.beacon) {
        // A light on the wick that is taking; else on the next one waiting.
        const at = next || dark
        if (at) ctx.beacon.position.lerp(at.warm, Math.min(1, dt * 12))
        ctx.beacon.intensity = done ? Math.max(0, 5 - done * 2) : (next ? 7 : 3) * flick
      }

      const members = ctx.crew.members?.() || []
      threat = members.find(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' &&
        (m.kind === 'thrower' ? idle > 4 : Math.hypot(m.x - ctx.pose.x, m.z - ctx.pose.z) < 6))
      air = !!ctx.crew.lamps?.flying().length
      play.ghost = done ? null : air ? 'palm' : 'open'
      if (!done && t >= LAST) finish(false)
      if (done) done += dt
      return done > 3.5
    },
    goal() {
      if (done) return ''
      return words(air ? 'shield' : threat ? 'atThem' : 'atIt', ctx.camera)
    },
    dispose() { if (ctx.beacon) ctx.beacon.intensity = 0 }
  }
  return play
}
