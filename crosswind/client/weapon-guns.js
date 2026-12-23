// The 1947 arsenal behind the four GEAR ids. Metres; the muzzle points to -z.
// Every gun shares the grip position of the sport kit so athletes hold it.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { weaponMaterials, worldMaterials } from './weapon-surfaces.js'

const repeat = { walnut: [2.6, 9], leather: [11, 11], wool: [9, 9], armA: [9, 9], armB: [9, 9], steel: [5, 5], bright: [5, 5], brass: [6, 6], bakelite: [7, 7] }
const wear = { steel: 6, bright: 0.8, brass: 0.9, walnut: 2.4, bakelite: 1.1, leather: 0.5 }

export class Build {
  constructor(simple = false) {
    this.simple = simple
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
    const g = this.simple || !radius ? new THREE.BoxGeometry(w, h, d)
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
    const b = this.simple ? 0 : Math.min(bevel, width * 0.45)
    /** @type {THREE.BufferGeometry} */
    let g = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b,
      bevelSegments: 3, curveSegments: this.simple ? 3 : 10,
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
    let g = new THREE.LatheGeometry(profile, this.simple ? 7 : segments)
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
    this.add(new THREE.TubeGeometry(curve, this.simple ? 6 : segments, radius, this.simple ? 4 : 8), material, 0, 0, 0, null, false)
  }

  ball(material, r, x, y, z) {
    this.add(new THREE.SphereGeometry(r, this.simple ? 6 : 16, this.simple ? 4 : 12), material, x, y, z, null, false)
  }

  build(name) {
    const group = new THREE.Group()
    group.name = name
    const materials = this.simple ? worldMaterials() : weaponMaterials()
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[material])
      for (const g of list) g.dispose()
      mesh.name = name + '/' + material
      mesh.castShadow = mesh.receiveShadow = this.simple
      group.add(mesh)
    }
    this.parts.clear()
    return group
  }
}

const screw = (b, x, y, z, r = 0.0042) => {
  b.pin('bright', r, 0.002, x, y, z)
  b.box('dark', 0.0012, 0.0012, r * 1.7, x + Math.sign(x) * 0.001, y, z, 0, [0.6, 0, 0])
}

const trigger = (b, z, y) => {
  b.wire('steel', [[0, y, z - 0.035], [0, y - 0.028, z - 0.03], [0, y - 0.037, z - 0.006], [0, y - 0.032, z + 0.02], [0, y - 0.008, z + 0.036]], 0.0032)
  b.wire('bright', [[0, y + 0.002, z - 0.002], [0, y - 0.012, z + 0.001], [0, y - 0.023, z - 0.007]], 0.0028, 10)
}

