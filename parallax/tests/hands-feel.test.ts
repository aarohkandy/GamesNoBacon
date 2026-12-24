import { describe, expect, it } from 'vitest'
import { FIST, createPredictor } from '../tactical/client/fist'
import { createCalibration } from '../tactical/client/hand-calibrate.js'
import { createAdvice } from '../tactical/client/hand-help.js'
import { throwFeatures, throwScore, type Glance } from '../tactical/client/throw-gate.js'
import { WEIGHTS } from '../tactical/client/throw-gate-weights.js'

let seed = 7
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const gauss = (sd: number) => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()) * sd

describe('where the hand is drawn', () => {
  it('holds still under tracker noise', () => {
    const p = createPredictor(FIST)
    let sum = 0, n = 0, last = 0
    for (let i = 0; i < 300; i++) {
      p.step(.5 + gauss(.003), .5 + gauss(.003), .12, i * 33.3)
      const { x } = p.at(20)
      if (i > 30) { sum += Math.abs(x - last); n++ }
      last = x
    }
    // half of what came in, or less
    expect(sum / n).toBeLessThan(.003 * 2 / Math.sqrt(Math.PI) / 2)
  })
  it('keeps up with a moving hand and does not run past one that stops', () => {
    const p = createPredictor(FIST)
    // half a picture in half a second, easing in and out the way an arm does
    const where = (t: number) => { const k = Math.min(t, 500) / 500; return .2 + .5 * k * k * (3 - 2 * k) }
    let furthest = 0
    for (let t = 0; t <= 900; t += 33.3) {
      p.step(where(t), .5, .12, t)
      const { x } = p.at(20)
      if (t > 150 && t < 350) expect(Math.abs(x - where(t + 20 + FIST.cameraLag))).toBeLessThan(.05)
      furthest = Math.max(furthest, x)
    }
    expect(furthest).toBeLessThan(where(900) + .035)
  })
})

describe('calibration', () => {
  const hand = (o: number) => ({ o, size: .15 })
  it('learns open and closed, then waits for one throw', () => {
    const c = createCalibration()
    let t = 0
    const run = (o: number, ms: number) => { for (const end = t + ms; t < end; t += 33) c.push({ left: hand(o), right: hand(o), burst: false }, t) }
    run(1.85, 800)
    expect(c.step).toBe('fists')
    run(1.05, 800)
    expect(c.step).toBe('throw')
    c.push({ left: null, right: hand(1.9), burst: true }, t)
    expect(c.step).toBe('done')
    expect(c.profile).toEqual({ F: 1.05, O: 1.85 })
  })
  it('never leaves a player stuck, and then keeps the defaults', () => {
    const c = createCalibration()
    for (let t = 0; t < 40000; t += 33) c.push({ left: null, right: null, burst: false }, t)
    expect(c.step).toBe('done')
    expect(c.profile).toBeNull()
  })
})

describe('plain help', () => {
  const light = (lostMs: number) => ({ left: { present: false }, right: { present: false }, lean: 0, lostMs }) as never
  it('says what is wrong only once it has lasted', () => {
    const advise = createAdvice()
    expect(advise({ luma: 20 }, 0)).toBe('')
    expect(advise({ luma: 20 }, 1000)).toMatch(/to the light/)
    expect(advise({ luma: 120 }, 1100)).toBe('')
    advise({ luma: 120, light: light(4000) }, 2000)
    expect(advise({ luma: 120, light: light(5000) }, 3000)).toMatch(/cannot see/)
  })
})

describe('the throw gate', () => {
  const glance = (t: number, o: number): Glance => ({ t, o, ratios: [o, o, o, o], joints: null, S: .15, x: .5, y: .5, tilt: 0 })
  it('has weights that fit its features', () => {
    const features = throwFeatures([glance(0, 1.05), glance(33, 1.05), glance(66, 1.05), glance(100, 1.9)], .3)
    expect(features.every(Number.isFinite)).toBe(true)
    if (WEIGHTS) {
      expect(WEIGHTS.mean).toHaveLength(features.length)
      expect(WEIGHTS.layers[0][0].w[0]).toHaveLength(features.length)
    }
    expect(throwScore(features)).toBeGreaterThanOrEqual(0)
    expect(throwScore(features)).toBeLessThanOrEqual(1)
  })
})
