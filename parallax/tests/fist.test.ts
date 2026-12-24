import { describe, expect, it } from 'vitest'
import { createFistDetector, type Frame, type LightEvent, type FistOptions } from '../tactical/client/fist'
import type { Landmark } from '../src/tracking'

const ASPECT = 4 / 3, S = .12 // wrist to middle knuckle, in frame heights
let seed = 1
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const gauss = (sd: number) => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()) * sd

type Pose = {
  x?: number; y?: number            // palm centre, mirrored frame coords (what the player sees)
  o?: number | number[]             // openness, or one value per finger
  roll?: number                     // degrees from upright
  size?: number
}
/** A 21-point hand whose openness is exactly `o` before noise. */
function hand({ x = .66, y = .6, o = 1.8, roll = 0, size = S }: Pose = {}, noise = .004): Landmark[] {
  const ratios = Array.isArray(o) ? o : [o, o, o, o]
  const local: [number, number][] = Array.from({ length: 21 }, () => [0, 0])
  const bases = [[-.42, -.93], [0, -1], [.38, -.95], [.7, -.82]]
  bases.forEach(([bx, by], f) => {
    const mcp = 5 + f * 4
    for (let j = 0; j < 4; j++) {
      const k = 1 + (ratios[f] - 1) * j / 3
      local[mcp + j] = [bx * k, by * k]
    }
  })
  for (let j = 1; j <= 4; j++) local[j] = [-.3 - .15 * j, -.2 - .12 * j]
  const palm = [0, 5, 9, 13, 17].reduce((a, i) => [a[0] + local[i][0] / 5, a[1] + local[i][1] / 5], [0, 0])
  const c = Math.cos(roll * Math.PI / 180), s = Math.sin(roll * Math.PI / 180)
  return local.map(([lx, ly]) => {
    const dx = (lx - palm[0]) * size, dy = (ly - palm[1]) * size
    return {
      x: 1 - x + (dx * c - dy * s) / ASPECT + gauss(noise),
      y: y + dx * s + dy * c + gauss(noise),
      z: 0,
    }
  })
}

type Script = (t: number) => Landmark[][]
/** Run a script of `ms` milliseconds at `fps`, with timestamp jitter and dropped frames. */
function run(script: Script, ms: number, { fps = 30, jitter = 4, drop = 0, world = false, options = {} as FistOptions, detector = createFistDetector(options), start = 1000 } = {}) {
  const events: (LightEvent & { at: number })[] = []
  let frames = 0
  for (let t = 0; t <= ms; t += 1000 / fps) {
    if (drop && random() < drop) continue
    const time = start + t + (random() - .5) * 2 * jitter
    const hands = script(t), frame: Frame = { time, hands, world: world ? hands : undefined, sourceWidth: 640, sourceHeight: 480 }
    for (const event of detector.push(frame)) events.push({ ...event, at: t })
    frames++
  }
  return { events, detector, frames }
}
const bursts = (events: (LightEvent & { at: number })[]) =>
  events.filter(e => e.type === 'burst') as (Extract<LightEvent, { type: 'burst' }> & { at: number })[]
const ramp = (t: number, from: number, to: number, a: number, b: number) =>
  from + (to - from) * Math.max(0, Math.min(1, (t - a) / (b - a)))
/** open hand, close at 300, hold, snap open at `at` over `snap` ms */
const snap = (at = 900, snapMs = 60, pose: Pose = {}, noise = .004): Script => t =>
  [hand({ ...pose, o: t < 300 ? 1.8 : t < at ? 1.0 : ramp(t, 1.0, 1.85, at, at + snapMs) }, noise)]

function measureSnaps(fps: number, count: number, extra: { drop?: number; jitter?: number; noise?: number } = {}) {
  let fired = 0, early = 0, doubles = 0
  const late: number[] = []
  for (let i = 0; i < count; i++) {
    seed = 77 + i * 13
    const at = 800 + Math.floor(random() * 600), length = 20 + random() * 90
    // first frame time on which the true openness is past the open threshold
    const crossing = at + length * (1.45 - 1.0) / .85
    const { events } = run(snap(at, length, { o: 0, x: .5 + random() * .2 }, extra.noise ?? .004), at + 700, { fps, ...extra })
    const shots = bursts(events)
    if (shots.length) fired++
    if (shots.length > 1) doubles++
    if (shots[0]) {
      if (shots[0].at < at) early++
      late.push(shots[0].at - crossing)
    }
  }
  late.sort((a, b) => a - b)
  return { fired, early, doubles, median: late[late.length >> 1], p95: late[Math.floor(late.length * .95)], max: late[late.length - 1] }
}

