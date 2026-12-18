import { describe, expect, it } from 'vitest'
import type { Landmark } from '../src/tracking'
import { MotionControl } from '../tactical/client/motion-control'

type Pair = [number, number]
type Player = {
  wrist?: Pair
  hand?: 'open' | 'pinch'
  lift?: number
  feet?: number
  knees?: boolean
  lean?: number
  shoulders?: number
  span?: number
  dip?: number
  walk?: boolean
  reach?: boolean
  offscreen?: boolean
  second?: boolean
}

// Camera-space coordinates in a mirrored 4:3 preview. Center aim is at the
// player's right shoulder. Leg inputs are heights as fractions of thigh length.
function observation(p: Player) {
  const width = p.span ?? .13
  const height = width * .68
  const x = .5 + (p.lean ?? 0) * width
  const y = (p.shoulders ?? .20) + (p.dip ?? 0) * height
  const point = (x: number, y: number, visibility = 1) => ({x: 1-x, y, z: 0, visibility})
  const pose: Landmark[] = Array.from({length: 33}, () => point(x, y, 0))
  pose[0] = point(x, y-height)
  pose[11] = point(x-width/2, y)
  pose[12] = point(x+width/2, y)
  pose[15] = point(x+(p.reach ? .5 : -.58)*width, y+(p.reach || p.walk ? 0 : 1.5)*height)
  const hip = y+width*1.9, thigh = width*1.54
  for (const side of [0, 1]) {
    const sign = side ? 1 : -1
    const cx = x+width*.34*sign
    pose[23+side] = point(cx, hip)
    if (p.knees !== false) {
      pose[25+side] = point(cx, hip + thigh*(1-Math.max(0, sign*(p.lift ?? 0))))
      if (p.feet !== undefined) pose[27+side] = point(cx, hip + thigh*(2-Math.max(0, sign*p.feet)))
    }
  }
  const hands: Landmark[][] = []
  if (p.wrist) {
    const [rx, ry] = p.wrist
    const wx = x+(.48+.64*rx)*width, wy = y+(-.23+.8*ry)*height
    pose[16] = point(wx, wy)
    if (p.hand) {
      const hand = Array.from({length: 21}, () => point(wx, wy))
      hand[4] = point(wx+(p.hand === 'open' ? .24 : .02)*width, wy-height)
      hand[5] = point(wx-width*.08, wy-height*.42)
      hand[8] = point(wx, wy-height)
      hand[9] = point(wx, wy-height*.52)
      hand[17] = point(wx+width*.10, wy-height*.4)
      hands.push(hand)
    }
  }
  const poses = p.offscreen ? [] : p.second ? [pose, pose.slice()] : [pose]
  return {poses, hands}
}

function replay(base: Player = {}, hz = 15, fps = 60) {
  const control = new MotionControl()
  control.setPlaying(true)
  const dt = 1000 / hz
  let time = 0, nextRender = dt, yaw = 0, pitch = 0
  function frame(player: Player = {}) {
    time += dt
    control.receive({...observation({...base, ...player}), time})
    const state = control.sample(time)
    while (nextRender < time+dt-.001) {
      const delta = control.steer(1/fps, control.sample(nextRender))
      yaw += delta.yaw
      pitch += delta.pitch
      nextRender += 1000/fps
    }
    const command = control.apply({
      focus: true, forward: 0, strafe: 0, slot: 0, jump: false, fire: false,
      walk: false, crouch: false, reload: false, interact: false, aim: false,
    }, true, time)
    return {state, command, yaw, pitch}
  }
  function hold(player: Player, seconds: number) {
    return Array.from({length: Math.ceil(seconds*hz)}, () => frame(player)).at(-1)!
  }
  expect(hold({}, 1.6).state.status).toBe('locked')
  return {frame, hold, control}
}

