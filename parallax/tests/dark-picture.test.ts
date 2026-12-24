import { describe, expect, it } from 'vitest'
import { createDarkFix, DARK, personLuma } from '../src/dark-picture.js'

/** RGBA of one colour per pixel, from a function of its place. */
const picture = (w: number, h: number, at: (x: number, y: number) => number[]) => {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4)
  return data
}

describe('the dark room', () => {
  it('judges the player, not the bright window behind them', () => {
    // a window over the upper right third, the player dim in the middle
    const data = picture(32, 24, (x, y) => x > 18 && y < 14 ? [240, 240, 250] : [30, 30, 34])
    expect(personLuma(data, 32, 24)).toBeLessThan(DARK.on)
  })
  it('works on a dark picture and leaves a lit one alone, without blinking between', () => {
    const fix = createDarkFix()
    expect(fix.judge(120)).toBe(false)
    expect(fix.judge(DARK.on - 1)).toBe(true)
    expect(fix.judge(DARK.on + 5)).toBe(true)
    expect(fix.judge(DARK.off + 1)).toBe(false)
  })
  it('averages grain away, lifts, and takes a colour cast back', () => {
    const fix = createDarkFix()
    let n = 0
    const grain = () => ((n = (n * 75 + 74) % 65537) % 21) - 10
    let out: Uint8ClampedArray = new Uint8ClampedArray(0)
    for (let k = 0; k < 6; k++) out = fix.apply(picture(16, 12, () => { const g = grain(); return [20 + g, 30 + g, 40 + g] }), 16, 12)
    const reds = Array.from({ length: 192 }, (_, p) => out[p * 4])
    const mean = reds.reduce((a, b) => a + b, 0) / 192
    expect(mean).toBeGreaterThan(30)                                    // red was 20 and weakest
    expect(Math.sqrt(reds.reduce((a, b) => a + (b - mean) ** 2, 0) / 192)).toBeLessThan(9)  // grain was 6 before a gain of 2
  })
  it('lets something that moved through at once', () => {
    const fix = createDarkFix()
    for (let k = 0; k < 4; k++) fix.apply(picture(16, 12, () => [20, 20, 20]), 16, 12)
    expect(fix.apply(picture(16, 12, () => [120, 120, 120]), 16, 12)[0]).toBe(180)
  })
})
