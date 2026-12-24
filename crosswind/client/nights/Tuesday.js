// Tuesday, "Standpipe": tram No. 9 through the station wall.
// Owner: blackwater. PLACES.md has the plan.
import * as THREE from 'three'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = { fog: [0x9a9ca4, 30, 150], sky: [0x50627e, 0xd9bd98], key: [0xffc08a, 1.3, [30, 10, -12]], lampLevel: .3, rain: 0, fires: [false, false, false] }

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(_ctx) {
  const group = new THREE.Group()
  return { group, update(_time, _game) {} }
}
