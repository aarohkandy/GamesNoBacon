import type { Landmark } from './tracking'

export type Stride = 'hidden' | 'ready' | 'walk' | 'run'
// The local avatar receives only a signed lift and the recent rhythm in
// cycles per second. Negative means the player's anatomical left knee.
export type StepCue = Readonly<{ lift:number; cadence:number }>
type Legs = { length: number; knees: number; feet?: number }

function visible(p?: Landmark): p is Landmark {
  return !!p && (p.visibility ?? 1) >= .62 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
}

// Positive differences indicate the player's right leg is higher. Subtract
// hip motion from knee motion so a sidestep or a two-legged dip cancels out.
function measure(points: readonly Landmark[], height: number, home?: Legs): Legs | undefined {
  const hipL = points[23], hipR = points[24], kneeL = points[25], kneeR = points[26]
  if (!visible(hipL) || !visible(hipR) || !visible(kneeL) || !visible(kneeR)) return
  const left = kneeL.y - hipL.y, right = kneeR.y - hipR.y
  const length = (left + right) / 2
  // Once calibrated, a deep single knee lift can halve the apparent mean
  // thigh length. The planted leg is still a valid reference, even with
  // both ankles close to the edge of a laptop camera.
  const standing = Math.max(left,right)
  const supported = home && standing >= Math.max(height*.72,home.length*.77) && standing < home.length*1.26
  if ((!supported && length < height*.72) || length > height*4.5 || Math.min(left,right) < -.15*length) return
  const ankleL = points[27], ankleR = points[28]
  const feet = visible(ankleL) && visible(ankleR) && ankleL.y > kneeL.y && ankleR.y > kneeR.y
    ? ankleL.y - ankleR.y : undefined
  return { length, knees: left - right, feet }
}

/** An alternating lift can carry a short double-support phase. Planting
 * both feet, losing the legs, or holding up one knee all stop translation.
 * Step intervals use exposure time, independent of rendering or CPU load. */
export class StrideTracker {
  private home?: Legs
  private side = 0
  private possible = 0
  private lastLift = -Infinity
  private plantedAt?: number
  private rapid = 0
  private duration = 0
  private mode: Stride = 'hidden'
  private cue?: StepCue
  private cadence = 0

  get current() { return this.mode }
  get step() { return this.cue }

  reset() {
    this.cue = undefined
    this.cadence = 0
    this.home = undefined
    this.lastLift = -Infinity
    this.side = this.possible = this.rapid = this.duration = 0
    this.plantedAt = undefined
    return this.mode = 'hidden' as const
  }

  update(points: readonly Landmark[], height: number, now: number): Stride {
    const legs = measure(points, height, this.home)
    if (!legs) return this.reset()
    if (!this.home) {
      // Never borrow an already raised knee across a lost pose or a reach.
      if (Math.abs(legs.knees) > .18*legs.length || Math.abs(legs.feet ?? 0) > .14*legs.length) return 'hidden'
      this.home = legs
      return this.mode = 'ready'
    }

    const home = this.home
    const knees = (legs.knees - home.knees) / home.length
    const feet = legs.feet !== undefined && home.feet !== undefined ? (legs.feet - home.feet) / home.length : 0
    // Ankle lift can be clearer than knee lift on an easy march. A knee
    // outside the frame still disables both signals immediately.
    const lift = Math.abs(feet) > Math.abs(knees) ? feet : knees
    const amount = Math.abs(lift), direction = Math.sign(lift)
    const elapsed = now - this.lastLift
    if (amount < .085) {
      this.plantedAt ??= now
      this.possible = 0
      if (now - this.plantedAt >= 115) {
        this.duration = 0
        if (elapsed >= 550) this.side = 0
        // Adopt ankles that entered the shot during play only on flat ground.
        if (legs.feet !== undefined && Math.abs(legs.feet) < home.length*.1) home.feet ??= legs.feet
      }
    } else {
      this.plantedAt = undefined
      const credible = amount >= .27 || (amount >= .13 && direction === this.possible)
      this.possible = amount >= .13 ? direction : 0
      if (credible && direction !== this.side && elapsed >= 165) {
        const alternating = this.side === -direction
        this.cadence = alternating && elapsed <= 700 ? 500 / elapsed : 0
        const fast = alternating && elapsed <= (this.rapid >= 2 ? 435 : 385)
        this.rapid = fast ? this.rapid + 1 : 0
        this.duration = alternating ? Math.min(560, Math.max(345, elapsed + 85)) : 460
        this.side = direction
        this.lastLift = now
      }
    }
    // A held knee remains visible after the travel command expires.
    // Ignore short unconfirmed observations and suppress two-foot dips.
    this.cue = direction === this.side && amount >= .085
      ? {lift:direction*Math.min(1,(amount-.085)*2.45), cadence:this.cadence} : undefined
    return this.mode = now - this.lastLift >= this.duration ? 'ready' : this.rapid >= 2 ? 'run' : 'walk'
  }
}
