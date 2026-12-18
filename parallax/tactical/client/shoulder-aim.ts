import type { ProjectedHand } from '../../src/tracking'

const clamp = (x: number, limit = 1) => Math.max(-limit, Math.min(limit, x))

/** A short hand motion gives a finite angular displacement, like moving a
 * mouse. Only the outer band repeats, so an off-center resting wrist does
 * not keep pushing the view away from a target. Units are radians/second. */
class Axis {
  private position = 0
  private pending = 0
  private rate = 0
  private readonly dead: number
  private readonly edge: number
  private readonly travel: number
  private readonly limit: number
  private readonly extra: number

  constructor(dead: number, edge: number, travel: number, limit: number, extra = 0) {
    this.dead = dead
    this.edge = edge
    this.travel = travel
    this.limit = limit
    this.extra = extra
  }

  brake(value = 0) {
    this.position = value
    this.pending = this.rate = 0
  }

  private angle(value: number) {
    const distance = Math.max(0, Math.abs(value) - this.dead)
    // Keep the centre fine and reach the 12-degree practice targets
    // without having to hold the arm out in the repeating turn zone.
    const t = Math.max(0, clamp((distance - .06) / .29))
    const gain = this.travel + this.extra * t * t * (3 - 2 * t)
    return gain * Math.sign(value) * distance
  }

  move(raw: number, precision: number, firing: boolean, edgeAllowed: boolean) {
    const amount = Math.abs(raw)
    if (amount <= this.dead) return this.brake()
    const step = raw - this.position
    if (Math.abs(step) > (firing ? .045 : .028)) {
      // Returning the hand quickly is a brake. Slow adjustments in either
      // direction steer the sight, including while following a moving target.
      const braking = raw*this.position > 0 && Math.abs(this.position)-amount > .24
      if (braking) this.pending = 0
      else this.pending += (this.angle(raw) - this.angle(this.position)) * precision
      this.position = raw
    }
    const edge = Math.max(0, (Math.abs(this.position) - this.edge)/(1 - this.edge))
    this.rate = edgeAllowed && !firing ? Math.sign(raw) * edge * (.35 + .65*edge) * precision : 0
  }

  get intent() { return clamp(this.rate + this.pending * 30 / this.limit) }

  consume(dt: number) {
    // Distribute each exposure over display frames. Large swipes respond
    // sooner than fine movements. The integral is independent of display Hz.
    const response = 22 + 22 * Math.min(1, Math.abs(this.pending) / .12)
    const delta = clamp(this.pending * (1 - Math.exp(-dt * response)), this.limit * dt * .46)
    this.pending -= delta
    if (Math.abs(this.pending) < .00003) this.pending = 0
    return clamp(delta + this.limit * this.rate * dt, this.limit * dt)
  }
}

export class ShoulderAim {
  private readonly horizontal = new Axis(.097, .56, .32, 3.46, .22)
  private readonly vertical = new Axis(.135, .70, .215, 1.52)
  private firing = false
  private settleUntil = 0
  private engaged = false
  private risingUntil = 0

  get active() { return this.engaged }
  get turn() { return this.horizontal.intent }
  get look() { return this.vertical.intent }

  reset() {
    this.engaged = this.firing = false
    this.settleUntil = 0
    this.horizontal.brake()
    this.vertical.brake()
  }

  observe(hand: ProjectedHand | null, x: number, y: number, width: number, height: number,
    time: number, fire: boolean, focus: boolean, leftHanded: boolean) {
    // Do not sweep the camera down as the player lifts their arm from a desk.
    if (!hand || hand.y >= y + (this.engaged ? .62 : .19) * height) return this.reset()
    if (!this.engaged) this.risingUntil = time + 103
    this.engaged = true
    const centerX = x + (leftHanded ? -.48 : .48) * width, centerY = y - .23 * height
    // Leave room for the fingers at both image boundaries. With a close
    // laptop camera the player's aiming shoulder can be near the frame edge.
    const margin = hand.x >= centerX ? .95 - centerX : centerX - .05
    const spanX = Math.max(.18 * width, Math.min(.64 * width, margin))
    const spanY = hand.y >= centerY ? .8*height : Math.max(.4*height, Math.min(.8*height, centerY-.075))
    const u = clamp((hand.x - centerX)/spanX)
    const v = clamp((hand.y - centerY)/spanY)

    // Finger closure moves the wrist landmark. Discard that displacement
    // and settle on the current sightline, then allow precise follow-through.
    if (this.firing !== fire) {
      this.firing = fire
      this.settleUntil = time + (fire ? 105 : 65)
    }
    if (time < this.settleUntil) {
      this.horizontal.brake(u)
      this.vertical.brake(v)
      return
    }
    const gain = focus ? .44 : fire ? .57 : 1
    this.horizontal.move(u, gain, fire, true)
    // Skip downward samples on the way up from the desk. Looking down
    // remains available as soon as the wrist settles or crosses centre.
    if (v <= .135) this.risingUntil = 0
    this.vertical.move(time < this.risingUntil ? 0 : v, gain, fire, Math.abs(u) < .7)
  }

  /** Negative yaw turns right. Positive pitch looks up. */
  step(dt: number) {
    return { yaw: -this.horizontal.consume(dt) || 0, pitch: -this.vertical.consume(dt) || 0 }
  }
}
