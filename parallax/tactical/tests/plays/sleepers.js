// Over the next cold one: one shot of light, then wait.
let t = 0
export function drive({ playing, dt }) {
  const s = playing.cold?.[0]
  if (!s) return null
  t = (t + dt) % 2
  return { at: { x: s.x, y: .4, z: s.z }, fist: t > .5 && t < .7 }
}
