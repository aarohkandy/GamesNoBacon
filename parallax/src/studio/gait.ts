import type { Joint, Travel } from './types'

type Feet = {
  // The difference between matching joints removes shared vertical motion.
  channels: (number | undefined)[]
  spread: number
  center: number
  kneeHeight: number
  kneeDepth: number
  stature: number
}
type Lift = {
  foot: number
  onset: number
  peak: number
  level: number
  moved: number
  confirmed: boolean
}
type Step = { foot: number; onset: number; peak: number }

const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const visible = (p?: Joint): p is Joint => !!p && p.visibility >= .45 &&
  Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)

function measure(joints: Joint[]): Feet | undefined {
  const l = joints[23], r = joints[24], kl = joints[25], kr = joints[26]
  if (!visible(l) || !visible(r) || !visible(kl) || !visible(kr)) return
  const channels: Feet['channels'] = []
  let count = 0, spread = 0, center = 0
  for (const i of [27, 29, 31]) {
    const a = joints[i], b = joints[i + 1]
    if (!visible(a) || !visible(b)) {
      channels.push(undefined)
      continue
    }
    channels.push(a.y - b.y)
    spread += b.x - a.x
    center += (a.x + b.x) * .5
    count++
  }
  if (count < 2) return
  return {
    channels, spread: spread / count, center: center / count,
    kneeHeight: (kl.y - l.y) - (kr.y - r.y),
    kneeDepth: (kr.z - r.z) - (kl.z - l.z),
    stature: (l.y + r.y) * .5,
  }
}

// Compare the same landmarks on each frame even if a toe or heel disappears.
// A single noisy toe cannot lift the entire foot.
function clearance(home: Feet, current: Feet) {
  const values: number[] = []
  for (let i = 0; i < home.channels.length; i++) {
    const a = current.channels[i], b = home.channels[i]
    if (a !== undefined && b !== undefined) values.push(a - b)
  }
  if (values.length < 2) return
  values.sort((a,b) => a-b)
  if (values.length === 3) return values[1]
  if (values[0] * values[1] <= 0) return 0
  return Math.abs(values[0]) < Math.abs(values[1]) ? values[0] : values[1]
}

// Estimate virtual stride length from foot clearance. Rapid shuffling stays
// short. Only a fast rhythm with pronounced lifts opens into a running stride.
function velocity(cadence: number, peak: number) {
  const stride = .26 + .56 * Math.sqrt(clamp((peak - .014) / .10))
  const flight = smooth((cadence - 1.95) / 1.25) * smooth((peak - .05) / .11)
  return Math.min(5.15, cadence * (stride + .77 * flight))
}

/** In-place locomotion from body-space metres, sampled at camera exposure time. */
export class Gait {
  private home?: Feet
  private lastTime = -Infinity
  private waitForPlant = false
  private swing?: Lift
  private step?: Step
  private period = 0
  private amplitude = 0
  private pace = 0
  private steps = 0
  private groundedAt?: number

  reset() {
    this.home = undefined
    this.steps = 0
    this.lastTime = -Infinity
    this.brake(false)
  }

  private brake(wait: boolean) {
    this.waitForPlant = wait
    this.swing = this.step = undefined
    this.groundedAt = undefined
    this.period = this.amplitude = this.pace = 0
  }

  private output(planted: boolean, moving = false): Travel {
    return {
      speed: moving ? this.pace : 0,
      cadence: moving && this.period ? 1000 / this.period : 0,
      planted, steps: this.steps, side: 0,
    }
  }

  private confirm(swing: Lift) {
    const previous = this.step
    const interval = previous ? swing.onset - previous.onset : 0
    if (previous && previous.foot !== swing.foot && interval >= 165 && interval <= 1450) {
      // The second foot establishes a real pair. A lone knee lift or repeated
      // stomps on one side never start travel or increase the step counter.
      this.steps += this.period ? 1 : 2
      this.amplitude = this.period ? this.amplitude * .42 + previous.peak * .58 : previous.peak
      this.period = this.period ? this.period * .52 + interval * .48 : interval
    } else {
      this.period = this.amplitude = this.pace = 0
    }
    this.step = {foot: swing.foot, onset: swing.onset, peak: swing.peak}
  }

