// North Quay's answering light: watch the call once, then one shot of light at each lamp in turn.
let t = 0

export function drive({ playing, dt }) {
  const at = playing?.spot || { x: -3, y: 4, z: -60 }
  if (!playing?.next || !playing.shown) return t = 0, { at }
  t = (t + dt) % .8
  return { at, fist: t > .4 && t < .6 }
}
