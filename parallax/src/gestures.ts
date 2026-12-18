// MediaPipe emits unmirrored image coordinates. Convert once at the input
// boundary so positive horizontal movement always feels like a mirror.
import type { Landmark as Point, ProjectedHand, TrackingFrame, TrackingState } from './tracking'
import { measureHandPose } from './hand-pose'
import { StrideTracker } from './stride'
import { fingertipGap, TriggerContact } from './finger-contact'
type Landmarks = readonly Point[]

const clamp = (v: number, min = -1, max = 1) => Math.max(min, Math.min(max, v))
const smooth = (from: number, to: number, dt: number, tau: number) =>
  from + (to - from) * (1 - Math.exp(-dt / tau))
const deadZone = (v: number, edge: number, max: number) =>
  Math.sign(v) * clamp((Math.abs(v) - edge) / (max - edge), 0, 1)

function visible(p: Point | undefined, threshold = 0.45): p is Point {
  return !!p && (p.visibility ?? 1) >= threshold &&
    p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
}

function mirrored(p: Point) {
  return { x: 1 - p.x, y: p.y }
}

// Use shoulder width for horizontal distances and nose-to-shoulder height
// for vertical ones. These units adapt to build, lens aspect and distance.
type Torso = { x: number; y: number; w: number; h: number }
type Player = Torso & { points: Point[] }

function measure(points: Point[]): Player | undefined {
  const nose = points[0], left = points[11], right = points[12]
  if (!visible(nose) || !visible(left) || !visible(right)) return
  const x = 1 - (left.x + right.x) * 0.5, y = (left.y + right.y) * 0.5
  const w = left.x - right.x, h = y - nose.y
  if (w < 0.095 || w > 0.8 || h < 0.035 || h > 1.45 * w ||
      Math.abs(left.y - right.y) > 1.2 * h || Math.abs(1 - nose.x - x) > 0.65 * w) return
  return { points, x, y, w, h }
}

function blend(a: Torso, b: Torso, f: number): Torso {
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f,
  }
}

// Require both an enduring match to the calibration and continuity with
// the most recent accepted frame. Never track a drifting nearest centroid.
function matches(a: Torso, b: Torso, shift: number, scale: number): boolean {
  return Math.abs(a.x - b.x) <= a.w * shift &&
    Math.abs(a.y - b.y) <= a.h * shift * 1.4 &&
    Math.abs(b.w / a.w - 1) <= scale &&
    Math.abs(b.h / a.h - 1) <= scale + 0.22
}

const isCentered = (p: Torso) => Math.abs(p.x - 0.5) < 0.135
const handsRaised = (p: Player) => [15, 16].some(i =>
  visible(p.points[i], 0.36) && p.points[i].y < p.y + 0.62 * p.h)

// Keep a compact geometric snapshot for continuity. No image, landmark array
// or player profile is kept after losing the live subject.
function snapshot({ x, y, w, h }: Torso): Torso {
  return { x, y, w, h }
}

