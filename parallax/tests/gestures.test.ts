import { describe, expect, it } from 'vitest'
import { Gestures } from '../src/gestures'

// Positions are specified as seen in a selfie mirror. The actual model receives
// unmirrored frames, with the player's anatomical right wrist at index 16.
function point(x: number, y: number, visibility = 1) {
  return { x: 1 - x, y, z: 0, visibility }
}

type PoseOptions = {
  x?: number
  y?: number
  width?: number
  left?: [number, number]
  right?: [number, number]
  leg?: 'left' | 'right'
}

function pose({ x = 0.5, y = 0.4, width = 0.24, left, right, leg }: PoseOptions = {}) {
  const points = Array.from({ length: 33 }, () => point(x, y, 0))
  points[0] = point(x, y - 0.64 * width)
  points[11] = point(x - width / 2, y)
  points[12] = point(x + width / 2, y)
  points[15] = left ? point(...left) : point(x - width * 0.56, y + width * 1.48)
  points[16] = right ? point(...right) : point(x + width * 0.56, y + width * 1.48)
  points[23] = point(x - 0.3 * width, y + width)
  points[24] = point(x + 0.3 * width, y + width)
  points[25] = point(x - 0.32 * width, y + (leg === 'left' ? 1.65 : 2.04) * width)
  points[26] = point(x + 0.32 * width, y + (leg === 'right' ? 1.65 : 2.04) * width)
  return points
}

function hand(x: number, y: number, closed: boolean) {
  const points = Array.from({ length: 21 }, () => point(x, y - 0.03))
  points[0] = point(x, y)
  points[4] = point(x - (closed ? 0.007 : 0.065), y - 0.105)
  points[5] = point(x - 0.022, y - 0.052)
  points[8] = point(x, y - 0.105)
  points[9] = point(x, y - 0.062)
  points[17] = point(x + 0.03, y - 0.045)
  return points
}

function simulator() {
  const controls = new Gestures()
  let now = 0
  return {
    controls,
    tick(poses = [pose()], hands: ReturnType<typeof hand>[] = [], dt = 66) {
      now += dt
      return controls.update({ time: now, poses, hands })
    },
    sample(delay = 0) { return controls.sample(now + delay) },
    lock(player = pose(), dt = 66) {
      for (let i = 0; i < 1300 / dt + 1; i++) this.tick([player], [], dt)
      expect(this.sample().status).toBe('locked')
    },
  }
}

function expectStopped(state: ReturnType<Gestures['sample']>) {
  expect(state).toMatchObject({
    forward: 0, strafe: 0, turn: 0, look: 0,
    run: false, fire: false, interact: false,
  })
}

