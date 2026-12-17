import * as THREE from 'three'
import { finishes } from './equipment-surfaces.js'

const graphite = 0x19232b
const gasket = 0x0f171e
const alloy = 0x57666c
const edge = 0x8d9997

// A continuous compound curve. Its crown is rounder than the sill, which
// flattens into the frame and gives the instruments a common silhouette.
function contour(angle, radius) {
  const x = Math.cos(angle), y = Math.sin(angle)
  return [radius * 1.065 * x, radius * y * (y < 0 ? 0.94 - 0.12 * y * y : 1)]
}

// Build the actual stepped section of a hood, not a collection of flat
// polygons around an opening. Neighbouring meridians share normals. Separate
// axial bands retain crisp changes of angle at the lip and the gasket.
function band(p, color, y, profile, start = 0, span = Math.PI * 2, finish = 'alloy') {
  const closed = span === Math.PI * 2
  const segments = p.simple ? 8 : Math.ceil(40 * span / (Math.PI * 2))
  const count = closed ? segments : segments + 1
  const vertices = [], triangles = []
  for (let row = 0; row < profile.length; row++) {
    const a = profile[row], b = profile[(row + 1) % profile.length]
    const offset = vertices.length / 3
    for (let i = 0; i < count; i++) {
      const angle = start + i * span / segments
      for (const [r, z] of [a, b]) {
        const [dx, dy] = contour(angle, r)
        vertices.push(dx, y + dy, z)
      }
      if (i === segments) continue
      const k = offset + 2 * i, j = offset + 2 * ((i + 1) % count)
      triangles.push(k, j, k + 1, k + 1, j, j + 1)
    }
  }
  const shell = new THREE.BufferGeometry()
  shell.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  shell.setIndex(triangles)
  shell.computeVertexNormals()
  p.add(shell, color, 0, 0, 0, null, finish)
}

function bezel(p, color, centre, r, depth, z, bevel, thickness, finish = 'alloy') {
  const front = z - depth * 0.5, rear = z + depth * 0.5, inside = r - thickness
  const k = Math.min(bevel, depth * 0.38, thickness * 0.38)
  const profile = p.simple
    ? [[inside, front], [r, front], [r, rear], [inside, rear]]
    : [[inside + k, front], [r - k, front], [r, front + k], [r, rear - k],
      [r - k, rear], [inside + k, rear], [inside, rear - k], [inside, front + k]]
  band(p, color, centre, profile, 0, Math.PI * 2, finish)
}

