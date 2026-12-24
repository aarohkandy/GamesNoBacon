import { describe, expect, it } from 'vitest'
import { createCheck, createFresh, LIMITS, TARGET, type CheckInput, type CheckView } from '../tactical/client/camera-check.js'
import { createAdvice } from '../tactical/client/hand-help.js'
import { createFistDetector, type LightState } from '../tactical/client/fist'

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
    expect(r.log.filter(l => l.s > 14.25).every(l => !l.view.fault)).toBe(true)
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
  ['far', both({ size: .03 })],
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
  it('says to come to the light while the screen is lighting a player it cannot see', () => {
    expect(run(() => ({ lit: true, luma: 70 }), 3).view).toMatchObject({ fault: 'dark', title: 'Turn a lamp towards you.' })
    expect(run(() => ({ ...both({ o: 1.2 }), lit: true }), 3).view).toMatchObject({ fault: 'turned', note: 'Turn a lamp towards you.' })
    expect(run(() => ({ luma: 20 }), 3).view).toMatchObject({ fault: 'dark', title: 'Turn a lamp towards you.' })
  })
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
    expect(r.view).toMatchObject({ stage: 'throw', title: 'Rest an open hand there.', fault: null, actions: ['retry', 'defaults', 'mouse'] })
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

describe('camera check, the two ways past the throw', () => {
  /** A hand resting on the lamp: where the check draws it. */
  const ON: H = { o: 1.85, x: TARGET.x, y: TARGET.y }
  /** Walk to the throw step, then run `script` from the moment it starts. */
  function thrown(script: (s: number) => Scene, seconds: number, fps = 30) {
    const check = createCheck()
    let now = 1000
    let view = check.push(input(both()), now)
    while (view.stage !== 'throw') view = check.push(input(view.stage === 'fists' ? fists : both()), now += 1000 / fps)
    const log = [{ s: 0, view }]
    for (let i = 1; i <= seconds * fps; i++) log.push({ s: i / fps, view: check.push(input({ fps, ...script(i / fps) }), now + i * 1000 / fps) })
    return {
      log, view: log.at(-1)!.view,
      passed: log.find(l => l.view.stage === 'ready')?.s ?? Infinity,
      offered: log.find(l => l.view.title === 'Rest an open hand there.')?.s ?? Infinity,
      ring: Math.max(...log.map(l => l.view.restP))
    }
  }
  it('the throw: caught before anything else is offered', () => {
    const r = thrown(s => ({ ...fists, burst: Math.abs(s - 2) < .02 }), 3)
    expect(r.passed).toBeCloseTo(2, 1)
    expect(r.offered).toBe(Infinity)
    expect(r.view).toMatchObject({ rested: false, profile: { F: 1, O: 1.85 } })
    expect(r.log[0].view).toMatchObject({ title: 'Close your hand.', line: 'Throw at it.', art: 'atIt' })
  })
  it('the resting hand: offered after a few seconds, one line and one drawing, and the ring closes on it', () => {
    const r = thrown(() => ({ right: ON }), 10)
    expect(r.offered).toBeGreaterThan(4.5)
    expect(r.offered).toBeLessThan(5.5)
    // it was on the lamp all along: nothing counts until the offer has been up long enough to read
    expect(r.log.filter(l => l.s < r.offered + .55).every(l => l.view.restP === 0 && l.view.stage === 'throw')).toBe(true)
    expect(r.log.find(l => l.s > r.offered + .1)!.view).toMatchObject({ line: '', art: 'rest' })
    expect(r.passed - r.offered).toBeGreaterThan(1)
    expect(r.passed - r.offered).toBeLessThan(1.5)
    const filling = r.log.filter(l => l.view.restP > 0).map(l => l.view)
    expect(filling.length).toBeGreaterThan(10)
    expect(filling.every(v => v.restHand === 'right')).toBe(true)
    expect(filling.at(-1)!.restP).toBeGreaterThan(.9)
    expect(r.view).toMatchObject({ stage: 'ready', rested: true, profile: { F: 1, O: 1.85 } })
  })
  it('a throw still counts after the offer', () => {
    const r = thrown(s => ({ ...fists, burst: Math.abs(s - 7) < .02 }), 8)
    expect(r.passed).toBeCloseTo(7, 1)
    expect(r.view.rested).toBe(false)
  })
  it('a slow camera and a hand that drops a frame now and then still get there', () => {
    expect(thrown(() => ({ left: ON }), 10, 9).view.rested).toBe(true)
    let n = 0
    expect(thrown(() => ++n % 9 ? { left: ON } : {}, 10).view.rested).toBe(true)
  })
  const idle: [string, (s: number) => Scene][] = [
    ['no hands', () => ({})],
    ['open hands held away from the lamp', () => both()],
    ['fists on the lamp: a closed hand holds fire', () => ({ right: { ...ON!, o: 1 } })],
    ['a hand sweeping to and fro over the lamp', s => ({ right: { ...ON!, x: TARGET.x + .25 * Math.sin(s * 5) } })],
    ['a hand on the lamp only before the offer', s => s < 5.3 ? { right: ON } : {}],
    ['a hand glimpsed there now and then', s => Math.round(s * 30) % 6 ? {} : { right: ON }],
    ['a hand that leaves before the ring is closed', s => s % 1.5 < .4 ? { right: ON } : both()]
  ]
  for (const [name, script] of idle) {
    it(`never passes: ${name}`, () => {
      const r = thrown(script, 40)
      expect(r.passed).toBe(Infinity)
      expect(r.view.actions).toContain('mouse')
      expect(r.ring).toBeLessThan(1)
      // the offer stays on screen: it is what the player has to do
      expect(r.view).toMatchObject({ title: 'Rest an open hand there.', art: 'rest' })
    })
  }
  it('does not carry over to a retry', () => {
    const check = createCheck()
    let now = 1000
    let view = check.push(input(both()), now)
    while (view.stage !== 'throw') view = check.push(input(view.stage === 'fists' ? fists : both()), now += 33)
    for (let i = 0; i < 200; i++) view = check.push(input({}), now += 33)
    check.retry()
    expect(check.push(input(both()), now += 33)).toMatchObject({ stage: 'find', art: '', restP: 0, rested: false })
  })
})

