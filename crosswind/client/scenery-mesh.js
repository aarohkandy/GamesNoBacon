import * as THREE from 'three'

// Bake rigid props to one vertex-coloured, indexed mesh per district. Ordinary
// meshes keep lights, frustum culling and fog without thousands of draw calls.
const point = new THREE.Vector3()
const normal = new THREE.Vector3()
const color = new THREE.Color()
const matrix = new THREE.Matrix4()
const normals = new THREE.Matrix3()
const up = new THREE.Vector3(0, 1, 0)
// The southern pastels become soot-stained northern stone and ship paint.
export function northern(c) {
  const l = .21 * c.r + .72 * c.g + .07 * c.b
  c.r = (c.r + (l - c.r) * .5) * .56
  c.g = (c.g + (l - c.g) * .5) * .57
  c.b = (c.b + (l - c.b) * .5) * .6
  return c
}
const geometries = new Map()
function primitive(key, create) {
  if (!geometries.has(key)) geometries.set(key, create())
  return geometries.get(key)
}

export class District {
  positions = []
  normals = []
  colors = []
  indices = []

  shape(geometry, paint, position, scale, rotation = new THREE.Quaternion()) {
    matrix.compose(position, rotation, scale)
    normals.getNormalMatrix(matrix)
    color.set(paint)
    const offset = this.positions.length / 3
    const { position: xyz, normal: n } = geometry.attributes
    for (let i = 0; i < xyz.count; i++) {
      point.fromBufferAttribute(xyz, i).applyMatrix4(matrix)
      normal.fromBufferAttribute(n, i).applyNormalMatrix(normals)
      this.positions.push(point.x, point.y, point.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(color.r, color.g, color.b)
      if (!geometry.index) this.indices.push(offset + i)
    }
    if (geometry.index) {
      for (const index of geometry.index.array) this.indices.push(offset + index)
    }
  }

  box(x, y, z, width, height, depth, paint, yaw = 0) {
    const shape = primitive('box', () => new THREE.BoxGeometry())
    this.shape(shape, paint, new THREE.Vector3(x, y, z), new THREE.Vector3(width, height, depth),
      new THREE.Quaternion().setFromAxisAngle(up, yaw))
  }

  stone(x, y, z, w, h, d, paint, tilt = 0, detail = 0) {
    const shape = primitive('stone' + detail, () => new THREE.IcosahedronGeometry(1, detail))
    this.shape(shape, paint, new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, x * 9 + z * 4, tilt)))
  }

  // y is the base, both radii are measured from the centreline.
  post(x, y, z, radius, height, paint, top = radius, sides = 8) {
    const ratio = Math.round(100 * top / radius) / 100
    const shape = primitive('post' + sides + '/' + ratio,
      () => new THREE.CylinderGeometry(ratio, 1, 1, sides))
    this.shape(shape, paint, new THREE.Vector3(x, y + height * .5, z),
      new THREE.Vector3(radius, height, radius))
  }

  span(a, b, radius, paint, sides = 5) {
    const axis = new THREE.Vector3().subVectors(b, a)
    const shape = primitive('span' + sides, () => new THREE.CylinderGeometry(1, 1, 1, sides, 1, true))
    this.shape(shape, paint, new THREE.Vector3().lerpVectors(a, b, .5),
      new THREE.Vector3(radius, axis.length(), radius),
      new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()))
  }

  triangle(a, b, c, paint) {
    const i = this.positions.length / 3
    color.set(paint)
    normal.subVectors(b, a).cross(point.subVectors(c, a)).normalize()
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(color.r, color.g, color.b)
    }
    this.indices.push(i, i + 1, i + 2)
  }

  // tint: a multiplier over the whole batch, for weather that dulls all of it.
  finish(scene, name, receiveShadow = false, tint = 0xffffff) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    const material = new THREE.MeshLambertMaterial({ color: tint, vertexColors: true, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = receiveShadow
    scene.add(mesh)
    return mesh
  }
}
