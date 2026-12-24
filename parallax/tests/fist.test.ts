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
function run(script: Script, ms: number, { fps = 30, jitter = 4, drop = 0, world = false, seen = undefined as Frame['seen'], options = {} as FistOptions, detector = createFistDetector(options), start = 1000 } = {}) {
  const events: (LightEvent & { at: number })[] = []
  let frames = 0
  for (let t = 0; t <= ms; t += 1000 / fps) {
    if (drop && random() < drop) continue
    const time = start + t + (random() - .5) * 2 * jitter
    const hands = script(t), frame: Frame = { time, hands, world: world ? hands : undefined, seen, sourceWidth: 640, sourceHeight: 480 }
    for (const event of detector.push(frame)) events.push({ ...event, at: t })
    frames++
  }
  return { events, detector, frames }
}
const bursts = (events: (LightEvent & { at: number })[]) =>
  events.filter(e => e.type === 'burst') as (Extract<LightEvent, { type: 'burst' }> & { at: number })[]
const ramp = (t: number, from: number, to: number, a: number, b: number) =>
  from + (to - from) * Math.max(0, Math.min(1, (t - a) / (b - a)))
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

const TAN = Math.tan(36 * Math.PI / 180)
const aimAt = (x: number, y: number) => { const yaw = Math.atan((x * 2 - 1) * TAN * 16 / 9); return { yaw, pitch: Math.atan((1 - y * 2) * TAN * Math.cos(yaw)) } }
const there = () => ({ options: { targets: () => [aimAt(.66, .45)] } })
const resting = (pose: object = {}) => () => [hand({ x: .66, y: .45, ...pose })]
/** Palm out, a fist from 900 to `open` ms, then the palm again. */
const squeeze = (open: number): Script => t => [hand({ x: .66, y: .45, o: t < 900 ? 1.85 : t < open ? 1.0 : 1.85 })]

