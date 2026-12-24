// Over the next cold one: hold, then let go with Shift.
let t = 0
export function drive({ playing, dt }) {
  const s = playing.cold?.[0]
  if (!s) return null
  t = (t + dt) % 3
  return { at: { x: s.x, y: .4, z: s.z }, fist: t < .6, shift: t > .3 && t < 1 }
}
