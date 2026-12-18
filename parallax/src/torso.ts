import type { Landmark } from './tracking'

type Command = {
  forward: number; turn: number; run: boolean; jump: boolean; hint: string
  neutral: boolean; dip: number; retreat: number
}
type Posture = { center: number; width: number; height: number; shoulders: number; nose: number; twist: number; eyes: number; ears: number }

const stop = (hint: string): Command => ({forward: 0, turn: 0, run: false, jump: false, hint, neutral: false, dip: 0, retreat: 0})
const gain = (dt: number, tau: number) => 1 - Math.exp(-dt / tau)
const clamp = (n: number) => Math.max(0, Math.min(1, n))

function visible(p?: Landmark): p is Landmark {
  return !!p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && (p.visibility ?? 1) >= .45
}

function measure(points?: readonly Landmark[]): Posture | undefined {
  const nose = points?.[0], left = points?.[11], right = points?.[12]
  if (!visible(nose) || !visible(left) || !visible(right)) return
  const width = left.x - right.x
  const shoulders = (left.y + right.y) / 2
  const height = shoulders - nose.y
  if (width < .09 || height < .03) return
  const span = (i: number, j: number) => {
    const a = points?.[i], b = points?.[j]
    return visible(a) && visible(b) ? Math.abs(a.x-b.x) : 0
  }
  // Distances from the optical center divided by shoulder span stay nearly
  // constant as an off-center player approaches the camera.
  return {
    center: (.5 - (left.x + right.x) / 2) / width,
    width, height, shoulders, nose: nose.y, eyes: span(2,5), ears: span(7,8),
    twist: ((left.z ?? 0) - (right.z ?? 0)) / width,
  }
}

/** Optional movement layer supplied only with the locked player's raw pose.
 * A shift steers. Leaning closer or farther controls speed. A quick dip and
 * rise requests one jump, including for a seated player. No hand data used.
 */
export class TorsoControls {
  private neutral?: Posture
  private settleAt = 0
  private lastTime = -Infinity
  private interrupted = false
  private centeredSince?: number
  private retreatAt?: number
  private movingSince = 0
  private direction = 0
  private forward = 0
  private turn = 0
  private run = false
  private dipSince?: number
  private dipArmed = false
  private lastJump = -Infinity

  reset() {
    this.neutral = undefined
    this.lastTime = this.lastJump = -Infinity
    this.interrupted = false
    this.brake()
  }

  private brake() {
    this.forward = this.turn = this.direction = 0
    this.run = this.dipArmed = false
    this.retreatAt = this.dipSince = this.centeredSince = undefined
  }

  update(points: readonly Landmark[] | undefined, time: number, capturedAt = time): Command {
    const p = measure(points)
    const dt = time - this.lastTime
    if (Number.isFinite(time) && dt > 0) this.lastTime = time
    if (!p || !Number.isFinite(time) || dt <= 0 || (this.neutral && dt > 285)) {
      this.brake()
      this.interrupted = !!this.neutral
      return stop('Return to your resting position.')
    }
    if (!this.neutral) {
      this.neutral = p
      this.settleAt = time + 280
    }
    const home = this.neutral
    if (time < this.settleAt) {
      // Average initial samples only. Re-centering while the player is moving
      // would turn a sustained lean into an unintended reversal on release.
      for (const key of Object.keys(home) as (keyof Posture)[]) {
        home[key] += (p[key] - home[key]) * .28
      }
      return stop('Relax your shoulders.')
    }
    const scale = p.width / home.width
    const sway = p.center - home.center
    const lean = scale - 1
    if (this.interrupted) {
      if (Math.abs(lean) > .055 || Math.abs(sway) > .09) this.centeredSince = undefined
      else this.centeredSince ??= time
      if (this.centeredSince === undefined || time - this.centeredSince < 120) {
        return stop('Return to center to move.')
      }
      this.interrupted = false
    }

    const steer = Math.sign(sway) * clamp((Math.abs(sway) - .08) / .22)
    this.turn = steer ? this.turn + (steer - this.turn) * gain(dt, 95) : 0

    // Turning the torso sideways narrows its projected span. Reject that
    // false reverse input when the two shoulders have separated in depth.
    const twisted = Math.abs(p.twist - home.twist) > .38
    const threshold = this.direction === Math.sign(lean) ? .043 : .066
    const sign = Math.abs(lean) > threshold && !twisted ? Math.sign(lean) : 0
    if (sign !== this.direction) {
      this.movingSince = time
      this.direction = sign
      this.forward = 0
      this.run = false
    }
    if (sign && time - this.movingSince >= 85) {
      const speed = .32 + .68 * clamp((Math.abs(lean) - .06) / .075)
      const target = sign > 0 ? speed : -.8 * speed
      this.forward += (target - this.forward) * gain(dt, 78)
      this.run = lean > (this.run ? .145 : .17)
    }

    // Require the nose AND both shoulders to move down together. Correct for
    // scaling around the lens center so that a nod or retreat cannot jump.
    const shoulders = ((p.shoulders - .5) / scale - (home.shoulders - .5)) / home.height
    const nose = ((p.nose - .5) / scale - (home.nose - .5)) / home.height
    const dip = Math.min(shoulders, nose)
    // In the hand-led mode, shrinking shoulders alone often mean the
    // player is lifting an arm. Only allow reverse if independent head
    // landmarks recede at the same time, without a twist, nod or sidestep.
    const head = p.eyes > 0 && home.eyes > 0 ? p.eyes/home.eyes :
      p.ears > 0 && home.ears > 0 ? p.ears/home.ears : 0
    const neutral = Math.abs(lean) < .055 && Math.abs(sway) < .10 && Math.abs(dip) < .18
    const backing = scale < .905 && !twisted && head < .945 && Math.abs(head-scale) < .082 &&
      Math.abs(sway) < .13 && Math.abs(shoulders) < .245 && Math.abs(nose) < .255
    if(backing)this.retreatAt ??= capturedAt
    else this.retreatAt = undefined
    const retreat = this.retreatAt !== undefined && capturedAt-this.retreatAt >= 175 ? Math.min(this.forward,0) : 0
    let jump = false
    if (dip >= .26 && time - this.lastJump > 850) {
      this.dipSince ??= time
      if (time - this.dipSince >= 75) this.dipArmed = true
    } else if (dip < .11) {
      jump = this.dipArmed && this.dipSince !== undefined && time - this.dipSince < 780
      if (jump) this.lastJump = time
      this.dipSince = undefined
      this.dipArmed = false
    }
    const hint = this.forward < 0 ? 'Backing up' : this.run ? 'Running' : this.forward > 0 ? 'Walking' :
      this.turn ? 'Turning' : 'Lean closer to walk.'
    return {forward: this.forward, turn: this.turn, run: this.run, jump, hint, neutral, dip, retreat}
  }
}
