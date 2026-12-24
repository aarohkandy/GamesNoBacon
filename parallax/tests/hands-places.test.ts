// The two places where a choice is made by hand, played end to end: the camera detector's events into the director.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFistDetector, type LightEvent } from '../tactical/client/fist'
// @ts-expect-error the director is plain JavaScript
import { createCampaign, routeLegs, writeSave, freshSave, loadSave } from '../tactical/client/campaign.js'
// @ts-expect-error the same
import { PLACES } from '../tactical/client/places.js'
import type { Landmark } from '../src/tracking'

const W = 1600, H = 900, TAN = Math.tan(36 * Math.PI / 180)

/** An open palm, mirrored picture coords: x, y of the palm's middle. */
function palm(x: number, y: number): Landmark[] {
  const p: [number, number][] = Array.from({ length: 21 }, () => [0, 0])
  ;[[-.42, -.93], [0, -1], [.38, -.95], [.7, -.82]].forEach(([bx, by], f) => {
    for (let j = 0; j < 4; j++) p[5 + f * 4 + j] = [bx * (1 + .85 * j / 3), by * (1 + .85 * j / 3)]
  })
  for (let j = 1; j <= 4; j++) p[j] = [-.3 - .15 * j, -.2 - .12 * j]
  const mid = [0, 5, 9, 13, 17].reduce((a, i) => [a[0] + p[i][0] / 5, a[1] + p[i][1] / 5], [0, 0])
  return p.map(([px, py]) => ({ x: 1 - x + (px - mid[0]) * .12 * H / W, y: y + (py - mid[1]) * .12, z: 0 }))
}
/** Where on the picture a hand must be to aim there. */
const at = (aim: { yaw: number; pitch: number }) =>
  [(Math.tan(aim.yaw) / (TAN * W / H) + 1) / 2, (1 - Math.tan(aim.pitch) / (Math.cos(aim.yaw) * TAN)) / 2] as const

const store = () => {
  const items = new Map<string, string>()
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, String(v)) }
}
function world(place: number) {
  routeLegs(PLACES[place])
  const storage = store()
  writeSave(storage, { ...freshSave(), place, seenIntro: true })
  const crew = { spawn() {}, burst() {}, reset() {}, calm() {}, alive: () => 0, update: () => [], members: () => [], tune() {}, lure() {}, ember() {}, give() {}, shield() {} }
  let hands: Landmark[][] = [], t = 1000
  const events: LightEvent[] = []
  const detector = createFistDetector({ screenAspect: () => W / H, receiver: a => campaign.receiver(a), targets: () => campaign.targets() })
  const source = { update: () => {
    const out = detector.push({ time: t, hands, sourceWidth: W, sourceHeight: H })
    events.push(...out)
    return { events: out, light: detector.state(t) }
  } }
  const campaign = createCampaign({ places: PLACES, storage, crew, flash: {}, camera: true, scene: new THREE.Scene(), source, say: () => {} })
  /** Run `seconds` with the hand held wherever `where` says (null: no hand). */
  const run = (seconds: number, where: () => readonly [number, number] | null = () => null) => {
    for (const end = t + seconds * 1000; t < end; t += 50) {
      const spot = where()
      hands = spot ? [palm(spot[0], spot[1])] : []
      campaign.update(.05, t)
    }
  }
  /** Walk on until `done`, a hand in the lap: seen, so nothing pauses, and doing nothing. */
  const until = (done: () => boolean) => {
    for (let i = 0; i < 400 && !done(); i++) run(1, () => [.85, .93])
    expect(done()).toBe(true)
  }
  return { campaign, run, until, events, save: () => loadSave(storage) }
}

describe('Osei’s two lamps, by camera hand', () => {
  const choosing = () => {
    const w = world(5)
    w.until(() => w.campaign.state.phase === 'choice')
    w.run(5) // he asks
    const spot = (side: 'give' | 'pass') => {
      const lamp = w.campaign.state.answers![side], eye = w.campaign.state.pose
      const yaw = eye.yaw - Math.atan2(eye.x - lamp.x, eye.z - lamp.z)
      return at({ yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: Math.atan2(1.1 - eye.y, Math.hypot(lamp.x - eye.x, lamp.z - eye.z)) - eye.pitch })
    }
    return { ...w, spot }
  }
  it('answers to an open hand held out to either lamp, and to nothing else', () => {
    for (const side of ['give', 'pass'] as const) {
      const { campaign, run, spot, save } = choosing()
      run(8)                              // no hands
      run(6, () => [.5, .45])             // a hand between the lamps
      expect(campaign.state.phase).toBe('choice')
      expect(save().osei).toBeNull()
      run(.4, () => spot(side))           // passing over it
      run(1, () => [.5, .45])
      expect(save().osei).toBeNull()
      run(1.4, () => spot(side))          // not yet: it cannot be taken back
      run(1, () => [.5, .45])
      expect(save().osei).toBeNull()
      run(3, () => spot(side))
      run(8)                              // the choice is written down once he has spoken
      expect(save().osei).toBe(side)
    }
  })
  it('is not answered by a hand that was already resting on a lamp when he asked', () => {
    const w = world(5)
    let spot: readonly [number, number] = [.5, .45]
    w.until(() => w.campaign.state.phase === 'choice')
    const lamp = w.campaign.state.answers!.give, eye = w.campaign.state.pose
    const yaw = () => eye.yaw - Math.atan2(eye.x - lamp.x, eye.z - lamp.z)
    w.run(12, () => { spot = at({ yaw: Math.atan2(Math.sin(yaw()), Math.cos(yaw())), pitch: 0 }); return spot })
    expect(w.save().osei).toBeNull()
  })
})

describe('Lio on the flight deck, by camera hand: “Hand down: stay. Palm: go.”', () => {
  const asked = () => {
    const w = world(7)
    w.until(() => w.campaign.state.playing?.kind === 'stay')
    for (let i = 0; i < 100 && !w.campaign.targets().length; i++) w.run(.25, () => [.85, .93])
    return w
  }
  it('says goodbye to a palm held on him', () => {
    const { campaign, run, events } = asked()
    const him = at(campaign.targets()[0])
    run(1.5, () => him)
    expect(events.some(e => e.type === 'burst')).toBe(true)
    expect(events.some(e => e.type === 'give')).toBe(false)
    run(3)
    expect((campaign.state.playing as { sitting: boolean } | null)?.sitting ?? false).toBe(false)
  })
  it('stays when the hands are down', () => {
    const { campaign, run } = asked()
    run(9, () => null)
    expect((campaign.state.playing as unknown as { sitting: boolean }).sitting).toBe(true)
  })
})
