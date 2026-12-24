import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { massif, massifMaterial } from './ridge-peaks.js'
import { village } from './ridge-village.js'

const tau = Math.PI * 2
function smooth(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

// The shelf the station stands on, the valley west of it and the slope beyond
// that carries the village. Elsewhere the hills close in and then fall away
// behind their own crest, under the feet of the range.
export function ground(x, z) {
  const dx = Math.max(0, Math.abs(x) - 36.3), dz = Math.max(0, Math.abs(z) - 36.3)
  const out = Math.hypot(dx, dz)
  const roll = 1.55 * Math.sin(x * .17 + z * .092) + 1.2 * Math.cos(z * .24) +
    .66 * Math.sin((x - z) * .4)
  const foothill = Math.min(26, out * .29) * (.74 + .24 * Math.cos(z * .104 + x * .087)) +
    2.35 * Math.sin(x * .074) + 3.45 * Math.cos(z * .093) - 60 * smooth(112, 165, out)
  const valley = -18 * smooth(0, 24, -x - 36) + Math.max(0, -x - 104) * .33 +
    .5 * Math.cos(z * .05) + .04 * Math.abs(z) + 1.1 * Math.sin(x * .045 + z * .031) * smooth(0, 30, -x - 60)
  const west = smooth(0, 9, -x - 36) * (1 - smooth(92, 140, Math.abs(z)))
  return -.14 + smooth(.1, 9, out) *
    ((foothill + roll) * (1 - west) + (valley + roll * .1) * west)
}

function groundMesh(scene, random, quality, material) {
  const segments = quality === 'low' ? 28 : 44
  const rings = [36.15, 37.4, 39, 42.5, 46, 51, 56, 61, 67, 72, 78, 84, 90, 97, 104, 111, 118, 126, 135, 145, 156, 168, 181, 195, 210, 227, 244]
  const xyz = [], layers = [], index = []
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]
    for (let side = 0; side < 4; side++) {
      for (let j = 0; j < segments; j++) {
        const t = 2 * j / segments - 1
        const u = r * (1.35 * t - .35 * t ** 3)
        let x = [-r, u, r, -u][side]
        let z = [-u, -r, u, r][side]
        if (i > 1) {
          x += (random() - .5) * 1.3
          z += (random() - .5) * 1.3
        }
        xyz.push(x, ground(x, z), z)
        layers.push(-1)
        if (i === 0) continue
        const p = i * 4 * segments + side * segments + j
        const q = i * 4 * segments + (side * segments + j + 1) % (4 * segments)
        index.push(p, p - 4 * segments, q, q, p - 4 * segments, q - 4 * segments)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Snow shelf'
  scene.add(mesh)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(72.7, 3, 72.7), new THREE.MeshLambertMaterial({ color: 0xc5d6e2 }))
  pad.position.y = -1.64
  pad.name = 'Glacial foundation'
  scene.add(pad)
}

function boulders(scene, random, contact, stone) {
  const mesh = new District()
  // Rock outcrops run into the slope; the shader lays snow on whatever faces up.
  for (let i = 0; i < 59; ++i) {
    const angle = random() * tau
    const r = (40.2 + random() * 19) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)))
    const x = r * Math.cos(angle), z = r * Math.sin(angle)
    const h = .7 + random() * 2.6
    const y = Math.min(ground(x, z), ground(x - h, z), ground(x + h, z), ground(x, z - h), ground(x, z + h))
    // Nothing stands between the lookout and the village.
    if (x < -37 && Math.abs(z - 8) < 34) continue
    contact(x, z, 1.55 * h, h, .82)
    mesh.stone(x, y - h * .42, z, h * 1.7, h * 1.19, h * 1.07, 0x72808a, random() - .5, 1)
  }
  const rocks = mesh.finish(scene, 'Weathered granite')
  const positions = rocks.geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
    positions.setY(i, y + .16 * Math.sin(z * 3.2 + x * 2.4) + .093 * Math.sin(x * 5.9))
    // Broken outlines, not ovals. Shared corners move together, so the faces stay closed.
    positions.setX(i, x + .27 * Math.sin(y * 4.1 + z * 2.7))
    positions.setZ(i, z + .27 * Math.sin(x * 3.3 + y * 5.2))
  }
  rocks.geometry.setAttribute('layer', new THREE.Float32BufferAttribute(new Float32Array(positions.count), 1))
  rocks.material.dispose()
  rocks.material = stone
}

// Bake soft grounding and directionally stretched shadows on the distant
// snow. This avoids a second shadow map for the valley beyond the arena.
function shadeField(stone) {
  const size = 512, scale = size / 500
  const pixels = new Uint8Array(size * size)
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  stone.uniforms.shadeMap = { value: map }
  function ellipse(x, z, a, b, opacity) {
    const cx = size * .5 + x * scale, cy = size * .5 + z * scale
    const extent = Math.max(a, b) * scale
    for (let j = Math.max(0, Math.floor(cy - extent)); j <= Math.min(size - 1, cy + extent); j++) {
      for (let i = Math.max(0, Math.floor(cx - extent)); i <= Math.min(size - 1, cx + extent); i++) {
        const u = (i - cx) / scale, v = (j - cy) / scale
        const d = ((u * .839 - v * .544) / a) ** 2 + ((u * .544 + v * .839) / b) ** 2
        if (d >= 1) continue
        const index = j * size + i
        const strength = opacity * (1 - d)
        pixels[index] = Math.min(252, pixels[index] + (255 - pixels[index]) * strength)
      }
    }
  }
  return (x, z, radius, h, amount) => {
    ellipse(x, z, 1.24 * radius, radius, amount)
    ellipse(x + .36 * h, z - .235 * h, h * .65 + radius * .7, radius * 1.07, amount * .8)
  }
}

export function buildTerrain(scene, quality, random, stone) {
  const contact = shadeField(stone)
  const { geometry, map } = massif(quality)
  const peaks = new THREE.Mesh(geometry, massifMaterial({ ...stone.uniforms, massifMap: { value: map } }))
  peaks.name = 'Glacier and north face'
  scene.add(peaks)
  groundMesh(scene, random, quality, stone)
  village(scene, ground, random, contact, stone.uniforms, quality === 'low')
  boulders(scene, random, contact, stone)
  return contact
}
