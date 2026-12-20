import type { Landmark } from './tracking'

type Point = Pick<Landmark, 'x' | 'y'>
export type Eyes = { left: Point; right: Point; nose: Point; horizontal: number }
const valid = (p?: Point): p is Point => !!p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
const pt = ({ x, y }: Point) => ({ x, y })
const clamp = (x: number) => Math.max(-1, Math.min(1, x))

// Project along each eye's own canthus axis. This removes roll, zoom and
// translation before measuring lateral movement, including on a wide sensor.
function irisFraction(a: Point, b: Point, upper: Point, lower: Point, iris: Point, w: number, h: number) {
  if (![a,b,upper,lower,iris].every(valid)) return
  const dx = (b.x-a.x)*w, dy = (b.y-a.y)*h
  const len2 = dx*dx + dy*dy
  if (dx < 8 || Math.abs(dy) > .62*dx) return
  const aperture = ((lower.y-upper.y)*h*dx - (lower.x-upper.x)*w*dy) / len2
  if (aperture < .115 || aperture > .72) return
  const t = ((iris.x-a.x)*w*dx + (iris.y-a.y)*h*dy)/len2
  if (t >= .2 && t <= .8) return t
}

// The output is a coarse screen-side cue, never an absolute point of aim.
// Suppress blinks, crossed eyes, partial crops and multiple subjects.
export function readEyes(faces: Landmark[][], width: number, height: number): Eyes | undefined {
  if (faces.length !== 1) return
  const p = faces[0]
  if (!valid(p[1])) return
  const left = irisFraction(p[33],p[133],p[159],p[145],p[468],width,height)
  const right = irisFraction(p[362],p[263],p[386],p[374],p[473],width,height)
  if (left === undefined || right === undefined || Math.abs(left-right) > .18) return
  const span = p[473].x-p[468].x
  if (span <= 0 || Math.abs(p[1].x-(p[468].x+p[473].x)/2) > .42*span) return
  // Camera image is unmirrored. Positive on the player's right.
  return { left: pt(p[473]), right: pt(p[468]), nose: pt(p[1]), horizontal: .5-(left+right)*.5 }
}

export function belongsToPlayer(eyes: Eyes, pose: Landmark[]) {
  const nose = pose[0], a = pose[11], b = pose[12]
  if (!valid(nose) || !valid(a) || !valid(b)) return false
  const width = a.x-b.x, height = (a.y+b.y)*.5-nose.y
  return width > .095 && height > .035 && Math.abs(eyes.nose.x-nose.x) < .17*width &&
    Math.abs(eyes.nose.y-nose.y) < .42*height
}

export class EyeCue {
  private center?: number
  private neutral: number[] = []
  private offset = 0
  private stamp = -Infinity
  private recent?: Eyes

  clear(recenter = false) {
    this.recent = undefined
    this.offset = 0
    this.stamp = -Infinity
    this.neutral.length = 0
    if (recenter) this.center = undefined
  }

  observe(eyes: Eyes | undefined, at: number, now: number, pose?: Landmark[]) {
    if (!eyes || !pose || !belongsToPlayer(eyes, pose) || !Number.isFinite(eyes.horizontal) ||
        !Number.isFinite(at) || at > now || now-at > 235 || at <= this.stamp) {
      this.clear()
      return
    }
    if (at-this.stamp > 450) this.clear()
    this.recent = eyes
    this.stamp = at
    if (this.center === undefined) {
      this.neutral.push(eyes.horizontal)
      if (this.neutral.length < 5) return
      const sorted = [...this.neutral].sort((a,b) => a-b)
      if (sorted[3]-sorted[1] > .047) { this.neutral.shift(); return }
      this.center = sorted[2]
      this.neutral.length = 0
    }
    const delta = eyes.horizontal-this.center
    const side = clamp(Math.sign(delta)*Math.max(0,Math.abs(delta)-.031)/.068)
    // A return to center brakes immediately, as does a change of direction.
    this.offset = side*this.offset <= 0 ? side*.34 : this.offset*.45+side*.55
  }

  get calibrated() { return this.center !== undefined }
  sample(now: number) {
    if (now-this.stamp > 260 || now < this.stamp || !this.recent) return
    return { eyes: this.recent, offset: this.offset }
  }
}

// A glance alone can never steer, aim or fire. Assist is a small speed change
// only when the player is already deliberately turning the same way by hand.
export function assistTurn(yaw: number, gaze: number, state: {
  turn: number; fire: boolean; aim: boolean; aimingHand?: boolean; interact: boolean
}) {
  if (!state.aimingHand || state.fire || state.aim || state.interact || Math.abs(state.turn) < .32 ||
      state.turn*yaw >= 0 || !Number.isFinite(gaze) || gaze*state.turn <= 0) return yaw
  return yaw*(1 + .22*Math.max(0,Math.abs(clamp(gaze))-.35)/.65)
}
