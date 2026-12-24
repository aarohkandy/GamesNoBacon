// Turbine, stop 3: wind her by hand. Ten beats, one hand then the other, each kicks the rotor round a blade;
// a snuffer comes twice and has to be sat down first; then your hands go down and she runs by herself.
import { LINES } from '../places.js'
import { TIERS } from '../light-events.js'

export const at = { place: 'turbine', stop: 2, deed: false }

const BEATS = 10, SNUFF_AT = [3, 7], LAMPS = [5, 10]
const HARD = 75, IDLE = 5, SLIP = 2.5, LISTEN = 9, PATIENT = 14
// ahead of the stop: the two lanterns she lights, Marek at the brake, and where the snuffers come from
const LANTERNS = [[-28.7, -17], [-25, -18.4]], MAREK = { x: -23.3, z: -17.4 }, FROM = { x: -29.4, z: -19.2 }

export function create(ctx) {
  /** @type {any} */
  let turn = null
  ctx.stage?.traverse?.(o => { turn ??= o.userData?.turn })
  turn?.(0)
  const lanterns = LANTERNS.map(([x, z]) => ctx.lamp(x, .34, z, 2))
  const marek = ctx.meet('Marek', MAREK)
  let t = 0, beats = 0, hand = null, rejects = 0, still = 0, slip = 0, wobble = 0
  let foe = null, foeT = 0, came = 0, done = -1, said = 0, photoed = false

  const lit = () => LAMPS.filter(n => beats >= n).length
  const floor = () => beats >= 5 ? 5 : 0
  function show() {
    turn?.(beats)
    lanterns.forEach((l, i) => { if (l.glass) l.glass.emissiveIntensity = i < lit() ? 2.2 : .2 })
  }
  const member = () => foe && ctx.crew.members().find(m => m.id === foe)
  const standing = () => {
    const m = member()
    return m && m.state !== 'stopped' && foeT < PATIENT ? m : null
  }
  const clang = () => ctx.sound?.crew?.([{ type: 'sound', name: 'ring', x: -27, z: -17 }])

  function beat(side) {
    beats++
    hand = side === 'both' ? null : side
    rejects = 0
    still = slip = 0
    show()
    ctx.sound?.ting?.(beats / BEATS)
    clang()
    if (beats === 5) ctx.sound?.wake?.()
    if (beats === 4) ctx.say(LINES.t3)
    if (SNUFF_AT.includes(beats) && came < SNUFF_AT.indexOf(beats) + 1) {
      came++
      foeT = 0
      foe = ctx.spawn('snuffer', FROM.x, FROM.z, { now: true })
    }
    if (beats >= BEATS) {
      done = 0
      api.restful = true
      // Paid at once: she runs, the deck wakes.
      ctx.setLampMask()
      ctx.windows(7)
      ctx.sound?.wake?.()
      ctx.earn('Window earned. You wound her.')
      ctx.keep('marek')
      ctx.end(null)
    }
  }

  const api = {
    restful: false,
    /** For the headless player. */
    get next() { return hand === 'right' ? 'left' : 'right' },
    get snuffer() { const m = standing(); return m ? { x: m.x, z: m.z } : null },
    get beats() { return beats },
    get ghost() { return done < 0 && (beats < 2 || standing() && foeT > 4) ? 'fist' : null },
    look: { x: -30.2, z: -34, y: 9.2 },
    receiver: () => false,
    filter(e) {
      if (e.type !== 'burst') return false
      const m = standing()
      // A throw at him is his; the crew decides whether it was long enough.
      if (m && done < 0 && ctx.towards(m, e.aim, TIERS[e.tier].cone + 7)) return false
      ctx.flare(e)
      if (done >= 0) return true
      // Three with the same hand and either will do: nobody is stuck for having one. The camera sometimes
      // puts a throw to the wrong hand (8 in 57 on recorded hands), so there the second one already counts.
      if (!m && (!hand || e.hand !== hand || rejects >= (ctx.camera ? 1 : 3))) beat(e.hand)
      else {
        // heard, not counted: she rocks against the brake and falls back
        if (!m) rejects++
        wobble = .25
        turn?.(beats + .3)
        clang()
      }
      return true
    },
    // His blow costs a beat, never a lit lantern.
    hurt() {
      if (done < 0 && beats > floor()) beats--, show()
      ctx.flash?.gutter?.(.6)
      ctx.sound?.muffle?.(.6)
      return true
    },
    update(dt) {
      t += dt
      if (!said && t > .8) said = 1, ctx.say(LINES.t2)
      if (wobble && (wobble -= dt) <= 0) wobble = 0, show()
      marek?.move?.(MAREK.x, MAREK.z, Math.atan2(ctx.body.x - MAREK.x, ctx.body.z - MAREK.z))
      if (done >= 0) {
        done += dt
        if (done > 1 && said < 2) said = 2, ctx.say(LINES.t4)
        if (done > 3 && !photoed) photoed = true, ctx.photo(3.5)
        return done > LISTEN
      }
      if (standing()) foeT += dt
      else {
        still += dt
        // Left alone she creeps back, to the last lantern she lit and no further.
        if (still > IDLE && beats > floor() && (slip += dt) > SLIP) slip = 0, beats--, show(), clang()
      }
      return t > HARD
    },
    goal() {
      if (done >= 0) return 'Hands down. Listen.'
      if (standing()) return 'Hold long. Throw at him.'
      if (!hand) return ctx.camera ? 'One hand, then the other.' : 'Click, then Space. Alternate.'
      if (ctx.camera) return api.next === 'left' ? 'Now your left hand.' : 'Now your right hand.'
      return api.next === 'left' ? 'Now press Space.' : 'Now click.'
    }
  }
  return api
}
