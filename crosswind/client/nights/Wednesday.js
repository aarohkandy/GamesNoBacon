// Wednesday, "Lamplighters": the barrage balloon over the clock.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = {}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(_ctx) {
  const group = new THREE.Group()
  return { group, update(_time, _game) {} }
}
