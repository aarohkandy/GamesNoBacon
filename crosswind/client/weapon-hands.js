// Worn leather gloves shaped around each grip, and greatcoat sleeves with
// the team armband. Hands are in gun space; sleeves run from the wrist in +z.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Build } from './weapon-guns.js'
import { weaponMaterials } from './weapon-surfaces.js'

const up = new THREE.Vector3(0, 1, 0)

// A tapered, capped tube through the points with an elliptical section.
// sizes: one [across, tall] pair per control point.
function limb(b, points, sizes, material = 'leather', tint = 1, across = null) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const steps = 6 * (points.length - 1), sides = 14
  const vertices = [], index = []
  const size = t => {
    const f = t * (sizes.length - 1), i = Math.min(sizes.length - 2, Math.floor(f)), k = f - i
    return [0, 1].map(c => sizes[i][c] + (sizes[i + 1][c] - sizes[i][c]) * k)
  }
  const side = new THREE.Vector3(1, 0, 0), top = new THREE.Vector3()
  const ring = (center, tangent, a, c) => {
    top.crossVectors(side, tangent).normalize()
    side.crossVectors(tangent, top).normalize()
    for (let j = 0; j < sides; j++) {
      const angle = j / sides * Math.PI * 2
      const v = center.clone().addScaledVector(side, Math.cos(angle) * a).addScaledVector(top, Math.sin(angle) * c)
      vertices.push(v.x, v.y, v.z)
    }
  }
  const start = curve.getTangent(0)
  side.crossVectors(start, up)
  if (side.lengthSq() < 0.05) side.set(1, 0, 0)
  side.normalize()
  let rings = 0
  // Rounded caps: three shrinking rings beyond each end.
  const cap = (t, direction, order) => {
    const [a, c] = size(t), tangent = curve.getTangent(t), center = curve.getPoint(t)
    for (const i of order) {
      const k = i / 3 * Math.PI / 2
      ring(center.clone().addScaledVector(tangent, direction * Math.sin(k) * Math.min(a, c)), tangent,
        Math.cos(k) * a + 0.0003, Math.cos(k) * c + 0.0003)
      rings++
    }
  }
  cap(0, -1, [3, 2, 1])
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, [a, c] = size(t)
    // Creases where the leather folds at each joint.
    const fold = 1 - 0.035 * Math.max(0, Math.sin(t * (points.length - 1) * Math.PI * 2 - 1.3)) ** 6
    ring(curve.getPoint(t), curve.getTangent(t), a * fold, c * fold)
    rings++
  }
  cap(1, 1, [1, 2, 3])
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, c = i * sides + (j + 1) % sides
    index.push(a, a + sides, c, c, a + sides, c + sides)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const added = b.add(g, material, 0, 0, 0, null, false, tint)
  if (!across) return
  const { normal, color } = added.attributes
  for (let i = 0; i < color.count; i++) {
    const facing = Math.abs(normal.getX(i) * across[0] + normal.getY(i) * across[1] + normal.getZ(i) * across[2])
    const shade = 1 - 0.75 * THREE.MathUtils.smoothstep(facing, 0.35, 0.95)
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
  }
}

// Slimmer than the spacing, so daylight and shadow show between fingers.
// across: the direction neighbouring fingers lie in.
const finger = (b, points, r = 0.0112, across = null) => limb(b, points,
  points.map((_, i) => { const s = r * 0.9 * (1.08 - 0.3 * i / (points.length - 1)); return [s, s] }), 'leather', 1, across)

function seam(b, points, radius = 0.001) {
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 16, radius, 4),
    'leather', 0, 0, 0, null, false, 2.1)
}

// Glove gauntlet from the heel of the hand back into the coat sleeve.
function cuff(b, wrist, toward) {
  const w = new THREE.Vector3(...wrist), d = new THREE.Vector3(...toward).sub(w).normalize()
  const at = s => w.clone().addScaledVector(d, s).toArray()
  limb(b, [at(-0.012), at(0.022), at(0.06), at(0.1)], [[0.027, 0.025], [0.028, 0.026], [0.032, 0.03], [0.035, 0.033]])
  limb(b, [at(0.018), at(0.028), at(0.038)], [[0.031, 0.029], [0.0315, 0.0295], [0.031, 0.029]], 'leather', 0.55)
}

