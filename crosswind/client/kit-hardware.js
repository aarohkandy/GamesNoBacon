import * as THREE from 'three'

// Small machined parts for the close view, all baked into the existing finishes.
// The black socket sits inside a turned rim, with a dark washer underneath.
const rubber = 0x20252a
const blued = 0x35424b
const raw = 0x94988f
const zinc = 0x656e70

function socket(p, x, y, z, axis, r = 0.005) {
  const top = axis === 'y'
  for (const [offset, color, size, sides] of [[0, rubber, 1.3, 12], [0.0006, raw, 1, 12], [0.001, rubber, 0.53, 6]]) {
    p.rod(color, r * size, 0.002, top ? x : x - offset, top ? y + offset : y, z, axis, sides)
  }
}

export function pulseHardware(p, s) {
  // Captive slide with a stepped opening, worn steel lip and a bronze stop.
  p.box(rubber, 0.005, 0.028, 0.109, -0.056, 0.016, 0.011, 0.002)
  p.box(blued, 0.003, 0.023, 0.072, -0.058, 0.016, 0.027, 0.001)
  p.box(zinc, 0.001, 0.002, 0.071, -0.0595, 0.026, 0.027, 0, null, 'alloy')
  p.box(s.trim, 0.003, 0.016, 0.023, -0.058, 0.016, -0.026, 0.001, null, 'alloy')
  for (let i = 0; i < 4; i++) {
    p.box(0x4b4438, 0.001, 0.013, 0.0024, -0.0595, 0.016, -0.033 + 0.0046 * i, 0, [-0.22, 0, 0])
  }
  // A ribbed lock under the sight and a tapered pair of shoulders at the nose.
  p.fairing(s.dark, [
    [-0.123, 0.081, 0.019, 0.053, 0.004], [-0.102, 0.098, 0.026, 0.058, 0.006],
    [-0.084, 0.098, 0.026, 0.058, 0.006],
  ], 'alloy')
  for (const side of [-1, 1]) {
    p.box(zinc, 0.008, 0.008, 0.018, side * 0.035, 0.072, -0.093, 0.002, [0, 0, -side * 0.27], 'alloy')
    p.box(0x313c43, 0.007, 0.043, 0.032, side * 0.055, 0.014, 0.109, 0.003, [-0.19, 0, 0])
    for (let i = 0; i < 4; i++) {
      p.box(zinc, 0.005, 0.037, 0.003, side * 0.058, 0.014, 0.1 + 0.0064 * i, 0, [-0.19, 0, 0], 'alloy')
    }
  }
  socket(p, -0.056, -0.005, 0.144, 'x', 0.0043)
  p.box(zinc, 0.032, 0.007, 0.019, 0, 0.049, 0.163, 0.002, [0.34, 0, 0], 'alloy')
  for (let i = 0; i < 3; i++) {
    p.box(rubber, 0.022, 0.002, 0.002, 0, 0.054 - 0.0016 * i, 0.158 + i * 0.0045)
  }
}

