import { describe, expect, it } from 'vitest'
import { Gestures } from '../src/gestures'
import { FrameClock } from '../src/camera-timing'
import { MotionControl } from '../tactical/client/motion-control'
import { measureHandPose } from '../src/hand-pose'
import type { Landmark } from '../src/tracking'

type Pose = {
  x?: number; y?: number; roll?: number; yaw?: number; pitch?: number
  mirror?: boolean; closed?: number[]; scale?: number; aspect?: number; spread?: number[]
}

// Build a planar open hand with known joint angles, rotate it in 3D and
// project back to the unmirrored image coordinates emitted by MediaPipe.
function hand({ x = 0.38, y = 0.46, roll = 0, yaw = 0, pitch = 0, mirror = false,
  closed = [], scale = 0.06, aspect = 4 / 3, spread }: Pose = {}): Landmark[] {
  const points: Landmark[] = []
  function add(u: number, v: number, w: number) {
    const a = u * Math.cos(yaw) + w * Math.sin(yaw)
    const b = -u * Math.sin(yaw) + w * Math.cos(yaw)
    const c = v * Math.cos(pitch) - b * Math.sin(pitch)
    const z = v * Math.sin(pitch) + b * Math.cos(pitch)
    const rx = a * Math.cos(roll) + c * Math.sin(roll)
    const ry = c * Math.cos(roll) - a * Math.sin(roll)
    points.push({ x: x - (mirror ? -rx : rx) * scale, y: y - ry * scale * aspect, z: -z * scale, visibility: 0 })
  }
  add(0, 0, 0)
  const bases = [[-0.48, 0.29], [-0.4, 0.91], [0, 1], [0.22, 0.91], [0.44, 0.78]]
  for (let i = 0; i < 5; i++) {
    const [u, v] = bases[i]
    add(u, v, 0)
    if (closed.includes(i)) {
      add(u, v + 0.06, -0.36)
      add(u, v - 0.22, -0.36)
      add(u, v - 0.25, -0.12)
    } else {
      const a = spread?.[i] ?? (i === 0 ? Math.atan2(.23,.3) : 0)
      for (let j = 1; j <= 3; j++) add(u - .3 * j * Math.sin(a), v + .3 * j * Math.cos(a), 0)
    }
  }
  return points
}

