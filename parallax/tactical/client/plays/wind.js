// Turbine, stop 3: wind her by hand, on the beat: your light at the blade, once each time it comes round. Snuffers
// come for the lanterns, then from both sides at once; whoever reaches one puts it out for good. Sixteen beats and
// your hands go down and she runs by herself.
import { words } from '../hand-help.js'
import { LINES } from '../places.js'
import { TIERS } from '../light-events.js'
import { startFinale } from '../places-art/finale.js'

export const at = { place: 'turbine', stop: 2, deed: false }

const BEATS = 16, SNUFF_AT = [4, 9, 12, 12], LAMPS = [5, 11, 16]
// SETTLE: how long a blade takes to come round; light sent at it before then does nothing
const HARD = 76, IDLE = 5, SLIP = 2.5, LISTEN = 9, SETTLE = 1.4
// ahead of the stop: the three lanterns she lights, Marek at the brake, and where the snuffers come from
const LANTERNS = [[-28.7, -17], [-25, -18.4], [-27, -16]], MAREK = { x: -23.3, z: -17.4 }
const FROM = [{ x: -29.4, z: -19.2 }, { x: -30.4, z: -17.6 }]
// The first one stands 5 m off against the lit hull, turned to you, this long before he goes for his lantern
// (about as far from it as the others start, so he is never early).
const FIRST = { x: -27.98, z: -15.14 }, FACE = 2
// the blade, and the first one's eyes: the view comes down to them for FACE, and `guard` waits SEE for it
const BLADE = { x: -30.2, z: -34, y: 9.2 }, EYES = { ...FIRST, y: 1.6 }, SEE = .8

