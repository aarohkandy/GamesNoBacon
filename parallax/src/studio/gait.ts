import type { Joint, Travel } from './types'

type Feet = {
  // The difference between matching joints removes shared vertical motion.
  channels: (number | undefined)[]
  spread: number
  center: number
  kneeHeight: number
  kneeDepth: number
  kneeLevel: number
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
    kneeLevel: kl.y-kr.y,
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
  const stride = (.32 + .64 * Math.sqrt(clamp((peak - .014) / .10))) * (.72 + .43 * smooth((cadence - 1.05) / .55))
  const flight = smooth((cadence - 1.92) / .48) * smooth((peak - .031) / .024)
  return Math.min(5.15, cadence * (stride + 1.33 * flight))
}

/** In-place locomotion from body-space metres, sampled at camera exposure time. */
export class Gait {
  private home?: Feet
  private lastTime = -Infinity
  private lastLive = -Infinity
  private waitForPlant = false
  private swing?: Lift
  private step?: Step
  private period = 0
  private amplitude = 0
  private pace = 0
  private steps = 0
  private pending = false
  private groundedAt?: number

  reset() {
    this.home = undefined
    this.steps = 0
    this.lastTime = this.lastLive = -Infinity
    this.brake(false)
  }

  private brake(wait: boolean) {
    this.waitForPlant = wait
    this.pending = false
    this.swing = this.step = undefined
    this.groundedAt = undefined
    this.period = this.amplitude = this.pace = 0
  }

  private output(planted: boolean, moving = false): Travel {
    return {
      speed: moving && !this.pending ? this.pace : 0,
      cadence: moving && !this.pending && this.period ? 1000 / this.period : 0,
      planted, steps: this.steps, side: 0,
    }
  }