describe('calibration and continuous player lock', () => {
  it('coaches in mirror coordinates without moving the lock or crediting a bad frame', () => {
    const sim=simulator()
    for(const [player,cue] of [
      [pose({x:.24}),'right'], [pose({x:.74}),'left'], [pose({y:.78}),'low'],
      [pose({width:.08}),'closer'],[pose({width:.83}),'back'],
      [pose({right:[.64,.31]}),'rest'],[pose(),'hold'],
    ] as const){
      const state=sim.tick([player])
      expect(state.framing).toBe(cue)
      expect(state.progress).toBe(0)
      expectStopped(state)
    }
    expect(sim.tick([pose({x:.29}),pose({x:.84})]).framing).toBeUndefined()
    expect(sim.tick([]).framing).toBeUndefined()
    sim.lock()
    expect(sim.sample().framing).toBeUndefined()
  })

  it('requires a stable, centered, neutral player', () => {
    const sim = simulator()
    for (let i = 0; i < 22; i++) {
      expect(sim.tick([pose({ x: 0.21 })]).progress).toBe(0)
      expect(sim.tick([pose({ left: [0.37, 0.29] })]).progress).toBe(0)
    }
    for (let i = 0; i < 22; i++) {
      expect(sim.tick([pose({ x: i % 2 ? 0.45 : 0.55 })]).status).toBe('calibrating')
    }
    sim.lock()
    expect(sim.sample().progress).toBe(1)
    expectStopped(sim.sample())
    sim.controls.reset()
    expect(sim.sample().status).toBe('calibrating')
  })

  it('does not require visible wrists, hips, or fitted clothes to calibrate', () => {
    const sim = simulator()
    const seated = pose({ width: 0.39, y: 0.46 })
    for (const i of [15, 16, 23, 24, 25, 26]) seated[i].visibility = 0
    sim.lock(seated, 125)
    expectStopped(sim.sample())
    expect(sim.sample().right).toBeNull()
  })

  it('tracks the center player regardless of detection order and rejects a background takeover', () => {
    const sim = simulator()
    const bystander = pose({ x: 0.19, width: 0.15, left: [0.1, 0.27] })
    for (let i = 0; i < 24; i++) {
      const people = [bystander, pose()]
      sim.tick(i % 2 ? people : people.reverse())
    }
    expect(sim.sample().status).toBe('locked')
    expectStopped(sim.sample())
    expect(sim.tick([bystander]).status).toBe('lost')
    expectStopped(sim.sample())
    expect(sim.tick([pose({ width: 0.135, left: [0.4, 0.26] })]).status).toBe('lost')
    expectStopped(sim.sample())
  })

  it('will not lock onto two people at center and suspends commands if paths cross', () => {
    const sim = simulator()
    const pair = [pose({ x: 0.43 }), pose({ x: 0.58 })]
    for (let i = 0; i < 19; i++) expect(sim.tick(pair).status).toBe('ambiguous')
    sim.lock()
    expect(sim.tick(pair).status).toBe('ambiguous')
    expectStopped(sim.tick([pose({ left: [0.38, 0.28] })]))
    expect(sim.sample().hint).toMatch(/recalibrate/i)
    sim.controls.reset()
    sim.lock()
  })

  it('drops all motion on one missing frame, allows a short interruption, then requires explicit reset', () => {
    const sim = simulator()
    sim.lock()
    expect(sim.tick([pose({ left: [0.36, 0.35] })]).forward).toBeGreaterThan(0)
    expectStopped(sim.tick([]))
    expect(sim.tick().status).toBe('locked')
    expectStopped(sim.sample(350))
    expect(sim.sample(350).status).toBe('lost')
    expectStopped(sim.tick([pose({ left: [0.39, 0.28] })], [], 1100))
    expect(sim.sample().hint).toMatch(/recalibrate/i)
    expect(sim.tick().status).toBe('lost')
    sim.controls.reset()
    sim.lock()
  })

  it('rejects invalid landmarks and out-of-order frames', () => {
    const sim = simulator()
    sim.lock()
    const malformed = pose()
    malformed[11].x = Number.NaN
    expect(sim.tick([malformed]).status).toBe('lost')
    expectStopped(sim.controls.update({ time: 2, poses: [pose({ left: [0.4, 0.21] })], hands: [] }))
  })
})