describe('the open palm', () => {
  it('shoots what it rests on after under half a second, and goes on in a steady beat', () => {
    const shots = bursts(run(resting(), 3100, there()).events)
    expect(shots.length).toBe(4)
    expect(shots[0]).toMatchObject({ by: 'lock', tier: 'lance', aim: aimAt(.66, .45) })
    expect(shots[0].at).toBeGreaterThan(420)
    expect(shots[0].at).toBeLessThan(600)
    for (let i = 1; i < shots.length; i++) expect(shots[i].at - shots[i - 1].at).toBeCloseTo(800, -2)
  })
  it('never fires with nothing under it, closed, on the move, low, or turned edge on', () => {
    expect(run(resting(), 3000).events).toEqual([])
    expect(bursts(run(resting(), 3000, { options: { targets: () => [aimAt(.2, .45)] } }).events)).toEqual([])
    expect(bursts(run(resting({ o: 1.0 }), 3000, there()).events)).toEqual([])
    expect(bursts(run(t => [hand({ x: .66 + .16 * Math.sin(t / 200), y: .45 })], 4000, there()).events)).toEqual([])
    expect(bursts(run(resting({ y: .95 }), 3000, { options: { targets: () => [aimAt(.66, .95)] } }).events)).toEqual([])
    const edge: Script = () => [hand({ x: .66, y: .45 }).map(p => ({ ...p, z: (p.x - .34) * 2 }))]
    expect(bursts(run(edge, 3000, { ...there(), world: true }).events)).toEqual([])
  })
  it('reaches lower in the picture for something that is there', () => {
    expect(bursts(run(resting({ y: .86 }), 800, { options: { targets: () => [aimAt(.66, .86)] } }).events)).toHaveLength(1)
  })
  it('rides out a moment in which the hand is lost, but not a long one', () => {
    const gap = (from: number, to: number): Script => t => t > from && t < to ? [] : [hand({ x: .66, y: .45 })]
    expect(bursts(run(gap(250, 550), 800, there()).events)).toHaveLength(1)
    expect(bursts(run(gap(250, 1150), 1500, there()).events)).toEqual([])
  })
  it('takes a half-turned palm only when the light net also says it is open', () => {
    const turned: Script = () => [hand({ x: .66, y: .45 }).map(p => ({ ...p, z: p.x - .34 }))]
    const net = (open: number) => [{ x: .34, y: .45, size: S, p: [.05, .05, open] }]
    expect(bursts(run(turned, 900, { ...there(), world: true }).events)).toEqual([])
    expect(bursts(run(turned, 900, { ...there(), world: true, seen: net(.2) }).events)).toEqual([])
    expect(bursts(run(turned, 900, { ...there(), world: true, seen: net(.9) }).events)).toHaveLength(1)
  })
  it('asks little of the hand while teaching, then takes that hand as it reads', () => {
    const turned: Script = () => [hand({ x: .66, y: .45 }).map(p => ({ ...p, z: (p.x - .34) * .9 }))]
    let taught = false // two hand sizes off the palm while teaching, under it afterwards
    const detector = createFistDetector({ targets: () => taught ? [aimAt(.66, .45)] : [{ ...aimAt(.84, .45), easy: true }] })
    const strict = createFistDetector({ targets: () => [aimAt(.66, .45)] })
    expect(bursts(run(turned, 900, { detector: strict, world: true }).events)).toEqual([])
    expect(bursts(run(turned, 900, { detector, world: true }).events)).toHaveLength(1)
    taught = true
    run(() => [], 1000, { detector, world: true, start: 2000 })
    expect(bursts(run(turned, 900, { detector, world: true, start: 7000 }).events)).toHaveLength(1)
  })
  it('stops when the hand closes or drops', () => {
    for (const after of [{ o: 1.0 }, { y: .9 }]) {
      const shots = bursts(run(t => [hand({ x: .66, y: .45, ...(t > 700 ? after : {}) })], 3000, there()).events)
      expect(shots).toHaveLength(1)
    }
  })
  it('says how far it has gathered, at what, and waits longer for a target that asks', () => {
    const lamp = { ...aimAt(.66, .45), gather: 1.5 }
    const { events, detector } = run(resting(), 800, { options: { targets: () => [lamp] } })
    expect(events).toEqual([])
    const g = detector.state(1800).gathering!()!
    expect(g.target).toBe(lamp)
    expect(g.hand).toBe('right')
    expect(g.k).toBeGreaterThan(.4)
    expect(g.k).toBeLessThan(.6)
    const shots = bursts(run(resting(), 2100, { options: { targets: () => [lamp] } }).events)
    expect(shots).toHaveLength(1)
    expect(shots[0].at).toBeGreaterThan(1490)
    expect(run(resting(), 800).detector.state(1800).gathering!()).toBeNull()
  })
  it('holds light while it is up, never a full fist worth', () => {
    const { detector } = run(resting(), 3000)
    expect(detector.state(4000).right.charge).toBeCloseTo(.85, 2)
  })
  it('does not shoot from a hand a place has taken for its own', () => {
    const detector = createFistDetector(there().options)
    run(resting(), 300, { detector })
    detector.hold('right', true)
    expect(bursts(run(resting(), 3000, { detector, start: 1300 }).events)).toEqual([])
  })
})

describe('the squeeze', () => {
  it('sends nothing by itself, and makes the next shot of the palm the big one', () => {
    expect(bursts(run(squeeze(1700), 2900).events)).toEqual([])
    const shots = bursts(run(squeeze(1700), 3300, there()).events)
    expect(shots[1]).toMatchObject({ tier: 'full' })
    expect(shots[1].by).toBeUndefined()
    expect(shots[2]).toMatchObject({ tier: 'lance', by: 'lock' })
  })
  it('is wider the longer it was held, and nothing for a blink of a fist', () => {
    expect(bursts(run(squeeze(2600), 3400, there()).events).find(e => !e.by)).toMatchObject({ tier: 'big' })
    expect(bursts(run(squeeze(1200), 2600, there()).events).filter(e => !e.by)).toEqual([])
  })
  it('sends the big one at once where anything may be given to, or the slow gift would answer first', () => {
    const shots = bursts(run(squeeze(1700), 2000, { options: { receiver: () => true } }).events)
    expect(shots[0]).toMatchObject({ tier: 'full' })
    expect(shots[0].at).toBeLessThan(1900)
  })
  it('says close when the fist is made, and fizzle when it is lost', () => {
    const { events } = run(t => t < 800 ? [hand({ o: t < 300 ? 1.8 : 1.0 })] : [], 3000)
    expect(events.map(e => e.type)).toEqual(['close', 'fizzle'])
  })
})