export function vectorHardware(p, s) {
  // The hand guard is cut back behind a separate clamp at the front.
  p.fairing(blued, [
    [-0.401, 0.114, 0.097, 0.001, 0.015], [-0.387, 0.127, 0.109, 0.001, 0.02],
    [-0.37, 0.127, 0.109, 0.001, 0.02],
  ], 'alloy')
  socket(p, -0.063, 0.013, -0.38, 'x')
  for (const side of [-1, 1]) {
    p.box(rubber, 0.008, 0.022, 0.185, side * 0.059, 0.016, -0.266, 0.003)
    p.box(zinc, 0.004, 0.002, 0.179, side * 0.062, 0.006, -0.266, 0, null, 'alloy')
    for (let i = 0; i < 6; i++) {
      p.box(s.dark, 0.006, 0.024, 0.012, side * 0.061, 0.016, -0.339 + i * 0.029, 0, [-0.4, 0, 0])
    }
  }
  // A folding side catch, with the polished edge facing the support thumb.
  p.rod(rubber, 0.014, 0.007, -0.069, 0.02, -0.036, 'x', 14)
  p.box(blued, 0.009, 0.018, 0.045, -0.074, 0.016, -0.024, 0.003, [0.26, 0, 0], 'alloy')
  p.box(raw, 0.002, 0.002, 0.021, -0.078, 0.02, -0.014, 0, [0.26, 0, 0], 'alloy')
  socket(p, -0.078, 0.019, -0.036, 'x')
  p.box(0xc0aa77, 0.002, 0.005, 0.003, -0.069, 0.022, 0.004)
  // Two-piece cheek rest. A slanted collar traps a soft, ribbed insert.
  p.fairing(rubber, [
    [0.148, 0.098, 0.02, 0.059, 0.006], [0.166, 0.11, 0.033, 0.057, 0.009],
    [0.277, 0.098, 0.031, 0.036, 0.009], [0.296, 0.088, 0.022, 0.03, 0.008],
  ], 'soft')
  p.fairing(s.trim, [
    [0.15, 0.101, 0.025, 0.057, 0.008], [0.165, 0.114, 0.039, 0.056, 0.011],
    [0.181, 0.114, 0.037, 0.054, 0.01],
  ], 'alloy')
  for (const side of [-1, 1]) {
    socket(p, side * 0.034, 0.0745, 0.173, 'y')
    p.box(zinc, 0.003, 0.003, 0.082, side * 0.038, 0.062, 0.223, 0, [0.192, -side * 0.041, 0], 'alloy')
    for (let i = 0; i < 9; i++) {
      p.box(0x384044, 0.033, 0.004, 0.0057, side * 0.017, 0.07 - i * 0.00194,
        0.19 + i * 0.01, 0, [0.19, -side * 0.23, 0], 'soft')
    }
  }
  p.box(0x9a916e, 0.016, 0.002, 0.004, 0, 0.0758, 0.173, 0, [0.15, 0, 0])
  p.box(blued, 0.01, 0.027, 0.068, -0.057, 0.013, 0.229, 0.004, [0.11, 0, 0])
  p.box(rubber, 0.004, 0.013, 0.054, -0.061, 0.013, 0.229, 0.002, [0.11, 0, 0])
  socket(p, -0.063, 0.015, 0.214, 'x')
}

// The same turned opening at both distances. The inner wall goes back into
// the housing so a side view naturally obscures the pin light.
function turned(p, color, y, z, section) {
  const profile = section.map(([radius, depth]) => new THREE.Vector2(radius, -depth))
  const ring = new THREE.LatheGeometry(profile, p.simple ? 8 : 20)
  p.add(ring, color, 0, y, z, [-Math.PI / 2, 0, 0], 'alloy')
}

export function emitterSocket(p, s) {
  const z = s.nose
  turned(p, blued, 0, z, [[0.035, 0.014], [0.035, 0.003], [0.032, -0.001]])
  turned(p, zinc, 0, z, [[0.032, -0.001], [0.025, -0.001]])
  turned(p, rubber, 0, z, [[0.025, -0.001], [0.02, 0.009]])
  p.box(0x0c1115, 0.043, 0.043, 0.001, 0, 0, z + 0.0095)
  p.rod(new THREE.Color(s.light).multiplyScalar(0.22), 0.006, 0.002, 0, 0, z + 0.008, 'z', 12, 'light')
}

