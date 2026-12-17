import { describe, expect, it } from 'vitest'
import { Gestures } from '../src/gestures'
import { TorsoControls } from '../src/torso'
import type { Landmark, TrackingFrame } from '../src/tracking'
import { MotionControl } from '../tactical/client/motion-control'

type Seat = {
  zoom?: number
  sway?: number
  dip?: number
  right?: 'open' | 'closed'
  left?: 'walk' | 'link' | 'lower'
}

// A desk camera sees a nose and two shoulders. Resting wrists and the entire
// lower body are out of frame. The jacket model has a wider, uneven shoulder
// line at the same face height, rather than a uniformly magnified person.
function deskFrame(time: number, span: number, seat: Seat): TrackingFrame {
  const { zoom = 1, sway = 0, dip = 0, right, left } = seat
  const width = span * zoom
  const height = .23 * zoom
  const x = .5 + .04 * zoom + sway * width
  const y = .5 + .072 * zoom + dip * height
  const point = (mx: number, my: number, visibility = 1): Landmark => ({x: 1 - mx, y: my, visibility, z: 0})
  const pose = Array.from({length: 33}, () => point(x, 1.1, 0))
  pose[0] = point(x, y - height)
  pose[11] = point(x - width / 2, y - .012)
  pose[12] = point(x + width / 2, y + .012)
  // High-confidence inferred joints below the frame must never count as steps.
  for (const i of [23, 24, 25, 26, 27, 28]) {
    pose[i] = point(x + (i % 2 ? -.11 : .11), 1.23 + .15 * Math.sin(time / 80 + i))
  }
  if (left) pose[15] = point(x + (left === 'link' ? .5 : -.5) * width, y + (left === 'lower' ? height * .95 : 0))
  const hands: Landmark[][] = []
  if (right) {
    const rx = x + width * .48, ry = y - height * .23
    pose[16] = point(rx, ry)
    const hand = Array.from({length: 21}, () => point(rx, ry))
    hand[4] = point(rx + (right === 'closed' ? .009 : .096), ry - .17)
    hand[5] = point(rx - .045, ry - .093)
    hand[8] = point(rx, ry - .17)
    hand[9] = point(rx, ry - .11)
    hand[17] = point(rx + .045, ry - .093)
    hands.push(hand)
  }
  return {time, poses: [pose], hands}
}

function replay(span: number, torso = true) {
  const roam = new Gestures(), body = new TorsoControls(), tactical = new MotionControl()
  tactical.setTorso(torso)
  tactical.setPlaying(true)
  let time = 0
  function step(seat: Seat | null = {}) {
    time += 60
    const frame = seat ? deskFrame(time, span, seat) : {time, poses: [], hands: []}
    const free = roam.update(frame)
    const navigation = body.update(roam.subject, time)
    tactical.receive(frame)
    const sample = tactical.sample(time)
    const aim = tactical.steer(.06, sample)
    const command = tactical.apply({
      focus: true, forward: 0, strafe: 0, walk: false, jump: false, slot: 0,
      crouch: false, interact: false, aim: false, fire: false, reload: false,
    }, true, time)
    return {free, navigation, command, aim, hands: tactical.hands(sample), status: tactical.snapshot(time)}
  }
  const hold = (seat: Seat, n = 8) => Array.from({length: n}, () => step(seat)).at(-1)!
  const neutral = hold({}, 25)
  expect(neutral.free.status).toBe('locked')
  expect(neutral.status).toMatchObject({tracking: 'tracking', subjects: 1, primaryIsCenter: true})
  return {step, hold}
}

describe.each([.42, .58])('seated player with shoulder span %f and lower body outside the frame', span => {
  it('calibrates and stays still despite breathing, uneven shoulders and inferred leg jitter', () => {
    const {step} = replay(span)
    for (let i = 0; i < 42; i++) {
      const offset = Math.sin(i * .415)
      const {free, navigation, command, aim, status} = step({zoom: 1 + offset * .025, sway: offset * .04, dip: offset * .055})
      expect(free).toMatchObject({status: 'locked', left: null, right: null, forward: 0, fire: false})
      expect(navigation).toMatchObject({forward: 0, turn: 0, jump: false})
      expect(command).toMatchObject({forward: 0, strafe: 0, crouch: false, jump: false, fire: false})
      expect(aim).toEqual({yaw: 0, pitch: 0})
      expect(status).toMatchObject({cameraMotionActive: false, cameraActionActive: false})
    }
  })

  it('walks, retreats and turns in either direction with compact seated leans, then brakes immediately', () => {
    const {hold, step} = replay(span)
    for (const direction of [1, -1]) {
      const moving = hold({zoom: 1 + direction * .09, sway: direction * .15})
      expect(moving.free.status).toBe('locked')
      expect(moving.navigation.forward * direction).toBeGreaterThan(.35)
      expect(moving.navigation.turn * direction).toBeGreaterThan(.24)
      expect(moving.command.forward).toBeCloseTo(moving.navigation.forward)
      expect(moving.aim.yaw * direction).toBeLessThan(0)
      expect(moving.status.cameraMotionActive).toBe(true)
      const rest = step()
      expect(rest.navigation).toMatchObject({forward: 0, turn: 0, run: false})
      expect(rest.command.forward).toBe(0)
      expect(rest.aim.yaw).toBe(0)
    }
  })

  it('can hop once with a brief seated dip, then stop on loss without another hop', () => {
    const {hold, step} = replay(span)
    hold({dip: .32}, 4)
    const up = step()
    expect(up.navigation.jump).toBe(true)
    expect(up.command.jump).toBe(true)
    expect(step().command.jump).toBe(false)
    hold({zoom: 1.1})
    const lost = step(null)
    expect(lost.free.status).toBe('lost')
    expect(lost.navigation).toMatchObject({jump: false, forward: 0, turn: 0})
    expect(lost.command).toMatchObject({jump: false, forward: 0, fire: false, focus: false})
  })

  it('projects and fires an open-then-pinched hand from a desk and cancels immediately when hidden', () => {
    const {step} = replay(span)
    expect(step({right: 'closed'}).command.fire).toBe(false)
    expect(step({right: 'open'}).free.fire).toBe(false)
    const pinch = step({right: 'closed'})
    expect(pinch.free.fire).toBe(true)
    expect(pinch.command.fire).toBe(true)
    expect(pinch.hands).toMatchObject({webcam: true, firing: true, right: {pinch: true}})
    const rest = step()
    expect(rest.free.fire).toBe(false)
    expect(rest.command.fire).toBe(false)
    expect(rest.hands.right).toBeNull()
  })

  it('also allows hand-led walk and shoulder interaction with torso navigation off', () => {
    const {hold, step} = replay(span, false)
    const walk = step({left: 'walk'})
    expect(walk.free.forward).toBe(1)
    expect(walk.command).toMatchObject({forward: 1, walk: true})
    expect(step().command.forward).toBe(0)
    // A wrist returning straight to the shoulder cannot authorize a purchase.
    expect(hold({left:'link'},5).command.interact).toBe(false)
    expect(hold({left:'lower'},4).command.interact).toBe(false)
    const link = hold({left: 'link'}, 5)
    expect(link.free).toMatchObject({interact: true, forward: 0})
    expect(link.command).toMatchObject({interact: true, forward: 0, fire: false})
  })
})
