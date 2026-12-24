let held = 0
export function drive({ dt, playing }) {
  held = (held + dt) % 1.5
  return { at: { x: playing.lamp.x, y: .4, z: playing.lamp.z }, fist: held < 1 }
}
