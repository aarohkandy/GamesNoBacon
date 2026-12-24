import { describe, expect, it } from 'vitest'
import { createCheck, LIMITS, type CheckInput, type CheckView } from '../tactical/client/camera-check.js'
import { createAdvice } from '../tactical/client/hand-help.js'
import type { LightState } from '../tactical/client/fist'

let seed = 1
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647

type H = { x?: number; y?: number; size?: number; o?: number } | null
type Scene = Partial<Omit<CheckInput, 'light' | 'seen'>> & { left?: H; right?: H }
const OPEN: H = { o: 1.85 }, FIST: H = { o: 1.0 }
const both = (h: H = {}): Scene => ({ left: { ...OPEN, ...h }, right: { ...OPEN, ...h } })
const fists: Scene = { left: FIST, right: FIST }

function input({ left = null, right = null, ...rest }: Scene): CheckInput {
  const hand = (h: H, x: number) => h
    ? { present: true, at: { x: h.x ?? x, y: h.y ?? .55, size: h.size ?? .13 } }
    : { present: false }
  const seen = (h: H) => h ? { o: h.o ?? 1.85, size: h.size ?? .13 } : null
  return {
    stream: 'on', model: 'ready', luma: 120, fps: 30, burst: false, turned: false, ...rest,
    light: { left: hand(left, .3), right: hand(right, .7), lean: 0, lostMs: 0 } as unknown as LightState,
    seen: { left: seen(left), right: seen(right) }
  }
}

/** Run a scene script: (seconds, the view so far) -> what the camera sees. */
function run(script: (s: number, view: CheckView | null) => Scene, seconds: number, { profile = null as { F: number; O: number } | null, fps = 30, check = createCheck({ profile }) } = {}) {
  const log: { s: number; view: CheckView }[] = []
  let view: CheckView | null = null
  for (let i = 0; i <= seconds * fps; i++) {
    const s = i / fps
    view = check.push(input({ fps, ...script(s, view) }), 1000 + s * 1000)
    log.push({ s, view })
  }
  const faults = [...new Set(log.map(l => l.view.fault).filter(Boolean))]
  const first = (fault: string) => log.find(l => l.view.fault === fault)?.s ?? Infinity
  const at = (stage: string) => log.find(l => l.view.stage === stage)?.s ?? Infinity
  return { log, view: view!, faults, first, at, check }
}
/** A player who does what the screen says, after a moment. */
function good(hands = both(), late = 0) {
  let stage = '', since = 0
  return (s: number, view: CheckView | null): Scene => {
    if (s < late) return {}
    if (view && view.stage !== stage) { stage = view.stage; since = s }
    const fist: Scene = { left: hands.left && FIST, right: hands.right && FIST }
    if (stage === 'fists') return s - since > .5 ? fist : hands
    if (stage === 'throw') return s - since > 1 ? { ...hands, burst: true } : fist
    return hands
  }
}
/** Longest run of title changes: the shortest time any words stayed up, ignoring changes to the plain instruction. */
function shortestCue(log: { s: number; view: CheckView }[]) {
  let fault: string | null = null, from = 0, least = Infinity, changes = 0
  for (const { s, view } of log) {
    if (view.fault === fault) continue
    if (fault && view.fault) least = Math.min(least, s - from)
    fault = view.fault
    from = s
    changes++
  }
  return { least, changes }
}

describe('camera check, good runs', () => {
  it('learns a new player and shows no wrong cue', () => {
    const r = run(good(), 8)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual([])
    expect(r.view.profile).toEqual({ F: 1, O: 1.85 })
    expect(r.at('fists')).toBeLessThan(.8)
  })
  it('a saved profile goes from find to ready in about a second', () => {
    const r = run(good(), 3, { profile: { F: 1, O: 1.9 } })
    expect(r.at('ready')).toBeLessThan(1)
    expect(r.at('fists')).toBe(Infinity)
    expect(r.view.profile).toEqual({ F: 1, O: 1.9 })
    expect(r.faults).toEqual([])
  })
  it('a one-handed player gets through, new or saved', () => {
    const one: Scene = { right: OPEN, left: null }
    const fresh = run(good(one), 12)
    expect(fresh.view.stage).toBe('ready')
    expect(fresh.view.profile).not.toBeNull()
    expect(fresh.faults).toEqual(['onehand'])
    expect(fresh.at('ready') - fresh.at('fists')).toBeLessThan(3)
    expect(run(good(one), 4, { profile: { F: 1, O: 1.9 } }).at('ready')).toBeLessThan(2.6)
  })
  it('a late player gets through after being offered a way out', () => {
    const r = run(good(both(), 14), 22)
    expect(r.first('nohands')).toBeLessThan(2)
    expect(r.log.find(l => l.s > 9)!.view.actions).toEqual(['retry', 'defaults', 'mouse'])
    expect(r.view.stage).toBe('ready')
    expect(r.log.filter(l => l.s > 14.05).every(l => !l.view.fault)).toBe(true)
  })
  it('16:9 or portrait positions work: only the fractions matter', () => {
    const r = run(good({ left: { o: 1.8, x: .1, y: .75 }, right: { o: 1.8, x: .9, y: .2 } }), 8)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual([])
  })
})

