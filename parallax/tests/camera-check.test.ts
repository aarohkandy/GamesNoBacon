import { describe, expect, it } from 'vitest'
import { createCheck, createFresh, LIMITS, TARGET, type CheckInput, type CheckView } from '../tactical/client/camera-check.js'
import { createAdvice } from '../tactical/client/hand-help.js'
import { createFistDetector, type LightState } from '../tactical/client/fist'

let seed = 1
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647

type H = { x?: number; y?: number; size?: number; o?: number } | null
type Scene = Partial<Omit<CheckInput, 'light' | 'seen'>> & { left?: H; right?: H }
const OPEN: H = { o: 1.85 }, FIST: H = { o: 1.0 }
/** An open palm where the check draws the lamp. */
const ON: H = { o: 1.85, x: TARGET.x, y: TARGET.y }
const both = (h: H = {}): Scene => ({ left: { ...OPEN, ...h }, right: { ...OPEN, ...h } })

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
    if (stage !== 'palm' || s - since < .5) return hands
    const side = hands.right ? 'right' : 'left'
    return { ...hands, [side]: { ...hands[side], x: TARGET.x, y: TARGET.y } }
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
  it('shows the hand, then holds the palm on the lamp, and shows no wrong cue', () => {
    const r = run(good(), 8)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual([])
    expect(r.view.profile).toBeNull()
    expect(r.at('palm')).toBeLessThan(.8)
    expect([...new Set(r.log.map(l => l.view.stage))]).toEqual(['find', 'palm', 'ready'])
  })
  it('keeps a saved profile', () => {
    const r = run(good(), 4, { profile: { F: 1, O: 1.9 } })
    expect(r.at('ready')).toBeLessThan(2.5)
    expect(r.view.profile).toEqual({ F: 1, O: 1.9 })
    expect(r.faults).toEqual([])
  })
  it('one hand is enough', () => {
    const r = run(good({ right: OPEN, left: null }), 6)
    expect(r.view.stage).toBe('ready')
    expect(r.faults).toEqual([])
    expect(r.at('ready')).toBeLessThan(3.5)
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
    const dark = { fault: 'dark', title: "It's dark.", line: 'Turn on a room light.' }
    expect(run(() => ({ lit: true, luma: 70 }), 3).view).toMatchObject(dark)
    expect(run(() => ({ luma: 20 }), 3).view).toMatchObject(dark)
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
  it('one hand off the edge: the other is enough, and the lamp still has to be held', () => {
    const r = run(() => ({ left: OPEN, right: { x: .99 } }), 8, { profile: { F: 1, O: 1.9 } })
    expect(r.at('palm')).toBeLessThan(2)
    expect(r.at('ready')).toBe(Infinity)
  })
})

describe('camera check, the palm on the lamp', () => {
  /** Walk to the palm step, then run `script` from the moment it starts. */
  function held(script: (s: number) => Scene, seconds: number, fps = 30) {
    const check = createCheck()
    let now = 1000
    let view = check.push(input(both()), now)
    while (view.stage !== 'palm') view = check.push(input(both()), now += 1000 / fps)
    const log = [{ s: 0, view }]
    for (let i = 1; i <= seconds * fps; i++) log.push({ s: i / fps, view: check.push(input({ fps, ...script(i / fps) }), now + i * 1000 / fps) })
    return { check, log, view: log.at(-1)!.view, passed: log.find(l => l.view.stage === 'ready')?.s ?? Infinity, ring: Math.max(...log.map(l => l.view.restP)) }
  }
  it('asks in four words, lets them be read, then the ring closes on the hand', () => {
    const r = held(() => ({ right: ON }), 5)
    expect(r.log[1].view).toMatchObject({ title: 'Hold your hand on the lantern.', line: '', art: 'rest', restP: 0 })
    expect(r.log.filter(l => l.s < .55).every(l => l.view.restP === 0)).toBe(true)
    expect(r.passed).toBeGreaterThan(.9)
    expect(r.passed).toBeLessThan(1.8)
    const filling = r.log.filter(l => l.view.restP > 0).map(l => l.view)
    expect(filling.length).toBeGreaterThan(8)
    expect(filling.every(v => v.restHand === 'right')).toBe(true)
  })
  it('a slow camera and a hand that drops a frame now and then still get there', () => {
    expect(held(() => ({ left: ON }), 10, 9).view.stage).toBe('ready')
    let n = 0
    expect(held(() => ++n % 9 ? { left: ON } : {}, 10).view.stage).toBe('ready')
  })
  it('a throw at the lamp does not stand in for holding the palm there', () => {
    expect(held(s => ({ left: FIST, right: FIST, burst: Math.abs(s - 2) < .02 }), 5).passed).toBe(Infinity)
  })
  const idle: [string, (s: number) => Scene][] = [
    ['no hands', () => ({})],
    ['open hands held away from the lamp', () => both()],
    ['fists on the lamp: a closed hand holds fire', () => ({ right: { ...ON!, o: 1 } })],
    ['a hand sweeping to and fro over the lamp', s => ({ right: { ...ON!, x: TARGET.x + .25 * Math.sin(s * 5) } })],
    ['a hand glimpsed there now and then', s => Math.round(s * 30) % 6 ? {} : { right: ON }],
    ['a hand that leaves before the ring is closed', s => s % 1.5 < .25 ? { right: ON } : both()]
  ]
  for (const [name, script] of idle) {
    it(`never passes: ${name}`, () => {
      // nothing the hands do here passes: until the wait is up, and then it is done for them
      const r = held(script, 24)
      expect(r.passed).toBe(Infinity)
      expect(r.view.stage).toBe('palm')
      expect(r.view.actions).toContain('mouse')
      expect(r.ring).toBeLessThan(1)
    })
  }
  it('skipping and retrying', () => {
    const { check } = held(() => ({}), 1)
    check.retry()
    expect(check.push(input({}), 90000)).toMatchObject({ stage: 'find', art: '', restP: 0 })
    check.useDefaults()
    expect(check.push(input({}), 90033)).toMatchObject({ stage: 'ready', profile: null })
  })
})

