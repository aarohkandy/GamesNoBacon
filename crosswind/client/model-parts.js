import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { finishes } from './equipment-surfaces.js'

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
      // A narrow occlusion gradient under edges and cuffs remains visible
      // even in the separate first-person pass, where there is no shadow map.
      const occlusion = finishes[finish].map
        ? 0.94 + 0.06 * normals.getY(k) + 0.08 * Math.min(0, pos.getY(k) * 7)
        : 1
      c.push(tint.r * occlusion, tint.g * occlusion, tint.b * occlusion)
      if (finishes[finish].map) {
        // A continuous, oblique projection keeps the grain lined up across
        // bevels and folds without a separate UV unwrap per little panel.
        const frequency = finish === 'soft' ? 6.6 : 3.7
        uv.push((pos.getX(k) - pos.getZ(k) * 0.74) * frequency,
          (pos.getY(k) + pos.getZ(k) * 0.42) * frequency)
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
      const profile = [
        [-a + k, y - b, z], [a - k, y - b, z], [a, y - b + k, z],
        [a, y + b - k, z], [a - k, y + b, z], [-a + k, y + b, z],
        [-a, y + b - k, z], [-a, y - b + k, z],
      ]
      if (this.simple) return profile
      // The most visible outer edges get a narrow rolled lip. The extra
      // facets catch light while the wide centre panels stay flat.
      return profile.flatMap(([x, height], i) => [7, 1].map(offset => {
        const other = profile[(i + offset) % profile.length]
        const dx = other[0] - x, dy = other[1] - height
        const inset = Math.min(0.26, 0.0023 / Math.hypot(dx, dy))
        return [x + dx * inset, height + dy * inset, z]
      }))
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
      mesh.userData.kitFinish = finish
      mesh.castShadow = finish === 'remote'
      mesh.receiveShadow = finish === 'remote'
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