// Signal-corps pistol: a 13+1 service automatic with walnut scales.
function pulse(b, moving, mag) {
  const slide = moving
  slide.side('steel', [[-0.098, 0.006], [0.112, 0.006], [0.118, 0.022], [0.112, 0.036], [0.075, 0.042], [-0.092, 0.042], [-0.098, 0.036]], 0.029, 0.006)
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) slide.box('dark', 0.001, 0.024, 0.0023, s * 0.0147, 0.024, 0.066 + i * 0.0052, 0, [0.22, 0, 0])
  slide.box('dark', 0.001, 0.013, 0.045, 0.0147, 0.033, -0.004, 0)
  slide.box('bright', 0.012, 0.0035, 0.042, 0.006, 0.0415, -0.004, 0.001)
  slide.box('steel', 0.004, 0.008, 0.012, 0, 0.0448, -0.083, 0.001)
  slide.ball('brass', 0.0014, 0, 0.0478, -0.078)
  for (const s of [-1, 1]) slide.box('steel', 0.006, 0.01, 0.009, s * 0.0062, 0.046, 0.102, 0.001)
  b.rod('bright', 0.0082, -0.108, -0.09, 0, 0.024)
  b.rod('dark', 0.0048, -0.1085, -0.1, 0, 0.024)
  b.rod('steel', 0.0055, -0.1, -0.02, 0, 0.011)
  b.side('steel', [[-0.075, -0.012], [-0.07, 0.006], [0.112, 0.006], [0.128, 0.001], [0.134, 0.006], [0.138, -0.001], [0.122, -0.012], [0.112, -0.018],
    [0.135, -0.072, 0.15, -0.128], [0.093, -0.134], [0.078, -0.075, 0.064, -0.028], [0.05, -0.02], [-0.02, -0.022]], 0.027, 0.0045)
  for (const s of [-1, 1]) {
    b.side('walnut', [[0.067, -0.018], [0.11, -0.02], [0.128, -0.07, 0.141, -0.118], [0.098, -0.123], [0.086, -0.07, 0.067, -0.028]], 0.008, 0.0028, s * 0.0158)
    screw(b, s * 0.0203, -0.036, 0.09)
    screw(b, s * 0.0203, -0.104, 0.114)
    // Cut chequering in the walnut.
    for (let i = -5; i <= 5; i++) for (const lean of [-1, 1]) {
      b.box('dark', 0.0006, 0.048, 0.0007, s * 0.0199, -0.07, 0.104 + i * 0.0052, 0, [lean * 0.55 - 0.28, 0, 0], 3)
    }
    b.pin('bright', 0.003, 0.002, s * 0.0145, -0.006, 0.03)
  }
  b.box('steel', 0.006, 0.012, 0.022, -0.017, 0.0, 0.052, 0.002)
  b.side('steel', [[0.108, 0.012], [0.12, 0.034], [0.135, 0.038], [0.13, 0.03], [0.124, 0.01]], 0.008, 0.001)
  trigger(b, 0.045, -0.02)
  mag.side('steel', [[0.077, -0.03], [0.102, -0.03], [0.138, -0.128], [0.104, -0.134]], 0.018, 0.002)
  mag.side('steel', [[0.096, -0.134], [0.151, -0.125], [0.154, -0.136], [0.098, -0.146]], 0.03, 0.003)
  return { sight: 0.0492, rear: 0.102, muzzle: [0, 0.024, -0.11], port: [0.018, 0.038, -0.004] }
}