const failing: [string, Scene][] = [
  ['nohands', {}],
  ['dark', { luma: 20 }],
  ['edge', both({ x: .02 })],
  ['edge', both({ y: .9 })],
  ['near', both({ size: .4 })],
  ['far', both({ size: .05 })],
  ['turned', both({ o: 1.2 })],
  ['turned', { ...both({ o: 1.4 }), turned: true }]
]
describe('camera check, faults while finding', () => {
  for (const [fault, scene] of failing) {
    it(`says ${fault} within 2 s, never passes, then offers a way out`, () => {
      for (const profile of [null, { F: 1, O: 1.9 }]) {
        const r = run(() => scene, 20, { profile })
        expect(r.first(fault)).toBeLessThanOrEqual(2)
        expect(r.faults).toEqual([fault])
        expect(r.log.every(l => l.view.stage === 'find')).toBe(true)
        expect(r.view.actions).toEqual(['retry', 'defaults', 'mouse'])
      }
    })
  }
  it('says slow within 2 s when the camera crawls, and still lets good hands through', () => {
    const r = run(good(), 10, { fps: 8 })
    expect(r.first('slow')).toBeLessThanOrEqual(2)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual(['slow'])
  })
  it('hard faults show at once', () => {
    for (const stream of ['denied', 'missing', 'busy', 'frozen'] as const) {
      const r = run(() => ({ stream }), 1)
      expect(r.view).toMatchObject({ stage: 'trouble', fault: stream, actions: ['retry', 'mouse'] })
      expect(r.log[0].view.fault).toBe(stream)
    }
    expect(run(() => ({ model: 'failed' }), 1).view).toMatchObject({ stage: 'trouble', fault: 'failed' })
    expect(run(() => ({ stream: 'asking' }), 1).view).toMatchObject({ stage: 'asking', fault: null })
    expect(run(() => ({ model: 'loading' }), 1).view).toMatchObject({ stage: 'waking', fault: null })
    expect(run(() => ({ model: 'loading', luma: 10 }), 2).view).toMatchObject({ stage: 'waking', fault: 'dark' })
  })
  it('one hand off the edge is named, then the other is enough', () => {
    const r = run(() => ({ left: OPEN, right: { x: .99 } }), 8, { profile: { F: 1, O: 1.9 } })
    expect(r.first('edge')).toBeLessThanOrEqual(2)
    expect(r.at('ready')).toBeGreaterThan(4)
  })
})

describe('camera check, gestures', () => {
  const upTo = (stage: 'fists' | 'throw') => {
    const check = createCheck()
    let now = 1000
    let view = check.push(input(both()), now)
    while (view.stage !== stage) {
      now += 33
      view = check.push(input(view.stage === 'fists' ? fists : both()), now)
    }
    return { check, now }
  }
  function from(stage: 'fists' | 'throw', script: (s: number) => Scene, seconds: number) {
    const { check, now } = upTo(stage)
    const log: { s: number; view: CheckView }[] = []
    for (let i = 1; i <= seconds * 30; i++) log.push({ s: i / 30, view: check.push(input(script(i / 30)), now + i * 1000 / 30) })
    return { log, view: log.at(-1)!.view, first: (f: string) => log.find(l => l.view.fault === f)?.s ?? Infinity, faults: [...new Set(log.map(l => l.view.fault).filter(Boolean))] }
  }
  it('hands left open: says to close them and stays', () => {
    const r = from('fists', () => both(), 20)
    expect(r.first('notclosed')).toBeLessThanOrEqual(2)
    expect(r.view).toMatchObject({ stage: 'fists', fault: 'notclosed', actions: ['retry', 'defaults', 'mouse'] })
    expect(r.faults).toEqual(['notclosed'])
  })
  it('hands dropped in the fists step', () => {
    expect(from('fists', () => ({}), 3).first('nohands')).toBeLessThanOrEqual(2)
  })
  it('a slow opening with no burst: says faster', () => {
    const r = from('throw', s => s < 1 ? fists : both(), 3)
    expect(r.first('nothrow')).toBeLessThanOrEqual(2)
    expect(r.view.stage).toBe('throw')
  })
  it('a fist held and never thrown ends in nothrow, not ready', () => {
    const r = from('throw', () => fists, 30)
    expect(r.view).toMatchObject({ stage: 'throw', fault: 'nothrow', actions: ['retry', 'defaults', 'mouse'] })
  })
  it('a throw that fires is not scolded', () => {
    const r = from('throw', s => s < 1 ? fists : { ...both(), burst: s > 1.2 && s < 1.25 }, 3)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual([])
  })
  it('skipping and retrying', () => {
    const { check, now } = upTo('throw')
    check.retry()
    expect(check.push(input({}), now + 33)).toMatchObject({ stage: 'find', profile: null })
    check.useDefaults()
    expect(check.push(input({}), now + 66)).toMatchObject({ stage: 'ready', profile: null })
  })
})

