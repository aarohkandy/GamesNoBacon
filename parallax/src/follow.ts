// Hands from across the room. The hand models look at a small picture, so instead of shrinking the whole
// camera picture they are given a window of it that holds what the player's hands can reach, cut at full
// size. The window follows the body and is held still: MediaPipe tracks from the frame before.
// Pure: no DOM, no camera, no clock of its own.
import type { Landmark } from './tracking'

export type Box = { x: number; y: number; w: number; h: number }
export type Sighting = {
  /** What the hand models are to look at, in pixels of the whole picture. */
  box: Box
  /** What aim, throws and hand sizes are measured in (fist.ts), as fractions of the whole picture. */
  reach: Box
  /** Shoulder width in picture heights, or null when no body is seen: how near the player is. */
  span: number | null
}

export const FOLLOW = {
  wide: 4.5,        // the window, in shoulder widths
  least: 400,       // px: a narrower one would only be enlarged
  step: .18,        // the window changes only when the wanted one differs this much in size,
  shift: .15,       // or its centre has moved this much of its width
  margin: 2,        // hand sizes kept round a hand near the window's edge
  reach: 3,         // the reach box, in shoulder widths: an arm's length picture, at any distance
  shoulders: .65,   // how far down the reach box the shoulders sit
  lost: 1500,       // ms a body, or a hand, is remembered
}
export type FollowConfig = typeof FOLLOW

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
type Person = { x: number; y: number; sw: number; t: number }
/** A hand's bounds as fractions of the picture, and its size (wrist to knuckle) in picture heights. */
type Held = { x0: number; y0: number; x1: number; y1: number; size: number; t: number }

