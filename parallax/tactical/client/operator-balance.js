import { MathUtils } from 'three'

const { clamp, smoothstep } = MathUtils

// Let the gaze and sightline turn first. Store the heading of each planted
// foot relative to the view's yaw, then step around one supporting shoe.
export function createBalance() {
  const left = { yaw:0, height:0 }, right = { yaw:0, height:0 }
  const state = { left, right, hip:0, shift:0, impact:0, pack:0, update, reset }
  let yaw, time, moving, phase, descent, landing, force, start
  function reset() {
    left.yaw = right.yaw = left.height = right.height = 0
    state.hip = state.shift = state.impact = state.pack = 0
    yaw = time = moving = undefined
    phase = descent = landing = force = 0
  }
  reset()

  function update(dt, view, player, walking) {
    const angle = view - yaw
    const diff = Math.atan2(Math.sin(angle), Math.cos(angle))
    if (!dt || player.alive === false || Math.abs(diff)>.63 || player.time - time > .25) {
      reset()
      return
    }
    const delta = yaw === undefined ? 0 : diff
    yaw = view
    time = player.time
    if (player.grounded === false) {
      descent = Math.max(descent,-(player.vy ?? 0))
      force = 0
    } else if (descent) {
      landing = 0
      force = smoothstep(descent,2.1,6.1)
      descent = 0
    }
    landing += dt
    // A short compression followed by a slower rebound. The heavier pack
    // arrives slightly later and rocks past its rest position on release.
    state.impact = force*smoothstep(landing,0,.085)*(1-smoothstep(landing,.085,.34))
    state.pack = force*smoothstep(landing,.045,.13)*(1-smoothstep(landing,.13,.39))

    if (walking > 0 || player.grounded === false) {
      const fade = player.grounded === false ? 0 : Math.min(1-walking,Math.exp(-dt*16))
      left.yaw *= fade
      right.yaw *= fade
      left.height *= fade
      right.height *= fade
      moving = undefined
    } else {
      const quick = smoothstep(Math.abs(delta)/dt,.85,3.7)
      const threshold = .329 - .073*quick
      left.yaw = clamp(left.yaw-delta,-.72,.72)
      right.yaw = clamp(right.yaw-delta,-.72,.72)
      if (!moving && Math.max(Math.abs(left.yaw),Math.abs(right.yaw)) > threshold) {
        if (Math.abs(left.yaw-right.yaw)<.02) moving = left.yaw<0 ? left:right
        else moving = Math.abs(left.yaw)>Math.abs(right.yaw) ? left:right
        phase = 0
        start = moving.yaw
      }
      if (moving) {
        phase += dt/(.189-.059*quick)
        if (phase > .943) phase = 1
        start = clamp(start-delta,-.83,.83)
        moving.yaw = start*(1-smoothstep(phase,.055,.945))
        moving.height = .057*Math.sin(Math.PI*phase)
        if (phase === 1) moving = undefined
      }
    }
    state.hip = (left.yaw+right.yaw)*.29
    state.shift = (left.height-right.height)*.68
  }
  return state
}

export function adjustStance(position, step) {
  const c = Math.cos(step.yaw), s = Math.sin(step.yaw)
  position.set(position.x*c+position.z*s, position.y+step.height, position.z*c-position.x*s)
}