// Gust: a gangway submachine gun, finned barrel and walnut furniture.
function gust(b, moving, mag) {
  b.side('steel', [[-0.135, 0.002], [0.13, 0.002], [0.14, 0.022], [0.128, 0.05], [-0.128, 0.05], [-0.135, 0.044]], 0.044, 0.008)
  b.side('steel', [[-0.095, -0.028], [-0.02, -0.028], [0.02, -0.02], [0.125, -0.016], [0.13, 0.004], [-0.095, 0.004]], 0.036, 0.004)
  b.box('dark', 0.002, 0.016, 0.062, 0.022, 0.03, -0.035, 0)
  moving.box('bright', 0.004, 0.012, 0.042, 0.0215, 0.03, -0.022, 0.001)
  moving.box('dark', 0.004, 0.003, 0.078, 0, 0.051, -0.02, 0)
  moving.turn('brass', [[-0.01, 0], [-0.01, 0.0042]], 0, 0.06)
  moving.box('brass', 0.006, 0.014, 0.007, 0, 0.056, -0.012, 0.002)
  moving.pin('brass', 0.0085, 0.016, 0, 0.066, -0.012)
  const fins = [[-0.135, 0.019], [-0.15, 0.019]]
  for (let i = 0; i < 13; i++) {
    const z = -0.156 - i * 0.0085
    fins.push([z, 0.0135], [z - 0.001, 0.0195], [z - 0.0045, 0.0195], [z - 0.0055, 0.0135])
  }
  fins.push([-0.275, 0.0115], [-0.338, 0.011])
  b.turn('steel', [...fins].reverse(), 0, 0.027, 24)
  b.rod('steel', 0.0155, -0.382, -0.336, 0, 0.027)
  for (let i = 0; i < 3; i++) b.box('dark', 0.012, 0.004, 0.0045, 0, 0.042, -0.348 - i * 0.011, 0.001)
  b.rod('dark', 0.0062, -0.3825, -0.37, 0, 0.027)
  b.box('steel', 0.004, 0.022, 0.014, 0, 0.051, -0.362, 0.001)
  b.side('steel', [[0.085, 0.048], [0.122, 0.048], [0.11, 0.058], [0.09, 0.058]], 0.028, 0.002)
  for (const s of [-1, 1]) b.side('steel', [[0.092, 0.056], [0.108, 0.056], [0.104, 0.074], [0.097, 0.074]], 0.004, 0.001, s * 0.008)
  b.side('walnut', [[-0.27, -0.002], [-0.262, 0.012], [-0.14, 0.012], [-0.134, -0.006], [-0.14, -0.038], [-0.168, -0.046, -0.19, -0.036],
    [-0.21, -0.046, -0.232, -0.036], [-0.258, -0.038, -0.27, -0.002]], 0.046, 0.015)
  b.box('steel', 0.03, 0.012, 0.02, 0, 0.012, -0.145, 0.002)
  b.side('walnut', [[0.078, -0.014], [0.128, -0.014], [0.14, -0.07, 0.162, -0.122], [0.118, -0.132], [0.1, -0.075, 0.078, -0.04]], 0.033, 0.012)
  b.side('walnut', [[0.13, 0.034], [0.19, 0.004, 0.27, -0.004], [0.405, -0.018], [0.41, -0.102], [0.385, -0.108], [0.24, -0.06, 0.17, -0.026], [0.128, -0.006]], 0.044, 0.016)
  b.side('brass', [[0.404, -0.016], [0.416, -0.022], [0.42, -0.1], [0.406, -0.106]], 0.046, 0.003)
  b.side('steel', [[0.116, -0.002], [0.15, 0.028], [0.165, 0.028], [0.15, -0.008]], 0.047, 0.002)
  for (const s of [-1, 1]) {
    screw(b, s * 0.023, 0.012, 0.11, 0.006)
    screw(b, s * 0.023, 0.014, -0.11, 0.005)
    screw(b, s * 0.019, -0.012, 0.04, 0.005)
    screw(b, s * 0.0225, -0.012, 0.3, 0.005)
  }
  b.pin('bright', 0.009, 0.003, -0.0232, -0.006, 0.085)
  b.box('bright', 0.003, 0.006, 0.026, -0.025, -0.006, 0.096, 0.001)
  trigger(b, 0.055, -0.02)
  b.box('brass', 0.037, 0.02, 0.052, 0, -0.032, -0.052, 0.003)
  mag.side('steel', [[-0.074, -0.022], [-0.031, -0.022], [-0.031, -0.19], [-0.074, -0.19]], 0.027, 0.004)
  for (const s of [-1, 1]) for (const z of [-0.063, -0.044]) mag.box('steel', 0.002, 0.13, 0.006, s * 0.0138, -0.11, z, 0.001)
  mag.box('steel', 0.033, 0.009, 0.05, 0, -0.192, -0.0525, 0.002)
  return { sight: 0.0735, rear: 0.1, muzzle: [0, 0.027, -0.39], port: [0.028, 0.03, -0.03] }
}