export function createFollow(config: Partial<FollowConfig> = {}) {
  const cfg = { ...FOLLOW, ...config }
  let poses: Landmark[][] | null = null, person: Person | null = null
  let hands: Held[] = []
  let box: Box | null = null, reach: Box | null = null, easing = false, at = 0, W = 0, H = 0

  /** Of several people the largest, and then that one for as long as they are there. */
  function choose(all: Landmark[][], time: number) {
    const found = all.flatMap(p => {
      const a = p[11], b = p[12]
      if (!a || !b || Math.min(a.visibility ?? 1, b.visibility ?? 1) < .5) return []
      const sw = Math.hypot((a.x - b.x) * W, (a.y - b.y) * H)
      return sw > .05 * H ? [{ x: (a.x + b.x) / 2 * W, y: (a.y + b.y) / 2 * H, sw, t: time }] : []
    })
    if (!person) {
      person = found.sort((a, b) => b.sw - a.sw)[0] ?? null
      return
    }
    const off = (p: Person) => Math.hypot(p.x - person!.x, p.y - person!.y)
    const same = found.filter(p => off(p) < person!.sw).sort((a, b) => off(a) - off(b))[0]
    if (!same) return
    // shoulders turned sideways look narrow: grow at once, shrink slowly
    const sw = same.sw > person.sw ? same.sw : person.sw + (same.sw - person.sw) * (1 - Math.exp(-(time - person.t) / 1000))
    person = { ...same, sw }
  }

  /** A 4:3 window of this width centred here, kept inside the picture. */
  function fit(cx: number, cy: number, w: number): Box {
    w = Math.round(clamp(w, Math.min(cfg.least, W), Math.min(W, H * 4 / 3)) / 4) * 4
    const h = Math.min(H, w * 3 / 4)
    return { x: Math.round(clamp(cx - w / 2, 0, W - w)), y: Math.round(clamp(cy - h / 2, 0, H - h)), w, h }
  }

  /** The hand's bounds in pixels, with `pad` hand sizes round it, kept inside the picture. */
  const bounds = (k: Held, pad: number) => ({
    x0: Math.max(0, k.x0 * W - pad * k.size * H), y0: Math.max(0, k.y0 * H - pad * k.size * H),
    x1: Math.min(W, k.x1 * W + pad * k.size * H), y1: Math.min(H, k.y1 * H + pad * k.size * H),
  })

  /** `base` grown until the hands seen lately are well inside it. */
  function cover(base: Box) {
    let x0 = base.x, y0 = base.y, x1 = base.x + base.w, y1 = base.y + base.h
    for (const k of hands) {
      const b = bounds(k, cfg.margin)
      x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1)
    }
    const want = fit((x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, (y1 - y0) * 4 / 3)), most = fit(W / 2, H / 2, W)
    if (want.w < most.w) return want
    // As large as it can be: then it is the middle of the picture, which is what a 4:3 camera mode shows, so a
    // player up close is seen as before. It moves only as far as a hand that leaves that needs: sliding it to
    // give a hand room would push the other, not yet seen, off the far side.
    if (!hands.length) return most
    const own = hands.map(k => bounds(k, 0))
    const move = (centre: number, size: number, lo: number, hi: number) => hi - lo > size ? (lo + hi) / 2 : clamp(centre, hi - size / 2, lo + size / 2)
    return fit(move(W / 2, most.w, Math.min(...own.map(b => b.x0)), Math.max(...own.map(b => b.x1))),
      move(H / 2, most.h, Math.min(...own.map(b => b.y0)), Math.max(...own.map(b => b.y1))), most.w)
  }

  function window(): Box {
    const full = { x: 0, y: 0, w: W, h: H }
    // no body: keep looking where the hands are; no hands either, the whole picture
    const base = person ? fit(person.x, person.y, cfg.wide * person.sw) : hands.length && box ? box : null
    if (!base) return box = full
    const want = cover(base)
    if (!box) return box = want
    const grown = Math.max(want.w / box.w, box.w / want.w, want.h / box.h, box.h / want.h)
    const moved = Math.hypot(want.x + want.w / 2 - box.x - box.w / 2, want.y + want.h / 2 - box.y - box.h / 2)
    const out = hands.some(k => {
      const b = bounds(k, .5)
      return b.x0 < box!.x || b.y0 < box!.y || b.x1 > box!.x + box!.w || b.y1 > box!.y + box!.h
    })
    if (grown > 1 + cfg.step || moved > cfg.shift * box.w || out && (grown > 1.02 || moved > .02 * box.w)) box = want
    return box
  }

  /** The frame the rules measure in. It never steps: it eases, so that the aim does not jump. */
  function reaching(dt: number): Box {
    const most = Math.min(W, H * 4 / 3)
    let want: Box
    if (person) {
      const w = Math.min(cfg.reach * person.sw, most), h = Math.min(H, w * 3 / 4)
      want = { x: clamp(person.x - w / 2, 0, W - w), y: clamp(person.y - cfg.shoulders * h, 0, H - h), w, h }
    } else if (reach) return reach
    else {
      const h = Math.min(H, most * 3 / 4)
      return { x: (W - most) / 2, y: (H - h) / 2, w: most, h }  // not kept: the first body seen is taken at once
    }
    if (!reach) return reach = want
    const off = Math.max(Math.abs(want.w / reach.w - 1), Math.hypot(want.x + want.w / 2 - reach.x - reach.w / 2, want.y + want.h / 2 - reach.y - reach.h / 2) / reach.w)
    if (off > .07) easing = true
    else if (off < .01) easing = false
    if (easing) {
      const k = 1 - Math.exp(-dt / 400)
      reach = { x: reach.x + (want.x - reach.x) * k, y: reach.y + (want.y - reach.y) * k, w: reach.w + (want.w - reach.w) * k, h: reach.h + (want.h - reach.h) * k }
    }
    return reach
  }

  return {
    /** What the body model saw, in fractions of the whole picture. */
    people(seen: Landmark[][]) { poses = seen },
    /** The hands found in the last picture, in fractions of the whole picture. */
    hands(found: Landmark[][], time: number) {
      hands = hands.filter(k => time - k.t <= cfg.lost)
      const now = found.filter(h => h.length === 21).map(h => {
        const xs = h.map(p => p.x), ys = h.map(p => p.y)
        return {
          x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys),
          size: Math.hypot((h[9].x - h[0].x) * (W / H || 1), h[9].y - h[0].y), t: time,
        }
      })
      // a hand seen again replaces where it was
      hands = [...hands.filter(k => !now.some(n => Math.hypot((n.x0 + n.x1 - k.x0 - k.x1) / 2, (n.y0 + n.y1 - k.y0 - k.y1) / 2) < 3 * n.size)), ...now]
    },
    /** For the picture about to be looked at. */
    next(width: number, height: number, time: number): Sighting {
      if (width !== W || height !== H) { W = width; H = height; box = reach = person = null; hands = [] }
      const dt = Math.max(0, time - at)
      at = time
      if (poses) { choose(poses, time); poses = null }
      if (person && time - person.t > cfg.lost) person = null
      hands = hands.filter(k => time - k.t <= cfg.lost)
      const r = reaching(dt)
      return { box: window(), reach: { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H }, span: person ? person.sw / H : null }
    },
  }
}

/** Points found in the window, as fractions of the whole picture. z is in picture widths, as x is. */
export function toPicture(points: Landmark[], box: Box, width: number, height: number): Landmark[] {
  return points.map(p => ({ ...p, x: (box.x + p.x * box.w) / width, y: (box.y + p.y * box.h) / height, z: (p.z ?? 0) * box.w / width }))
}