describe('camera check, nobody is trapped', () => {
  it('says how to help at 12 s and does each step itself at 25 s, with no word of failing', () => {
    const r = run(() => ({ luma: 30 }), 55)
    expect(r.log.find(l => l.s > 12.1)!.view).toMatchObject({ help: true, title: 'Turn on a lamp near you.', line: 'Or click to go on.' })
    expect(r.log.filter(l => l.s < 11.9).every(l => !l.view.help)).toBe(true)
    expect(r.at('palm')).toBeGreaterThan(24.9)
    expect(r.at('palm')).toBeLessThan(25.2)
    expect(r.at('ready')).toBeGreaterThan(49.9)
    expect(r.at('ready')).toBeLessThan(50.4)
    expect(r.view).toMatchObject({ title: 'Carry on.', auto: true })
  })
  it('a lit room is not told it is dark', () => {
    expect(run(() => ({ luma: 160 }), 13).view).toMatchObject({ help: true, title: "I can't see your hand.", line: 'Or click to go on.' })
  })
  it('a click does the step', () => {
    const check = createCheck()
    check.push(input({}), 1000)
    expect(check.push({ ...input({}), pass: true }, 1100)).toMatchObject({ stage: 'palm' })
    expect(check.push({ ...input({}), pass: true }, 1200)).toMatchObject({ stage: 'ready', title: 'Yes, that.' })
  })
  it('a camera that never comes is not waited for', () => {
    for (const [scene, mouse] of [[{ stream: 'denied' }, true], [{ model: 'failed' }, true], [{ stream: 'asking' }, false], [{ model: 'loading' }, false]] as [Scene, boolean][]) {
      const r = run(() => scene, 26)
      expect(r.at('ready')).toBeGreaterThan(24.9)
      expect(r.at('ready')).toBeLessThan(25.2)
      expect(!!r.view.mouse).toBe(mouse)
    }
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
      const r = run(() => random() < .9 ? {} : both(), 24)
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
      expect(r.view.stage).toBe('palm')
      expect(new Set(r.log.filter(l => l.view.stage === 'find').map(l => l.view.title)).size).toBeLessThanOrEqual(2)
    }
  })
  it('a slow camera is a note under the instruction, and says nothing of the light', () => {
    const r = run(() => ({}), 1.4, { fps: 8 })
    expect(r.view).toMatchObject({ title: 'Show your open hand.', fault: 'slow' })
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
  it('two camera frames do not pass anybody', () => {
    expect(real(t => t < 1 || Math.abs(t - 400) < 17 ? 1.85 : 0, 2000, { F: 1, O: 1.9 })).toEqual(['find'])
  })
  it('an open hand brought to the lamp gets through, one that stays away does not', () => {
    expect(real(() => 1.85, 6000, null, stage => stage === 'palm' ? [TARGET.x] : [.3, .7])).toEqual(['find', 'palm', 'ready'])
    expect(real(() => 1.85, 12000)).toEqual(['find', 'palm'])
  })
  it('a fist at the lamp does not', () => {
    expect(real((_, stage) => stage === 'palm' ? 1 : 1.85, 6000, null, stage => stage === 'palm' ? [TARGET.x] : [.3, .7])).toEqual(['find', 'palm'])
  })
})

describe('camera check, words', () => {
  it('keeps titles to 6 words and lines to 12, and its limits are hand-help’s', () => {
    const views: CheckView[] = []
    for (const [, scene] of failing) views.push(...run(() => scene, 9).log.map(l => l.view))
    for (const stream of ['asking', 'denied', 'missing', 'busy', 'frozen', 'on'] as const) views.push(...run(good({ left: OPEN, right: null }), 8, { check: createCheck() }).log.map(l => l.view), run(() => ({ stream }), 1).view)
    views.push(...run(good(), 9).log.map(l => l.view))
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