describe('camera check, noise at a limit', () => {
  const noisy: [string, () => Scene][] = [
    ['size at far', () => both({ size: LIMITS.far[0] + (random() - .5) * .006 })],
    ['size at near', () => both({ size: LIMITS.near[0] + (random() - .5) * .015 })],
    ['x at the edge', () => both({ x: LIMITS.side[0] + (random() - .5) * .02 })],
    ['openness at open', () => both({ o: 1.5 + (random() - .5) * .1 })],
    ['light at dark', () => ({ luma: LIMITS.dark[0] + (random() - .5) * 8 })],
    ['a hand that flickers', () => random() < .5 ? {} : both({ size: .05 })],
    ['two faults by turns', () => random() < .5 ? both({ size: .05 }) : both({ x: .01 })]
  ]
  for (const [name, scene] of noisy) {
    it(name, () => {
      for (seed = 1; seed < 8000; seed += 1111) {
        const r = run(scene, 7, { profile: { F: 1, O: 1.9 } })
        const { least, changes } = shortestCue(r.log)
        expect(least).toBeGreaterThanOrEqual(.69)
        expect([name, seed, changes, r.log.filter((l, i) => i && l.view.fault !== r.log[i - 1].view.fault).map(l => l.s.toFixed(2) + l.view.fault + l.view.stage)]).toSatisfy((x: unknown[]) => (x[2] as number) <= 3)
      }
    })
  }
  it('noise never turns a failing run into ready', () => {
    for (seed = 1; seed < 20000; seed += 977) {
      const r = run(() => random() < .9 ? {} : both(), 30)
      expect(r.log.every(l => l.view.stage === 'find')).toBe(true)
    }
  })
})

describe('camera check, words', () => {
  it('keeps titles to 6 words and lines to 12, and its limits are hand-help’s', () => {
    const views: CheckView[] = []
    for (const [, scene] of failing) views.push(...run(() => scene, 9).log.map(l => l.view))
    for (const stream of ['asking', 'denied', 'missing', 'busy', 'frozen', 'on'] as const) views.push(...run(good({ left: OPEN, right: null }), 8, { check: createCheck() }).log.map(l => l.view), run(() => ({ stream }), 1).view)
    for (const v of views) {
      expect(v.title.split(' ').length).toBeLessThanOrEqual(6)
      expect(v.line.split(' ').length).toBeLessThanOrEqual(12)
    }
    const says = (size: number, x = .5, luma = 120, fps = 30) => {
      const advise = createAdvice()
      const light = input({ left: { size, x } }).light!
      advise({ light, luma, fps }, 0)
      advise({ light, luma, fps }, 4000)
      return advise({ light, luma, fps }, 5000)
    }
    expect(says(LIMITS.far[0] - .001)).toContain('closer')
    expect(says(LIMITS.far[0] + .001)).toBe('')
    expect(says(LIMITS.near[0] + .001)).toContain('back')
    expect(says(LIMITS.near[0] - .001)).toBe('')
    expect(says(.13, LIMITS.side[0] - .001)).toContain('inside')
    expect(says(.13, LIMITS.side[0] + .001)).toBe('')
    expect(says(.13, .5, LIMITS.dark[0] - 1)).toContain('dark')
    expect(says(.13, .5, 120, LIMITS.slow[0] - 1)).toContain('slow')
  })
})