function proportions(p: Player) {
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

type Proportions = ReturnType<typeof proportions>
function changedShape(a: Proportions, b: Proportions, interrupted: boolean) {
  let changes = 0
  for (const key of ['hips', 'trunk', 'ears', 'eyes'] as const) {
    const before = a[key], after = b[key]
    if (before === undefined || after === undefined || before < 0.06) continue
    if (Math.abs(after / before - 1) > (interrupted ? 0.27 : 0.39)) changes++
  }
  // Never use a single unstable landmark pair to reject normal movement.
  return changes >= 2
}

type Calibration = {
  torso: Torso
  shape: Proportions
  observed: number
  seenAt: number
  misses: number
}

const HOLD_STILL_MS = 950
const MAX_CALIBRATION_GAP_MS = 450
export const STALE_MS = 285
const RELOCK_MS = 750
const CENTER = 'Face the camera with your head and shoulders centered.'
const RESET = 'Select Recalibrate to lock on again.'

function idle(status: TrackingState['status'], hint: string, progress = 0, framing?: TrackingState['framing']): TrackingState {
  return {
    status, hint, progress, framing, left: null, right: null,
    aimX: 0.5, aimY: 0.5, turn: 0, look: 0, forward: 0, strafe: 0,
    run: false, fire: false, interact: false,
  }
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

function contested(poses: Point[][], a: Torso, b?: Torso) {
  let count = 0
  for (const points of poses) {
    const other = measure(points)
    const near = (p: Torso) => other ? overlaps(p, other) : occupies(points, p)
    if ((near(a) || (b && near(b))) && ++count > 1) return true
  }
  return false
}

function wrist(player: Player, index: number): ProjectedHand | null {
  const point = player.points[index]
  if (!visible(point, 0.36)) return null
  const hand: ProjectedHand = { ...mirrored(point), pinch: false }
  const elbow = player.points[index - 2], shoulder = player.points[index - 4]
  const depth = shoulder.z !== undefined && point.z !== undefined ? (shoulder.z - point.z) / player.w : NaN
  hand.reach = {
    lateral: clamp((shoulder.x - point.x) / player.w, -1.4, 1.4),
    lift: clamp((shoulder.y - point.y) * .46 / player.h, -1.4, 1.4),
    forward: Number.isFinite(depth) ? clamp(depth, -.2, 1.4) : undefined,
  }
  const other = player.points[index === 15 ? 14 : 13]
  if (visible(elbow, .62)) {
    // Shoulder-relative elbow excursion is only used in the local sleeve
    // animation. Ignore implausible limb lengths and overlapping elbows.
    const dx = (p: Point) => (p.x - elbow.x) / player.w
    const dy = (p: Point) => (elbow.y - p.y) * .46 / player.h
    const separation = (p: Point) => Math.hypot(dx(p), dy(p))
    const arm = separation(shoulder), forearm = separation(point)
    if (arm > .12 && arm < 1.15 && forearm > .035 && forearm < 1.24 &&
        (!visible(other) || separation(other) > .15)) {
      hand.elbow = { lateral: clamp(dx(shoulder) / .6), lift: clamp((.57 - dy(shoulder)) / .66) }
    }
  }
  return hand
}

// Assign by wrist proximity, not model handedness (which depends on mirroring).
// An uncertain or contested hand cannot trigger an action.
function trackPalm(
  frame: TrackingFrame, player: Player, index: 15 | 16,
  wrist: ProjectedHand, previous: ProjectedHand | null, dt: number,
): number | undefined {
  const target = player.points[index]
  const { sourceWidth, sourceHeight } = frame
  let aspect: number | undefined
  if (sourceWidth !== undefined || sourceHeight !== undefined) {
    if (!sourceWidth || !sourceHeight || !Number.isSafeInteger(sourceWidth) ||
        !Number.isSafeInteger(sourceHeight) || sourceWidth < 0 || sourceHeight < 0) return
    aspect = sourceWidth / sourceHeight
    if (aspect < 0.4 || aspect > 3) return
  }
  // Convert normalized Y to the same units as X and model Z. Only legacy
  // landmark-only inputs lack the size of the bitmap used for inference.
  const scaleY = aspect ? 1 / aspect : player.w * 0.46 / player.h
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) * scaleY)
  let match: Landmarks | undefined
  for (const h of frame.hands) {
    // HandLandmarker has a per-hand presence threshold, but may leave
    // per-landmark visibility at its protobuf default (zero).
    if (!visible(h[0], 0) || distance(h[0], target) > 0.29 * player.w) continue
    if (match) return
    for (const other of frame.poses) {
      for (const i of [15, 16]) {
        const point = other[i]
        if ((other === player.points && i === index) || !visible(point, 0.3)) continue
        if (distance(h[0], point) <= distance(h[0], target) + 0.15 * player.w) return
      }
    }
    match = h
  }
  if (!match || ![5, 9, 17].every(i => visible(match[i], 0))) return
  const palm = Math.max(distance(match[0], match[9]), distance(match[5], match[17]))
  if (palm < 0.06 * player.w) return
  // The fingers and wrist use exactly the same ownership test as the tag.
  // A partial hand can still pinch even when full joint animation is unsafe.
  const pose = measureHandPose(match, previous, dt, aspect)
  if (pose) Object.assign(wrist, pose)
  if (!visible(match[4], 0) || !visible(match[8], 0)) return
  const thumb = match[4], indexTip = match[8]
  const depth = thumb.z !== undefined && indexTip.z !== undefined ? (thumb.z - indexTip.z) / palm : undefined
  return fingertipGap(distance(thumb, indexTip) / palm, depth)
}

