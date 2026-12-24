import { describe, expect, it } from 'vitest'
import { createFistDetector, type Glimpse } from '../tactical/client/fist'
import { createLightNet, NET_H, NET_W } from '../src/light-net.js'
import { LIGHT_NET } from '../src/light-net-weights.js'

const hand = (fist: number, open: number, x = .3): Glimpse => ({ x, y: .5, size: .15, p: [fist, .05, open] })

/** Frames at 30 a second in which MediaPipe sees nothing and only the net speaks. */
function play(script: [ms: number, seen: Glimpse[]][]) {
  const detector = createFistDetector({})
  const events: string[] = []
  let t = 1000
  for (const [ms, seen] of script) for (const end = t + ms; t < end; t += 33.3) {
    for (const e of detector.push({ time: t, hands: [], seen, sourceWidth: 640, sourceHeight: 480 })) events.push(e.type)
  }
  return events
}

describe('a hand only the light net sees', () => {
  it('gathers in a held fist and bursts when it opens', () => {
    expect(play([[500, [hand(.8, .05)]], [200, [hand(.05, .8)]]])).toEqual(['close', 'burst'])
  })
  it('does nothing for an open hand, a faint shape or a passing fist', () => {
    expect(play([[900, [hand(.05, .8)]]])).toEqual([])
    expect(play([[900, [hand(.2, .05)]]])).toEqual([])
    expect(play([[66, [hand(.8, .05)]], [300, []]])).toEqual([])
  })
})

describe('the net itself', () => {
  it('loads its weights and finds no hand on a blank wall', () => {
    const net = createLightNet(Uint8Array.from(atob(LIGHT_NET), c => c.charCodeAt(0)).buffer)
    expect(net.forward(new Uint8Array(NET_W * NET_H).fill(120)).d.length).toBe(4 * 40 * 30)
    expect(net.detect(new Uint8Array(NET_W * NET_H).fill(120), .5)).toEqual([])
  })
})
