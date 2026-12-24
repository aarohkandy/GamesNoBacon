// Turbine, stop 3: wind her by hand, on the beat. One hand then the other, and only once the blade has come
// round: a throw too soon jams her and she slips. Snuffers come for the lanterns, then from both sides at once;
// whoever reaches one puts it out for good. Sixteen beats and your hands go down and she runs by herself.
import { LINES } from '../places.js'
import { TIERS } from '../light-events.js'
import { startFinale } from '../places-art/finale.js'

export const at = { place: 'turbine', stop: 2, deed: false }

const BEATS = 16, SNUFF_AT = [4, 9, 12, 12], LAMPS = [5, 11, 16]
// SETTLE: how long a blade takes to come round; a throw inside it jams her
const HARD = 76, IDLE = 5, SLIP = 2.5, LISTEN = 9, SETTLE = 1.4
// ahead of the stop: the three lanterns she lights, Marek at the brake, and where the snuffers come from
const LANTERNS = [[-28.7, -17], [-25, -18.4], [-27, -16]], MAREK = { x: -23.3, z: -17.4 }
const FROM = [{ x: -29.4, z: -19.2 }, { x: -30.4, z: -17.6 }]

export function create(ctx) {
  /** @type {any} */
  let turn = null
  ctx.stage?.traverse?.(o => { turn ??= o.userData?.turn })
  turn?.(0)
  const lanterns = LANTERNS.map(([x, z]) => ctx.lamp(x, .34, z, 2))
  const marek = ctx.meet('Marek', MAREK)
  let t = 0, beats = 0, hand = null, rejects = 0, still = 0, slip = 0, wobble = 0, since = 9, jammed = 0
  let came = 0, done = -1, said = 0, photoed = false, out = 0, over = 0
  /** @type {{ id: any, lantern: number, gone?: boolean }[]} */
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
    const n = came++
    foes.push({ id: ctx.spawn('snuffer', FROM[n % 2].x, FROM[n % 2].z, { now: true }), lantern: n % 2 ? 2 : 0 })
  }
  const clang = () => ctx.sound?.crew?.([{ type: 'sound', name: 'ring', x: -27, z: -17 }])

  function beat(side) {
    beats++
    hand = side === 'both' ? null : side
    rejects = 0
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
      ctx.earn(out ? 'Window earned. You wound her.' : 'Window earned. Every lantern lit.')
      if (out < 2) ctx.keep('marek')
      ctx.end(null)
    }
  }
  // Too soon or the same hand: she clangs against the brake and, the second time running, loses a blade.
  function jam(soon) {
    rejects++
    if (soon) jammed = 1.6
    wobble = .3
    turn?.(beats + (soon ? -.35 : .3))
    ctx.sound?.fizzle?.()
    clang()
    if (soon && rejects > 1 && beats > floor()) beats--, show()
  }

  const api = {
    restful: false,
    /** For the headless player. */
    get next() { return hand === 'right' ? 'left' : 'right' },
    get ready() { return since >= SETTLE + .05 },
    get snuffer() { const m = standing(); return m ? { x: m.x, z: m.z } : null },
    get beats() { return beats },
    get out() { return out },
    get ghost() { return done < 0 && (beats < 2 || still > 10) ? 'fist' : null },
    look: { x: -30.2, z: -34, y: 9.2 },
    // While the blade is still coming round a resting hand does not fire at it (at a snuffer it may).
    receiver: aim => since < SETTLE && !coming().some(o => ctx.towards(o.m, aim, 15)),
    // The blade: what every beat is thrown at.
    targets: () => done < 0 && !over ? [api.look] : [],
    filter(e) {
      if (e.type !== 'burst') return false
      // A throw at one of them is his; the crew decides whether it was long enough.
      if (done < 0 && coming().some(o => ctx.towards(o.m, e.aim, TIERS[e.tier].cone + 7))) return false
      ctx.flare(e)
      if (done >= 0) return true
      // The camera sometimes puts a throw to the wrong hand (8 in 57 on recorded hands), so there the second
      // one with the same hand counts.
      if (since < SETTLE) jam(true)
      else if (hand && e.hand === hand && !(ctx.camera && rejects >= 1)) jam(false)
      else beat(e.hand)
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
      jammed = Math.max(0, jammed - dt)
      if (!said && t > .8) said = 1, ctx.say(LINES.t2)
      if (wobble && (wobble -= dt) <= 0) wobble = 0, show()
      // Each goes for his lantern; reaching it, he puts it out and it stays out.
      for (const { f, m } of coming()) {
        const [x, z] = LANTERNS[f.lantern]
        const gap = Math.hypot(m.x - x, m.z - z)
        if (gap > .9) ctx.crew.lure?.(f.id, x, z, .62)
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
      // The spare light stands on the side of the hand that is wanted, and only when the blade is round.
      if (ctx.beacon) {
        const side = api.next === 'left' ? -1 : 1
        ctx.beacon.position.set(-28.4 + side * 2.6, 1.6, -15.5 - side * .9)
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
      if (done >= 0) return 'Hands down. Listen.'
      if (over) return ''
      if (jammed) return 'Wait for the blade.'
      if (standing()) return 'Hold long. Throw at him.'
      if (!hand) return ctx.camera ? 'One hand, then the other.' : 'Click, then Space. Alternate.'
      if (ctx.camera) return api.next === 'left' ? 'Now your left hand.' : 'Now your right hand.'
      return api.next === 'left' ? 'Now press Space.' : 'Now click.'
    }
  }
  api.dispose = () => { if (ctx.beacon) ctx.beacon.intensity = 0 }
  return api
}
