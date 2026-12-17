import * as THREE from 'three'
import { Parts, loft } from './model-parts.js'

const cloth = 0x3a4143
const leather = 0x262625
const piping = 0x5c605a
const rubber = 0x181c1e
const shell = 0x474f50
const stitch = 0x9e987e
const marker = 0xaa6847
const shapes = new Map()

function sharedPart(key, create) {
  if (!shapes.has(key)) shapes.set(key, create())
  return shapes.get(key).clone()
}

function fabric(p, c, w, h, d, x, y, z, r, rotation = null) {
  p.box(c, w, h, d, x, y, z, r, rotation, 'soft')
}

function cushion(p, color, w, h, d, x, y, z, rotation = null) {
  const form = new THREE.SphereGeometry(0.5, 12, 8)
  form.scale(w, h, d)
  p.add(form, color, x, y, z, rotation, 'soft')
}

function cradle() {
  const p = new Parts()
  cushion(p, cloth, 0.078, 0.095, 0.159, -0.064, -0.009, 0.001, [0, 0, -0.18])
  fabric(p, leather, 0.071, 0.056, 0.138, -0.039, -0.035, -0.006, 0.024)
  cushion(p, cloth, 0.086, 0.09, 0.092, -0.09, -0.028, 0.047, [0.45, -0.36, 0.1])

  // Curled support hand. Each finger overlaps the palm and the next joint.
  for (let i = 0; i < 4; i++) {
    const z = -0.056 + i * 0.031
    const reach = [0.059, 0.064, 0.061, 0.053][i]
    const color = i % 2 ? cloth : 0x2e3539
    p.bridge(color, [-0.074, -0.027, z], [-0.025, -0.058, z], 0.033, 0.033, 0.013, 'soft')
    fabric(p, color, 0.094, 0.033, 0.033, 0.011, -0.058, z, 0.014)
    fabric(p, leather, 0.033, 0.066, 0.032, reach, -0.036, z, 0.014, [0, 0, -0.18])
    fabric(p, piping, 0.017, 0.023, 0.025, -0.073, -0.037, z, 0.006, [0, 0, 0.37])
    fabric(p, rubber, 0.014, 0.016, 0.013, -0.079, -0.037, z, 0.004)
  }
  cushion(p, cloth, 0.056, 0.048, 0.114, -0.081, 0.012, 0.017, [0.52, -0.1, 0.03])
  cushion(p, leather, 0.046, 0.043, 0.071, -0.078, 0.033, -0.029, [-0.08, 0.09, 0])
  for (let k = 0; k < 3; k++) {
    fabric(p, piping, 0.029, 0.003, 0.004, -0.081, 0.041 - k * 0.0032,
      0.004 + k * 0.007, 0.001, [0.46, 0, 0.3])
  }
  fabric(p, leather, 0.038, 0.037, 0.071, -0.074, 0.032, -0.041, 0.015, [-0.15, 0.15, 0])
  fabric(p, piping, 0.012, 0.022, 0.036, -0.091, 0.035, -0.041, 0.006, [-0.16, 0.15, 0])
  for (let j = 0; j < 5; j++) {
    fabric(p, stitch, 0.002, 0.002, 0.005, -0.097 + j * 0.0007, 0.029 - j * 0.0016, -0.056 + j * 0.008, 0)
  }
  // Raised knuckle guard and layered canvas strap.
  fabric(p, leather, 0.023, 0.058, 0.097, -0.094, -0.009, -0.003, 0.01, [0.12, 0, 0])
  p.box(shell, 0.014, 0.048, 0.087, -0.105, -0.009, -0.003, 0.006, [0.12, 0, 0])
  for (let k = 0; k < 10; k++) {
    fabric(p, stitch, 0.002, 0.0016, 0.004, -0.109, 0.017 - k * 0.0009,
      -0.037 + k * 0.008, 0, [0.12, 0, 0])
  }
  p.box(rubber, 0.008, 0.036, 0.074, -0.111, -0.009, -0.003, 0.004, [0.12, 0, 0])
  for (let j = 0; j < 3; j++) {
    p.box(j === 0 ? marker : piping, 0.003, 0.019, 0.008, -0.116, -0.009, -0.018 + j * 0.014, 0.001, [0.51, 0, 0])
  }
  return p.build('supportGlove')
}