// Trigger hand on a pistol grip whose centre is g and half sizes w (x), d (z).
function firing(spec) {
  const b = new Build()
  const [gy, gz] = spec.grip, w = spec.w ?? 0.018, d = spec.d ?? 0.022
  const wrist = [0.043, gy - 0.052, gz + 0.082]
  limb(b, [wrist, [0.035, gy - 0.02, gz + 0.042], [w + 0.013, gy - 0.002, gz + 0.006], [w + 0.012, gy + 0.001, gz - 0.016]],
    [[0.026, 0.026], [0.019, 0.037], [0.0155, 0.042], [0.012, 0.036]])
  // Heel of the palm and the web under the tang.
  limb(b, [wrist, [0.012, gy - 0.008, gz + d + 0.018], [-0.006, gy + 0.018, gz + d + 0.008]], [[0.022, 0.022], [0.017, 0.022], [0.012, 0.013]])
  for (let i = 0; i < 3; i++) {
    const y = gy + 0.008 - i * 0.0215, z = gz - 0.009 + i * 0.007
    finger(b, [[w + 0.012, y + 0.004, z + 0.004], [w + 0.01, y, z - d - 0.008], [0, y - 0.002, z - d - 0.016],
      [-w - 0.009, y - 0.001, z - d - 0.005], [-w - 0.008, y + 0.001, z - 0.006]], 0.0116 - i * 0.0006, [0, 1, 0])
  }
  const ty = spec.trigger[0], tz = spec.trigger[1]
  finger(b, [[w + 0.012, gy + 0.024, gz - 0.012], [w + 0.009, ty, (gz + tz) / 2 - 0.012], [0.015, ty - 0.004, tz - 0.012], [0.003, ty - 0.008, tz - 0.001]], 0.0108)
  finger(b, [[0.012, gy + 0.008, gz + d + 0.016], [-0.008, gy + 0.031, gz + d], [-w - 0.01, gy + 0.033, gz - 0.004], [-w - 0.008, gy + 0.031, gz - 0.042]], 0.0135)
  for (const lift of [-0.017, 0, 0.017]) {
    seam(b, [[0.064 - Math.abs(lift) * 0.2, gy - 0.038 + lift, gz + 0.066], [w + 0.032, gy - 0.012 + lift * 1.3, gz + 0.03], [w + 0.029, gy + lift * 1.6, gz]])
  }
  cuff(b, wrist, [0.13, gy - 0.22, gz + 0.22])
  return { mesh: b.build('glove/firing'), wrist }
}

// Support hand cupping a fore-end: underside y, half width w, centre z.
function cradle(spec) {
  const b = new Build()
  const [fz, bottom, w, top] = spec.fore
  const wrist = [-0.05, bottom - 0.052, fz + 0.085]
  limb(b, [wrist, [-0.03, bottom - 0.026, fz + 0.038], [-0.009, bottom - 0.015, fz + 0.002], [w - 0.008, bottom - 0.012, fz - 0.006]],
    [[0.026, 0.026], [0.036, 0.019], [0.043, 0.0155], [0.038, 0.012]])
  limb(b, [[-0.044, bottom - 0.026, fz + 0.052], [-w - 0.012, bottom + 0.004, fz + 0.016], [-w - 0.008, bottom + 0.016, fz - 0.018]],
    [[0.021, 0.022], [0.014, 0.022], [0.011, 0.015]])
  for (let i = 0; i < 4; i++) {
    const z = fz - 0.033 + i * 0.022, r = [0.0108, 0.0116, 0.0113, 0.0098][i]
    finger(b, [[-0.006, bottom - 0.015, z + 0.006], [w * 0.75, bottom - 0.012, z], [w + 0.01, bottom + 0.008, z - 0.002],
      [w + 0.008, (bottom + top) / 2 + 0.008, z - 0.004], [w - 0.002, top, z - 0.006]], r, [0, 0, 1])
  }
  finger(b, [[-0.034, bottom - 0.014, fz + 0.046], [-w - 0.016, bottom + 0.014, fz + 0.022], [-w - 0.013, top, fz - 0.012],
    [-w - 0.004, top + 0.012, fz - 0.052]], 0.0142)
  for (const lift of [-0.016, 0, 0.016]) {
    seam(b, [[-0.058 + lift * 0.3, bottom - 0.077, fz + 0.078], [-0.03 + lift * 0.5, bottom - 0.045, fz + 0.036 + lift], [-0.006, bottom - 0.0315, fz + lift * 1.7]])
  }
  cuff(b, wrist, [-0.24, bottom - 0.24, fz + 0.24])
  return { mesh: b.build('glove/support'), wrist }
}