describe('motion and arm projection', () => {
  it('walks, runs and stops on lowering the left hand', () => {
    const sim = simulator()
    sim.lock()
    expect(sim.tick([pose({ left: [0.37, 0.39] })])).toMatchObject({ forward: 1, run: false })
    expect(sim.tick([pose({ left: [0.37, 0.18] })])).toMatchObject({ forward: 1, run: true })
    expectStopped(sim.tick())
  })

  it('uses a deliberate cross-body reach for interaction, suppressing walk and step', () => {
    const sim = simulator()
    sim.lock()
    const reach = pose({ left: [0.611, 0.41], leg: 'left' })
    expectStopped(sim.tick([reach]))
    sim.tick([reach])
    sim.tick([reach])
    expect(sim.tick([reach])).toMatchObject({ interact: true, forward: 0, run: false })
    expectStopped(sim.tick())
  })

  it('supports stepping with knees visible and decays each step without re-triggering when held', () => {
    const sim = simulator()
    sim.lock()
    const step = pose({ leg: 'left' })
    expect(sim.tick([step]).forward).toBeGreaterThan(0)
    for (let i = 0; i < 10; i++) sim.tick([step])
    expectStopped(sim.sample())
    expect(sim.tick([pose({ leg: 'right' })]).forward).toBeGreaterThan(0)
  })

  it('mirrors lean direction and stays still in a small dead zone', () => {
    const sim = simulator()
    sim.lock()
    expectStopped(sim.tick([pose({ x: 0.515 })]))
    for (let i = 0; i < 4; i++) sim.tick([pose({ x: 0.565 })])
    expect(sim.sample().strafe).toBeGreaterThan(0.2)
    expectStopped(sim.tick())
    for (let i = 0; i < 4; i++) sim.tick([pose({ x: 0.449 })])
    expect(sim.sample().strafe).toBeLessThan(-0.1)
  })

  it('projects visible wrists, smooths aim, and uses screen edges to turn and look', () => {
    const sim = simulator()
    sim.lock()
    sim.tick([pose({ right: [0.62, 0.36] })])
    const edge = pose({ right: [0.835, 0.16] })
    const first = sim.tick([edge])
    for (let i = 0; i < 6; i++) sim.tick([edge])
    const aimed = sim.sample()
    expect(aimed.right?.x).toBeCloseTo(0.835, 2)
    expect(aimed.right?.y).toBeCloseTo(0.16, 2)
    expect(aimed.aimX).toBeGreaterThan(first.aimX)
    expect(aimed.aimY).toBeLessThan(0.15)
    expect(aimed.turn).toBeGreaterThan(0.5)
    expect(aimed.look).toBeLessThan(-0.5)
    expectStopped(sim.tick())
    expect(sim.sample().aimX).toBe(0.5)
  })

  it('requires an owned right hand that opened before pinching and stops when the hand disappears', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ right: [0.62, 0.34] })
    const open = hand(0.62, 0.34, false), pinch = hand(0.62, 0.34, true)
    expect(sim.tick([person], [pinch]).fire).toBe(false)
    expect(sim.tick([person], [open]).fire).toBe(false)
    expect(sim.tick([person], [hand(0.31, 0.35, true), pinch]).fire).toBe(true)
    expect(sim.sample().right?.pinch).toBe(true)
    expect(sim.tick([person], [open]).fire).toBe(false)
    expect(sim.tick([person], [pinch]).fire).toBe(true)
    expect(sim.tick([person], []).fire).toBe(false)
    expect(sim.tick([person], [pinch]).fire).toBe(false)
    expect(sim.tick([person], [hand(0.2, 0.27, true)]).fire).toBe(false)
  })

  it('ignores a pinching bystander hand or a wrist with insufficient confidence', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ right: [0.62, 0.34] })
    const bystander = pose({ x: 0.81, width: 0.13, left: [0.63, 0.34] })
    sim.tick([person], [hand(0.62, 0.34, false)])
    expect(sim.tick([person, bystander], [hand(0.63, 0.34, true)]).fire).toBe(false)
    person[16].visibility = 0.1
    expect(sim.tick([person], [hand(0.62, 0.34, true)]).right).toBeNull()
    expectStopped(sim.sample())
  })
})

describe('landmark confidence and jitter', () => {
  it('supports the absent or zero visibility field of MediaPipe hand landmarks', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ right: [0.62, 0.34] })
    const zero = (closed: boolean) => hand(0.62, 0.34, closed).map(p => ({ ...p, visibility: 0 }))
    sim.tick([person], [zero(false)])
    expect(sim.tick([person], [zero(true)]).fire).toBe(true)
  })

  it('preserves a held pinch through small measurement noise, but stops on an open hand', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ right: [0.62, 0.34] })
    const open = hand(0.62, 0.34, false), closed = hand(0.62, 0.34, true)
    const halfway = hand(0.62, 0.34, true)
    halfway[4] = point(0.598, 0.235)
    sim.tick([person], [open])
    expect(sim.tick([person], [halfway]).fire).toBe(false)
    expect(sim.tick([person], [closed]).fire).toBe(true)
    expect(sim.tick([person], [halfway]).fire).toBe(true)
    expect(sim.tick([person], [open]).fire).toBe(false)
  })

  it('mirrors a left pinch for display without tagging or arming the right hand', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ left: [0.38, 0.49], right: [0.62, 0.34] })
    const tracked = sim.tick([person], [hand(0.38, 0.49, true), hand(0.62, 0.34, true)])
    expect(tracked.left?.pinch).toBe(true)
    expect(tracked.fire).toBe(false)
  })

  it('rejects corrupt points, multiple nearby hands, and pinches after a tracking gap', () => {
    const sim = simulator()
    sim.lock()
    const person = pose({ right: [0.62, 0.34] })
    const open = hand(0.62, 0.34, false), close = hand(0.62, 0.34, true)
    const corrupt = hand(0.62, 0.34, true)
    corrupt[4].x = Number.NaN
    sim.tick([person], [open])
    expect(sim.tick([person], [corrupt]).fire).toBe(false)
    sim.tick([person], [open])
    expect(sim.tick([person], [close, hand(0.625, 0.36, true)]).fire).toBe(false)
    sim.tick([person], [open])
    expect(sim.tick([person], [close]).fire).toBe(true)
    expectStopped(sim.sample(400))
    expect(sim.tick([person], [close], 410).fire).toBe(false)
  })
})