// Vector: a self-loading rifle with a curved twenty-five round box.
function vector(b, moving, mag) {
  b.side('steel', [[-0.115, 0.012], [0.125, 0.012], [0.14, 0.028], [0.128, 0.056], [0.06, 0.063], [-0.105, 0.063], [-0.115, 0.052]], 0.04, 0.009)
  b.box('dark', 0.002, 0.018, 0.07, 0.0201, 0.044, -0.025, 0)
  moving.box('bright', 0.005, 0.014, 0.064, 0.019, 0.044, -0.024, 0.002)
  moving.wire('bright', [[0.02, 0.046, 0.005], [0.04, 0.048, 0.006], [0.046, 0.046, 0.007]], 0.004, 8)
  moving.pin('steel', 0.0085, 0.018, 0.05, 0.046, 0.007)
  // Stock and fore-end in one length of walnut, waisted at the receiver.
  b.side('walnut', [[-0.335, -0.014], [-0.33, 0.026], [-0.115, 0.028], [-0.09, 0.016], [0.12, 0.014], [0.17, 0.012, 0.22, -0.002], [0.43, -0.016],
    [0.437, -0.098], [0.41, -0.106], [0.26, -0.056, 0.17, -0.03], [0.13, -0.012], [0.02, -0.018], [-0.09, -0.026], [-0.22, -0.02, -0.335, -0.014]], 0.048, 0.017)
  b.side('walnut', [[-0.318, 0.03], [-0.12, 0.031], [-0.12, 0.052], [-0.15, 0.057], [-0.3, 0.052], [-0.318, 0.044]], 0.04, 0.013)
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box('dark', 0.002, 0.007, 0.027, s * 0.0198, 0.043, -0.273 + i * 0.038, 0.0009)
  for (const z of [-0.322, -0.128]) b.side('steel', [[z, -0.019], [z + 0.012, -0.02], [z + 0.012, 0.059], [z, 0.059]], 0.052, 0.012)
  b.side('walnut', [[0.08, -0.008], [0.128, -0.014], [0.14, -0.07, 0.163, -0.118], [0.118, -0.128], [0.1, -0.07, 0.078, -0.035]], 0.031, 0.011)
  b.side('brass', [[0.43, -0.014], [0.444, -0.02], [0.448, -0.096], [0.433, -0.104]], 0.05, 0.004)
  b.rod('steel', 0.0115, -0.55, -0.33, 0, 0.02)
  b.rod('steel', 0.0085, -0.47, -0.33, 0, 0.044)
  b.rod('steel', 0.0165, -0.488, -0.458, 0, 0.028)
  b.turn('steel', [[-0.61, 0.0095], [-0.605, 0.0165], [-0.565, 0.0165], [-0.56, 0.012], [-0.545, 0.012]], 0, 0.02)
  b.rod('dark', 0.0062, -0.6105, -0.6, 0, 0.02)
  for (let i = 0; i < 3; i++) b.box('dark', 0.036, 0.0035, 0.005, 0, 0.02, -0.599 + i * 0.012, 0.001)
  b.side('steel', [[-0.555, 0.028], [-0.522, 0.028], [-0.532, 0.052], [-0.545, 0.052]], 0.016, 0.002)
  b.box('bright', 0.0032, 0.024, 0.005, 0, 0.069, -0.538, 0.001)
  b.add(new THREE.TorusGeometry(0.0165, 0.0028, 8, 24, Math.PI * 1.5), 'steel', 0, 0.075, -0.538, [0, 0, -Math.PI / 4], false)
  b.side('steel', [[0.075, 0.056], [0.125, 0.056], [0.118, 0.069], [0.088, 0.069]], 0.022, 0.002)
  b.add(new THREE.TorusGeometry(0.0092, 0.0032, 10, 28), 'steel', 0, 0.081, 0.104, null, false)
  for (const s of [-1, 1]) {
    b.pin('bright', 0.0065, 0.004, s * 0.0135, 0.066, 0.1)
    screw(b, s * 0.0205, 0.028, 0.096, 0.0055)
    screw(b, s * 0.0205, 0.03, -0.088, 0.0055)
    screw(b, s * 0.0242, -0.002, 0.33, 0.0055)
    b.pin('steel', 0.0045, 0.006, s * 0.024, -0.004, -0.2)
  }
  b.wire('steel', [[-0.028, -0.004, -0.2], [-0.032, -0.038, -0.19], [-0.03, -0.006, -0.176]], 0.0022, 14)
  b.side('steel', [[-0.075, -0.035], [0.028, -0.035], [0.075, -0.026], [0.11, -0.016], [0.11, 0.016], [-0.075, 0.016]], 0.038, 0.004)
  trigger(b, 0.052, -0.035)
  mag.side('steel', [[-0.068, -0.028], [-0.002, -0.028], [-0.008, -0.1, -0.038, -0.178], [-0.1, -0.162], [-0.074, -0.098, -0.068, -0.028]], 0.026, 0.004)
  for (const s of [-1, 1]) for (const offset of [0.018, 0.043]) {
    mag.wire('steel', [[s * 0.0132, -0.04, -0.068 + offset], [s * 0.0132, -0.1, -0.075 + offset], [s * 0.0132, -0.158, -0.096 + offset]], 0.0024, 12)
  }
  mag.side('steel', [[-0.108, -0.158], [-0.036, -0.177], [-0.039, -0.19], [-0.112, -0.172]], 0.032, 0.003)
  return { sight: 0.081, rear: 0.104, muzzle: [0, 0.02, -0.62], port: [0.026, 0.05, -0.02] }
}