/** Ten minutes of things that are not a fist opening. */
function idle(kind: string): Script {
  return t => {
    const s = t / 1000
    switch (kind) {
      case 'waving': return [hand({ x: .6 + .2 * Math.sin(s * 9), y: .5, o: 1.75 + .15 * Math.sin(s * 5), roll: 25 * Math.sin(s * 9) })]
      case 'pointing': return [hand({ x: .6 + .1 * Math.sin(s), o: Math.sin(s * 1.7) > 0 ? [1.9, 1.0, 1.0, 1.0] : 1.8 })]
      case 'pinching': return [hand({ o: Math.sin(s * 4) > 0 ? [1.3, 1.85, 1.85, 1.85] : 1.8 })]
      case 'scratching': return [hand({ x: .55 + .03 * Math.sin(s * 17), y: .35 + .03 * Math.sin(s * 23), o: 1.45 + .15 * Math.sin(s * 13), roll: 40 })]
      case 'dropouts': return Math.sin(s * 3.1) > .4 ? [] : [hand({ o: 1.6 + .3 * Math.sin(s * 2) })]
      case 'relaxed two hands': return [hand({ x: .34, y: .7, o: 1.5 + .1 * Math.sin(s) }), hand({ x: .66, y: .7, o: 1.45 + .1 * Math.cos(s * 1.3) })]
      default: return [hand({ o: 1.0 })]
    }
  }
}

describe('lock and go', () => {
  const TAN = Math.tan(36 * Math.PI / 180)
  const aimAt = (x: number, y: number) => { const yaw = Math.atan((x * 2 - 1) * TAN * 16 / 9); return { yaw, pitch: Math.atan((1 - y * 2) * TAN * Math.cos(yaw)) } }
  const there = { options: { targets: () => [aimAt(.66, .45)] } }
  const resting = (pose: object = {}) => () => [hand({ x: .66, y: .45, ...pose })]

  it('lights what an open hand rests on, once, after about half a second', () => {
    const { events } = run(resting(), 3000, there)
    const shots = bursts(events)
    expect(shots).toHaveLength(1)
    expect(shots[0]).toMatchObject({ by: 'lock', tier: 'lance', aim: aimAt(.66, .45) })
    expect(shots[0].at).toBeGreaterThanOrEqual(400)
    expect(shots[0].at).toBeLessThan(800)
  })

  it('does nothing with nothing under the hand, with the hand closed, or with a hand on the move', () => {
    expect(bursts(run(resting({ x: .3 }), 3000, there).events)).toHaveLength(0)
    expect(bursts(run(resting(), 3000).events)).toHaveLength(0)
    expect(bursts(run(resting({ o: 1.0 }), 3000, there).events)).toHaveLength(0)
    expect(bursts(run(t => [hand({ x: .66 + .1 * Math.sin(t / 100), y: .45 })], 3000, there).events)).toHaveLength(0)
  })

  it('bridges a short loss, still puts the shield up, and fires again only after the hand has left', () => {
    expect(bursts(run(t => t > 200 && t < 400 ? [] : resting()(), 1200, there).events)).toHaveLength(1)
    expect(run(resting(), 1200, there).events.some(e => e.type === 'shield' && e.on)).toBe(true)
    const there_and_back = (t: number) => [hand({ x: t > 1500 && t < 2500 ? .25 : .66, y: .45 })]
    expect(bursts(run(there_and_back, 4000, there).events)).toHaveLength(2)
  })
})

describe('what a throw can hit', () => {
  const TAN = Math.tan(36 * Math.PI / 180)
  const aimAt = (x: number, y: number) => { const yaw = Math.atan((x * 2 - 1) * TAN * 16 / 9); return { yaw, pitch: Math.atan((1 - y * 2) * TAN * Math.cos(yaw)) } }
  // world points so that the judge is asked; near it is switched off, far it can never be sure enough
  const thrown = (target: number) => bursts(run(snap(900, 60, { x: .66, y: .55 }), 1500, { world: true,
    detector: createFistDetector({ targets: () => [aimAt(target, .55)], config: { lockMs: 0, gate: 0, farGate: 2 } }) }).events)

  it('asks the judge to be surer of a throw with nothing near it', () => {
    expect(thrown(.66)).toHaveLength(1)
    expect(thrown(.1)).toHaveLength(0)
  })
})