function grip() {
  const p = new Parts()
  cushion(p, cloth, 0.09, 0.131, 0.136, 0.045, -0.004, 0.036, [0.05, 0.16, 0])
  fabric(p, leather, 0.086, 0.098, 0.069, 0.017, -0.008, 0.055, 0.024)
  cushion(p, cloth, 0.088, 0.107, 0.11, 0.053, -0.015, 0.082, [0.3, 0.3, 0.08])
  for (let i = 0; i < 3; i++) {
    const y = -0.046 + i * 0.029
    fabric(p, cloth, 0.038, 0.032, 0.077, 0.044, y, -0.017, 0.013, [-0.1, 0.19, 0])
    fabric(p, leather, 0.076, 0.032, 0.034, 0.008, y, -0.051, 0.013)
    fabric(p, leather, 0.029, 0.031, 0.042, -0.031, y, -0.042, 0.012)
  }
  fabric(p, cloth, 0.033, 0.032, 0.113, 0.041, 0.04, -0.045, 0.014, [-0.045, 0.16, 0])
  fabric(p, leather, 0.032, 0.032, 0.042, 0.026, 0.04, -0.091, 0.013, [0, 0.36, 0])
  cushion(p, cloth, 0.05, 0.046, 0.119, -0.025, 0.031, 0.025, [0.29, 0.46, -0.12])
  for (let k = 0; k < 8; k++) {
    fabric(p, piping, 0.002, 0.002, 0.004, -0.062 + k * 0.0035,
      0.039 - k * 0.0025, -0.015 + k * 0.008, 0, [0.34, 0.4, -0.19])
  }
  fabric(p, leather, 0.038, 0.037, 0.059, -0.049, 0.041, -0.029, 0.015, [-0.14, 0.07, 0])
  for (let i = 0; i < 3; i++) {
    fabric(p, piping, 0.009, 0.018, 0.041, 0.082, -0.043 + i * 0.03, 0.037, 0.004)
  }
  return p.build('gripGlove')
}

export function createGlove(left) {
  return left ? sharedPart('support', cradle) : sharedPart('grip', grip)
}

// Follow the same folds as the fabric. Separate trim sits a millimetre above it.
function patch(p, rings, color, from, to, first, last, lift) {
  const vertices = [], triangles = []
  const cols = last - first + 1
  for (let row = from; row <= to; row++) {
    for (let side = first; side <= last; side++) {
      const [x, y, z] = rings[row][side]
      const offset = 1 + lift / Math.hypot(x, y)
      vertices.push(x * offset, y * offset, z)
      if (row === to || side === last) continue
      const i = (row - from) * cols + side - first
      triangles.push(i, i + 1, i + cols, i + 1, i + cols + 1, i + cols)
    }
  }
  const panel = new THREE.BufferGeometry()
  panel.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  panel.setIndex(triangles)
  panel.computeVertexNormals()
  p.add(panel, color, 0, 0, 0, null, 'soft')
}