describe('camera check, noise at a limit', () => {
  const noisy: [string, () => Scene][] = [
    ['size at far', () => both({ size: LIMITS.far[0] + (random() - .5) * .006 })],
    ['size at near', () => both({ size: LIMITS.near[0] + (random() - .5) * .015 })],
    ['x at the edge', () => both({ x: LIMITS.side[0] + (random() - .5) * .02 })],
    ['openness at open', () => both({ o: 1.5 + (random() - .5) * .1 })],
    ['light at dark', () => ({ luma: LIMITS.dark[0] + (random() - .5) * 8 })],
    ['a hand that flickers', () => random() < .5 ? {} : both({ size: .03 })],
    ['two faults by turns', () => random() < .5 ? both({ size: .03 }) : both({ x: .01 })]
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

describe('camera check, only what is true now', () => {
  const stuckFor = (scene: Scene) => {
    const check = createCheck()
    let now = 1000
    for (; now < 10000; now += 33) check.push(input({}), now)
    const titles: string[] = []
    for (let i = 0; i < 90; i++, now += 33) {
      const { title } = check.push(input(i % 3 ? scene : both()), now)
      if (title !== titles.at(-1)) titles.push(title)
    }
    return titles
  }
  it('does not flicker when stuck and a hand is good only now and then', () => {
    for (const scene of [both({ o: 1.2 }), both({ size: .03 }), {}]) expect(stuckFor(scene).length).toBeLessThanOrEqual(3)
  })
  it('an open hand reading near the limit passes without flickering', () => {
    for (const mean of [1.47, 1.49]) {
      seed = 7
      const r = run(() => both({ o: mean + (random() + random() + random() - 1.5) * .08 }), 4, { profile: { F: 1, O: 1.9 } })
      expect(r.view.stage).toBe('ready')
      expect(new Set(r.log.filter(l => l.view.stage === 'find').map(l => l.view.title)).size).toBeLessThanOrEqual(2)
    }
  })
  it('teaches the throw first, then offers the resting hand, and never says faster without a slow opening', () => {
    const titles = new Set<string>()
    const r = run((s, view) => {
      if (view) titles.add(view.stage + ': ' + view.title)
      return view?.stage === 'fists' ? fists : both()
    }, 14)
    expect(r.view).toMatchObject({ stage: 'throw', fault: null, title: 'Rest an open hand there.' })
    expect([...titles].filter(t => t.startsWith('throw'))).toEqual(['throw: Close your hand.', 'throw: Rest an open hand there.'])
  })
  it('a slow camera is a note under the instruction, and says nothing of the light', () => {
    const r = run(() => ({}), 1.4, { fps: 8 })
    expect(r.view).toMatchObject({ title: 'Show me your hands.', fault: 'slow' })
    expect(r.view.note).not.toMatch(/bright|light|lamp/i)
  })
  it('says which hand is seen and how', () => {
    const r = run(() => ({ left: { o: 1.85, size: .4 }, right: null }), 2)
    expect(r.view.hands).toEqual({ left: 'near', right: 'unseen' })
  })
  it('skipping does not claim the hands were found', () => {
    const r = run(() => ({}), 9)
    r.check.useDefaults()
    expect(r.check.push(input({}), 11000)).toMatchObject({ title: 'Carry on.', good: { left: false, right: false }, progress: 0 })
  })
  it('offers no retry it cannot do, and one when tracking is slow to load', () => {
    expect(run(() => ({ stream: 'frozen', canRetry: false }), 1).view.actions).toEqual(['mouse'])
    expect(run(() => ({ model: 'loading' }), 9).view).toMatchObject({ title: 'Still getting ready.', actions: ['retry', 'mouse'] })
  })
  it('sends a denied player to system settings only when the browser already allows', () => {
    expect(run(() => ({ stream: 'denied' }), 1).view.line).toContain('address bar')
    expect(run(() => ({ stream: 'denied', blocked: 'mac' }), 1).view.line).toContain('Privacy & Security')
  })
})

/** The real detector feeds the check, as camera-view.js wires them: 30 camera frames a second, read at 60. */
describe('camera check with the real detector', () => {
  function hand(x: number, o: number, size = .12) {
    const local = Array.from({ length: 21 }, () => [0, 0])
    ;[[-.42, -.93], [0, -1], [.38, -.95], [.7, -.82]].forEach(([bx, by], f) => {
      for (let j = 0; j < 4; j++) local[5 + f * 4 + j] = [bx * (1 + (o - 1) * j / 3), by * (1 + (o - 1) * j / 3)]
    })
    for (let j = 1; j <= 4; j++) local[j] = [-.3 - .15 * j, -.2 - .12 * j]
    const palm = [0, 1].map(k => [0, 5, 9, 13, 17].reduce((a, i) => a + local[i][k] / 5, 0))
    return local.map(([a, b]) => ({ x: 1 - x + (a - palm[0]) * size * .75, y: .6 + (b - palm[1]) * size, z: 0 }))
  }
  function real(script: (t: number, stage: string) => number, ms: number, profile: { F: number; O: number } | null = null, at: (stage: string) => number[] = () => [.3, .7]) {
    const detector = createFistDetector(), check = createCheck({ profile }), fresh = createFresh()
    let camera = 0, view: CheckView | null = null
    const stages = new Set<string>()
    for (let t = 0; t < ms; t += 1000 / 60) {
      const now = 1000 + t
      if (t >= camera) {
        camera += 1000 / 30
        const o = script(t, view?.stage ?? 'find')
        detector.push({ time: now, hands: o ? at(view?.stage ?? 'find').map(x => hand(x, o)) : [], sourceWidth: 640, sourceHeight: 480 })
      }
      const light = detector.state(now)
      const seen = (side: 'left' | 'right') => {
        const q = fresh(side, detector.seen(side), now)
        return q && light[side].present ? { o: q.o, size: q.S } : null
      }
      view = check.push({ stream: 'on', model: 'ready', luma: 120, fps: 30, light, seen: { left: seen('left'), right: seen('right') }, burst: false, turned: false }, now)
      stages.add(view.stage)
    }
    return [...stages]
  }
  it('a fist that leaves the picture does not finish the fists step', () => {
    for (const held of [200, 300, 400]) {
      let from = -1
      const stages = real((t, stage) => {
        if (stage === 'fists' && from < 0) from = t + 300
        return from < 0 || t < from ? 1.85 : t < from + held ? 1 : 0
      }, 4000)
      expect(stages).toEqual(['find', 'fists'])
    }
  })
  it('two camera frames do not pass a saved player', () => {
    expect(real(t => t < 1 || Math.abs(t - 400) < 17 ? 1.85 : 0, 2000, { F: 1, O: 1.9 })).toEqual(['find'])
  })
  it('an open hand brought to the lamp gets past the throw, one that stays away does not', () => {
    const script = (_: number, stage: string) => stage === 'fists' ? 1 : 1.85
    expect(real(script, 12000, null, stage => stage === 'throw' ? [TARGET.x] : [.3, .7])).toEqual(['find', 'fists', 'throw', 'ready'])
    expect(real(script, 12000)).toEqual(['find', 'fists', 'throw'])
  })
  it('hands held there do', () => {
    expect(real(() => 1.85, 1500, { F: 1, O: 1.9 })).toEqual(['find', 'ready'])
  })
})

describe('camera check, words', () => {
  it('keeps titles to 6 words and lines to 12, and its limits are hand-help’s', () => {
    const views: CheckView[] = []
    for (const [, scene] of failing) views.push(...run(() => scene, 9).log.map(l => l.view))
    for (const stream of ['asking', 'denied', 'missing', 'busy', 'frozen', 'on'] as const) views.push(...run(good({ left: OPEN, right: null }), 8, { check: createCheck() }).log.map(l => l.view), run(() => ({ stream }), 1).view)
    views.push(...run((_, view) => view?.stage === 'fists' ? fists : both(), 9).log.map(l => l.view))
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
    expect(says(.13, .5, LIMITS.dark[0] - 1)).toContain('to the light')
    expect(says(.13, .5, 120, LIMITS.slow[0] - 1)).toContain('slow')
  })
})