describe('current subject and adversarial crossings', () => {
  it('exposes only the current measured player, never another detection or the calibration anchor', () => {
    const sim = simulator()
    expect(sim.controls.subject).toBeUndefined()
    expect(sim.controls.primaryIsCenter).toBe(false)
    const start = pose({ x: 0.6 })
    sim.lock(start)
    expect(sim.controls.subject).toBe(start)
    expect(sim.controls.primaryIsCenter).toBe(true)
    const lean = pose({ x: 0.65 })
    expect(sim.tick([pose({ x: 0.18 }), lean]).status).toBe('locked')
    expect(sim.controls.subject).toBe(lean)
    expect(sim.controls.primaryIsCenter).toBe(false)
    sim.tick([start])
    expect(sim.controls.primaryIsCenter).toBe(true)
    expectStopped(sim.sample(310))
    expect(sim.controls.subject).toBeUndefined()
    expect(sim.controls.primaryIsCenter).toBe(false)
    sim.controls.reset()
    expect(sim.controls.subject).toBeUndefined()
  })

  it('detects a partial face, shoulder, or hip crossing even when no complete second torso is measurable', () => {
    for (const i of [0, 11, 23]) {
      const sim = simulator()
      const partial = pose({ x: 0.56 })
      for (let j = 0; j < partial.length; j++) if (j !== i) partial[j].visibility = 0
      expect(sim.tick([partial, pose()]).status).toBe('ambiguous')
      sim.lock()
      const player = pose({ left: [0.38, 0.3] })
      expect(sim.tick([player]).forward).toBe(1)
      const collision = sim.tick([player, partial])
      expect(collision.status).toBe('ambiguous')
      expect(collision.hint).toMatch(/recalibrate/i)
      expectStopped(collision)
      expect(sim.controls.primaryIsCenter).toBe(false)
      expect(sim.controls.subject).toBeUndefined()
      expectStopped(sim.tick([player]))
    }
  })

  it('cannot transfer a lock to a similar torso with a different body shape at exactly the same location', () => {
    const sim = simulator()
    sim.lock()
    const replacement = pose({ width: 0.237, left: [0.35, 0.22] })
    replacement[23] = point(0.38, 0.79)
    replacement[24] = point(0.62, 0.79)
    const state = sim.tick([replacement])
    expectStopped(state)
    expect(sim.controls.primaryIsCenter).toBe(false)
    expect(sim.controls.subject).toBeUndefined()
    expectStopped(sim.tick([replacement]))
    expect(sim.sample().hint).toMatch(/recalibrate/i)
  })

  it('will not hand off to a similarly sized onlooker after the original vanishes', () => {
    const sim = simulator()
    sim.lock()
    const other = pose({ x: 0.79, width: 0.235 })
    expect(sim.tick([other, pose()]).status).toBe('locked')
    expectStopped(sim.tick([other]))
    const substitute = pose({ x: 0.5, width: 0.235 })
    expectStopped(sim.tick([substitute]))
    expect(sim.controls.subject).toBeUndefined()
    expect(sim.sample().hint).toMatch(/recalibrate/i)
    expectStopped(sim.tick([pose({ left: [0.36, 0.26] })]))
  })

  it('rejects a shifted or gesturing candidate during recovery, then permits only an unambiguous return', () => {
    const sim = simulator()
    sim.lock()
    expectStopped(sim.tick([]))
    expect(sim.tick([pose({ x: 0.541 })]).status).toBe('lost')
    expect(sim.controls.primaryIsCenter).toBe(false)
    expect(sim.tick([pose({ left: [0.38, 0.32] })]).status).toBe('lost')
    const returned = pose()
    expect(sim.tick([returned]).status).toBe('locked')
    expect(sim.controls.subject).toBe(returned)
    expect(sim.controls.primaryIsCenter).toBe(true)
  })

  it('discards delayed results that were already stale at the last render', () => {
    const sim = simulator()
    sim.lock()
    expectStopped(sim.sample(580))
    expect(sim.tick([pose()], [], 70).status).toBe('lost')
    expect(sim.controls.subject).toBeUndefined()
    expect(sim.controls.primaryIsCenter).toBe(false)
  })
})