describe('the block', () => {
  const both = (y: number, o = 1.85, gap = .1): Script => t => t < 300 ? [hand({ x: .7, y: .7 }), hand({ x: .3, y: .7 })]
    : [hand({ x: .5 + gap, y, o }), hand({ x: .5 - gap, y, o })]
  const shields = (e: (LightEvent & { at: number })[]) => e.filter(x => x.type === 'shield') as (Extract<LightEvent, { type: 'shield' }> & { at: number })[]
  it('goes up for both hands before the face, open or closed, and stands between them', () => {
    for (const o of [1.85, 1.0]) {
      const { events, detector } = run(both(.4, o), 1500, { options: { targets: () => [aimAt(.6, .4)] } })
      expect(shields(events).map(e => [e.hand, e.on])).toEqual([['left', true], ['right', true]])
      expect(shields(events)[0].at).toBeLessThan(800)
      expect(shields(events)[0].aim.yaw).toBeCloseTo(0, 1)
      expect(detector.state(2500).left.shield).toBe(true)
      expect(bursts(events)).toEqual([])
    }
  })
  it('rides out a hand lost for a moment, and comes down when the hands do', () => {
    const lost: Script = t => t > 1000 && t < 1200 ? [hand({ x: .6, y: .4 })] : t < 2000 ? both(.4)(t) : [hand({ x: .7, y: .8 }), hand({ x: .3, y: .8 })]
    expect(shields(run(lost, 3000).events).map(e => e.on)).toEqual([true, true, false, false])
  })
  it('is not one hand, hands apart, or hands low as in talk', () => {
    expect(shields(run(() => [hand({ x: .5, y: .4 })], 2000).events)).toEqual([])
    expect(shields(run(both(.4, 1.85, .3), 2000).events)).toEqual([])
    expect(shields(run(both(.68), 2000).events)).toEqual([])
  })
})

describe('the reach', () => {
  const near = (a: { yaw: number }) => Math.abs(a.yaw - aimAt(.66, .45).yaw) < .2
  const gives = (e: (LightEvent & { at: number })[]) => e.filter(x => x.type === 'give') as (Extract<LightEvent, { type: 'give' }> & { at: number })[]
  it('gives to what asks for it, again and again, and never shoots it', () => {
    const { events } = run(resting(), 3000, { options: { receiver: near, targets: () => [aimAt(.66, .45)] } })
    expect(bursts(events)).toEqual([])
    const open = gives(events).map(e => e.open)
    expect(open[0]).toBeLessThan(.2)
    expect(open.filter(o => o === 1).length).toBeGreaterThan(1)
    expect(open.filter((o, i) => i && o < open[i - 1]).length).toBe(1)
  })
  it('sends a long one at a listed thing where anything may be given to', () => {
    const shots = bursts(run(resting(), 2000, { options: { receiver: () => true, targets: () => [aimAt(.66, .45)] } }).events)
    expect(shots).toHaveLength(1)
    expect(shots[0].at).toBeGreaterThan(1190)
    expect(shots[0].charge).toBeGreaterThanOrEqual(.95)
  })
})