export class Gestures {
  private state = idle('calibrating', CENTER)
  private baseline?: Torso
  private candidate?: Calibration
  private last?: Torso
  private selected?: Player
  private shape?: Proportions
  private nearOther = -Infinity
  private minTime = -Infinity
  private lastSeen = -Infinity
  private lastFrame = -Infinity
  private lastCapture = -Infinity
  private resetRequired = false
  private readonly contact = new TriggerContact()
  private aimWithLeft = false
  private reachingSince?: number
  private readonly steps = new StrideTracker()

  get leftHanded() { return this.aimWithLeft }
  setLeftHanded(enabled: boolean) {
    if (this.aimWithLeft === enabled) return
    this.aimWithLeft = enabled
    this.contact.reset()
    this.reachingSince = undefined
    this.steps.reset()
  }

  get stride() { return this.steps.current }
  get step() { return this.steps.step }
  get triggerReady() { return this.contact.ready }
  get reaching() { return this.reachingSince !== undefined }

  /** Current raw, unmirrored pose. Valid only for the live lock. */
  get subject(): Point[] | undefined {
    return this.selected?.points
  }

  get primaryIsCenter(): boolean {
    return !!this.selected && isCentered(this.selected)
  }

  reset(): void {
    this.baseline = this.last = undefined
    this.candidate = undefined
    this.resetRequired = false
    this.shape = undefined
    this.nearOther = this.minTime = -Infinity
    this.lastFrame = this.lastSeen = this.lastCapture = -Infinity
    this.stop(idle('calibrating', CENTER))
  }

  // Call every render, including when the inference worker or video stalls.
  sample(now: number): TrackingState {
    this.minTime = Math.max(this.minTime, now - STALE_MS)
    const expiry = this.baseline ? STALE_MS : MAX_CALIBRATION_GAP_MS
    // A result arriving late does not buy another full interval of held input.
    const timedOut = now - this.lastFrame > expiry || (!!this.baseline && now - this.lastCapture > STALE_MS)
    if (!this.resetRequired && timedOut) {
      if (this.baseline) return this.lose(now)
      this.candidate = undefined
      return this.stop(idle('calibrating', CENTER))
    }
    return this.state
  }

  update(frame: TrackingFrame): TrackingState {
    const { time, poses } = frame
    if (this.resetRequired || !Number.isFinite(time) || time < this.minTime || time <= this.lastFrame) return this.state
    const gap = time - this.lastFrame
    this.lastFrame = time
    this.lastCapture = frame.capturedAt ?? time
    if (this.baseline && time - this.lastCapture > STALE_MS) return this.lose(time)
    const players = poses.map(measure).filter((p): p is Player => !!p)
    if (!this.baseline || !this.last) {
      return this.calibrate(frame, players, gap)
    }

    const elapsed = time - this.lastSeen
    if (elapsed > RELOCK_MS) return this.lose(time)
    const previous = this.last
    const baseline = this.baseline
    const interrupted = this.state.status === 'lost' || elapsed > STALE_MS
    const motion = interrupted ? 0.115 : clamp(0.18 + elapsed * 0.0018, 0.24, 0.41)
    const current = players.find(p =>
      matches(baseline, p, 0.68, 0.3) && matches(previous, p, motion, interrupted ? 0.095 : 0.195))
    if (contested(poses, previous, current)) return this.ambiguous('Players overlap.')
    if (!current) return this.lose(time)

    // A detector may collapse two bodies to one without an empty frame.
    // Require tight continuity precisely on that transition.
    if (this.nearOther === this.lastSeen && players.length === 1 &&
        !matches(previous, current, 0.145, 0.115)) {
      return this.ambiguous('Player identity uncertain.')
    }
    if (this.shape && changedShape(this.shape, proportions(current), interrupted)) {
      return this.ambiguous('Player identity uncertain.')
    }
    if (interrupted) {
      if (time - this.nearOther <= RELOCK_MS || players.length > 1) {
        return this.ambiguous('Multiple possible players.')
      }
      // A brief gap is recoverable only at the last known location, with
      // consistent scale and a neutral pose. Never resume a held gesture.
      if (handsRaised(current) || Math.abs(current.h / previous.h - 1) > 0.18) return this.lose(time)
      this.stop(idle('lost', ''))
    }
    return this.accept(frame, players, current, baseline, Math.min(elapsed, 150))
  }

