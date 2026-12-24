// A pale sheet of sailcloth lashed flat over a face at a place where people fight, so that a dark coat
// in front of it can be seen. Decoration only: the face behind it keeps its collision.
import * as THREE from 'three'

// Seams every 60 cm, a coarse weave and grime creeping up from the foot.
function canvasMap(width) {
  const w = 128, h = 64, data = new Uint8Array(w * h * 4)
  let seed = 7
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    seed = seed * 16807 % 2147483647
    const seam = (x / w * width / .6) % 1 < .04 ? .72 : 1, foot = y < 14 ? .72 + .02 * y : 1
    const v = 255 * seam * foot * (.92 + .08 * seed / 2147483647)
    data.set([v, v, v * .97, 255], (y * w + x) * 4)
  }
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** `at`: the middle of its foot, a few centimetres proud of the face. `turn`: 0 faces +z. */
export function sailcloth(group, name, [x, y, z], width, height, turn = 0, color = 0xd6ccb4) {
  const geometry = new THREE.PlaneGeometry(width, height, 24, 6).translate(0, height / 2, 0)
  const at = geometry.attributes.position
  for (let i = 0; i < at.count; i++) at.setZ(i, .02 * Math.sin(at.getX(i) * 6 + at.getY(i) * 2) * Math.sin(at.getX(i) * 2.3))
  geometry.computeVertexNormals()
  const cloth = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: canvasMap(width), color, roughness: .92 }))
  cloth.name = 'Night / ' + name
  cloth.position.set(x, y, z)
  cloth.rotation.y = turn
  cloth.receiveShadow = true
  const batten = new THREE.Mesh(new THREE.BoxGeometry(width + .12, .06, .05), new THREE.MeshStandardMaterial({ color: 0x241d16, roughness: .9 }))
  batten.position.set(0, height, .02)
  cloth.add(batten)
  group.add(cloth)
  return cloth
}