export function create(ctx) {
  /** @type {any} */
  let turn = null
  ctx.stage?.traverse?.(o => { turn ??= o.userData?.turn })
  turn?.(0)
  const lanterns = LANTERNS.map(([x, z]) => ctx.lamp(x, .34, z, 2))
  const marek = ctx.meet('Marek', MAREK)
  let t = 0, beats = 0, still = 0, slip = 0, wobble = 0, since = 9
  let came = 0, done = -1, said = 0, photoed = false, out = 0, over = 0
  /** @type {{ id: any, lantern: number, gone?: boolean, goes?: number }[]} */
  const foes = []
  const dead = lanterns.map(() => false)

  const lit = () => LAMPS.filter(n => beats >= n).length
  const floor = () => beats >= 11 ? 11 : beats >= 5 ? 5 : 0
  function show() {
    turn?.(beats)
    lanterns.forEach((l, i) => { if (l.glass) l.glass.emissiveIntensity = dead[i] ? 0 : i < lit() ? 2.2 : .2 })
  }
  const member = f => ctx.crew.members().find(m => m.id === f.id)
  const coming = () => foes.filter(f => !f.gone).map(f => ({ f, m: member(f) })).filter(o => o.m && o.m.state !== 'stopped' && o.m.state !== 'lit')
  const standing = () => coming()[0]?.m || null
  function snuff() {
    const n = came++, from = n ? FROM[n % 2] : FIRST
    foes.push({ id: ctx.spawn('snuffer', from.x, from.z, n ? { now: true } : { now: true, stand: 0 }), lantern: n % 2 ? 2 : 0, goes: n ? 0 : t + FACE })
  }
  const clang = () => ctx.sound?.crew?.([{ type: 'sound', name: 'ring', x: -27, z: -17 }])

  function beat() {
    beats++
    since = 0
    still = slip = 0
    show()
    ctx.sound?.ting?.(beats / BEATS)
    clang()
    if (beats === 5) ctx.sound?.wake?.()
    if (beats === 7) ctx.say(LINES.t3)
    while (came < SNUFF_AT.length && beats >= SNUFF_AT[came]) snuff()
    if (beats >= BEATS) {
      done = 0
      api.restful = true
      // Paid at once: she runs, the deck wakes, a window for every lantern still alight.
      for (const { m } of coming()) ctx.crew.ember?.(m.id)
      ctx.setLampMask()
      startFinale('turbine', ctx.sound)
      ctx.windows(7 - out * 2)
      ctx.sound?.wake?.()
      ctx.earn(out ? 'The turbine turns: a window wakes.' : 'Every lantern is lit: a window wakes.')
      if (out < 2) ctx.keep('marek')
      ctx.end(null)
    }
  }
  // Whoever is asked about now, or null.
  const guarded = () => came === 1 && t < foes[0].goes - FACE + SEE ? null : standing()
  const api = {
    restful: false,
    /** For the headless player. */
    get ready() { return since >= SETTLE + .05 },
    get snuffer() { const m = standing(); return m ? { x: m.x, z: m.z } : null },
    get beats() { return beats },
    get out() { return out },
    get ghost() { return done < 0 && (beats < 2 || still > 10) ? 'open' : null },
    get look() { return came === 1 && t < foes[0].goes && standing() ? EYES : BLADE },
    // While the blade is still coming round a resting hand does not fire at it (at a snuffer it may).
    receiver: aim => since < SETTLE && !coming().some(o => ctx.towards(o.m, aim, 15)),
    // The blade: what every beat is thrown at.
    // (first in the list is what the mark stands over: him, while he is the line)
    targets: () => { const m = guarded(); return done < 0 && !over ? m ? [{ x: m.x, y: 1.2, z: m.z }, BLADE] : [BLADE] : [] },
    filter(e) {
      if (e.type !== 'burst') return false
      // Light sent at one of them is his.
      if (done < 0 && coming().some(o => ctx.towards(o.m, e.aim, TIERS[e.tier].cone + 7))) return false
      ctx.flare(e)
      if (done < 0 && !over && since >= SETTLE && ctx.towards(BLADE, e.aim, 25)) beat()
      return true
    },
    // A blow costs a beat.
    hurt() {
      if (done < 0 && beats > floor()) beats--, show()
      ctx.flash?.gutter?.(.6)
      ctx.sound?.muffle?.(.6)
      return true
    },
    update(dt) {
      t += dt
      since += dt
      if (!said && t > .8) said = 1, ctx.say(ctx.place.deed.line)
      if (wobble && (wobble -= dt) <= 0) wobble = 0, show()
      // Each goes for his lantern; reaching it, he puts it out and it stays out.
      for (const { f, m } of coming()) {
        const [x, z] = LANTERNS[f.lantern]
        const gap = Math.hypot(m.x - x, m.z - z)
        // (a centimetre a second towards you: that is how a lured man is kept standing, facing you)
        if (t < (f.goes ?? 0)) ctx.crew.lure?.(f.id, ctx.pose.x, ctx.pose.z, .01)
        else if (gap > .9) ctx.crew.lure?.(f.id, x, z, .62)
        else if (done < 0) {
          f.gone = true
          if (!dead[f.lantern]) {
            dead[f.lantern] = true
            out++
            show()
            ctx.flash?.gutter?.(.6)
            ctx.sound?.muffle?.(.7)
            clang()
          }
          ctx.crew.ember?.(f.id)
        }
      }
      // The spare light stands by the brake when the blade is round: now.
      if (ctx.beacon) {
        ctx.beacon.position.set(-25.8, 1.6, -16.4)
        ctx.beacon.intensity = done < 0 && since >= SETTLE && beats < BEATS ? 5 + Math.sin(t * 9) : 0
      }
      // Ten seconds of nothing: she rocks against the brake, asking.
      if (still > 10 && !wobble && t % 3 < dt) wobble = .5, turn?.(beats + .3), clang()
      marek?.move?.(MAREK.x, MAREK.z, Math.atan2(ctx.body.x - MAREK.x, ctx.body.z - MAREK.z))
      if (done >= 0) {
        done += dt
        if (done > 1 && said < 2) said = 2, ctx.say(LINES.t4)
        if (done > 3 && !photoed) photoed = true, ctx.photo(3.5)
        return done > LISTEN
      }
      still += dt
      // Left alone she creeps back, to the last lantern she lit and no further.
      if (!standing() && still > IDLE && beats > floor() && (slip += dt) > SLIP) slip = 0, beats--, show(), clang()
      // Never wound: everything goes out and she stands.
      if (t > HARD && !over) {
        over = t
        dead.fill(true)
        show()
        ctx.say({ who: 'Iri', text: "It's gone out. We'll have to leave it dark." })
        ctx.end(null)
      }
      if (over && ctx.beacon) ctx.beacon.intensity = 0
      return !!over && t > over + 3
    },
    goal() {
      if (done >= 0 || over) return ''
      return words(guarded() ? 'guard' : 'turbine', ctx.camera)
    }
  }
  api.dispose = () => { if (ctx.beacon) ctx.beacon.intensity = 0 }
  return api
}