  private accept(frame: TrackingFrame, players: Player[], p: Player, home: Torso, dt: number) {
    if (players.some(other => p !== other && Math.abs(other.w / p.w - 1) < 0.4 &&
      Math.abs(p.x - other.x) < p.w * 1.9 && Math.abs(p.y - other.y) < p.h * 1.6)) {
      this.nearOther = frame.time
    }
    this.selected = p
    this.last = snapshot(p)
    this.shape = proportions(p)
    this.lastSeen = frame.time
    return this.state = this.read(frame, p, home, dt)
  }

  private ambiguous(reason: string): TrackingState {
    this.resetRequired = true
    return this.stop(idle('ambiguous', reason + ' ' + RESET))
  }

  private stop(state: TrackingState): TrackingState {
    this.selected = undefined
    this.contact.reset()
    this.reachingSince = undefined
    this.steps.reset()
    return this.state = state
  }

  private lose(now: number): TrackingState {
    if (now - this.lastSeen > RELOCK_MS || now - this.nearOther <= RELOCK_MS) this.resetRequired = true
    return this.stop(idle('lost', this.resetRequired ? RESET : 'Tracking paused. Return with arms relaxed.'))
  }

  private calibrate(frame: TrackingFrame, players: Player[], gap: number): TrackingState {
    const now = frame.time
    if (this.candidate && now - this.candidate.seenAt > MAX_CALIBRATION_GAP_MS) this.candidate = undefined

    // A blank inference result provides no evidence of either movement or
    // stability. Pause the initial timer for at most two such frames. Any
    // observed competing, off-center, or non-neutral pose still resets it.
    const candidate = this.candidate
    if (frame.poses.length === 0 && candidate && candidate.misses < 2) {
      candidate.misses++
      return this.stop(idle('calibrating', 'Hold still, arms relaxed.', candidate.observed / HOLD_STILL_MS,'hold'))
    }
    const centered = players.filter(isCentered)
    const p = centered[0]
    if (!p || p.y > 0.76) {
      this.candidate = undefined
      // Give mirror directions only for a single identifiable subject.
      // These hints never change the identity or stability requirements.
      const solo=frame.poses.length===1 ? players[0] : undefined
      const a=frame.poses[0]?.[11], b=frame.poses[0]?.[12]
      const width=frame.poses.length===1 && visible(a) && visible(b) ? a.x-b.x : 0
      const cue=solo ? solo.y>.76 ? 'low' : solo.x<.5 ? 'right' : 'left' :
        width>.80 ? 'back' : width>.03 && width<.095 ? 'closer' : undefined
      return this.stop(idle('calibrating', CENTER,0,cue))
    }
    if (centered.length > 1 || contested(frame.poses, p)) {
      this.candidate = undefined
      return this.stop(idle('ambiguous', 'Only one player should stand at the center.'))
    }
    if (handsRaised(p)) {
      this.candidate = undefined
      return this.stop(idle('calibrating', 'Lower both hands and relax your shoulders.',0,'rest'))
    }
    const shape = proportions(p)
    if (!candidate || !matches(candidate.torso, p, 0.14, 0.16) ||
        changedShape(candidate.shape, shape, candidate.misses > 0)) {
      this.candidate = { torso: snapshot(p), shape, observed: 0, seenAt: now, misses: 0 }
      return this.stop(idle('calibrating', 'Hold still, arms relaxed.',0,'hold'))
    }
    // Charge only this successful frame's interval, never the time since
    // the last successful detection. Bound credit after a delayed restart.
    candidate.observed += candidate.misses ? Math.min(gap, 125) : gap
    candidate.misses = 0
    candidate.seenAt = now
    candidate.shape = shape
    candidate.torso = blend(candidate.torso, p, 0.18)
    const progress = candidate.observed / HOLD_STILL_MS
    if (progress < 1) return this.stop(idle('calibrating', 'Hold still, arms relaxed.', progress,'hold'))
    this.baseline = candidate.torso
    this.candidate = undefined
    return this.accept(frame, players, p, this.baseline, 0)
  }

