import { MathUtils } from 'three'

const { clamp, damp, lerp, smoothstep } = MathUtils
const turn = 2*Math.PI

// A planted shoe travels backwards relative to the body at the exact world
// speed. Match the user's rhythm by adjusting cycle duration, so stance never
// has to jump to a different point in the stroke when a new knee rises.
export function stepRhythm() {
  let last = 0, observedRate = 0, correction = 0, age = 0, rate = 0
  const state = {lift:0, stride:0, cadence:0, update, reset}

  function reset() {
    last = observedRate = correction = age = rate = state.lift = 0
  }

  function update(cue, stride, base, speed, dt) {
    const visible = Number.isFinite(cue?.lift) && Number.isFinite(cue?.cadence)
    const lift = visible ? clamp(cue.lift,-1,1) : 0
    state.lift = damp(state.lift,lift,22,dt)
    if (!lift && Math.abs(state.lift)<.001) state.lift = 0
    const side = Math.sign(lift)
    age += dt
    if (side && side!==last) {
      // Peak flexion is half a cycle for the right knee, zero for the
      // left. A first step at rest can choose the leading foot directly.
      const rise = side>0 ? .276 : .776
      const difference = rise - stride / turn
      if (!last && speed<2.1) {
        stride = rise*turn
        correction = 0
      } else {
        correction = clamp(1.8*(difference-Math.round(difference)),-.35,.35)
      }
      observedRate = cue.cadence>0 ? clamp(cue.cadence,.78,2.65) : 0
      last = side
      age = 0
    }
    if (!side && age>.78) last = 0
    const active = last ? 1-smoothstep(age,.52,.78) : 0
    const observed = observedRate || lerp(1.17,1.88,smoothstep(speed,3.2,5.8))
    rate = rate ? damp(rate,observed + correction,16,dt) : observed + correction
    const cadence = Math.min(1,speed)*rate
    state.cadence = lerp(base,cadence,active)
    state.stride = stride
  }
  return state
}

// With long intervals between knee lifts, the cubic swing can overshoot
// well beyond the reach of a leg. Keep its endpoint speed but cap the
// additional travel during toe-off to around seven centimetres.
export function footTravel(cycle, swing, support, duration, speed) {
  if (!swing || speed<.01) return (.5*support-cycle)*duration
  const progress = smoothstep(swing,0,1)
  const roll = duration*(1-support)*(progress-swing)
  const limit = .074/speed
  return support*duration*(progress-.5) + limit*Math.tanh(roll/limit)
}