function sleeve(team, wet) {
  const p = new Parts()
  const ember = team === 'a'
  const teamColor = ember ? 0x9d513a : 0x376e80
  const jacket = wet ? 0x414b50 : ember ? 0x706c56 : 0x52616a
  const shadow = ember ? 0x514c3d : 0x39454e
  const accent = ember ? 0xb79462 : 0x81a3a6
  // Uneven cross-sections suggest compressed fabric along the bent arm.
  const sections = [
    [0, 0.045], [0.042, 0.049], [0.064, 0.05], [0.078, 0.057],
    [0.103, 0.069], [0.116, 0.061], [0.127, 0.071], [0.137, 0.065],
    [0.15, 0.074], [0.19, 0.079], [0.209, 0.072], [0.225, 0.083],
    [0.278, 0.086], [0.298, 0.077], [0.329, 0.092], [0.45, 0.1],
    [0.47, 0.105], [0.52, 0.101],
  ]
  const rings = sections.map(([z, radius], row) => Array.from({ length: 20 }, (_, index) => {
    const a = Math.PI * 2 * index / 20
    const wrinkles = 0.0038 * Math.sin(a * 5 + row * 0.74) + 0.0019 * Math.cos(a * 3 - row)
      + (row > 3 ? 0.0034 * Math.sin(a * 2 - row * 1.3) : 0)
    const r = radius + wrinkles
    return [Math.cos(a) * r, Math.sin(a) * r * 0.9, z + 0.009 * Math.sin(a * 2 + row * 0.25) + 0.003 * Math.cos(a * 4 - row * 0.53)]
  }))
  p.add(loft(rings, true), jacket, 0, 0, 0, null, 'soft')
  patch(p, rings, wet ? 0x212c36 : shadow, 4, 15, 0, 5, 0.0011)
  patch(p, rings, cloth, 6, 14, 1, 5, 0.0022)
  // A small field identifier on the cuff, with a loop of webbing at the fold.
  patch(p, rings, piping, 6, 7, 1, 5, 0.003)
  patch(p, rings, leather, 7, 10, 1, 5, 0.003)
  patch(p, rings, teamColor, 8, 9, 2, 4, 0.004)
  patch(p, rings, shadow, 11, 12, 1, 5, 0.003)
  patch(p, rings, piping, 11, 12, 2, 4, 0.005)
  // Stitch the two sides of the reinforcement strip to the same surface
  // used for its panels, so the seam follows every bend of the cloth.
  const seam = (row, side, lift) => {
    const [x, y, z] = rings[row][side]
    const k = 1 + lift / Math.hypot(x, y)
    return new THREE.Vector3(x * k, y * k, z)
  }
  for (const side of [1, 5]) {
    for (let i = 5; i < 14; i++) {
      const start = seam(i, side, 0.0044), end = seam(i + 1, side, 0.0044)
      const n = Math.max(1, Math.round(start.distanceTo(end) / 0.0095))
      for (let j = 0; j < n; j++) {
        p.bridge(0x958f78, start.clone().lerp(end, (j + 0.1) / n).toArray(),
          start.clone().lerp(end, (j + 0.66) / n).toArray(), 0.0015, 0.0015, 0, 'soft')
      }
    }
  }
  for (let j = 0; j < 3; j++) {
    const a = seam(8, 2, 0.006).lerp(seam(9, 2, 0.006), 0.18 + j * 0.29)
    const b = seam(8, 3, 0.006).lerp(seam(9, 3, 0.006), 0.05 + j * 0.29)
    p.bridge(j === 2 ? accent : stitch, a.toArray(), b.toArray(), 0.003, 0.002, 0, 'soft')
  }
  for (const side of [2, 4]) {
    // Split the crossed stitches at the crown to follow the wrist's curve.
    const mid = seam(11, 3, 0.0065).lerp(seam(12, 3, 0.0065), 0.5)
    for (const [row, end] of [[11, side], [12, 6 - side]]) {
      p.bridge(stitch, seam(row, end, 0.0065).toArray(), mid.toArray(), 0.0013, 0.0013, 0, 'soft')
    }
  }
  p.rod(leather, 0.054, 0.084, 0, 0, 0.019, 'z', 20, 'soft')
  p.rod(cloth, 0.056, 0.031, 0, 0, 0.032, 'z', 20, 'soft')
  p.rod(piping, 0.0565, 0.003, 0, 0, 0.047, 'z', 20)
  p.rod(rubber, 0.0562, 0.006, 0, 0, 0.014, 'z', 20, 'soft')
  p.rod(shadow, 0.062, 0.017, 0, 0, 0.078, 'z', 20, 'soft')
  p.rod(teamColor, 0.0627, 0.004, 0, 0, 0.076, 'z', 20, 'soft')
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2
    fabric(p, stitch, 0.007, 0.001, 0.0015, -Math.sin(a) * 0.0563, Math.cos(a) * 0.0563, 0.023, 0, [0, 0, a])
  }
  fabric(p, rubber, 0.054, 0.017, 0.048, 0, 0.053, 0.028, 0.004)
  p.box(shell, 0.047, 0.012, 0.035, 0, 0.064, 0.028, 0.004)
  p.box(rubber, 0.039, 0.005, 0.026, 0, 0.069, 0.028, 0.002)
  fabric(p, shadow, 0.022, 0.006, 0.04, 0, 0.071, 0.028, 0.002)
  p.box(0x88897c, 0.033, 0.005, 0.007, 0, 0.074, 0.027, 0.001)
  for (let i = -2; i <= 2; i++) {
    fabric(p, stitch, 0.002, 0.001, 0.001, i * 0.004, 0.0742, 0.04, 0)
  }
  for (const side of [-1, 1]) {
    p.rod(stitch, 0.0024, 0.003, 0.016 * side, 0.071, 0.028, 'y', 7, 'shell')
  }
  const result = p.build('racingSleeve')
  result.scale.set(0.81, 0.77, 1)
  return result
}

export function createSleeve(team, wet = false) {
  return sharedPart('sleeve/' + team + (wet ? '/rain' : ''), () => sleeve(team, wet))
}

// The field terminal hinges out from the glove when linking a station.
export function createTerminal() {
  const p = new Parts()
  p.box(rubber, 0.031, 0.146, 0.203, 0, 0, 0, 0.013)
  p.box(shell, 0.021, 0.134, 0.19, -0.016, 0, 0, 0.009)
  p.box(0x07232c, 0.016, 0.106, 0.166, -0.021, 0, 0, 0.007)
  p.box(0x1d5960, 0.003, 0.011, 0.136, -0.031, -0.032, 0, 0.001)
  for (let i = 0; i < 4; i++) {
    p.box(0x9bf5e5, 0.003, 0.014 + i * 0.01, 0.009, -0.031, -0.001 + i * 0.005,
      -0.032 + i * 0.021, 0, null, 'light')
  }
  for (const sign of [-1, 1]) {
    p.box(marker, 0.006, 0.013, 0.031, -0.027, 0.057, sign * 0.065, 0.002)
    p.box(0x4f959a, 0.006, 0.004, 0.043, -0.031, 0.034, sign * 0.047, 0.001, null, 'light')
  }
  const panel = p.build('fieldTerminal')
  const bar = new Parts()
  bar.box(0x67ffe0, 0.004, 0.01, 0.136, 0, 0, 0.068, 0.001, null, 'light')
  const fill = bar.build('linkProgress')
  fill.position.set(-0.033, -0.032, -0.068)
  panel.add(fill)
  panel.visible = false
  return { panel, fill }
}

export function alignSleeve(arm, wrist, elbow, axis, direction) {
  direction.subVectors(elbow, wrist)
  arm.position.copy(wrist)
  arm.scale.z = direction.length() / 0.52
  arm.quaternion.setFromUnitVectors(axis, direction.normalize())
}

export function anchor(x, y, z) {
  return new THREE.Vector3(x, y, z)
}
