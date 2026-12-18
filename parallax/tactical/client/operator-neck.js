import { MathUtils } from 'three'

const { clamp, damp, lerp } = MathUtils

// The local head turns around a point slightly below and behind the eyes.
// A small dead time bridges a missed face while the body is still visible.
// Every adjustment here is downstream of view, equipment and input.
export function neckMotion() {
  let yaw = 0, pitch = 0, roll = 0, weight = 0, missing = 0
  function reset() {
    yaw = pitch = roll = weight = missing = 0
  }

  function follow(from,to,max,dt) {
    const change = damp(from,clamp(to,-max,max),17,dt) - from
    return from + clamp(change,-5.9*dt,5.9*dt)
  }

  function pose(head,cue,dt,focus) {
    const measured = Number.isFinite(cue?.yaw) && Number.isFinite(cue?.pitch) && Number.isFinite(cue?.roll)
    if (measured) {
      missing = 0
      weight = damp(weight,1,16,dt)
      yaw = follow(yaw,cue.yaw,.41,dt)
      pitch = follow(pitch,cue.pitch,.25,dt)
      roll = follow(roll,cue.roll,.34,dt)
    } else if (weight) {
      missing += dt
      if (missing>.089) weight = damp(weight,0,11,dt)
      if (weight<.001) reset()
    }
    if (!weight) return
    const amount = weight*(1-.37*focus)
    const base = head.rotation
    base.set(base.x+pitch*amount,lerp(base.y,yaw,amount),lerp(base.z,roll,amount),'YXZ')
    head.position.x -= amount*(.047*roll+.029*yaw)
    head.position.z += amount*.044*pitch
  }
  return {pose,reset}
}
