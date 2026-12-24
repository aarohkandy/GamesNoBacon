// North Quay's answering light: a short press for a quick throw, a held one for a long.
let down = 0, rest = 0

export function drive({ playing, dt }) {
  const want = playing?.next
  if (!want && !down) return null
  const at = { x: -3, y: 4, z: -60 }
  if (rest > 0) return rest -= dt, { at }
  down += dt
  if (down > (want === 'L' ? 1.2 : .15)) {
    down = 0
    rest = .5
    return { at }
  }
  return { at, fist: true }
}
