// Turbine's winding: a shot at the blade each time it has come round, and a held one at whoever comes to put a
// lantern out.
let t = 0

export function drive({ playing, dt }) {
  if (!playing) return null
  const foe = playing.snuffer, at = foe ? { x: foe.x, y: 1.2, z: foe.z } : { x: -30, y: 9, z: -34 }
  if (!foe && !playing.ready) return t = 0, { at }
  t = (t + dt) % (foe ? 1.8 : .5)
  return { at, fist: foe ? t < 1.2 : t > .15 && t < .35 }
}
