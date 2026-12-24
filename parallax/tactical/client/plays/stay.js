// Flight Deck, stop 3: Lio sits against the last hammock and asks you to stay. Put your hands down and you sit beside him while
// he finds his legs; throw, or keep them up, and you leave him a lamp and go. Nothing to fight, nothing to fail.
import { words } from '../hand-help.js'
import { LINES } from '../places.js'
import { clearPath } from '../../shared/physics.js'
import { deck } from '../places-art/flight-deck.js'
import { startFinale } from '../places-art/finale.js'

export const at = { place: 'flight-deck', stop: 2, deed: false }

const LIO = { x: -9.02, z: -19.15 }, SEAT = { x: -7.6, z: -18.95 }
// seconds of nothing that mean yes; with hands up and no throw this long, you are on your way
const STILL = 5, GOING = 20, SIT = 22
const SITTING = { body: 1, drop: .84, spine: [0, .91, .42], head: [0, .82, .57], wR: 1, wL: 1,
  armR: [[-.26, -.78, .57], [.3, -.12, .95]], armL: [[.26, -.78, .57], [-.3, -.12, .95]],
  legs: [[.17, .52, .84], [-.03, -.8, .6], [.17, .52, .84], [-.03, -.8, .6]] }

export function create(ctx) {
  const face = Math.atan2(SEAT.x - LIO.x, SEAT.z - LIO.z)
  const lio = ctx.meet('Lio', LIO, { pose: 'stand', face, glow: null })
  if (lio) Object.assign(lio.pose, structuredClone(SITTING))
  const lamp = ctx.lamp(LIO.x + .45, .34, LIO.z + .6, 1, .5)
  ctx.end(null)
  ctx.say(LINES.f4)
  let t = 0, asked = 0, still = 0, stayed = 0, went = 0, stood = 0, warm = 0
  const toLio = aim => ctx.towards(LIO, aim, 20)
  const walkTo = (dt, to) => {
    const b = ctx.body, far = Math.hypot(to.x - b.x, to.z - b.z)
    if (far < .05 || !clearPath(b.x, b.z, to.x, to.z, .25)) return
    const step = Math.min(far, dt * 1.5)
    b.x += (to.x - b.x) / far * step
    b.z += (to.z - b.z) / far * step
  }

  function go(said) {
    went = said
    startFinale('flight-deck', ctx.sound)
    lamp.glass.emissiveIntensity = 2.4
    ctx.sound.ting?.(.5)
    ctx.say(LINES.f8)
  }

  const play = {
    restful: true,
    dispose() { deck.held = deck.face = null },
    look: { x: LIO.x, z: LIO.z, y: .75 },
    get sitting() { return !!stayed },
    // "Hand down: stay. Palm: go." So a palm on him says goodbye (the camera's hand shoots what it rests on, and
    // nothing that receiver() takes). Only once you have sat with him may a hand on him give instead.
    receiver: aim => !!(stayed && !went && toLio(aim)),
    targets: () => asked && !stayed && !went ? [{ x: LIO.x, y: .75, z: LIO.z }] : [],
    filter(event) {
      if (event.type === 'give') return true
      if (event.type !== 'burst') return false
      ctx.flare(event)
      // Sat with him, a throw is only light; before that it is goodbye.
      if (!stayed && !went && asked) go(t)
      return true
    },
    update(dt, { events, light }) {
      t += dt
      deck.stop = 2
      if (lio) deck.face = { x: LIO.x + .3, y: stayed && stood ? 1.6 : 1.05, z: LIO.z + .25 }
      // His hands are never still: he works a boot's lace.
      if (lio && stood === 0) {
        const p = lio.pose, a = Math.sin(t * 2.3), c = Math.cos(t * 2.3)
        p.armR = [SITTING.armR[0], [.34 + a * .12, -.02 + c * .1, .93]]
        p.armL = [SITTING.armL[0], [-.34, -.08, .93]]
        deck.held = lio.body.cup?.(lio.body.group.position.clone())
      } else deck.held = null
      if (!stayed && !went) walkTo(dt, SEAT)
      if (!asked && t > 4) { asked = t; ctx.say(LINES.f5) }
      const hands = [light.left, light.right].filter(Boolean)
      // Hands down: the camera loses them; a mouse player is holding nothing.
      const up = hands.some(h => ctx.camera ? h.present : h.charge > 0 || h.shield)
      if (asked && !stayed && !went && t > asked + 2) {
        still = up ? 0 : still + dt
        if (still >= STILL) {
          stayed = t
          ctx.keep('lio')
          startFinale('flight-deck', ctx.sound)
          ctx.earn('You stayed with him: a window wakes.')
        } else if (t > asked + 2 + GOING) go(t)
      }
      if (ctx.beacon) ctx.beacon.position.set(LIO.x + .7, 1.3, LIO.z + 1)
      if (stayed) {
        const s = t - stayed
        ctx.crouch(.55)
        // A slow opening toward him: one more ember, and his lamp answers.
        if (events.some(e => e.type === 'give' && e.open >= .9 && toLio(e.aim))) { warm = 1; ctx.sound.ting?.(1) }
        lamp.glass.emissiveIntensity = Math.min(2.4, .5 + s * .12 + warm)
        const said = (when, line) => { if (s >= when && s - dt < when) ctx.say(line) }
        said(1.5, LINES.f6)
        said(8, LINES.f7)
        said(14.5, LINES.f9)
        said(18.5, LINES.f10)
        if (lio && s > 15) {
          stood = Math.min(1, stood + dt / 2.5)
          const p = lio.pose
          p.drop = SITTING.drop * (1 - stood)
          p.body = 1 - stood
          p.wR = p.wL = 1 - stood
          if (stood > .5) p.legs = null
          if (s > 17) ctx.crouch(.55 * Math.max(0, 1 - (s - 17) / 2))
        }
      }
      if (ctx.beacon) {
        const want = stayed ? Math.min(2.4, 1.2 + (t - stayed) * .09) : went ? 2 : 1.3
        ctx.beacon.intensity += (want - ctx.beacon.intensity) * Math.min(1, dt * 2)
      }
      if (!(stayed && t > stayed + SIT || went && t > went + 4.5 || t > 70)) return false
      if (ctx.beacon) ctx.beacon.intensity = 0
      deck.held = deck.face = null
      return true
    },
    goal() {
      if (stayed || went || !asked) return ''
      return words('stay', ctx.camera)
    },
  }
  return play
}
