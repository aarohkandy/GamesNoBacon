import type { FingerCurls, Landmark, ProjectedHand } from './tracking'

type Vec = { x: number; y: number; z: number }
type Palm = Pick<ProjectedHand, 'roll' | 'yaw' | 'pitch' | 'curls' | 'spread'>
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
const delta = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
const length = (v: Vec) => Math.hypot(v.x, v.y, v.z)
const cross = (a: Vec, b: Vec): Vec => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
const angle = (a: Vec, b: Vec) => Math.acos(clamp(dot(a, b), -1, 1))

function unit(v: Vec, min = 0.0005): Vec | undefined {
  const size = length(v)
  if (!Number.isFinite(size) || size < min) return
  return { x: v.x / size, y: v.y / size, z: v.z / size }
}

function filtered(value: number, previous: number | undefined, dt: number, tau = 70) {
  if (previous === undefined || !Number.isFinite(previous)) return value
  const error = value - previous
  if (Math.abs(error) < 0.014) return previous
  return previous + error * (1 - Math.exp(-dt / tau))
}

// Flexion at the two joints of each digit, plus the finger's out-of-plane
// bend at its base. In-plane spread and whole-palm rotation don't count.
function curls(points: (Vec | undefined)[], normal: Vec, old: FingerCurls | undefined, dt: number) {
  const result: FingerCurls = [0, 0, 0, 0, 0]
  for (let finger = 0; finger < 5; finger++) {
    const i = 1 + finger * 4
    const a = points[i], b = points[i + 1], c = points[i + 2], d = points[i + 3]
    if (!a || !b || !c || !d) return
    const first = unit(delta(b, a)), second = unit(delta(c, b)), third = unit(delta(d, c))
    if (!first || !second || !third) return
    const bend = angle(first, second) + angle(second, third)
    const base = Math.asin(clamp(Math.abs(dot(first, normal)), 0, 1))
    const amount = finger === 0 ? (bend - 0.12) / 1.95 : (bend + 0.6 * base - 0.15) / 2.85
    result[finger] = filtered(clamp(amount, 0, 1), old?.[finger], dt, 52)
  }
  return result
}

// Express each digit in its own palm plane. Both axes rotate with the
// hand, so opening a fan survives mirroring, wrist roll and foreshortening.
// A closed fist provides poor leverage for this angle. Let the animation
// fold in the fingers as their projected directions become indeterminate.
function fingerSpread(points: (Vec | undefined)[], up: Vec, normal: Vec,
  previous: Palm['spread'], dt: number): Palm['spread'] {
  const across = cross(up, normal)
  const result: NonNullable<Palm['spread']> = [0, 0, 0, 0, 0]
  const limits = [[.12, 1.3], [-.04, .46], [-.16, .2], [-.32, .1], [-.57, .05]]
  for (let digit = 0; digit < 5; digit++) {
    const i = 1 + digit * 4
    const base = points[i], distal = points[i + 2]
    if (!base || !distal) return
    const axis = unit(delta(distal, base))
    const along = axis && dot(axis, up)
    const raw = axis && along !== undefined && along > .12
      ? Math.atan2(-dot(axis, across), along) : digit === 0 ? .63 : 0
    const [min,max] = limits[digit]
    const a = filtered(clamp(raw, min, max), previous?.[digit], dt, 55)
    // The padded knuckles can touch while the palm faces the camera.
    result[digit] = digit < 2 ? a : Math.min(result[digit - 1] + .026, a)
  }
  return result
}

/** Derive a presentation pose from a single already-associated hand. No raw
 * measurements survive the call. Camera aspect defaults to requested 960×720.
 * MediaPipe depth is relative to the wrist and measured in image-width units. */
export function measureHandPose(
  landmarks: readonly Landmark[], previous: Palm | null | undefined, dtMs: number, aspect = 4 / 3,
): Palm | undefined {
  if (!Number.isFinite(aspect) || aspect < 0.4 || aspect > 3 || !Number.isFinite(dtMs)) return
  const dt = clamp(dtMs, 0, 150)
  const points = landmarks.map((p): Vec | undefined => {
    if (!(p?.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) ||
        (p.z !== undefined && !(Math.abs(p.z) <= 1))) return
    // Mirror X once, convert to Y up, and take Z positive toward the lens.
    return { x: -p.x, y: -p.y / aspect, z: -(p.z ?? 0) }
  })
  const wrist = points[0], middle = points[9], index = points[5], pinky = points[17]
  if (!wrist || !middle || !index || !pinky) return
  const up = unit(delta(middle, wrist), 0.004)
  const across = unit(delta(pinky, index), 0.003)
  if (!up || !across || Math.hypot(up.x, up.y) < 0.12) return
  const normal = unit(cross(across, up), 0.2)
  if (!normal) return

  const roll = Math.atan2(up.x, up.y)
  // At straight down, atan2 wraps between +π and -π. Both are beyond
  // the glove's travel. Hold the current side until the palm clearly turns.
  const prior = previous?.roll
  const down = Math.abs(roll) > Math.PI - 0.22
  const target = down && prior !== undefined && Math.abs(prior) > 0.06
    ? Math.sign(prior) * 1.55 : clamp(roll, -1.55, 1.55)
  const result: Palm = { roll: filtered(target, prior, dt) }
  if ([0, 5, 9, 17].some(i => landmarks[i].z === undefined)) return result
  result.pitch = filtered(clamp(Math.asin(clamp(up.z, -1, 1)), -1.15, 1.15), previous?.pitch, dt)

  // Undo roll and pitch before measuring twist. Pick the viewer-facing
  // normal regardless of which side of the hand is shown or which hand it is.
  const horizontal = { x: Math.cos(roll), y: -Math.sin(roll), z: 0 }
  const forward = cross(horizontal, up)
  const side = dot(across, horizontal)
  if (Math.abs(side) > 0.085) {
    const yaw = Math.atan2(-dot(across, forward) * Math.sign(side), Math.abs(side))
    result.yaw = filtered(clamp(yaw, -1.2, 1.2), previous?.yaw, dt)
  }
  if (landmarks.every(p => p?.z !== undefined)) {
    const measured = curls(points, normal, previous?.curls, dt)
    if (measured) {
      result.curls = measured
      result.spread = fingerSpread(points, up, normal, previous?.spread, dt)
    }
  }
  return result
}