// Prism: a bolt-action marksman's rifle with a brass-ringed telescope.
function prism(b, moving, mag) {
  b.side('walnut', [[-0.51, -0.006], [-0.505, 0.021], [-0.09, 0.024], [-0.07, 0.014], [0.11, 0.014], [0.15, 0.03, 0.2, 0.026], [0.45, 0.022],
    [0.458, -0.106], [0.43, -0.114], [0.27, -0.066, 0.19, -0.046], [0.162, -0.085, 0.128, -0.082], [0.11, -0.03, 0.05, -0.028], [-0.09, -0.03], [-0.25, -0.022, -0.51, -0.006]], 0.048, 0.018)
  b.side('walnut', [[-0.46, 0.026], [-0.11, 0.027], [-0.11, 0.043], [-0.45, 0.04]], 0.036, 0.011)
  b.side('walnut', [[0.19, 0.022], [0.23, 0.046, 0.3, 0.043], [0.36, 0.04, 0.385, 0.022]], 0.036, 0.014)
  for (const z of [-0.485, -0.26]) b.side('brass', [[z, -0.022], [z + 0.015, -0.023], [z + 0.015, 0.045], [z, 0.045]], 0.052, 0.014)
  b.side('brass', [[0.45, 0.024], [0.465, 0.018], [0.47, -0.104], [0.452, -0.112]], 0.05, 0.004)
  b.rod('steel', 0.0112, -0.685, -0.09, 0, 0.028)
  b.turn('steel', [[-0.7, 0.008], [-0.695, 0.0135], [-0.655, 0.0135], [-0.65, 0.011]], 0, 0.028)
  b.rod('dark', 0.006, -0.7005, -0.69, 0, 0.028)
  b.box('steel', 0.004, 0.024, 0.01, 0, 0.05, -0.672, 0.001)
  b.rod('steel', 0.0185, -0.1, 0.075, 0, 0.033)
  b.box('dark', 0.004, 0.014, 0.068, 0.0175, 0.04, -0.015, 0.001)
  b.side('steel', [[-0.075, -0.034], [0.04, -0.034], [0.085, -0.028], [0.11, -0.026], [0.11, 0.012], [-0.075, 0.012]], 0.036, 0.004)
  trigger(b, 0.062, -0.034)
  moving.rod('bright', 0.0108, -0.03, 0.098, 0, 0.038)
  moving.rod('steel', 0.0135, 0.092, 0.118, 0, 0.036)
  moving.rod('bright', 0.007, 0.118, 0.132, 0, 0.036)
  moving.wire('bright', [[0.008, 0.038, 0.066], [0.034, 0.028, 0.07], [0.05, 0.008, 0.074]], 0.0052, 10)
  moving.ball('steel', 0.0125, 0.053, 0.002, 0.075)
  // Telescope: knurled ocular, objective bell, drums and two brass rings.
  b.turn('steel', [[-0.205, 0.019], [-0.205, 0.0245], [-0.15, 0.0245], [-0.118, 0.0155], [0.05, 0.0155], [0.075, 0.0215], [0.128, 0.0215], [0.13, 0.024], [0.152, 0.024], [0.154, 0.0185], [0.14, 0.0175]], 0, 0.092, 32)
  b.add(new THREE.CircleGeometry(0.02, 32), 'glass', 0, 0.092, -0.2035, [0, Math.PI, 0], false)
  b.add(new THREE.CircleGeometry(0.018, 32), 'glass', 0, 0.092, 0.141, null, false)
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2
    b.box('steel', 0.0015, 0.0015, 0.019, Math.cos(a) * 0.0241, 0.092 + Math.sin(a) * 0.0241, 0.141, 0, [0, 0, a])
  }
  for (const z of [-0.085, 0.035]) {
    b.turn('brass', [[z - 0.009, 0.0155], [z - 0.009, 0.0188], [z + 0.009, 0.0188], [z + 0.009, 0.0155]], 0, 0.092, 32)
    b.box('steel', 0.022, 0.03, 0.016, 0, 0.062, z, 0.003)
    screw(b, 0.013, 0.058, z)
    screw(b, -0.013, 0.058, z)
  }
  b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 20), 'brass', 0, 0.116, -0.022, null, false)
  b.pin('brass', 0.011, 0.022, 0.024, 0.092, -0.022, 20)
  for (const s of [-1, 1]) screw(b, s * 0.0242, -0.006, 0.34, 0.0055)
  mag.side('steel', [[-0.058, -0.03], [0.032, -0.03], [0.028, -0.082], [-0.054, -0.076]], 0.026, 0.004)
  return { sight: 0.092, rear: 0.154, muzzle: [0, 0.028, -0.71], port: [0.026, 0.045, -0.015] }
}

