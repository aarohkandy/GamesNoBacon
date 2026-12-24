// Soft warm points of light: the lanterns of the pier, seen from a way off.
import * as THREE from 'three'

let halo = null
function haloMap() {
  if (halo) return halo
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size + .5) / size * 2 - 1, (Math.floor(i / size) + .5) / size * 2 - 1)
    const a = Math.max(0, 1 - r)
    data.set([255, 255, 255, 255 * Math.min(1, a * a * a * 1.3 + Math.exp(-r * r * 60))], i * 4)
  }
  halo = new THREE.DataTexture(data, size, size)
  halo.magFilter = halo.minFilter = THREE.LinearFilter
  halo.needsUpdate = true
  return halo
}

/** Soft warm points of light; `positions` may be moved later. */
export function glows(positions, size, colour = 0xff9a40) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: haloMap(), color: colour, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  points.frustumCulled = false
  return points
}
