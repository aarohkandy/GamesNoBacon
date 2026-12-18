import { describe, expect, it } from 'vitest'
import { FrameClock, HandCadence } from '../src/camera-timing'
import { Gestures } from '../src/gestures'
import type { Landmark } from '../src/tracking'

function pose(wristY = .36): Landmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 0 }))
  points[0] = { x: .5, y: .105, visibility: 1 }
  points[11] = { x: .58, y: .185, visibility: 1 }
  points[12] = { x: .46, y: .185, visibility: 1 }
  points[15] = { x: .59, y: wristY, visibility: 1 }
  points[16] = { x: .4, y: .36, visibility: 1 }
  return points
}
const captured = (time: number, person = pose()) => ({ time, poses: [person], hands: [] })

describe('camera timing under inference load', () => {
  it('calibrates with variable delivery delays while sampling at render cadence', () => {
    const clock = new FrameClock()
    const gestures = new Gestures()
    // Capture times and round trips from a public prerecorded fixture on a busy CPU.
    const starts = [16080, 16329, 16580, 16930, 17164, 17414, 17664]
    const delays = [229, 215, 337, 212, 243, 226, 218]
    let previous = 16080
    for (const [i, start] of starts.entries()) {
      const now = start + delays[i]
      for (let t = previous; t < now; t += 16) gestures.sample(t)
      const frame = clock.deliver(captured(start), now)
      expect(frame.capturedAt).toBe(start)
      expect(frame.time).toBe(now)
      const state = gestures.update(frame)
      // The 337 ms result is stale. Only the following successful detection
      // may resume the timer, with at most 125 ms of additional observation.
      if (i === 2) expect(state.progress).toBeCloseTo((starts[1] - starts[0]) / 950)
      if (i === 3) expect(state.progress).toBeCloseTo((starts[1] - starts[0] + 125) / 950)
      previous = now
    }
    expect(gestures.sample(previous).status).toBe('locked')
    expect(gestures.primaryIsCenter).toBe(true)
    gestures.update(clock.deliver(captured(previous + 10, pose(.135)), previous + 170))
    expect(gestures.sample(previous + 171).forward).toBe(1)
    expect(gestures.sample(previous + 456)).toMatchObject({ status: 'lost', forward: 0, fire: false })
  })

  it('resets initial calibration after an actual stall and never treats idle time as evidence', () => {
    const gestures = new Gestures()
    gestures.update(captured(100))
    expect(gestures.update(captured(400)).progress).toBeGreaterThan(0)
    expect(gestures.sample(851).progress).toBe(0)
    expect(gestures.update(captured(900)).progress).toBe(0)
  })

  it('limits the total time across two missed detections even with a responsive worker', () => {
    const gestures = new Gestures()
    gestures.update(captured(100))
    const partial = gestures.update(captured(300)).progress
    expect(partial).toBeGreaterThan(0)
    for (const time of [600, 900]) {
      expect(gestures.update({ time, poses: [], hands: [] }).progress).toBe(partial)
    }
    expect(gestures.update(captured(1100))).toMatchObject({status: 'calibrating', progress: 0})
  })

  it('does not charge a duplicate capture or queue delay toward the neutral hold', () => {
    const gestures = new Gestures()
    for (let time = 0; time <= 800; time += 100) gestures.update(captured(time))
    const delayed = (time: number, capturedAt: number) => gestures.update({...captured(time), capturedAt})
    expect(delayed(1000, 800).progress).toBeCloseTo(800 / 950)
    expect(delayed(1100, 850).progress).toBeCloseTo(850 / 950)
    expect(delayed(1200, 950).status).toBe('locked')
  })

  it('turns late, replayed, malformed and future captures into immediate empty detections', () => {
    const clock = new FrameClock()
    const good = clock.deliver(captured(100), 140)
    expect(good.poses).toHaveLength(1)
    for (const [start, now] of [[100, 141], [90, 142], [200, 701], [NaN, 705], [850, 711]]) {
      const frame = clock.deliver({ ...captured(start), hands: [pose()] }, now)
      expect(frame).toMatchObject({ time: now, poses: [], hands: [] })
    }
    expect(clock.deliver(captured(735), 860).poses).toHaveLength(1)
  })

  it('scales down sustained 10 Hz backpressure before the wrist input expires', () => {
    const clock = new FrameClock()
    // A wrist lift on the laptop took 141 and 145 ms to return. Skipping
    // the next exposure put the following result 303 ms past capture.
    clock.deliver(captured(1000), 1141)
    expect(clock.underLoad).toBe(false)
    clock.deliver(captured(1100), 1245)
    expect(clock.bitmapOptions(960, 720)).toMatchObject({ resizeWidth: 640, resizeHeight: 480 })
    expect(clock.limitRendering).toBe(false)
    for (let i = 0; i < 25; i++) {
      const time = 1400 + i * 100
      clock.deliver(captured(time), time + 80)
    }
    expect(clock.underLoad).toBe(true)
    for (let i = 0; i < 24; i++) {
      const time = 4000 + i * 100
      clock.deliver(captured(time), time + 60)
    }
    expect(clock.underLoad).toBe(false)
  })

  it('restores smooth display motion ahead of full camera resolution',()=>{
    const clock=new FrameClock()
    let time=0
    function frame(delay:number){time+=delay+15;clock.deliver(captured(time),time+delay)}
    frame(205);frame(210)
    expect(clock.underLoad).toBe(true)
    expect(clock.limitRendering).toBe(true)
    for(let i=0;i<8;i++)frame(i%2?42:102)
    expect(clock.limitRendering).toBe(false)
    expect(clock.underLoad).toBe(true)
    frame(226);frame(232)
    expect(clock.limitRendering).toBe(true)
    for(let i=0;i<30;i++)frame(42)
    expect(clock.limitRendering).toBe(false)
    expect(clock.underLoad).toBe(false)
  })

  it('reduces capture work only for sustained latency and restores resolution after recovery', () => {
    const clock = new FrameClock()
    expect(clock.underLoad).toBe(false)
    expect(clock.bitmapOptions(960, 720)).toEqual({})
    clock.deliver(captured(100), 310)
    expect(clock.bitmapOptions(960, 720)).toEqual({})
    clock.deliver(captured(350), 600)
    expect(clock.underLoad).toBe(true)
    expect(clock.bitmapOptions(960, 720)).toMatchObject({ resizeWidth: 640, resizeHeight: 480 })
    expect(clock.bitmapOptions(480, 360)).toEqual({})
    for (let i = 1; i <= 30; i++) clock.deliver(captured(600 + i * 60), 640 + i * 60)
    expect(clock.bitmapOptions(960, 720)).toEqual({})
  })
})