describe('fist bursts', () => {
  it('fires every snap on the second open frame at 30 fps', () => {
    const r = measureSnaps(30, 100, { jitter: 4 })
    process.stdout.write(String(['30fps snaps', JSON.stringify(r)]) + "\n")
    expect([r.fired, r.early, r.doubles]).toEqual([100, 0, 0])
    expect(r.p95).toBeLessThan(100)
  })
  it('still fires at 15 fps, with dropped frames and heavier noise', () => {
    const slow = measureSnaps(15, 100, { jitter: 12 })
    const rough = measureSnaps(30, 100, { jitter: 12, drop: .2, noise: .006 })
    process.stdout.write(String(['15fps snaps', JSON.stringify(slow), '\nrough snaps', JSON.stringify(rough)]) + "\n")
    expect([slow.fired, slow.early, slow.doubles]).toEqual([100, 0, 0])
    expect(slow.p95).toBeLessThan(150)
    expect(rough.fired).toBeGreaterThanOrEqual(98)
    expect([rough.early, rough.doubles]).toEqual([0, 0])
  })
  it('charges into the tiers, and a quick fist still sparks', () => {
    for (const [hold, tier] of [[350, 'spark'], [1000, 'lance'], [1800, 'full']] as const) {
      expect(bursts(run(snap(300 + hold), 2600).events)[0]?.tier).toBe(tier)
    }
  })
  it('keeps the charge through one finger going wrong (occlusion)', () => {
    let fired = 0, falseShots = 0
    for (let i = 0; i < 50; i++) {
      seed = 500 + i
      const script: Script = t => {
        const o = t < 300 ? 1.8 : t < 1200 ? 1.0 : 1.85
        const finger = Math.floor(t / 33) % 4
        return [hand({ o: [0, 1, 2, 3].map(f => f === finger && random() < .2 ? o + (random() - .5) * .8 : o) })]
      }
      const shots = bursts(run(script, 1600).events)
      if (shots.some(s => s.at >= 1200)) fired++
      falseShots += shots.filter(s => s.at < 1200).length
    }
    process.stdout.write(String(['occlusion fired', fired, 'false', falseShots]) + "\n")
    expect(fired).toBeGreaterThanOrEqual(48)
    expect(falseShots).toBe(0)
  })
  it('does not fire in ten minutes each of things that are not the gesture', () => {
    const result: Record<string, number> = {}
    for (const kind of ['waving', 'pointing', 'pinching', 'scratching', 'dropouts', 'relaxed two hands', 'holding a fist']) {
      for (const fps of [30, 15]) {
        seed = 9
        result[`${kind} @${fps}`] = bursts(run(idle(kind), 600000, { fps, jitter: 8, drop: .03 }).events).length
      }
    }
    process.stdout.write(String(['false fires per 10 min', JSON.stringify(result)]) + "\n")
    expect(Object.values(result).every(n => n === 0)).toBe(true)
  })
  it('never fires on loss, forgives a short one, fizzles a long one', () => {
    const lost = (back: number, o: number): Script => t => t < 800 ? snap(9999)(t) : t < back ? [] : [hand({ o })]
    expect(bursts(run(lost(99999, 1.8), 2000).events)).toEqual([])
    expect(run(lost(99999, 1.8), 2000).events.map(e => e.type)).toEqual(['close', 'fizzle'])
    expect(bursts(run(lost(1050, 1.85), 2000).events)).toHaveLength(1)
    // blur may hide a charged fist for most of a second; much longer and it is gone
    expect(bursts(run(lost(1500, 1.85), 2000).events)).toHaveLength(1)
    expect(bursts(run(lost(2100, 1.85), 2600).events)).toEqual([])
  })
  it('gives to a receiver on a slow open, bursts at everyone else and on a snap', () => {
    const slow = snap(900, 900)
    const given = run(slow, 2400, { options: { receiver: () => true } }).events
    expect(bursts(given)).toEqual([])
    const open = given.filter(e => e.type === 'give').map(e => (e as { open: number }).open)
    expect(open.length).toBeGreaterThan(8)
    expect(open.at(-1)).toBeGreaterThan(.9)
    expect(bursts(run(slow, 2400).events)).toEqual([])  // not a throw
    expect(bursts(run(snap(), 1600, { options: { receiver: () => true } }).events)).toHaveLength(1)
  })
  it('joins two fists into one big burst, even if they then read as one hand', () => {
    const two = (at: number, merged: boolean): Script => t => {
      if (t < 300) return [hand({ x: .45 }), hand({ x: .55 })]
      if (t < at) return [hand({ x: .43, o: 1.0 }), hand({ x: .57, o: 1.0 })]
      return merged ? [hand({ x: .5, o: 1.9, size: .2 })] : [hand({ x: .4, o: 1.85 }), hand({ x: .6, o: 1.85 })]
    }
    for (const merged of [false, true]) {
      const shots = bursts(run(two(1600, merged), 2200).events)
      expect(shots.map(s => [s.hand, s.tier])).toEqual([['both', 'big']])
    }
  })
  it('still joins when tracking drops a frame or one fist now and then', () => {
    let frame = 0
    const { events } = run(t => {
      if (t < 300) return [hand({ x: .45 }), hand({ x: .55 })]
      if (t >= 1600) return [hand({ x: .4, o: 1.85 }), hand({ x: .6, o: 1.85 })]
      const fists = [hand({ x: .43, o: 1.0 }), hand({ x: .57, o: 1.0 })]
      return ++frame % 5 === 0 ? [] : frame % 7 === 0 ? [fists[0]] : fists
    }, 2200)
    expect(bursts(events).map(s => [s.hand, s.tier])).toEqual([['both', 'big']])
  })
  it('fires the big one when two fists read as one', () => {
    const merged = run(t => t < 300 ? [hand({ x: .5, o: 1.8 })] : t < 1600 ? [hand({ x: .5, o: 1.0, size: .09 })]
      : [hand({ x: .27, y: .48, o: 1.85, size: .16 }), hand({ x: .72, y: .5, o: 1.85, size: .15 })], 2400)
    expect(bursts(merged.events).map(s => [s.hand, s.tier])).toEqual([['both', 'big']])
  })
  it('needs clear intent: a raised hand, a held fist, a real throw', () => {
    // on the desk or lap, nothing a hand does counts
    expect(run(snap(900, 60, { y: .85 }), 1600).events).toEqual([])
    // closed for only a moment
    expect(run(snap(420), 1600).events).toEqual([])
    // a moving fist that reads as open for a single frame
    const spike = run(t => [hand({ x: .5 + .15 * Math.sin(t / 90), o: t < 300 ? 1.8 : Math.floor(t / 33.4) === 33 ? 1.85 : 1.0 })], 2000)
    expect(bursts(spike.events)).toEqual([])
    // raised hands say so, lowered ones do not
    for (const [y, ready] of [[.6, true], [.85, false]] as const) expect(run(() => [hand({ y })], 600).detector.state(1600).right.ready).toBe(ready)
  })
  it('never lets one hand be two, and calls the hand on the left the left one', () => {
    // the right hand rises from the lap while its size jumps about, then the left one joins it
    const { detector } = run(t => t < 600 ? [hand({ x: .8, y: ramp(t, .9, .6, 0, 500), size: Math.floor(t / 100) % 2 ? .12 : .2 })]
      : [hand({ x: .8 }), hand({ x: .2 })], 1200)
    const state = detector.state(2200)
    expect(state.right.at!.x).toBeCloseTo(.8, 1)
    expect(state.left.at!.x).toBeCloseTo(.2, 1)
    // a lone hand that was named for the side it came in on is renamed when the second one shows it wrong
    const crossed = run(t => t < 500 ? [hand({ x: ramp(t, .3, .8, 100, 500) })] : [hand({ x: .8 }), hand({ x: .2 })], 1200).detector.state(2200)
    expect(crossed.right.at!.x).toBeCloseTo(.8, 1)
    expect(crossed.left.at!.x).toBeCloseTo(.2, 1)
  })
  it('counts a side throw that hides the fist for a moment, and nothing when a hand just leaves', () => {
    // the fist sweeps outwards, is lost for 200 ms, and returns open further along its path
    const x = (t: number) => ramp(t, .5, .92, 600, 1100)
    const side = run(t => t > 850 && t < 1050 ? [] : [hand({ x: x(t), o: t < 300 ? 1.8 : t < 850 ? 1.0 : 1.85 })], 1600)
    expect(bursts(side.events)).toHaveLength(1)
    for (const gone of [1000, 1100]) {
      expect(bursts(run(t => t > gone ? [] : [hand({ x: x(t), o: t < 300 ? 1.8 : 1.0 })], 3200).events)).toEqual([])
    }
  })
  it('also shields for a palm lifted to forehead height, and ignores little shapes and passing fists on the face', () => {
    expect(run(t => [hand({ y: ramp(t, .85, .59, 300, 800), o: 1.85 })], 2000).events.filter(e => e.type === 'shield')).toHaveLength(1)
    // once the player's own hand is known, a much smaller shape cannot make a fist
    const speck = run(t => t < 600 ? [hand({ size: .14 })] : t < 1100 ? [] : [hand({ x: .5, y: .7, o: 1.0, size: .065 })], 2400)
    expect(speck.events.filter(e => e.type === 'close')).toEqual([])
    // flickering in and out over the face never becomes a fist; staying there does
    const flicker = run(t => Math.floor(t / 100) % 3 ? [] : [hand({ x: .5, y: .45, o: t < 300 ? 1.8 : 1.0 })], 3000)
    expect(flicker.events.filter(e => e.type === 'close')).toEqual([])
    expect(run(t => [hand({ x: .5, y: .45, o: t < 300 ? 1.8 : 1.0 })], 1200).events.filter(e => e.type === 'close')).toHaveLength(1)
  })
  it('raises a shield for a flat still upright palm and drops it on a fist', () => {
    const { events } = run(t => [hand({ y: .35, o: t < 1500 ? 1.85 : 1.0 })], 2000)
    const shield = events.filter(e => e.type === 'shield')
    expect(shield.map(e => (e as { on: boolean }).on)).toEqual([true, false])
    expect(shield[0].at).toBeLessThan(600)
    // resting open at chest or mid height, or tipped over, is not a shield, however long it sits there
    for (const pose of [{ y: .75 }, { y: .6 }, { y: .53 }, { roll: 60 }]) expect(run(() => [hand({ o: 1.85, y: .35, ...pose })], 6000).events).toEqual([])
    expect(run(t => [hand({ o: 1.85, y: .35, x: .5 + .2 * Math.sin(t / 150) })], 1500).events).toEqual([])
  })
  it('aims where the hand was just before it opened, and snaps to a chest', () => {
    // straight through the hand's place on a 16:9 screen
    const at = bursts(run(snap(900, 40, { x: .77 }), 1500).events)[0].aim
    expect(at.yaw * 180 / Math.PI).toBeCloseTo(35, -1)
    expect(at.pitch * 180 / Math.PI).toBeCloseTo(-7, -1)
    const chest = { yaw: at.yaw + .1, pitch: 0 }
    expect(bursts(run(snap(900, 40, { x: .77 }), 1500, { options: { targets: () => [chest] } }).events)[0].aim).toEqual(chest)
  })
  it('leans from the shoulders and reports time since a hand was seen', () => {
    const detector = createFistDetector()
    const body = (x: number) => {
      const p = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 }))
      p[0] = { x: 1 - x, y: .3, visibility: 1 }
      p[11] = { x: .65, y: .55, visibility: 1 }
      p[12] = { x: .35, y: .55, visibility: 1 }
      return [p]
    }
    const push = (t: number, x: number) => detector.push({ time: t, hands: t < 500 ? [hand()] : [], poses: body(x), sourceWidth: 640, sourceHeight: 480 })
    for (let t = 0; t < 600; t += 133) push(t, .5)
    push(700, .65)
    expect(detector.state(700).lean).toBe(1)
    push(800, .5)
    expect(detector.state(1500).lean).toBe(0)
    expect(detector.state(1500).lostMs).toBeGreaterThan(900)
  })
})

// last in the file: the noise is one shared stream, and a test added higher up would shift it under the others
describe('both fists', () => {
  it('joins fists held side by side, one of them read as half closed, and not fists held apart', () => {
    const pair = (left: number, o: number): Script => t => t < 300 ? [hand({ x: left }), hand({ x: 1 - left })]
      : t < 1600 ? [hand({ x: left, o: 1.0 }), hand({ x: 1 - left, o })] : [hand({ x: left - .03, o: 1.85 }), hand({ x: 1.03 - left, o: 1.85 })]
    for (const o of [1.0, 1.42]) expect(bursts(run(pair(.38, o), 2200).events).map(s => [s.hand, s.tier])).toEqual([['both', 'big']])
    expect(bursts(run(pair(.27, 1.0), 2200).events).map(s => s.hand).sort()).toEqual(['left', 'right'])
  })
})