// Remote kit shares one rigid batch. Keep the front edge of the optic
// and the prominent cutouts that read from across a room.
export function fieldHardware(p, gun, hood) {
  const { radius, y, z, depth } = hood
  turned(p, zinc, y, z - depth * 0.5, [
    [radius + 0.004, 0.003], [radius, -0.006], [radius - 0.007, -0.006], [radius - 0.007, 0.002],
  ])
  p.rod(blued, 0.016, 0.023, -radius - 0.006, y, z, 'x')
  const [width, start, step, slant] = {
    pulse: [0.115, -0.1, 0.014, 0.38],
    gust: [0.146, -0.17, 0.021, -0.42],
    vector: [0.123, -0.343, 0.034, -0.4],
    prism: [0.151, -0.147, 0.021, -0.45],
  }[gun]
  for (let i = 0; i < 4; i++) {
    p.box(0x13191d, width, 0.031, step * 0.58, 0, 0.014, start + i * step, 0, [slant, 0, 0])
  }
  if (gun === 'vector') {
    p.box(blued, 0.066, 0.017, 0.234, 0, 0.057, -0.25)
    p.box(rubber, 0.142, 0.026, 0.082, 0, 0.02, 0.054)
    p.box(zinc, 0.126, 0.015, 0.158, 0, 0.031, -0.286)
  } else if (gun === 'pulse') {
    p.box(rubber, 0.117, 0.028, 0.108, 0, 0.016, 0.011)
    p.box(zinc, 0.088, 0.009, 0.024, 0, 0.07, -0.093)
  }
}

// A strip follows the real bevel or cylindrical lip. Vary both margins of
// the worn edge to leave short, uneven breaks in the coating at contact points.
function rub(p, color, width, point, finish = 'alloy') {
  const positions = [], indices = []
  const steps = 15
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const widthAt = width * (0.08 + 0.92 * Math.sin(Math.PI * t) ** 0.54)
    for (const side of [-1, 1]) {
      const d = widthAt * side * (0.72 + 0.27 * Math.sin(18.71 + i * 8.41 + side))
      positions.push(...point(t, d))
    }
    if (i === steps) continue
    const j = i * 2
    indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3)
  }
  const strip = new THREE.BufferGeometry()
  strip.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  strip.setIndex(indices)
  strip.computeVertexNormals()
  p.add(strip, color, 0, 0, 0, null, finish)
}

export function contactWear(p, gun, hood, x, start, stop) {
  // The support thumb and the heel of the hand polish different stretches
  // of the long upper edge. Dark primer remains around the bare metal.
  const flat = { pulse: 0.0435, vector: 0.049, gust: 0.051, prism: 0.0508 }[gun]
  for (const [at, span] of [[0.01, 0.16], [0.2, 0.035], [0.74, 0.085], [0.86, 0.11]]) {
    const bevel = lift => (t, d) => {
      const offset = 0.004 + d
      const z = start + (stop - start) * (at + t * span)
      return [x + offset - lift, flat + offset + lift, z]
    }
    rub(p, 0x535856, 0.0023, bevel(0.00022))
    rub(p, 0xb4b4a9, 0.0013, bevel(0.00039))
  }
  // The raised front guard and the rear seal are turned about the same
  // optical axis. Only their exposed shoulders have rubbed through.
  const { radius, y, z, depth, back } = hood
  function arc(r, along, a, b) {
    rub(p, raw, 0.00185, (t, d) => {
      const angle = a + (b - a) * t
      return [Math.cos(angle) * 1.065 * r, y + Math.sin(angle) * r, along + d]
    })
  }
  const lip = z - depth * 0.5 + 0.009
  arc(radius + 0.00422, lip, 1.7, 1.89)
  arc(radius + 0.00422, lip, 1.96, 2.33)
  arc(radius + 0.00422, lip, 2.67, 2.79)
  arc(radius + 0.00222, back - 0.004, 2.11, 2.5)
  if (gun !== 'vector') return
  rub(p, 0x7e8581, 0.0014, (t, d) => {
    const at = 0.24 + 0.29 * t
    return [-0.0542 - 0.0025 * at + d, 0.0382 + 0.011 * at + d, -0.348 + 0.192 * at]
  })
  rub(p, 0x4e5251, 0.0021, (t, d) => {
    const at = 0.15 + 0.61 * t
    return [-0.0507 + 0.006 * at + d, 0.0692 - 0.022 * at + d, 0.166 + 0.111 * at]
  }, 'soft')
}
