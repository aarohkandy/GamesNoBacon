// Hand-built weapon parts for the first-person view (the ejected casing). Metres; -z forward.
// The guns themselves are scans: weapon-assets.js.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { weaponMaterials } from './weapon-surfaces.js'

const repeat = { walnut: [2.6, 9], leather: [11, 11], wool: [9, 9], armA: [9, 9], armB: [9, 9], steel: [5, 5], bright: [5, 5], brass: [6, 6], bakelite: [7, 7] }
const wear = { steel: 6, bright: 0.8, brass: 0.9, walnut: 2.4, bakelite: 1.1, leather: 0.5 }

export class Build {
  constructor() {
    this.parts = new Map()
  }

  // Box-projected UVs keep the grain running along the gun. Bevel faces
  // (normals leaning two ways at once) get rubbed bright where hands go.
  add(geometry, material, x = 0, y = 0, z = 0, rotation = null, edge = true, tint = 1) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    g.clearGroups()
    if (rotation) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    g.translate(x, y, z)
    const p = g.attributes.position, n = g.attributes.normal
    const uv = new Float32Array(p.count * 2), color = new Float32Array(p.count * 3)
    const [fu, fv] = repeat[material] ?? [6, 6]
    const rub = edge ? wear[material] ?? 0 : 0
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i))
      const u = nz > nx && nz > ny ? p.getX(i) : p.getZ(i)
      const v = ny > nx && ny > nz ? p.getX(i) : p.getY(i) + (nz > nx && nz > ny ? 0 : p.getX(i) * 0.6)
      uv[i * 2] = u * fu
      uv[i * 2 + 1] = v * fv
      const corner = Math.min(1, 2.1 * Math.max(nx * Math.hypot(ny, nz), ny * nz))
      const patch = 0.5 + 0.5 * Math.sin(p.getX(i) * 310 + p.getZ(i) * 57) * Math.sin(p.getY(i) * 190 - p.getZ(i) * 131)
      const worn = rub * corner ** 2 * (0.25 + patch)
      // Wood wears through to a pale tan rather than a brighter red.
      const pale = material === 'walnut' ? [1, 1.3, 1.7] : [1, 1, 1]
      color.set(pale.map(k => tint * (1 + worn * k)), i * 3)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    if (!this.parts.has(material)) this.parts.set(material, [])
    this.parts.get(material).push(g)
    return g
  }

  box(material, w, h, d, x, y, z, radius = 0.002, rotation = null, tint = 1) {
    const g = !radius ? new THREE.BoxGeometry(w, h, d)
      : new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.1, h / 2.1, d / 2.1))
    this.add(g, material, x, y, z, rotation, true, tint)
  }

  // Side profile in (z, y), extruded across x with a rounded edge. A point
  // with four numbers is a quadratic curve: control z, y then end z, y.
  side(material, points, width, bevel = 0.003, x = 0, tint = 1) {
    const shape = new THREE.Shape()
    points.forEach((p, i) => {
      if (!i) shape.moveTo(p[0], p[1])
      else if (p.length === 4) shape.quadraticCurveTo(p[0], p[1], p[2], p[3])
      else shape.lineTo(p[0], p[1])
    })
    const b = Math.min(bevel, width * 0.45)
    /** @type {THREE.BufferGeometry} */
    let g = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b,
      bevelSegments: 3, curveSegments: 10,
    })
    g.rotateY(-Math.PI / 2)
    g.translate(width / 2 - b, 0, 0)
    g = toCreasedNormals(g, 0.75)
    this.add(g, material, x, 0, 0, null, true, tint)
  }

  // Turned part around an axis parallel to z. Stations are [z, radius].
  turn(material, stations, x = 0, y = 0, segments = 24, rotation = null, z = 0) {
    const profile = stations.map(([sz, r]) => new THREE.Vector2(r, sz))
    /** @type {THREE.BufferGeometry} */
    let g = new THREE.LatheGeometry(profile, segments)
    g.rotateX(Math.PI / 2)
    g = toCreasedNormals(g.toNonIndexed(), 0.6)
    this.add(g, material, x, y, z, rotation, false)
  }

  rod(material, r, z0, z1, x = 0, y = 0, segments = 20) {
    const k = Math.min(0.0018, r * 0.2)
    this.turn(material, [[z0, 0], [z0, r - k], [z0 + k, r], [z1 - k, r], [z1, r - k], [z1, 0]], x, y, segments)
  }

  // Cross pin or knob along x.
  pin(material, r, length, x, y, z, segments = 14) {
    const g = new THREE.CylinderGeometry(r, r, length, segments)
    this.add(g, material, x, y, z, [0, 0, Math.PI / 2], false)
  }

  // Bent round stock: trigger guards, handles, hooks.
  wire(material, points, radius, segments = 24) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    this.add(new THREE.TubeGeometry(curve, segments, radius, 8), material, 0, 0, 0, null, false)
  }

  ball(material, r, x, y, z) {
    this.add(new THREE.SphereGeometry(r, 16, 12), material, x, y, z, null, false)
  }

  build(name) {
    const group = new THREE.Group()
    group.name = name
    const materials = weaponMaterials()
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[material])
      for (const g of list) g.dispose()
      mesh.name = name + '/' + material
      mesh.castShadow = mesh.receiveShadow = false
      group.add(mesh)
    }
    this.parts.clear()
    return group
  }
}