// The pistol is fired one-handed, as issued in 1947. This is the free hand
// that brings the fresh magazine up.
function cup(spec) {
  const b = new Build()
  const [gy, gz] = spec.grip, w = 0.018
  const wrist = [-0.058, gy - 0.072, gz + 0.066]
  limb(b, [wrist, [-0.042, gy - 0.04, gz + 0.03], [-w - 0.017, gy - 0.016, gz + 0.004], [-w - 0.016, gy - 0.012, gz - 0.024]],
    [[0.026, 0.026], [0.019, 0.036], [0.015, 0.04], [0.012, 0.035]])
  for (let i = 0; i < 4; i++) {
    const y = gy - 0.03 - i * 0.02, z = gz + 0.004 + i * 0.004
    finger(b, [[-w - 0.017, y, z - 0.002], [-w - 0.008, y - 0.004, z - 0.022], [0.004, y - 0.006, z - 0.03], [w + 0.006, y - 0.004, z - 0.022]],
      0.0112 - i * 0.0005, [0, 1, 0])
  }
  finger(b, [[-w - 0.014, gy - 0.016, gz + 0.03], [-0.006, gy - 0.022, gz + 0.034], [0.014, gy - 0.026, gz + 0.022]], 0.0135)
  cuff(b, wrist, [-0.29, gy - 0.24, gz + 0.13])
  return { mesh: b.build('glove/cup'), wrist }
}

// Bakelite signal set held up while linking a station.
function handset() {
  const b = new Build()
  b.box('bakelite', 0.11, 0.135, 0.046, 0, 0, 0, 0.014)
  b.box('brass', 0.094, 0.064, 0.006, 0, 0.024, 0.023, 0.003)
  b.box('dark', 0.086, 0.056, 0.004, 0, 0.024, 0.0245, 0.001)
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10 - 0.5) * 1.8
    b.box('dark', 0.0016, i % 5 ? 0.006 : 0.01, 0.001, Math.sin(a) * 0.036, Math.cos(a) * 0.036 - 0.001, 0.0288, 0, [0, 0, -a])
  }
  for (const s of [-1, 1]) {
    b.turn('brass', [[0.022, 0.011], [0.031, 0.01], [0.034, 0]], s * 0.027, -0.038, 20)
    for (const y of [-0.056, 0.056]) b.turn('bright', [[0.022, 0.004], [0.026, 0.003], [0.027, 0]], s * 0.044, y, 10)
  }
  b.wire('dark', [[-0.04, -0.068, 0], [-0.05, -0.11, 0.01], [-0.02, -0.16, 0.02], [-0.06, -0.22, 0.03]], 0.0045)
  b.rod('steel', 0.0028, -0.01, 0.01, 0.04, 0.075)
  const panel = b.build('signalSet')
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0xa8894f }))
  face.position.set(0, 0.024, 0.0275)
  panel.add(face)
  const needle = new THREE.Group()
  needle.position.set(0, -0.001, 0.0296)
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.04, 0.001), new THREE.MeshBasicMaterial({ color: 0x5a0d05 }))
  hand.position.y = 0.02
  needle.add(hand)
  panel.add(needle)
  return { panel, needle }
}

