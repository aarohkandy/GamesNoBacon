// Broken things: oriented blocks, shaded toward the lamp that would light them.
import * as THREE from 'three'
import { fires, lamps } from '../shared/storm.js'
import { sconceSites } from './lamps.js'

// Hurricane lamps hung on the two strike walls. The street shader lights them.
export const crateLanterns = [[-.1, 1.72, 24.04], [.1, 1.72, -24.14]]
// A weak warm spill on the far left third of the south wall, which its lantern and
// the street miss. No lamp is drawn: [x, y, z, strength]. This fills the last of
// the pool shader's 20 slots (13 avenue bulbs, 4 lanterns, 2 crate lamps).
export const crateFill = [[-3.7, 1.5, 24.7, 24]]

const lights = [
  ...crateLanterns,
  ...lamps.map(l => [l.x - Math.sign(l.x) * 1.5, 4.4, l.z]),
  ...sconceSites.map(([x, z, nx, nz, y]) => [x + nx * .9, y, z + nz * .9]),
  ...fires.map(s => [s.x, s.y + .6, s.z])
]
export function lampward(x, z) {
  let best, near = 1e9
  for (const l of lights) {
    const d = (l[0] - x) ** 2 + (l[2] - z) ** 2
    if (d < near) { near = d; best = l }
  }
  return new THREE.Vector3(best[0] - x, best[1] - .6, best[2] - z).normalize()
}

// Corner order per face, wound outward. Bit 0 is +x, bit 1 +y, bit 2 +z.
const faces = [[4,5,7,6], [1,0,2,3], [5,1,3,7], [0,4,6,2], [6,7,3,2], [0,1,5,4]]
const turn = new THREE.Euler(), corner = new THREE.Vector3()
const ab = new THREE.Vector3(), ad = new THREE.Vector3()

const noise = n => { const s = Math.sin(n) * 43758.5453; return s - Math.floor(s) }

// A block of size [w,h,d] at [u,y,v] in the frame, tipped by [yaw,pitch,roll].
// chip knocks its corners in and snaps the end off about half of them.
export function block(f, mat, tint, [u, y, v], [w, h, d], [yaw = 0, pitch = 0, roll = 0] = [], lamp = null, chip = 0) {
  turn.set(pitch, yaw, roll, 'YXZ')
  const seed = u * 127.1 + y * 311.7 + v * 74.7
  const snapped = chip && noise(seed) < .55
  const p = Array.from({ length: 8 }, (_, i) => {
    corner.set(i & 1 ? w / 2 : -w / 2, i & 2 ? h / 2 : -h / 2, i & 4 ? d / 2 : -d / 2)
    if (chip) {
      corner.x *= 1 - noise(seed + i * 7.3) * chip
      corner.y *= 1 - noise(seed + i * 13.1) * chip
      corner.z *= 1 - noise(seed + i * 3.7) * chip
      if (snapped && i & 1) corner.x -= noise(seed + i * 5.9) * w * .42
    }
    corner.applyEuler(turn)
    return f.pt(u + corner.x, y + corner.y, v + corner.z)
  })
  for (const face of faces) {
    const [a, b, , e] = face.map(i => p[i])
    let shade = null
    if (lamp) {
      ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      ad.set(e[0] - a[0], e[1] - a[1], e[2] - a[2])
      const toward = Math.max(0, ab.cross(ad).normalize().dot(lamp))
      shade = face.map(i => (.72 + .62 * toward) * (.55 + .45 * Math.min(1, Math.max(0, p[i][1]) / .5)))
    }
    f.quad(mat, tint, p[face[0]], p[face[1]], p[face[2]], p[face[3]], null, shade)
  }
}
