import { describe, expect, it } from 'vitest'
import { createSteady } from '../tactical/client/camera-source'
import { judgeTake } from '../tactical/client/camera-start.js'
import type { LightState } from '../tactical/client/fist'
import type { Landmark } from '../src/tracking'

let seed = 5
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const gauss = (sd: number) => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()) * sd

const light = (x: number): LightState => ({
  left: { present: false } as LightState['left'],
  right: { present: true, at: { x, y: .5, size: .12 }, aim: { yaw: x - .5, pitch: 0 } } as LightState['right'],
  lean: 0, lostMs: 0
})

describe('a hand at rest is held steadier', () => {
  it('halves the shake of a still hand', () => {
    const steady = createSteady()
    let raw = 0, shown = 0
    for (let i = 0; i < 600; i++) {
      const x = .5 + gauss(.0055), out = steady(light(x), 1 / 30).right
      if (i < 30) continue
      raw += (x - .5) ** 2
      shown += (out.at!.x - .5) ** 2
      expect(out.aim.yaw).toBeCloseTo(out.at!.x - .5, 6)
    }
    expect(Math.sqrt(shown / raw)).toBeLessThan(.6)
  })
  it('does not hold back a moving hand', () => {
    const steady = createSteady()
    let worst = 0
    for (let i = 0; i < 40; i++) {
      const x = .1 + i * .02 // 0.6 of the picture a second
      const behind = x - steady(light(x), 1 / 30).right.at!.x
      if (i > 5) worst = Math.max(worst, behind)
    }
    expect(worst).toBeLessThan(.005) // half a percent of the picture: about 8 ms at this speed
  })
  it('starts again where a hand reappears', () => {
    const steady = createSteady()
    steady(light(.2), 1 / 30)
    steady({ ...light(.2), right: { present: false } as LightState['right'] }, 1 / 30)
    expect(steady(light(.8), 1 / 30).right.at!.x).toBe(.8)
  })
})

/** An upright 21-point hand with openness `o`, in the middle of a 4:3 picture. */
function hand(o: number): Landmark[] {
  const at: [number, number][] = Array.from({ length: 21 }, () => [0, 0])
  for (const [f, [bx, by]] of [[-.42, -.93], [0, -1], [.38, -.95], [.7, -.82]].entries())
    for (let j = 0; j < 4; j++) at[5 + f * 4 + j] = [bx * (1 + (o - 1) * j / 3), by * (1 + (o - 1) * j / 3)]
  for (let j = 1; j <= 4; j++) at[j] = [-.3 - .15 * j, -.2 - .12 * j]
  return at.map(([x, y]) => ({ x: .4 + x * .12 * .75 + gauss(.002), y: .55 + y * .12 + gauss(.002), z: 0 }))
}

/** A practice file: `throws` prompted throws of fist and open hand, then a rest with an open hand. */
function take(throws: number, fist = 1, open = 1.85) {
  const marks: { t: number; prompt: string }[] = [], frames: object[] = []
  let t = 1000
  const show = (o: number, ms: number) => {
    for (const end = t + ms; t < end; t += 1000 / 30) frames.push({ time: t, hands: [hand(o)], width: 640, height: 480 })
  }
  for (let i = 0; i < throws; i++) {
    marks.push({ t, prompt: `Throw up (${i + 1} of 3): fist, hold, throw it open` })
    show(open, 900); show(fist, 1200); show(open, 1400)
  }
  marks.push({ t, prompt: 'REST, do not throw: talk with your hands' })
  show(open, 6000)
  return { marks, frames, screen: [1440, 810] }
}

describe('how a practice recording went', () => {
  it('counts the throws and finds the player’s own fist and open hand', () => {
    const r = judgeTake(take(6))
    expect(r.throws).toBe(6)
    expect(r.standard.caught).toBe(6)
    expect(r.standard.false).toBe(0)
    expect(r.restMinutes).toBeCloseTo(.1, 1)
  })
  it('offers its own settings only when they catch more', () => {
    const loose = judgeTake(take(6, 1.38))
    expect(loose.own!.caught).toBeGreaterThan(loose.standard.caught)
    expect(loose.best!.F).toBeGreaterThan(1.2)
    expect(judgeTake(take(6)).best).toBeNull()
  })
  it('has nothing to say about an empty file', () => {
    expect(judgeTake({ marks: [], frames: [], screen: [1440, 810] })).toMatchObject({ throws: 0, best: null })
  })
})