describe('hand inference cadence', () => {
  it('skips empty rooms, periodically checks hanging hands and wakes immediately when raised', () => {
    const cadence = new HandCadence()
    for (let t = 0; t < 1000; t += 50) expect(cadence.shouldRun([], t)).toBe(false)
    const idle = Array.from({ length: 20 }, (_, i) => cadence.shouldRun([pose()], 1000 + i * 50))
    expect(idle.filter(Boolean).length).toBeGreaterThanOrEqual(2)
    expect(idle.filter(Boolean).length).toBeLessThanOrEqual(4)
    for (const y of [.12, .2, .275]) expect(cadence.shouldRun([pose(y)], 2000 + y * 100)).toBe(true)
    const right = pose()
    right[16].y = .15
    expect(cadence.shouldRun([pose(), right], 2100)).toBe(true)
    expect(cadence.shouldRun([], 2150)).toBe(false)
  })
})

it('expires a held command on its original capture time, including slow delivery',()=>{
  const gestures=new Gestures()
  const clock=new FrameClock()
  for(let i=0;i<=20;i++)gestures.update(clock.deliver(captured(i*60),i*60+40))
  expect(gestures.primaryIsCenter).toBe(true)
  gestures.update(clock.deliver(captured(1260,pose(.135)),1480))
  expect(gestures.sample(1500).forward).toBe(1)
  expect(gestures.sample(1546)).toMatchObject({status:'lost',forward:0,fire:false,interact:false})
  expect(gestures.update(clock.deliver(captured(1550,pose(.135)),1860))).toMatchObject({status:'lost',forward:0})
})