// Coach gun: two blued barrels over a walnut stock. `moving` is everything
// that breaks open about COACH_HINGE; `mag` is the pair of shells.
function coach(b, moving, mag) {
  b.side('walnut', [[-0.02, 0.02], [0.11, 0.014], [0.15, 0.03, 0.2, 0.024], [0.43, 0.012],
    [0.438, -0.104], [0.41, -0.112], [0.26, -0.064, 0.18, -0.044], [0.15, -0.078, 0.122, -0.076], [0.11, -0.03, 0.05, -0.028], [-0.02, -0.026]], 0.044, 0.016)
  b.side('steel', [[0.428, 0.014], [0.446, 0.01], [0.45, -0.102], [0.432, -0.11]], 0.046, 0.004)
  b.side('steel', [[-0.09, -0.028], [0.06, -0.028], [0.09, -0.012], [0.082, 0.026], [0.03, 0.036], [-0.09, 0.034]], 0.052, 0.008)
  trigger(b, 0.062, -0.028)
  b.wire('bright', [[0, -0.026, 0.078], [0, -0.04, 0.08], [0, -0.05, 0.072]], 0.0028, 10)
  for (const s of [-1, 1]) {
    b.side('steel', [[0.01, 0.028], [0.034, 0.03], [0.046, 0.044], [0.032, 0.043], [0.022, 0.036]], 0.008, 0.002, s * 0.017)
    screw(b, s * 0.027, 0.004, -0.045, 0.006)
    screw(b, s * 0.027, -0.008, 0.045, 0.005)
    moving.rod('steel', 0.0128, -0.56, -0.091, s * 0.0132, 0.022)
    moving.rod('dark', 0.009, -0.5605, -0.55, s * 0.0132, 0.022)
    mag.rod('brass', 0.0096, -0.155, -0.089, s * 0.0132, 0.022)
  }
  moving.box('steel', 0.008, 0.006, 0.465, 0, 0.0345, -0.325, 0.001)
  moving.ball('brass', 0.0042, 0, 0.0425, -0.548)
  moving.side('walnut', [[-0.34, 0.014], [-0.115, 0.014], [-0.11, -0.018], [-0.16, -0.026], [-0.32, -0.016]], 0.05, 0.016)
  moving.side('steel', [[-0.115, 0.012], [-0.09, 0.012], [-0.09, -0.022], [-0.112, -0.022]], 0.036, 0.003)
  return { sight: 0.047, rear: 0.04, muzzle: [0, 0.022, -0.57], port: [0, 0.045, -0.08] }
}

export const COACH_HINGE = [-0.02, -0.1]

const designs = { pulse, gust, vector, prism, coach }
const cache = new Map()

// Returns a fresh instance: { model, moving, mag, sight, rear, muzzle, port }.
export function createPeriodGun(id, simple = false) {
  if (!Object.hasOwn(designs, id)) throw new RangeError('Unknown weapon ' + id)
  const key = id + simple
  if (!cache.has(key)) {
    const body = new Build(simple)
    const moving = simple ? body : new Build(), mag = simple ? body : new Build()
    const info = designs[id](body, moving, mag)
    let model
    if (simple) {
      // Athletes need two draws at most: fold the trim into wood and steel.
      for (const [name, list] of [...body.parts]) {
        const home = name === 'walnut' || name === 'bakelite' ? 'walnut' : 'steel'
        if (home === name) continue
        body.parts.delete(name)
        body.parts.set(home, [...(body.parts.get(home) ?? []), ...list])
      }
      model = body.build('period/' + id)
      model.scale.set(0.86, 0.9, 0.9)
    } else {
      model = body.build('period/' + id)
      const bolt = moving.build('bolt'), magazine = mag.build('magazine')
      model.add(bolt, magazine)
    }
    cache.set(key, { model, info })
  }
  const { model, info } = cache.get(key)
  const clone = model.clone()
  return { model: clone, moving: clone.getObjectByName('bolt'), mag: clone.getObjectByName('magazine'), ...info }
}
