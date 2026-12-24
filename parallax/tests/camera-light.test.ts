import { describe, expect, it } from 'vitest'
import { createGlare, GLARE, personLight, personSeen } from '../tactical/client/camera-light.js'

const run = (glare: (luma: number, t: number) => boolean, luma: number, from: number, ms: number) => {
  let lit = false
  for (let t = from; t <= from + ms; t += 100) lit = glare(luma, t)
  return lit
}

describe('the screen lights the hands', () => {
  it('stays dark in a good picture', () => expect(run(createGlare(), 140, 0, 5000)).toBe(false))

  it('lights a dim picture, and not for a blink', () => {
    const glare = createGlare()
    expect(run(glare, 40, 0, GLARE.after - 200)).toBe(false)
    expect(run(glare, 140, 1000, 200)).toBe(false)
    expect(run(glare, 40, 2000, GLARE.after + 100)).toBe(true)
  })

  it('goes out once the picture has been good for a while, not before', () => {
    const glare = createGlare()
    run(glare, 40, 0, 2000)
    expect(run(glare, 115, 2100, 10000)).toBe(true)
    expect(run(glare, 140, 13000, GLARE.gone - 200)).toBe(true)
    expect(run(glare, 140, 13000, GLARE.gone + 200)).toBe(false)
  })

  it('stays for good rather than blink when the light was what made the picture good', () => {
    const glare = createGlare()
    run(glare, 40, 0, 2000)
    run(glare, 140, 2100, GLARE.gone + 200)
    expect(run(glare, 40, 8000, 2000)).toBe(true)
    expect(run(glare, 200, 11000, 30000)).toBe(true)
  })
})

describe('how light the player is', () => {
  it('is what the tracker last said, or nothing', () => {
    personLight(40)
    expect(personSeen()).toBe(40)
    personLight(null)
    expect(personSeen()).toBeNull()
  })
})