  private confirm(swing: Lift) {
    const previous = this.step
    const interval = previous ? swing.onset - previous.onset : 0
    const consistent = !this.period || (interval >= this.period * .5 && interval < this.period * (this.pending ? 1.5 : 2))
    if (previous && previous.foot !== swing.foot && consistent && interval >= 215 && interval <= (this.period ? 1500 : 1260)) {
      // The third lift proves a repeating rhythm. A lone knee lift or repeated
      // stomps on one side never start travel or increase the step counter.
      if (this.period) {
        this.steps += this.pending ? 3 : 1
        this.pending = false
      } else {
        this.pending = true
      }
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
    if (!p && !this.pending && dt > 0 && time - this.lastLive < 155) {
      this.waitForPlant = true
      this.swing = undefined
      return this.output(true)
    }
    if (!p || !Number.isFinite(time) || dt <= 0) {
      this.brake(true)
      return this.output(true)
    }
    this.lastLive = time
    if (!this.home) {
      const flat = p.channels.every(d => d === undefined || Math.abs(d) < .075)
      if (flat && Math.abs(p.kneeHeight) < .085 && p.stature > .43) {
        // A camera angled downwards can place one planted foot above the
        // other. A single noisy first observation must not bias every stride.
        p.channels = p.channels.map(y => y === undefined ? y : clamp(y,-.004,.004))
        p.kneeHeight = clamp(p.kneeHeight,-.008,.008)
        p.kneeLevel = clamp(p.kneeLevel,-.003,.003)
        this.home = p
        this.waitForPlant = false
      }
      return this.output(flat)
    }
    const home = this.home
    const unit = clamp(home.stature / .93, .72, 1.25)
    const clearanceY = clearance(home, p)
    const widening = Math.abs(p.spread - home.spread) / unit
    const offset = Math.abs(p.center - home.center) / unit
    const lateral = widening > .13 || offset > .145 || (widening > .082 && offset > .065)
    if (clearanceY === undefined || lateral || p.stature < home.stature * .77) {
      this.brake(true)
      return this.output(clearanceY !== undefined && Math.abs(clearanceY) < .012 * unit)
    }
    if (dt > 285) this.brake(true)
    const footLift = clearanceY / unit
    const knee = (p.kneeLevel - home.kneeLevel) / unit
    const balance = (clamp(home.center,-.005,.005) - p.center) / unit
    const age = this.step ? time - this.step.onset : Infinity
    // With foreshortened feet, one side may barely clear the estimated
    // floor. Opposite weight transfer can continue an existing stride.
    const exchange = !!this.step && age > this.period*.52 && age < this.period*1.65 &&
      this.step.foot*balance < -.012 && Math.abs(footLift) < .018 && Math.abs(knee)<.021
    const weighted = .83*balance + .55*knee + .42*footLift
    const loaded = Math.abs(balance) > .014 && (balance*knee > .000055 || balance*footLift > .00009)
    const supported = loaded && Math.sign(weighted) === Math.sign(balance)
    const lift = exchange ? 1.55*balance : supported ? weighted : footLift
    const height = Math.abs(lift)
    const raised = Math.abs(footLift)
    if (this.waitForPlant && raised < .021 && Math.abs(knee) < .019) this.waitForPlant = false
    const recent = age < this.period*1.18 && !this.waitForPlant
    const firm = Math.abs(knee)<.005 && raised<.005 && (Math.abs(balance)<.016 || raised<.001)
    if (height < .012 || firm) {
      // A foot-to-foot transfer can briefly equalize both ankle heights.
      // Preserve the rhythm only if the knees are still actively passing.
      this.groundedAt ??= time
      this.swing = undefined
      if (recent && !firm && time - this.groundedAt < 165) return this.output(false, true)
      if (time - this.groundedAt > 830) this.brake(false)
      return this.output(true)
    }
    if (this.waitForPlant) return this.output(false)
    const foot = Math.sign(lift)
    const kneeUp = foot * (p.kneeHeight - home.kneeHeight) / unit
    const kneeForward = foot * (p.kneeDepth - home.kneeDepth) / unit
    const corroborated = exchange || kneeUp > .0045 || kneeForward > .011 || foot*knee > .008 ||
      (loaded && foot*footLift > .008)
    if (!this.swing || this.swing.foot !== foot) {
      // A heel raise while the toe stays down can move the knee forward.
      // Require the toe to leave support too when it is in the image.
      const toe = p.channels[2], rest = home.channels[2]
      const pivot = !exchange && !loaded && toe !== undefined && rest !== undefined && foot*(toe-rest) < .14*Math.abs(clearanceY)
      const interval = age
      if (!this.pending && interval < this.period*.5) return this.output(false, recent)
      const expected = !!this.step && this.step.foot !== foot && interval >= Math.max(165, this.period*.55) &&
        interval < this.period*1.55
      if (height < (expected ? .014 : .0175) || !corroborated || pivot || (raised < .003 && !exchange) ||
          balance * foot < -.016) return this.output(false, recent && !firm)
      this.groundedAt = undefined
      if (this.step?.foot === foot && interval < (this.period*1.5 || 900)) {
        return this.output(false, recent)
      }
      this.swing = {foot, onset: time, peak: raised, level: height, moved: time, confirmed: false}
      // Keep an established rhythm through the next foot's first lift. The
      // second sample still has to validate it before we count another step.
      return this.output(false, expected && recent)
    }

    const swing = this.swing
    swing.peak = Math.max(swing.peak, raised)
    if (Math.abs(height - swing.level) >= clamp(swing.peak * .07, .003, .012)) {
      swing.moved = time
      swing.level = height
    }
    if (time - swing.moved > clamp((this.period || 980) * .46, 205, 510) ||
        time - swing.onset > clamp(this.period * 1.6 || 1450, 600, 1450)) {
      this.swing = undefined
      this.waitForPlant = true
      return this.output(false)
    }
    if (!swing.confirmed) {
      // The knee can lead the foot on a shallow shuffle. It confirmed the
      // onset already, so only a clearly opposing knee cancels this sample.
      const opposed = kneeUp < -.012 && kneeForward < .006 && foot*knee < .01 && !loaded && !exchange
      if (opposed || (this.pending && foot*knee < -.007) || balance*foot < -.016 || height < .0145) {
        this.swing = undefined
        return this.output(false, recent)
      }
      if (time - swing.onset < 25) return this.output(false)
      this.confirm(swing)
      swing.confirmed = true
    }
    if (this.step) this.step.peak = swing.peak
    if (!this.period || time - swing.onset > this.period*1.2) return this.output(false)
    const target = velocity(1000 / this.period, this.amplitude)
    this.pace += (target - this.pace) * (1 - Math.exp(-dt / 125))
    return this.output(false, true)
  }
}