  update(joints: Joint[], time: number): Travel {
    const dt = time - this.lastTime
    if (Number.isFinite(time) && dt > 0) this.lastTime = time
    const p = measure(joints)
    if (!p || !Number.isFinite(time) || dt <= 0) {
      this.brake(true)
      return this.output(true)
    }
    if (!this.home) {
      const flat = p.channels.every(d => d === undefined || Math.abs(d) < .075)
      if (flat && Math.abs(p.kneeHeight) < .085 && p.stature > .43) {
        this.home = p
        this.waitForPlant = false
      }
      return this.output(flat)
    }
    const home = this.home
    const unit = clamp(home.stature / .93, .72, 1.25)
    const clearanceY = clearance(home, p)
    const lateral = Math.abs(p.spread - home.spread) > .085 * unit ||
      Math.abs(p.center - home.center) > .145 * unit
    if (clearanceY === undefined || lateral || p.stature < home.stature * .77) {
      this.brake(true)
      return this.output(clearanceY !== undefined && Math.abs(clearanceY) < .012 * unit)
    }
    if (dt > 285) this.brake(true)
    const height = Math.abs(clearanceY) / unit
    if (height < .012) {
      // Zero on the first planted frame. Keep the rhythm only for a short
      // double support, so a slow walker can transfer weight between steps.
      this.waitForPlant = false
      this.groundedAt ??= time
      this.swing = undefined
      if (time - this.groundedAt > 480) this.brake(false)
      return this.output(true)
    }
    if (this.waitForPlant) return this.output(false)
    const foot = Math.sign(clearanceY)
    const kneeUp = foot * (p.kneeHeight - home.kneeHeight) / unit
    const kneeForward = foot * (p.kneeDepth - home.kneeDepth) / unit
    const corroborated = kneeUp > .0045 || kneeForward > .011
    if (!this.swing || this.swing.foot !== foot) {
      // A heel raise while the toe stays down can move the knee forward.
      // Require the toe to leave support too when it is in the image.
      const toe = p.channels[2], rest = home.channels[2]
      const pivot = toe !== undefined && rest !== undefined && foot*(toe-rest) < .14*Math.abs(clearanceY)
      const interval = this.step ? time - this.step.onset : 0
      const expected = !!this.step && this.step.foot !== foot && interval >= Math.max(165, this.period*.55) &&
        interval < this.period*1.55
      if (height < (expected ? .014 : .0175) || !corroborated || pivot) return this.output(false)
      this.swing = {foot, onset: time, peak: height, level: height, moved: time, confirmed: false}
      this.groundedAt = undefined
      // Keep an established rhythm through the next foot's first lift. The
      // second sample still has to validate it before we count another step.
      return this.output(false, expected)
    }

    const swing = this.swing
    swing.peak = Math.max(swing.peak, height)
    if (Math.abs(height - swing.level) >= clamp(swing.peak * .07, .003, .012)) {
      swing.moved = time
      swing.level = height
    }
    if (time - swing.moved > clamp((this.period || 980) * .46, 205, 510) ||
        time - swing.onset > clamp(this.period * 1.6 || 1450, 600, 1450)) {
      this.brake(true)
      return this.output(false)
    }
    if (!swing.confirmed) {
      // The knee can lead the foot on a shallow shuffle. It confirmed the
      // onset already, so only a clearly opposing knee cancels this sample.
      if ((kneeUp < -.012 && kneeForward < .006) || height < .0145) {
        this.swing = undefined
        return this.output(false)
      }
      if (time - swing.onset < 25) return this.output(false)
      this.confirm(swing)
      swing.confirmed = true
    }
    if (this.step) this.step.peak = swing.peak
    if (!this.period) return this.output(false)
    const target = velocity(1000 / this.period, this.amplitude)
    this.pace += (target - this.pace) * (1 - Math.exp(-dt / 125))
    return this.output(false, true)
  }
}