  private read(frame: TrackingFrame, p: Player, home: Torso, dt: number): TrackingState {
    const { time } = frame
    const aim = this.aimWithLeft ? 'left' : 'right'
    const other = this.aimWithLeft ? 'right' : 'left'
    const direction = this.aimWithLeft ? -1 : 1
    const state = idle('locked', 'Raise your ' + aim + ' hand to aim.', 1)
    // Keep projected gloves anatomical. Only the roles and shoulder anchors
    // change when the player changes their aiming hand.
    state.left = wrist(p, 15)
    state.right = wrist(p, 16)
    const support = state[other], trigger = state[aim]
    const previous = this.state
    const strafe = deadZone((p.x - home.x) / home.w, 0.11, 0.36)
    if (strafe) state.strafe = smooth(previous.strafe, strafe, dt, 72)

    const reaching = support && Math.abs(support.x - p.x - direction * p.w / 2) <= p.w * 0.34 &&
      Math.abs(support.y - p.y) <= p.h * 0.63
    if (reaching) {
      const observed = frame.capturedAt ?? time
      this.reachingSince ??= observed
      state.interact = observed - this.reachingSince >= 150
      state.strafe = 0
      this.steps.reset()
    } else {
      this.reachingSince = undefined
      if (support && (support.x - p.x)*direction < 0.04 * p.w && support.y < p.y + p.h * 0.14) {
        state.forward = 1
        state.run = support.y < p.y - p.h
      }
      const stride = this.steps.update(p.points, home.h, frame.capturedAt ?? time)
      if (stride === 'walk' || stride === 'run') {
        state.forward = 1
        state.run ||= stride === 'run'
      }
    }

    if (support) {
      const ratio = trackPalm(frame, p, this.aimWithLeft ? 16 : 15, support, previous[other], dt)
      support.open = ratio !== undefined && ratio >= 0.54
      support.pinch = ratio !== undefined && ratio < (previous[other]?.pinch ? 0.54 : 0.33)
    }
    const ratio = trigger ? trackPalm(frame, p, this.aimWithLeft ? 15 : 16, trigger, previous[aim], dt) : undefined
    if (trigger && trigger.y < p.y + 0.62 * p.h) {
      const relativeX = (trigger.x - p.x - direction * 0.48 * p.w) / (p.w * 0.64)
      const relativeY = (trigger.y - p.y + 0.23 * p.h) / (p.h * 0.8)
      state.aimX = smooth(previous.aimX, 0.5 + 0.5 * deadZone(relativeX, 0.045, 1), dt, 70)
      state.aimY = smooth(previous.aimY, 0.5 + 0.5 * deadZone(relativeY, 0.045, 1), dt, 70)
      state.turn = deadZone(state.aimX * 2 - 1, 0.67, 0.96)
      state.look = deadZone(state.aimY * 2 - 1, 0.67, 0.96)
      // A reach overrides fire from its first observation, including the
      // debounce interval. Release requires fresh evidence of open fingers.
      trigger.pinch = this.contact.update(reaching ? undefined : ratio, trigger.curls, frame.capturedAt ?? time)
      trigger.open = this.contact.ready && ratio !== undefined && ratio >= 0.54
      state.fire = trigger.pinch && !reaching
      state.hint = this.contact.ready ? 'Pinch to tag.' : 'Show an open ' + aim + ' hand.'
    } else {
      this.contact.reset()
    }
    return state
  }
}
