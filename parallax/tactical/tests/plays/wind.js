// Turbine's winding: one hand then the other, and a held throw at whoever comes to put the light out.
let down = 0, rest = 0, side = 'right'

export function drive({ playing, dt }) {
  if (!playing) return null
  const foe = playing.snuffer, at = foe ? { x: foe.x, y: 1.2, z: foe.z } : { x: -30, y: 9, z: -34 }
  if (rest > 0) return rest -= dt, { at }
  if (!down) side = foe ? 'right' : playing.next
  down += dt
  if (down > (foe ? 1.2 : .15)) {
    down = 0
    rest = foe ? .8 : .45
    return { at }
  }
  return { at, fist: side === 'right', space: side === 'left' }
}
