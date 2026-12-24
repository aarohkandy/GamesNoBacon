// North Quay's answering light: watch the call once, then the same hand for the same lamp, short or held.
let down = 0, rest = 0, side = 'r'

export function drive({ playing, dt }) {
  const want = playing?.next
  const at = { x: -3, y: 4, z: -60 }
  if (!want && !down) return null
  if (rest > 0) return rest -= dt, { at }
  if (!down) {
    if (!playing.shown) return { at }
    side = want.length > 1 ? want[0] : 'r'
  }
  down += dt
  if (down > (want?.endsWith('L') ? 1.2 : .15)) {
    down = 0
    rest = .5
    return { at }
  }
  return { at, fist: side === 'r', space: side === 'l' }
}
