import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Small, deterministic swatches give close-up gloves a woven nap and the
// polymer shells fine scuffs. Only the first-person kit samples these maps.
function swatch(woven) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = woven ? 117 : 821
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4
      // Four bundles per repeat, each with its own curved strand highlight.
      const horizontal = (((x >> 2) - (y >> 2)) & 3) < 2
      const strand = (horizontal ? y : x) & 3
      const curl = (horizontal ? x + 2 * y : y - 2 * x) * Math.PI / 8
      const surface = woven
        ? 177 + [3, 35, 47, 26][strand] + 11 * Math.cos(curl) + random() * 16
        : 229 + 7 * Math.cos(y * Math.PI / 2) + 18 * random()
      pixels.fill(surface, offset, offset + 3)
      pixels[offset + 3] = 255
    }
  }
  if (!woven) {
    for (let i = 0; i < 58; i++) {
      const start = random() * size, row = random() * size
      const length = 2 + random() * 15, slope = random() * 0.58 - 0.29
      for (let step = 0; step < length; step++) {
        const x = Math.floor(start + step) % size
        const y = Math.floor(row + step * slope + size) % size
        const shade = 224 + 12 * Math.cos(step / length * Math.PI * 2)
        const offset = (y * size + x) * 4
        pixels.fill(shade, offset, offset + 3)
      }
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const polymer = swatch(false)
const weave = swatch(true)

// A whole rigid part becomes one draw per finish, regardless of the number
// of seams, inserts, or panels. All the colour is baked into its vertices.
const finishes = {
  remote: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.13 }),
  shell: new THREE.MeshStandardMaterial({ vertexColors: true, map: polymer, roughness: 0.39, metalness: 0.29 }),
  soft: new THREE.MeshStandardMaterial({ vertexColors: true, map: weave, roughness: 0.77, bumpMap: weave, bumpScale: 0.00031 }),
  alloy: new THREE.MeshStandardMaterial({ vertexColors: true, map: polymer, roughness: 0.29, metalness: 0.55 }),
  light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
}

// The shared articulated rig is authored in millimetres and in bone space.
// Project its fabric there so the weave follows each bending phalanx.
export function dressSkin(mesh) {
  const pos = mesh.geometry.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = (pos.getX(i) - 0.73 * pos.getZ(i)) * 0.0056
    uv[2 * i + 1] = (pos.getY(i) + 0.62 * pos.getZ(i)) * 0.0056
  }
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  Object.assign(mesh.material, {
    map: weave, bumpMap: weave, bumpScale: 0.00022, roughness: 0.53, metalness: 0.26,
  })
}

export class Parts {
  constructor(simple = false) {
    this.simple = simple
    this.batches = new Map()
  }

  add(geometry, color, x = 0, y = 0, z = 0, rotation = null, finish = 'shell') {
    if (this.simple && finish !== 'light') finish = 'remote'
    if (!this.batches.has(finish)) this.batches.set(finish, { v: [], n: [], c: [], i: [], uv: [] })
    const { v, n, c, i, uv } = this.batches.get(finish)
    const count = v.length / 3
    const tint = new THREE.Color(color)
    if (rotation) {
      if (rotation.isQuaternion) geometry.applyQuaternion(rotation)
      else geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    }
    geometry.translate(x, y, z)
    const pos = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    for (let k = 0; k < pos.count; k++) {
      v.push(pos.getX(k), pos.getY(k), pos.getZ(k))
      n.push(normals.getX(k), normals.getY(k), normals.getZ(k))
      c.push(tint.r, tint.g, tint.b)
      if (finishes[finish].map) {
        // A continuous, oblique projection keeps the grain lined up across
        // bevels and folds without a separate UV unwrap per little panel.
        uv.push((pos.getX(k) - pos.getZ(k) * 0.74) * 7.6,
          (pos.getY(k) + pos.getZ(k) * 0.42) * 7.6)
      }
    }
    const index = geometry.index
    if (index) {
      for (const entry of index.array) i.push(count + entry)
    } else {
      for (let k = 0; k < pos.count; k++) i.push(count + k)
    }
    geometry.dispose()
  }

  box(color, w, h, d, x, y, z, radius = 0, rotation = null, finish = 'shell') {
    const geometry = radius && !this.simple
      ? new RoundedBoxGeometry(w, h, d, 1, radius)
      : new THREE.BoxGeometry(w, h, d)
    this.add(geometry, color, x, y, z, rotation, finish)
  }

  rod(color, r, h, x, y, z, axis = 'z', sides = 10, finish = 'alloy') {
    const geo = new THREE.CylinderGeometry(r, r, h, this.simple ? 6 : sides)
    if (axis === 'z') geo.rotateX(Math.PI / 2)
    if (axis === 'x') geo.rotateZ(Math.PI / 2)
    this.add(geo, color, x, y, z, null, finish)
  }

  bridge(color, from, to, w, h, radius = 0, finish = 'shell') {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const mid = a.clone().lerp(b, 0.5)
    const len = a.distanceTo(b)
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1), b.sub(a).normalize()
    )
    this.box(color, w, h, len, mid.x, mid.y, mid.z, radius, rotation, finish)
  }

  // Each station is [z, width, height, vertical centre, corner cut].
  fairing(color, stations, finish = 'shell') {
    const rings = stations.map(([z, width, height, y = 0, cut = 0.01]) => {
      const a = width / 2, b = height / 2
      const k = Math.min(cut, a * 0.95, b * 0.95)
      return [
        [-a + k, y - b, z], [a - k, y - b, z], [a, y - b + k, z],
        [a, y + b - k, z], [a - k, y + b, z], [-a + k, y + b, z],
        [-a, y + b - k, z], [-a, y - b + k, z],
      ]
    })
    this.add(loft(rings), color, 0, 0, 0, null, finish)
  }

  build(name) {
    const group = new THREE.Group()
    group.name = name
    for (const [finish, data] of this.batches) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.v, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.n, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.c, 3))
      if (data.uv.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2))
      geometry.setIndex(data.i)
      geometry.computeBoundingSphere()
      const mesh = new THREE.Mesh(geometry, finishes[finish])
      mesh.name = name + '/' + finish
      mesh.castShadow = finish !== 'light'
      group.add(mesh)
    }
    this.batches.clear()
    return group
  }
}

export function loft(rings, smooth = false) {
  const points = rings.flat(2)
  const count = rings[0].length
  const last = (rings.length - 1) * count
  const indices = []
  for (let j = 0; j < last; j += count) {
    for (let i = 0; i < count; i++) {
      const a = j + i, b = j + (i + 1) % count
      indices.push(a, b, a + count, b, b + count, a + count)
    }
  }
  for (let i = 1; i < count - 1; i++) {
    indices.push(0, i + 1, i, last, last + i, last + i + 1)
  }
  const indexed = new THREE.BufferGeometry()
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  indexed.setIndex(indices)
  const result = smooth ? indexed : indexed.toNonIndexed()
  if (!smooth) indexed.dispose()
  result.computeVertexNormals()
  return result
}