describe.each([[10, 30], [15, 60], [24, 60]])('single screen, %i captures at %i fps', (hz, fps) => {
  it('settles fine aim on either side, even with tremor, without any head motion', () => {
    for (const side of [-1, 1]) {
      const s = replay({}, hz, fps)
      const aimed = s.hold({wrist: [.44*side, -.33]}, .48)
      expect(aimed.yaw*side).toBeLessThan(-.07)
      expect(aimed.pitch).toBeGreaterThan(.015)
      for (let i = 0; i < hz*3; i++) {
        const offset = Math.sin(i*1.9)*.024
        const next = s.frame({wrist: [.44*side+offset, -.33-offset]})
        expect(Math.abs(next.yaw-aimed.yaw)).toBeLessThan(.013)
        expect(Math.abs(next.pitch-aimed.pitch)).toBeLessThan(.012)
      }
    }
  })

  it('turns around quickly at the edges, braking on center and on release', () => {
    for (const side of [-1, 1]) {
      const s = replay({}, hz, fps)
      const sweep = s.hold({wrist: [.99*side, 0]}, 1.1)
      expect(sweep.yaw*side).toBeLessThan(-Math.PI)
      const centered = s.hold({wrist: [0, 0]}, .5)
      expect(centered.yaw).toBe(sweep.yaw)
      expect(centered.pitch).toBe(0)
      const slight = s.frame({wrist: [.26, 0]})
      expect(s.frame().yaw).toBe(slight.yaw)
    }
  })

  it('holds the last sightline as the trigger closes and still tracks a moving target', () => {
    const s = replay({}, hz, fps)
    const open = s.hold({wrist: [.38, -.18], hand: 'open'}, .5)
    const fired = s.hold({wrist: [.48, -.08], hand: 'pinch'}, .45)
    expect(fired.command.fire).toBe(true)
    expect(fired.yaw).toBe(open.yaw)
    expect(fired.pitch).toBe(open.pitch)
    const follow = s.hold({wrist: [.76, -.08], hand: 'pinch'}, .35)
    expect(follow.yaw).toBeLessThan(fired.yaw-.012)
    expect(s.frame({wrist: [.76, -.08], hand: 'open'}).command.fire).toBe(false)
  })
})

describe('framing, gesture ownership and movement', () => {
  it('makes the right turn zone reachable from a close laptop camera', () => {
    // At 58% shoulder width, the same motion as a standing player is off camera.
    const s = replay({span: .58, shoulders: .59, knees: false})
    const sweep = s.hold({wrist: [.42, 0]}, 1.25)
    expect(sweep.yaw).toBeLessThan(-2.5)
  })

  it('never borrows an open palm or a steering impulse after a loss', () => {
    const s = replay()
    expect(s.frame({wrist: [.48, 0], hand: 'open'}).state.triggerReady).toBe(true)
    const out = s.frame({offscreen: true})
    expect(out.state).toMatchObject({triggerReady: false, aimingHand: false, stride: 'hidden'})
    expect(s.frame().yaw).toBe(out.yaw)
    const held = s.frame({wrist: [0, 0], hand: 'pinch'})
    expect(held.state.triggerReady).toBe(false)
    expect(held.command.fire).toBe(false)
    const overlap = s.frame({wrist: [.75, 0], hand: 'open', second: true})
    expect(overlap.state).toMatchObject({triggerReady: false, aimingHand: false, status: 'ambiguous'})
    expect(overlap.command).toMatchObject({focus: false, fire: false, forward: 0})
  })

  it('walks from low foot lifts, runs only after quick alternating steps, and stops on two planted feet', () => {
    const s = replay({feet: 0})
    expect(s.frame().state.stride).toBe('ready')
    for (const side of [1, -1, 1]) {
      const foot = s.hold({feet: .21*side, lift: .085*side}, .17)
      expect(foot.command.forward).toBeGreaterThan(.5)
      if (side < 0) expect(foot.command.walk).toBe(true)
      s.frame()
    }
    expect(s.frame().state.stride).toBe('run')
    expect(s.hold({}, .15).command.forward).toBe(0)
  })

  it('brakes on knee loss and ignores a frozen knee on re-entry', () => {
    const s = replay()
    expect(s.frame({lift: .44}).command.forward).toBeGreaterThan(0)
    expect(s.frame({knees: false}).command.forward).toBe(0)
    expect(s.frame({lift: .44}).command.forward).toBe(0)
    expect(s.hold({lift: .44}, .8).command.forward).toBe(0)
    expect(s.frame({walk: true, knees: false}).command.forward).toBe(1)
  })

  it('distinguishes ordinary walking from a held knee or a jumping tracking point', () => {
    const s = replay()
    expect(s.hold({lift: .23}, .14).command).toMatchObject({forward: 1, walk: true})
    expect(s.hold({lift: .23}, .67).command.forward).toBe(0)
    s.hold({}, .5)
    for (let i = 0; i < 16; i++) {
      expect(s.frame({lift: .09*Math.sin(i*1.42)}).command.forward).toBe(0)
    }
  })

  it('keeps a reaching player still with or without leg motion and does not inherit a held step', () => {
    const s = replay()
    s.frame({lift: .4})
    const reach = s.hold({reach: true, lift: -.4, wrist: [.81, 0], hand: 'open'}, .3)
    expect(reach.command).toMatchObject({forward: 0, fire: false, interact: true})
    expect(reach.state.aimingHand).toBe(false)
    expect(s.frame({lift: -.4}).command.forward).toBe(0)
  })
})
