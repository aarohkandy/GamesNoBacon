import { describe, expect, it } from 'vitest'
import { createFollow, FOLLOW, toPicture, type Box } from '../src/follow'
import type { Landmark } from '../src/tracking'
import { createFistDetector, type LightEvent } from '../tactical/client/fist'
import { createCheck, type CheckInput } from '../tactical/client/camera-check.js'

const W = 1280, H = 720
/** A body with these shoulders, in pixels of the picture. */
function body(cx: number, cy: number, sw: number): Landmark[] {
  const points: Landmark[] = Array.from({ length: 33 }, () => ({ x: cx / W, y: cy / H, visibility: 1 }))
  points[11] = { x: (cx + sw / 2) / W, y: cy / H, visibility: 1 }
  points[12] = { x: (cx - sw / 2) / W, y: cy / H, visibility: 1 }
  return points
}
/** A hand with its palm at (cx, cy) and this wrist-to-knuckle size, in pixels; curl 0 open .. 1 fist. */
function hand(cx: number, cy: number, S: number, curl = 0): Landmark[] {
  const points: Landmark[] = [{ x: cx, y: cy + S * .6, z: 0 }]
  for (let finger = 0; finger < 5; finger++) {
    const side = (finger - 2) * S * .25, reach = [.55, 1, 1.35, 1.6, 1.85]
    const fist = [.55, 1, .9, .75, .65]
    for (let j = 1; j <= 4; j++) {
      const out = reach[j] * (1 - curl) + fist[j] * curl
      points.push({ x: cx + side * (j === 1 ? .8 : 1), y: cy + S * .6 - S * out, z: 0 })
    }
  }
  return points.map(p => ({ x: p.x / W, y: p.y / H, z: (p.z ?? 0) / W }))
}

describe('follow window', () => {
  const settle = (f: ReturnType<typeof createFollow>, poses: Landmark[][], from = 0, ms = 3000) => {
    let out = f.next(W, H, from)
    for (let t = from; t <= from + ms; t += 33) {
      if (t % 198 < 33) f.people(poses)
      out = f.next(W, H, t)
    }
    return out
  }

  it('takes the whole picture until somebody is seen', () => {
    const out = createFollow().next(W, H, 0)
    expect(out.box).toEqual({ x: 0, y: 0, w: W, h: H })
    expect(out.span).toBeNull()
    // the aim is then measured in the 4:3 middle, which is what a 640x480 camera saw
    expect(out.reach).toEqual({ x: .125, y: 0, w: .75, h: 1 })
  })

  it('cuts a window round a far player, sized by the shoulders, 4:3 and inside the picture', () => {
    const { box, span } = settle(createFollow(), [body(700, 420, 130)])
    expect(box.w).toBeCloseTo(130 * FOLLOW.wide, -1)
    expect(box.h).toBe(box.w * 3 / 4)
    expect(box.x + box.w / 2).toBeCloseTo(700, -1)
    expect(span).toBeCloseTo(130 / H, 3)
    const edge = settle(createFollow(), [body(1250, 700, 130)]).box
    expect(edge.x + edge.w).toBeLessThanOrEqual(W)
    expect(edge.y + edge.h).toBeLessThanOrEqual(H)
  })

  it('holds still while the body wobbles, then moves in one step', () => {
    const f = createFollow(), first = settle(f, [body(640, 400, 130)]).box
    let t = 3100
    for (let i = 0; i < 40; i++, t += 200) {
      f.people([body(640 + (i % 2 ? 40 : -40), 400 + (i % 3) * 10, 130 * (1 + (i % 5) * .02))])
      expect(f.next(W, H, t).box).toEqual(first)
    }
    const seen = new Set<number>()
    for (let i = 0; i < 20; i++, t += 33) { f.people([body(800, 400, 130)]); seen.add(f.next(W, H, t).box.x) }
    expect(seen.size).toBe(1)
    expect([...seen][0]).toBeGreaterThan(first.x)
  })

  it('stays with the largest person it chose', () => {
    const f = createFollow()
    settle(f, [body(300, 400, 100), body(900, 400, 150)])
    let out = settle(f, [body(300, 400, 260), body(900, 400, 150)], 3100)
    expect(out.box.x + out.box.w / 2).toBeCloseTo(900, -1)
    out = settle(f, [body(300, 400, 160)], 6200)
    expect(out.box.x + out.box.w / 2).toBeLessThan(500)
  })

  it('grows to keep a hand that goes to its edge, and keeps looking there if the body is lost', () => {
    const f = createFollow(), first = settle(f, [body(500, 400, 120)]).box
    const out = hand(first.x + first.w + 10, 400, 40)
    f.hands([out], 3100)
    const grown = f.next(W, H, 3100).box
    expect(grown.x + grown.w).toBeGreaterThan(first.x + first.w + 30)
    f.hands([out], 6000)
    const lost = f.next(W, H, 6000)
    expect(lost.span).toBeNull()
    expect(lost.box.w).toBeLessThan(W)
    expect(f.next(W, H, 9000).box.w).toBe(W)
  })

  it('at its widest it is the 4:3 middle, and does not slide off one hand to give the other room', () => {
    const f = createFollow(), first = settle(f, [body(720, 400, 370)]).box
    expect(first).toEqual({ x: 160, y: 0, w: 960, h: 720 })
    f.hands([hand(1010, 420, 120)], 3100)
    expect(f.next(W, H, 3100).box).toEqual(first)
    // a hand that really goes past the side is still followed
    f.hands([hand(1190, 420, 120)], 3200)
    const moved = f.next(W, H, 3200).box
    expect(moved.x).toBeGreaterThan(first.x)
    expect(moved.x + moved.w).toBeGreaterThan(1215)
  })

  it('maps points back to the picture exactly, z with them', () => {
    const box: Box = { x: 320, y: 90, w: 480, h: 360 }
    const truth = hand(600, 300, 50)
    truth[8].z = -.03
    const inWindow = truth.map(p => ({ x: (p.x * W - box.x) / box.w, y: (p.y * H - box.y) / box.h, z: p.z! * W / box.w }))
    const back = toPicture(inWindow, box, W, H)
    back.forEach((p, i) => {
      expect(p.x).toBeCloseTo(truth[i].x, 10)
      expect(p.y).toBeCloseTo(truth[i].y, 10)
      expect(p.z).toBeCloseTo(truth[i].z!, 10)
    })
  })
})

