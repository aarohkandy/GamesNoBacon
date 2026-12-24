// Sunday, "The Broadcast": the fallen clock face.
// Owner: blackwater. PLACES.md has the plan.
import * as THREE from 'three'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = { fog: [0x0d1a1e, 14, 100], key: [0x7fa0a8, .35], lampLevel: .6, rain: 1.6 }

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(_ctx) {
  const group = new THREE.Group()
  return { group, update(_time, _game) {} }
}