describe('palm measurements', () => {
  it('recovers independent 3D angles across scale and camera aspect', () => {
    for (const aspect of [4/3, 16/9]) {
      for (const scale of [0.034, 0.075]) {
        const source = { roll: 0.62, pitch: -0.42, yaw: 0.55, aspect, scale }
        const result = measureHandPose(hand(source), undefined, 50, aspect)
        expect(result?.roll).toBeCloseTo(source.roll)
        expect(result?.pitch).toBeCloseTo(source.pitch)
        expect(result?.yaw).toBeCloseTo(source.yaw)
        expect(result?.curls).toEqual([0, 0, 0, 0, 0])
      }
    }
  })

  it('mirrors lateral angles while maintaining pitch and independent finger order', () => {
    const source = { roll: -0.38, pitch: 0.48, yaw: 0.65, closed: [1, 3] }
    const result = measureHandPose(hand({ ...source, mirror: true }), undefined, 60)
    expect(result?.roll).toBeCloseTo(-source.roll)
    expect(result?.yaw).toBeCloseTo(-source.yaw)
    expect(result?.pitch).toBeCloseTo(source.pitch)
    expect(result?.curls).toEqual([0, 1, 0, 1, 0])
  })

  it('measures every digit independently under tilt', () => {
    for (let index = 0; index < 5; index++) {
      const source = hand({ closed: [index], roll: 0.41, yaw: -0.48, pitch: 0.34 })
      const result = measureHandPose(source, undefined, 60)
      expect(result?.curls).toEqual(Array.from({ length: 5 }, (_, i) => Number(i === index)))
    }
  })

  it('recovers the spread of each digit in palm space after mirroring, tilting and changing aspect', () => {
    const spread = [.91, .24, .04, -.16, -.41]
    for (const mirror of [true, false]) for (const aspect of [4/3, 16/9]) {
      const points = hand({ spread, mirror, aspect, yaw: -.61, pitch: .37, roll: 1.14 })
      const measurement = measureHandPose(points, undefined, 40, aspect)
      expect(measurement?.curls).toEqual([0, 0, 0, 0, 0])
      spread.forEach((a, i) => expect(measurement?.spread?.[i]).toBeCloseTo(a))
    }
  })

  it('bounds impossible crossings and discards spread on missing landmarks', () => {
    const points = hand({ spread: [.7,-.8,.6,-.74,.67] })
    const measured = measureHandPose(points, undefined, 50)
    for (let i = 2; i <= 4; i++) {
      expect(measured!.spread![i] - measured!.spread![i-1]).toBeLessThan(.04)
    }
    points[11].z = NaN
    expect(measureHandPose(points, measured, 40)?.spread).toBeUndefined()
  })

  it('suppresses jitter and eases large changes without generating impossible angles', () => {
    const initial = measureHandPose(hand(), undefined, 40)
    const jitter = measureHandPose(hand({ roll: 0.006, pitch: 0.008, yaw: -0.007 }), initial, 40)
    expect(jitter).toEqual(initial)
    const motion = measureHandPose(hand({ roll: 1.99, yaw: -1.28, pitch: 1.19, closed: [2] }), jitter, 40)
    expect(motion?.roll).toBeGreaterThan(0)
    expect(motion?.roll).toBeLessThan(1.55)
    expect(motion?.pitch).toBeGreaterThan(0)
    expect(motion?.pitch).toBeLessThan(1.15)
    expect(motion?.yaw).toBeGreaterThan(-1.2)
    expect(motion?.yaw).toBeLessThan(0)
    expect(motion?.curls?.[2]).toBeGreaterThan(0)
    expect(motion?.curls?.[2]).toBeLessThan(1)
  })

  it('keeps downward-facing roll on the same side when tracking noise crosses the angle boundary', () => {
    let prior = measureHandPose(hand({ roll: Math.PI - 0.025 }), undefined, 60)
    expect(prior?.roll).toBeCloseTo(1.55)
    for (let i = 0; i < 10; i++) {
      prior = measureHandPose(hand({ roll: (Math.PI - 0.025) * (i % 2 ? 1 : -1) }), prior, 60)
      expect(prior?.roll).toBeCloseTo(1.55)
    }
  })

  it('measures continuously varying curl rather than only open and closed poses', () => {
    let previous = 0
    for (const flex of [0.3, 0.6, 0.9, 1.2]) {
      const points = hand()
      for (let i = 0; i < 3; i++) {
        const base = points[5 + i]
        points[i + 6] = { x: base.x, y: base.y - 0.02 * Math.cos(i * flex), z: base.z! + 0.015 * Math.sin(i * flex) }
      }
      const result = measureHandPose(points, undefined, 40)
      expect(result?.curls?.[1]).toBeGreaterThan(previous)
      expect(result?.curls?.[1]).toBeLessThan(1)
      previous = result!.curls![1]
    }
  })

  it('drops missing or degenerate measurements without copying the previous hand', () => {
    const old = measureHandPose(hand({ roll: 0.7 }), undefined, 0)
    expect(measureHandPose([], old, 50)).toBeUndefined()
    expect(measureHandPose(hand().fill({ x: 0.2, y: 0.2, z: 0 }), old, 50)).toBeUndefined()
    const corrupt = hand()
    corrupt[9].z = Number.NaN
    expect(measureHandPose(corrupt, old, 50)).toBeUndefined()
    const clipped = hand()
    clipped[20].x = 1.3
    const result = measureHandPose(clipped, old, 50)
    expect(result?.roll).toBeDefined()
    expect(result?.curls).toBeUndefined()
    const noDepth = hand().map(({ x, y }) => ({ x, y }))
    expect(measureHandPose(noDepth, old, 50)?.yaw).toBeUndefined()
    expect(measureHandPose(noDepth, old, 50)?.pitch).toBeUndefined()
  })
})

function actor(raised = false) {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.4, visibility: 0 }))
  points[0] = { x: 0.5, y: 0.25, visibility: 1 }
  for (const [i, x] of [[11, 0.62], [12, 0.38]]) {
    points[i] = { x, y: 0.4, visibility: 1 }
    points[i + 4] = { x, y: raised ? 0.36 : 0.73, visibility: 1 }
  }
  return points
}