/** Frames of a player at `scale` times arm's length size: a fist held, pushed up and thrown, seen through a window. */
function play(scale: number, step: (t: number) => Box, opens = true) {
  const reach = { x: .5 - .375 * scale, y: .5 - .5 * scale, w: .75 * scale, h: scale }
  const detector = createFistDetector({ config: { lockMs: 1e9 }, targets: () => [{ yaw: 0, pitch: 0 }] })
  const events: LightEvent[] = []
  const places: { x: number; y: number }[] = []
  for (let i = 0, t = 1000; i < 60; i++, t += 33) {
    const curl = i < 10 ? 0 : i < 40 || !opens ? 1 : 0
    // in pictures of the whole player: 200 px left of the middle of an arm's length view, 60 px above
    const truth = hand(W / 2 - 200 * scale, H / 2 - 60 * scale, 130 * scale, curl)
    // what the models would have said of the window, mapped back
    const box = step(t)
    const found = toPicture(truth.map(p => ({ x: (p.x * W - box.x) / box.w, y: (p.y * H - box.y) / box.h, z: p.z! * W / box.w })), box, W, H)
    events.push(...detector.push({ time: t, hands: [found], sourceWidth: W, sourceHeight: H, reach }))
    const at = detector.state(t).right.cam
    if (at) places.push({ x: at.x, y: at.y })
  }
  return { events, places, state: detector.state(1000 + 59 * 33) }
}

describe('a window step and a far player', () => {
  const still = () => ({ x: 0, y: 0, w: W, h: H })
  const stepping = (t: number) => t < 1900 ? { x: 0, y: 0, w: 960, h: 720 } : { x: 200, y: 100, w: 640, h: 480 }

  it('a step is no throw and no jump', () => {
    const { events, places } = play(1, stepping, false)
    expect(events.map(e => e.type).filter(k => k !== 'shield')).toEqual(['close'])
    expect(places.length).toBeGreaterThan(55)
    for (let i = 1; i < places.length; i++) expect(Math.hypot(places[i].x - places[i - 1].x, places[i].y - places[i - 1].y)).toBeLessThan(.005)
  })

  it('the same movement aims and throws the same at arm length and three times as far', () => {
    const near = play(1, still), far = play(1 / 3, still)
    for (const r of [near, far]) expect(r.events.map(e => e.type).filter(k => k !== 'shield')).toEqual(['close', 'burst'])
    const aim = (r: typeof near) => (r.events.find(e => e.type === 'burst') as Extract<LightEvent, { type: 'burst' }>).aim
    expect(aim(far).yaw).toBeCloseTo(aim(near).yaw, 6)
    expect(aim(far).pitch).toBeCloseTo(aim(near).pitch, 6)
    // on the picture the far hand is where it really is, a third as far from the middle
    expect(.5 - far.state.right.cam!.x).toBeCloseTo((.5 - near.state.right.cam!.x) / 3, 6)
    expect(far.state.right.at!.x).toBeCloseTo(near.state.right.at!.x, 6)
  })
})

describe('camera check, how near', () => {
  const nobody = (span: number | null): CheckInput => ({ stream: 'on', model: 'ready', luma: 120, fps: 30, burst: false, turned: false, span, light: null, seen: { left: null, right: null } })
  const says = (span: number | null) => {
    const check = createCheck()
    let view = check.push(nobody(span), 0)
    for (let t = 33; t < 3000; t += 33) view = check.push(nobody(span), t)
    return view.fault
  }
  it('says far or near plainly when the body is seen and no hand can be', () => {
    expect(says(.14)).toBe('far')
    expect(says(1.4)).toBe('near')
    expect(says(.3)).toBe('nohands')
    expect(says(null)).toBe('nohands')
  })
})