describe('a nearby detection disappearing between frames', () => {
  it('allows normal jitter if the other player leaves, but rejects a simultaneous position jump', () => {
    const sim = simulator()
    sim.lock()
    const bystander = pose({ x: 0.79, width: 0.238 })
    sim.tick([pose(), bystander])
    const stationary = pose({ x: 0.509 })
    expect(sim.tick([stationary]).status).toBe('locked')
    expect(sim.controls.subject).toBe(stationary)
    sim.tick([bystander, pose()])
    const shifted = pose({ x: 0.552, width: 0.239, left: [0.36, 0.32] })
    const state = sim.tick([shifted])
    expectStopped(state)
    expect(state.status).toBe('ambiguous')
    expect(sim.controls.subject).toBeUndefined()
    expect(sim.tick([shifted]).hint).toMatch(/recalibrate/i)
  })
})

// Normalized upper-body measurements from the right subject in the local
// walking-pair calibration fixture, recorded at 12 Hz. No image is required.
function standingFixture() {
  const points = pose()
  for (const p of points) p.visibility = 0
  for (const [i, x, y, visibility] of [
    [0, 0.489, 0.105, 1], [11, 0.583, 0.183, 1], [12, 0.467, 0.188, 1],
    [15, 0.583, 0.358, 0.984], [16, 0.384, 0.356, 0.981],
  ]) points[i] = { x, y, visibility, z: 0 }
  return points
}

describe('initial neutral calibration with intermittent detections', () => {
  it('counts only detected frames at 12 Hz and acquires the standing subject within 1.4 seconds', () => {
    const sim = simulator()
    const dt = 1000 / 12
    const missed = new Set([3, 4, 9, 13])
    let observed = 0
    for (let i = 0; i <= 16; i++) {
      const state = sim.tick(missed.has(i) ? [] : [standingFixture()], [], dt)
      if (i > 0 && !missed.has(i)) observed += dt
      expect(state.progress).toBeCloseTo(Math.min(observed / 950, 1))
      expectStopped(state)
      if (observed < 950) {
        expect(state.status).toBe('calibrating')
        expect(sim.controls.subject).toBeUndefined()
      }
    }
    expect(sim.sample().status).toBe('locked')
    expect(sim.tick([]).status).toBe('lost')
    expect(sim.controls.subject).toBeUndefined()
  })

  it('expires progress on three consecutive misses or a long absence', () => {
    const sim = simulator()
    for (let i = 0; i < 8; i++) sim.tick()
    const credited = sim.sample().progress
    expect(credited).toBeGreaterThan(0)
    expect(sim.tick([]).progress).toBe(credited)
    expect(sim.tick([]).progress).toBe(credited)
    expect(sim.tick([]).progress).toBe(0)
    expect(sim.tick().progress).toBe(0)
    sim.tick()
    expect(sim.tick([]).progress).toBeGreaterThan(0)
    expect(sim.tick([pose()], [], 520).progress).toBe(0)
  })

  it('does not combine neutral time across a replacement, overlap, or raised arm', () => {
    const substitute = pose()
    substitute[23] = point(0.38, 0.79)
    substitute[24] = point(0.62, 0.79)
    for (const changed of [[substitute], [pose({ x: 0.57 })], [pose(), pose({ x: 0.6 })],
      [pose({ right: [0.62, 0.28] })], [pose({ x: 0.25 })]]) {
      const sim = simulator()
      for (let i = 0; i < 12; i++) sim.tick()
      expect(sim.tick([]).progress).toBeGreaterThan(0.7)
      const result = sim.tick(changed)
      expect(result.progress).toBe(0)
      expect(result.status).not.toBe('locked')
      expectStopped(result)
    }
  })
})
