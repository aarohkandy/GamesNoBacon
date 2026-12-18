import type { Landmark as Point } from './tracking'
type Landmarks = readonly Point[]

export function visible(p: Point | undefined, threshold = 0.45): p is Point {
  return !!p && (p.visibility ?? 1) >= threshold &&
    p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
}

// Use shoulder width for horizontal distances and nose-to-shoulder height
// for vertical ones. These units adapt to build, lens aspect and distance.
export type Torso = { x: number; y: number; w: number; h: number }
export type Player = Torso & { points: Point[] }

export function measure(points: Point[]): Player | undefined {
  const nose = points[0], left = points[11], right = points[12]
  if (!visible(nose) || !visible(left) || !visible(right)) return
  const x = 1 - (left.x + right.x) * 0.5, y = (left.y + right.y) * 0.5
  const w = left.x - right.x, h = y - nose.y
  if (w < 0.095 || w > 0.8 || h < 0.035 || h > 1.45 * w ||
      Math.abs(left.y - right.y) > 1.2 * h || Math.abs(1 - nose.x - x) > 0.65 * w) return
  return { points, x, y, w, h }
}

export function blend(a: Torso, b: Torso, f: number): Torso {
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f,
  }
}

// Require both an enduring match to the calibration and continuity with
// the most recent accepted frame. Never track a drifting nearest centroid.
export function matches(a: Torso, b: Torso, shift: number, scale: number): boolean {
  return Math.abs(a.x - b.x) <= a.w * shift &&
    Math.abs(a.y - b.y) <= a.h * shift * 1.4 &&
    Math.abs(b.w / a.w - 1) <= scale &&
    Math.abs(b.h / a.h - 1) <= scale + 0.22
}

export const isCentered = (p: Torso) => Math.abs(p.x - 0.5) < 0.135
export const handsRaised = (p: Player) => [15, 16].some(i =>
  visible(p.points[i], 0.36) && p.points[i].y < p.y + 0.62 * p.h)

// Keep a compact geometric snapshot for continuity. No image, landmark array
// or player profile is kept after losing the live subject.
export function snapshot({ x, y, w, h }: Torso): Torso {
  return { x, y, w, h }
}

export function proportions(p: Player) {
  const [a, b] = [p.points[23], p.points[24]]
  const hips = visible(a, 0.7) && visible(b, 0.7)
  const span = (i: number, j: number) => {
    const a = p.points[i], b = p.points[j]
    if (visible(a, 0.7) && visible(b, 0.7)) return Math.abs(a.x - b.x) / p.w
  }
  return {
    hips: span(23, 24), trunk: hips ? ((a.y + b.y) / 2 - p.y) / p.w : undefined,
    ears: span(7, 8), eyes: span(2, 5),
  }
}

export type Proportions = ReturnType<typeof proportions>
export function changedShape(a: Proportions, b: Proportions, interrupted: boolean) {
  let changes = 0
  for (const key of ['hips', 'trunk', 'ears', 'eyes'] as const) {
    const before = a[key], after = b[key]
    if (before === undefined || after === undefined || before < 0.06) continue
    if (Math.abs(after / before - 1) > (interrupted ? 0.27 : 0.39)) changes++
  }
  // Never use a single unstable landmark pair to reject normal movement.
  return changes >= 2
}

function overlaps(a: Torso, b: Torso): boolean {
  return Math.abs(a.x - b.x) < (a.w + b.w) * 0.56 &&
    Math.abs(a.y - b.y) < (a.h + b.h) * 0.9
}

// An occluded person may fail measure() entirely. A reliable head, shoulder
// or hip entering the locked torso still makes a second detection unsafe.
function occupies(points: Landmarks, p: Torso): boolean {
  for (const i of [0, 2, 5, 7, 8, 11, 12, 23, 24]) {
    const q = points[i]
    if (!visible(q, 0.2)) continue
    const dx = Math.abs(1 - q.x - p.x) / p.w
    const dy = (q.y - p.y) / p.h
    if (dx < 0.56 && dy > -1.85 && dy < (i >= 23 ? 3.6 : 1.25)) return true
  }
  return false
}

export function contested(poses: Point[][], a: Torso, b?: Torso) {
  let count = 0
  for (const points of poses) {
    const other = measure(points)
    const near = (p: Torso) => other ? overlaps(p, other) : occupies(points, p)
    if ((near(a) || (b && near(b))) && ++count > 1) return true
  }
  return false
}