describe('owned hand data in the game controls', () => {
  it('measures each elbow against its own shoulder and rejects occlusion, overlap and broken limbs', () => {
    const controls = new Gestures()
    for (let time = 0; time <= 1100; time += 50) controls.update({ time, poses: [actor()], hands: [] })
    const points = actor(true)
    points[13] = { x: .69, y: .60, visibility: .99 }
    points[14] = { x: .27, y: .41, visibility: .99 }
    const frame = (time: number) => controls.update({ time, poses: [points], hands: [] })
    const state = frame(1150)
    expect(state.left?.elbow?.lateral).toBeLessThan(-.25)
    expect(state.right?.elbow?.lateral).toBeGreaterThan(.25)
    expect(state.right?.elbow?.lift).toBeGreaterThan(state.left!.elbow!.lift)
    expect(state.fire).toBe(false)
    points[13].visibility = .12
    points[14].x = .99
    const clipped = frame(1200)
    expect(clipped.left?.elbow).toBeUndefined()
    expect(clipped.right?.elbow).toBeUndefined()
    points[14] = points[13] = { x: .5, y: .6, visibility: .99 }
    const overlap = frame(1250)
    expect(overlap.left?.elbow).toBeUndefined()
    expect(overlap.right?.elbow).toBeUndefined()
  })

  it('ties each palm to its own wrist, suppresses ambiguity, and clears both on loss', () => {
    const controls = new Gestures()
    for (let time = 0; time <= 1100; time += 50) controls.update({ time, poses: [actor()], hands: [] })
    const right = hand({ x: 0.38, y: 0.36, closed: [2] })
    const left = hand({ x: 0.62, y: 0.36, mirror: true, closed: [0] })
    const state = controls.update({ time: 1150, poses: [actor(true)], hands: [left, right] })
    expect(state.right?.curls).toEqual([0, 0, 1, 0, 0])
    expect(state.left?.curls).toEqual([1, 0, 0, 0, 0])
    const ambiguous = controls.update({ time: 1200, poses: [actor(true)], hands: [right, right] })
    expect(ambiguous.right?.roll).toBeUndefined()
    expect(ambiguous.right?.curls).toBeUndefined()
    expect(ambiguous.fire).toBe(false)
    const stale = controls.update({ time: 1600, capturedAt: 1150, poses: [actor(true)], hands: [right] })
    expect(stale.status).toBe('lost')
    expect(stale.left).toBeNull()
    expect(stale.right).toBeNull()
  })

  it('preserves pinching and rotation with an occluded little fingertip', () => {
    const controls = new Gestures()
    for (let time = 0; time <= 1100; time += 50) controls.update({ time, poses: [actor()], hands: [] })
    const palm = hand({ y: 0.36, roll: 0.44 })
    palm[20].y = Number.NaN
    controls.update({ time: 1150, poses: [actor(true)], hands: [palm] })
    palm[4] = { ...palm[8] }
    const result = controls.update({ time: 1200, poses: [actor(true)], hands: [palm] })
    expect(result.fire).toBe(true)
    expect(result.right?.roll).toBeDefined()
    expect(result.right?.curls).toBeUndefined()
  })
})

describe('camera dimensions through local delivery', () => {
  it('keeps palm rotation and curl stable across webcam and load-related size changes in both modes', () => {
    const clock = new FrameClock(), freeRoam = new Gestures(), tactical = new MotionControl()
    tactical.setPlaying(true)
    for (let time = 0; time <= 1100; time += 50) {
      const frame = clock.deliver({ time, poses: [actor()], hands: [] }, time + 10)
      freeRoam.update(frame)
      tactical.receive(frame)
    }
    let time = 1100
    const source = { y: 0.36, roll: 0.67, yaw: 0.48, pitch: -0.27, closed: [3] }
    for (const [sourceWidth, sourceHeight] of [[1920, 1080], [640, 360], [960, 720], [1280, 960], [1280, 800]]) {
      time += 50
      const palm = hand({ ...source, aspect: sourceWidth / sourceHeight })
      const frame = clock.deliver({ time, sourceWidth, sourceHeight, poses: [actor(true)], hands: [palm] }, time + 10)
      expect(frame).toMatchObject({ sourceWidth, sourceHeight })
      tactical.receive(frame)
      for (const projected of [freeRoam.update(frame).right, tactical.hands(tactical.sample(frame.time)).right]) {
        expect(projected?.roll).toBeCloseTo(source.roll)
        expect(projected?.yaw).toBeCloseTo(source.yaw)
        expect(projected?.pitch).toBeCloseTo(source.pitch)
        expect(projected?.curls).toEqual([0, 0, 0, 1, 0])
        expect(projected).not.toHaveProperty('sourceWidth')
      }
    }
  })

  it('ignores malformed dimensions and disarms pinches instead of producing invalid pose values', () => {
    const controls = new Gestures()
    for (let time = 0; time <= 1100; time += 50) controls.update({ time, poses: [actor()], hands: [] })
    const palm = hand({ y: 0.36 })
    controls.update({ time: 1150, poses: [actor(true)], hands: [palm] })
    palm[4] = { ...palm[8] }
    let time = 1150
    for (const sourceHeight of [0, -11, NaN, Infinity, undefined]) {
      time += 40
      const state = controls.update({ time, poses: [actor(true)], hands: [palm], sourceWidth: 1280, sourceHeight })
      expect(state.right?.curls).toBeUndefined()
      expect(state.right?.roll).toBeUndefined()
      expect(state.fire).toBe(false)
    }
  })
})