describe('the rest', () => {
  it('does not fire, given something to fire at, in ten minutes of things that are not an open palm held to it', () => {
    for (const kind of ['waving', 'scratching', 'relaxed two hands']) {
      seed = 5
      expect(bursts(run(idle(kind), 600000, there()).events), kind).toEqual([])
    }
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
  it('takes no face for a hand, and still counts hands held before it', () => {
    // nose in the middle at .32, shoulders .36 wide
    const body = Array.from({ length: 33 }, () => ({ x: .5, y: .6, visibility: 1 }))
    body[0].y = .32; body[11].x = .68; body[12].x = .32
    const face = () => hand({ x: .52, y: .39, o: .95, size: .13 })
    const targets = () => [aimAt(.5, .39), aimAt(.78, .6)]
    const play = (script: Script, ms: number) => {
      const detector = createFistDetector({ targets }), shown = new Set<number>(), events: LightEvent[] = []
      for (let t = 0; t <= ms; t += 1000 / 30) {
        events.push(...detector.push({ time: 1000 + t, hands: script(t), body, sourceWidth: 640, sourceHeight: 480 }))
        const s = detector.state(1000 + t)
        shown.add(+s.left.present + +s.right.present)
      }
      return { shown: [...shown], events, last: detector.state(1000 + ms) }
    }
    // the face alone, 20 s
    const alone = play(() => [face()], 20000)
    expect(alone.shown).toEqual([0])
    expect(alone.events).toEqual([])
    // one hand up, the face read now and then as a second one, and once instead of it
    const one = play(t => {
      const n = Math.round(t * .03), up = hand({ x: .78, y: .6, size: .2 })
      return n % 40 === 39 ? [face()] : n % 7 < 3 ? [up, face()] : [up]
    }, 4000)
    expect(one.shown).toEqual([1])
    expect(one.events.some(e => e.type === 'burst' && Math.abs(e.aim.yaw - aimAt(.78, .6).yaw) > .1)).toBe(false)
    // two hands that come up from below and close in front of the face: the block
    const block = play(t => [-1, 1].map(side => hand({ x: .5 + side * .09, y: Math.max(.36, .7 - t / 3000), o: t < 1200 ? 1.8 : 1.1, size: .13 })), 2500)
    expect(block.last.left.shield && block.last.right.shield).toBe(true)
    // a face taken before the body was found is dropped once it is
    const late = createFistDetector()
    for (let i = 0; i < 60; i++) late.push({ time: 1000 + i * 33, hands: [face()], body: i < 30 ? undefined : body, sourceWidth: 640, sourceHeight: 480 })
    expect(late.state(2980).left.present || late.state(2980).right.present).toBe(false)
    // and an open palm that is simply there
    expect(play(() => [hand({ x: .5, y: .36, size: .13 })], 1000).last.left.present || play(() => [hand({ x: .5, y: .36, size: .13 })], 1000).last.right.present).toBe(true)
  })
  it('shows no second hand for a flicker, and a real one or a block within 0.15 s', () => {
    const one = hand({ x: .75, y: .6 }, 0), other = hand({ x: .25, y: .6 }, 0)
    /** The one hand from the start, the other on the frames `two` says: when were two first shown (ms)? */
    const firstTwo = (fps: number, two: (frame: number) => boolean) => {
      const detector = createFistDetector()
      for (let n = 0; n < 60; n++) {
        const t = 1000 + n * 1000 / fps
        detector.push({ time: t, hands: two(n) ? [one, other] : [one], sourceWidth: 640, sourceHeight: 480 })
        const s = detector.state(t)
        if (s.left.present && s.right.present) return n * 1000 / fps
      }
      return null
    }
    for (const fps of [30, 15]) {
      expect(firstTwo(fps, n => n % 10 === 5), `1 frame at ${fps}`).toBe(null)
      expect(firstTwo(fps, n => n % 10 === 5 || n % 10 === 6), `2 frames at ${fps}`).toBe(null)
      expect(firstTwo(fps, n => n >= 10)! - 10 * 1000 / fps, `real at ${fps}`).toBeLessThanOrEqual(150)
    }
    // on a camera of 6 frames a second: the second sighting, 167 ms after the first
    expect(firstTwo(6, n => n % 10 === 5)).toBe(null)
    expect(Math.round(firstTwo(6, n => n >= 10)! - 10 * 1000 / 6)).toBe(167)
    // one that holds for five frames (0.17 s) is believed, but goes as soon as it goes: never 0.3 s on screen
    let seen = 0
    const detector = createFistDetector()
    for (let n = 0; n < 60; n++) {
      detector.push({ time: 1000 + n * 1000 / 30, hands: n >= 10 && n < 15 ? [one, other] : [one], sourceWidth: 640, sourceHeight: 480 })
      const s = detector.state(1000 + n * 1000 / 30)
      seen += +(s.left.present && s.right.present)
    }
    expect(seen).toBeGreaterThan(0)
    expect(seen * 1000 / 30).toBeLessThan(300)
    // the block: both hands before the face at once
    for (const fps of [30, 15, 6]) {
      const events = run(() => [hand({ x: .42, y: .4 }), hand({ x: .58, y: .4 })], 1200, { fps, jitter: 0 }).events
      const up = events.find(e => e.type === 'shield' && e.on)!
      expect(up.at, `block at ${fps}`).toBeLessThanOrEqual(createFistDetector().config.blockMs + 1000 / fps + 1)
    }
  })
})