// The anti-glare coating intensifies towards the rim. Keep the centre fully
// open, including the geometry, so small distant play silhouettes stay clear.
function lens(y, z, radius) {
  const positions = [], colors = [], uv = [], triangles = []
  const rings = [[0.43, 0], [0.61, 0.19], [0.86, 0.46], [1, 0.86]]
  const segments = 40
  const ice = new THREE.Color(0x86bbd3), ink = new THREE.Color(0x233b4b)
  for (const [slice, alpha] of rings) {
    for (let k = 0; k < segments; k++) {
      const a = k * 2 * Math.PI / segments
      const [dx, dy] = contour(a, radius * slice)
      const shade = ink.clone().lerp(ice, 0.45 + 0.39 * Math.cos(a - 2.4))
      positions.push(dx, y + dy, z - 0.009 * slice * slice)
      colors.push(shade.r, shade.g, shade.b, alpha)
      uv.push(dx * 4.2 + 0.5, dy * 4.2 + 0.5)
    }
  }
  for (let row = 1; row < rings.length; row++) {
    for (let k = 0; k < segments; k++) {
      const inner = (row - 1) * segments + k
      const next = (row - 1) * segments + (k + 1) % segments
      triangles.push(inner, inner + segments, next, next, inner + segments, next + segments)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, finishes.glass)
  mesh.name = 'instrumentGlass'
  mesh.userData.kitFinish = 'glass'
  return mesh
}

export function hoodDimensions(spec, id) {
  const small = id === 'pulse', high = id === 'prism'
  const y = spec.lens
  const z = high ? 0.074 : small ? 0.114 : 0.052
  const radius = high ? 0.073 : small ? 0.044 : id === 'gust' ? 0.054 : 0.061
  const depth = high ? 0.156 : small ? 0.037 : 0.068
  const back = z + depth * 0.5
  const bottom = y - radius * 0.85
  return { small, high, y, z, radius, depth, back, bottom }
}

export function instrumentHood(p, spec, id) {
  const { small, high, y, z, radius, depth, back, bottom } = hoodDimensions(spec, id)
  const thickness = high ? 0.013 : 0.009
  const aperture = radius - thickness
  p.box(graphite, radius * 2.15, 0.025, depth + 0.027, 0, bottom - 0.009, z, 0.006)
  p.box(spec.dark, radius * 1.9, 0.016, depth + 0.019, 0, bottom - 0.022, z, 0.005)
  if (high) p.box(spec.dark, 0.11, 0.036, 0.225, 0, 0.079, 0.015, 0.008)
  bezel(p, graphite, y, radius, depth, z, 0.002, thickness)
  if (p.simple) return null

  // Three materials meet at the rim. A matte rubber channel surrounds the
  // glass, while the anodized outer lip catches the changing sky and lamps.
  bezel(p, alloy, y, radius + 0.002, 0.008, back - 0.004, 0.0012, 0.004)
  bezel(p, gasket, y, aperture + 0.003, 0.017, back - 0.009, 0.0009, 0.004, 'shell')
  bezel(p, 0x667c83, y, aperture + 0.0008, 0.002, back + 0.0003, 0.0005, 0.0015)
  bezel(p, spec.dark, y, radius + 0.003, 0.012, z - depth * 0.33, 0.0016, 0.005)
  if (high) {
    bezel(p, spec.trim, y, radius + 0.001, 0.004, back - 0.027, 0.0004, 0.002)
    bezel(p, gasket, y, radius + 0.0025, 0.018, back - 0.044, 0.002, 0.004)
  }
  const roofZ = z - depth * 0.5
  band(p, 0x36454f, y, [[radius - 0.002, roofZ - 0.012], [radius + 0.002, roofZ - 0.012],
    [radius + 0.004, roofZ - 0.009], [radius + 0.004, roofZ + 0.012],
    [radius + 0.002, roofZ + 0.014], [radius - 0.002, roofZ + 0.014]], 0.16, Math.PI - 0.32)
  for (const sign of [-1, 1]) {
    const x = sign * radius * 0.83
    const mountY = y - radius * 0.69
    p.box(0x46535b, 0.016, 0.026, depth + 0.007, x, mountY,
      z, 0.004, [0, 0, -sign * 0.46], 'alloy')
    p.rod(gasket, 0.0066, 0.0045, x, mountY, back + 0.003, 'z', 14)
    p.rod(edge, 0.004, 0.005, x, mountY, back + 0.0033, 'z', 12)
    p.rod(graphite, 0.0025, 0.0053, x, mountY, back + 0.0037, 'z', 6)
    p.box(edge, 0.0045, 0.0009, 0.001, sign * (radius - 0.0035), y, back + 0.0004)
    for (let tick = 0; tick < 3; tick++) {
      p.box(0x465a66, 0.003, 0.0007, 0.001, sign * (radius - 0.0035),
        y - 0.004 * (tick + 1), back + 0.0004)
    }
  }
  // Offset data pod with a thin locator light and knurled weather seal.
  if (!small) {
    const x = -radius * 1.04
    p.rod(graphite, 0.0165, 0.016, x, y - 0.004, z + 0.004, 'x', 20)
    p.rod(0x394955, 0.015, 0.009, x - 0.009, y - 0.004, z + 0.004, 'x', 20)
    p.rod(gasket, 0.012, 0.006, x - 0.013, y - 0.004, z + 0.004, 'x', 16)
    p.rod(alloy, 0.0095, 0.0045, x - 0.0154, y - 0.004, z + 0.004, 'x', 16)
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9
      p.box(0x7c898d, 0.007, 0.001, 0.0017, x - 0.009, y - 0.004 + Math.cos(a) * 0.015,
        z + 0.004 + Math.sin(a) * 0.015, 0, [a, 0, 0], 'alloy')
    }
    p.box(spec.trim, 0.0007, 0.008, 0.002, x - 0.018, y - 0.001, z + 0.004, 0)
  }
  p.box(alloy, 0.081, 0.022, 0.014, 0, bottom - 0.007, back + 0.011, 0.004, null, 'alloy')
  p.box(gasket, 0.059, 0.014, 0.007, 0, bottom - 0.007, back + 0.016, 0.002)
  p.box(0x263337, 0.051, 0.011, 0.004, 0, bottom - 0.007, back + 0.018, 0.001)
  for (const side of [-1, 1]) {
    p.rod(edge, 0.0033, 0.003, side * 0.034, bottom - 0.007, back + 0.018, 'z', 9)
    p.rod(gasket, 0.0019, 0.0033, side * 0.034, bottom - 0.007, back + 0.0182, 'z', 6)
  }
  return lens(y, back - 0.002, aperture)
}
