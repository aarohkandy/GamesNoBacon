import { describe, expect, it } from 'vitest'
import { createFistDetector, type Glimpse } from '../tactical/client/fist'
import { createLightNet, NET_H, NET_W } from '../src/light-net.js'
import { LIGHT_NET } from '../src/light-net-weights.js'

const hand = (fist: number, open: number, x = .3): Glimpse => ({ x, y: .5, size: .15, p: [fist, .05, open] })

/** Frames at 30 a second in which MediaPipe sees nothing and only the net speaks. */
function play(script: [ms: number, seen: Glimpse[]][], something = true) {
  // something to shoot, where the hand is (mirrored: .7 across)
  const TAN = Math.tan(36 * Math.PI / 180), yaw = Math.atan(.4 * TAN * 16 / 9)
  const detector = createFistDetector({ targets: () => something ? [{ yaw, pitch: 0 }] : [] })
  const events: string[] = []
  let t = 1000
  for (const [ms, seen] of script) for (const end = t + ms; t < end; t += 33.3) {
    for (const e of detector.push({ time: t, hands: [], seen, sourceWidth: 640, sourceHeight: 480 })) events.push(e.type)
  }
  return events
}

describe('a hand only the light net sees', () => {
  it('gathers in a held fist and shoots from the palm it opens into', () => {
    expect(play([[700, [hand(.8, .05)]], [800, [hand(.05, .8)]]])).toEqual(['close', 'burst'])
  })
  it('takes an open palm on something for a hand: in a dark room the net may be all there is', () => {
    expect(play([[900, [hand(.05, .8)]]])).toEqual(['burst'])
  })
  it('does nothing for an open palm on nothing, a half-open one, a faint shape or a passing fist', () => {
    expect(play([[900, [hand(.05, .8)]]], false)).toEqual([])
    expect(play([[900, [hand(.05, .3)]]])).toEqual([])
    expect(play([[900, [hand(.2, .05)]]])).toEqual([])
    expect(play([[66, [hand(.8, .05)]], [300, []]])).toEqual([])
  })
})

describe('two blurs before the face', () => {
  const at = (x: number, y: number): Glimpse => ({ x, y, size: .15, p: [.2, .1, .5] })
  it('are two hands, enough for the block; one, or two held low, are not', () => {
    expect(play([[900, [at(.43, .4), at(.57, .4)]]])).toEqual(['shield', 'shield'])
    expect(play([[900, [at(.43, .4)]]])).toEqual([])
    expect(play([[900, [at(.43, .75), at(.57, .75)]]])).toEqual([])
  })
})

describe('the net itself', () => {
  it('loads its weights and finds no hand on a blank wall', () => {
    const net = createLightNet(Uint8Array.from(atob(LIGHT_NET), c => c.charCodeAt(0)).buffer)
    expect(net.forward(new Uint8Array(NET_W * NET_H).fill(120)).d.length).toBe(4 * 40 * 30)
    expect(net.detect(new Uint8Array(NET_W * NET_H).fill(120), .5)).toEqual([])
  })
})