const cache = new Map()

export function createHands(id, spec) {
  if (!cache.has(id)) cache.set(id, { right: firing(spec), left: spec.fore ? cradle(spec) : cup(spec) })
  const { right, left } = cache.get(id)
  return {
    right: { mesh: right.mesh.clone(), wrist: new THREE.Vector3(...right.wrist) },
    left: { mesh: left.mesh.clone(), wrist: new THREE.Vector3(...left.wrist) },
  }
}

export { handset as createHandset }

// One cylinder of cloth: radius(z) with compressed folds, darker in them.
function cloth(z0, z1, radius, material, folds, rows = 60) {
  const sides = 40, position = [], uv = [], color = [], index = []
  for (let j = 0; j <= rows; j++) {
    const z = z0 + (z1 - z0) * j / rows
    const [base, depth] = [radius(z), folds(z)]
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2
      const wave = 0.62 * Math.sin(z * 150 + 2.6 * Math.sin(a * 2 + z * 17) + Math.sin(a)) +
        0.38 * Math.sin(a * 3 + z * 61 + Math.sin(z * 37))
      const r = base + depth * wave
      position.push(Math.cos(a) * r * 1.06, Math.sin(a) * r * 0.94, z + 0.006 * Math.sin(a * 2 + z * 30) * Math.min(1, depth * 300))
      uv.push(a / (Math.PI * 2) * 3, z * 8.5)
      const shade = 1 + Math.min(0.12, wave * depth * 40) + Math.min(0, wave * depth * 130)
      color.push(shade, shade, shade)
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, c = a + 1
    index.push(a, c, a + sides + 1, c, c + sides + 1, a + sides + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return new THREE.Mesh(g, weaponMaterials()[material])
}

const bulk = z => THREE.MathUtils.lerp(0.04, 0.078, THREE.MathUtils.smoothstep(z, 0.02, 0.45))
let sleeveParts

export function createSleeve() {
  if (!sleeveParts) {
    const trim = new Build()
    for (const z of [0.074, 0.098]) trim.ball('brass', 0.0062, 0, bulk(z) * 0.94 + 0.007, z)
    trim.box('wool', 0.02, 0.006, 0.068, 0, bulk(0.084) * 0.94 + 0.004, 0.084, 0.002, null, 0.7)
    const merged = parts => new THREE.Mesh(mergeGeometries(parts.map(p => p.geometry)), parts[0].material)
    sleeveParts = [
      merged([cloth(0.062, 0.62, bulk, 'wool', z => 0.0022 + 0.005 * Math.exp(-(((z - 0.3) / 0.11) ** 2))),
      // Turned-back cuff with stitched welts.
      cloth(0.06, 0.112, z => bulk(z) + 0.0048, 'wool', () => 0.0008, 10),
      cloth(0.058, 0.065, z => bulk(z) + 0.0064, 'wool', () => 0, 2),
      cloth(0.107, 0.114, z => bulk(z) + 0.0064, 'wool', () => 0, 2)]),
      merged([cloth(0.132, 0.184, z => bulk(z) + 0.0055, 'armA', () => 0.0012, 12),
      cloth(0.136, 0.141, z => bulk(z) + 0.0078, 'armA', () => 0.0004, 2),
      cloth(0.175, 0.18, z => bulk(z) + 0.0078, 'armA', () => 0.0004, 2)]),
      trim.build('sleeve/trim'),
    ]
  }
  const sleeve = new THREE.Group()
  const bands = []
  for (const part of sleeveParts) {
    const copy = part.clone()
    if (copy.material === weaponMaterials().armA) bands.push(copy)
    sleeve.add(copy)
  }
  sleeve.userData.team = team => {
    const material = weaponMaterials()[team === 'b' ? 'armB' : 'armA']
    for (const band of bands) band.material = material
  }
  return sleeve
}
