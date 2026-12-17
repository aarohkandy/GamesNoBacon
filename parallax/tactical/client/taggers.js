import * as THREE from 'three'
import { loft, Parts } from './model-parts.js'

export const equipment = {
  pulse: {
    name: 'P-04', nose: -0.163, tail: 0.183, lens: 0.109, leading: 0xff6848,
    shell: 0xdce3dd, dark: 0x344356, trim: 0xee6044, light: 0xffb978,
  },
  gust: {
    name: 'G-16', nose: -0.318, tail: 0.279, lens: 0.135, leading: 0xefa739,
    shell: 0xee8a30, dark: 0x29363c, trim: 0xffd086, light: 0xc1ff7d,
  },
  vector: {
    name: 'VX-7', nose: -0.478, tail: 0.326, lens: 0.14, leading: 0x23968e,
    shell: 0xd3dbd5, dark: 0x256365, trim: 0xff6c32, light: 0x78fff1,
  },
  prism: {
    name: 'PR-8', nose: -0.596, tail: 0.335, lens: 0.158, leading: 0xaa9be4,
    shell: 0x656479, dark: 0x303044, trim: 0xbda7ee, light: 0xf1baff,
  },
}

const carbon = 0x19232d
const rubber = 0x10181f
const metal = 0x52606a
const inset = 0x26333c
const cache = new Map()

// Field receivers use independent finishes from the wrist instruments.
const fieldFinish = {
  pulse:  { shell: 0x515458, dark: 0x282b2c, trim: 0x353638, leading: 0x434445 },
  gust:   { shell: 0x605b4d, dark: 0x302f2a, trim: 0x3b3b35, leading: 0x544e41 },
  vector: { shell: 0x454b48, dark: 0x292d2c, trim: 0x656253, leading: 0x494b42 },
  prism:  { shell: 0x4a4d51, dark: 0x25272a, trim: 0x37383b, leading: 0x454545 },
}

// Each pair is an XY point in the single-stroke engraving alphabet.
const alphabet = {
  P: ['040020312202'], G: ['301001031424333222'], V: ['001430'], X: ['0034','3004'],
  R: ['040020312202','1234'], '-': ['0222'],
  0: ['100103142433312010'], 1: ['011014'], 4: ['24200333'],
  6: ['30100103142433221202'], 7: ['003014'], 8: ['10203122120110','120314243322'],
}

function serial(parts, text, x, y, z, size) {
  const step = size * .15
  const width = step * (text.length * 5 + 6)
  parts.box(0x24282a, .0018, size, width, x, y, z, .0008, null, 'alloy')
  // A V-section reflects along just one wall as the receiver turns.
  const cut = new THREE.BufferGeometry()
  const w = .26 * step
  cut.setAttribute('position', new THREE.Float32BufferAttribute([
    -.00034,-w,-.5, -.00034,-w,.5, 0,0,-.5, 0,0,.5,
    0,0,-.5, 0,0,.5, -.00034,w,-.5, -.00034,w,.5,
  ], 3))
  cut.setIndex([0,1,2, 2,1,3, 4,5,6, 6,5,7])
  cut.computeVertexNormals()
  for (let i = 0; i < text.length; i++) {
    for (const line of alphabet[text[i]]) for (let j = 2; j < line.length; j += 2) {
      const u = +line[j - 2], v = +line[j - 1]
      const du = line[j] - u, dv = line[j + 1] - v
      const a = Math.atan2(dv, du)
      const length = step * (Math.hypot(du, dv) + .15)
      const h = y + step * (2 - v - dv / 2)
      const d = z + step * (i * 5 + u + du / 2 - text.length * 2.5 + 1)
      parts.add(cut.clone().scale(1, 1, length), 0xa6a59a, x - .00093, h, d, [a, 0, 0], 'alloy')
    }
  }
  cut.dispose()
}

function rearGrip(p, spec) {
  p.box(carbon, 0.067, 0.16, 0.084, 0, -0.111, 0.119, 0.019, [-0.205, 0, 0], 'soft')
  p.box(spec.dark, 0.076, 0.03, 0.091, 0, -0.19, 0.137, 0.009, [-0.1, 0, 0])
  p.box(inset, 0.08, 0.054, 0.10, 0, -0.058, 0.105, 0.016)
  if (p.simple) return
  for (let i = 0; i < 6; i++) {
    p.box(rubber, 0.069, 0.008, 0.085, 0, -0.085 - i * 0.015, 0.113 + i * 0.003, 0.003, [-0.2, 0, 0], 'soft')
  }
  p.box(spec.trim, 0.02, 0.046, 0.024, 0, -0.071, 0.061, 0.005, [0.18, 0, 0])
}

// The lip of the slide wears through in strips. Give the irregular exposed
// edge a shallow slope so it catches a passing light independently of the flat.
function rub(p, x, y, z, length, width) {
  const points = [], faces = []
  const sections = [[0,.05],[.13,.66],[.18,.43],[.3,1],[.51,.72],[.76,.23],[.82,.48],[1,.04]]
  for (const [t, amount] of sections) {
    const k = points.length / 3, d = z + length * t
    points.push(x - .00046, y - width * amount, d, x - .00018, y, d)
    if (k) faces.push(k-2, k, k-1, k, k+1, k-1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  p.add(g, 0xaaa69c, 0, 0, 0, null, 'alloy')
}

function insetPin(p, x, y, z, radius) {
  p.rod(0x131616, radius, .003, x, y, z, 'x', 12)
  p.rod(0x797c78, radius * .71, .0016, x - .001, y, z, 'x', 12)
  p.rod(0x1d1d1d, radius * .41, .0015, x - .0014, y, z, 'x', 6)
}

function pulseBody(p, s) {
  p.fairing(carbon, [
    [-0.151, 0.077, 0.07], [-0.132, 0.099, 0.101],
    [0.156, 0.099, 0.103], [0.183, 0.083, 0.08, 0.003],
  ])
  p.fairing(s.shell, [
    [-0.132, 0.098, 0.069, 0.015], [-0.107, 0.111, 0.085, 0.017, 0.016],
    [0.089, 0.111, 0.085, 0.017, 0.016], [0.133, 0.102, 0.059, 0.028, 0.012],
  ], 'alloy')
  p.fairing(s.trim, [
    [0.093, 0.115, 0.075, 0.016], [0.109, 0.115, 0.075, 0.016],
    [0.126, 0.112, 0.061, 0.022],
  ])
  p.fairing(s.dark, [
    [0.126, 0.113, 0.087, 0.009], [0.155, 0.111, 0.087, 0.009],
    [0.18, 0.092, 0.07, 0.008],
  ])
  // A stepped opening reveals the ground surface of the breech block.
  p.box(s.dark, .081, .018, .112, 0, .058, -.054, .004, null, 'alloy')
  p.box(0x141617, .08, .006, .086, 0, .06, .041, .001)
  p.box(0x797974, .064, .009, .067, -.002, .06, .042, .002, null, 'alloy')
  p.box(s.dark, .075, .019, .072, 0, .058, .114, .003, null, 'alloy')
  for (const side of [-1, 1]) p.box(s.dark, .008, .015, .081, side * .036, .058, .041, .0015)
  if (!p.simple) {
    for (let i = 0; i < 4; i++) {
      p.box(carbon, 0.115, 0.028, 0.007, 0, 0.014, -0.061 - i * 0.013, 0.002, [0.4, 0, 0])
    }
    p.box(s.dark, .033, .008, .026, 0, .067, -.096, .002)
    p.box(0x171919, .003, .006, .179, -.055, -.006, -.001, .001, null, 'soft')
    p.box(0x222523, .009, .014, .054, -.055, -.019, .055, .002, null, 'alloy')
    insetPin(p, -.056, .018, -.024, .0075)
    insetPin(p, -.060, -.019, .037, .005)
    rub(p, -.0555, .043, -.097, .042, .0021)
    rub(p, -.0555, .043, .015, .067, .0016)
    rub(p, -.0555, .038, .05, .024, .0008)
    rub(p, -.0555, -.002, -.046, .111, .0013)
    for (let i = 0; i < 6; i++) {
      p.box(0x16191a, .114, .038, .0035, 0, .011, .124 + i * .0065, .0009, [.24, 0, 0], 'alloy')
    }
    serial(p, s.name, -.0561, .016, .036, .015)
  }
}

function gustBody(p, s) {
  p.fairing(s.dark, [
    [-0.294, 0.089, 0.09], [-0.27, 0.119, 0.12],
    [0.128, 0.119, 0.12], [0.196, 0.1, 0.089, 0.002],
  ])
  p.fairing(s.shell, [
    [-0.227, 0.124, 0.088, 0.015], [-0.195, 0.138, 0.122, 0.009, 0.019],
    [0.094, 0.138, 0.122, 0.009, 0.019], [0.158, 0.125, 0.092, 0.021, 0.011],
  ], 'alloy')
  p.box(carbon, 0.146, 0.042, 0.248, 0, -0.044, -0.035, 0.01)
  p.box(s.trim, 0.143, 0.018, 0.194, 0, 0.028, -0.018, 0.004)
  p.box(s.dark, 0.145, 0.052, 0.079, 0, 0.008, 0.094, 0.012, [-0.2, 0, 0])
  // A skeletal tail loops back into the lower shell.
  p.bridge(carbon, [0, 0.035, 0.152], [0, 0.025, 0.262], 0.094, 0.035, 0.008)
  p.bridge(carbon, [0, -0.024, 0.156], [0, -0.08, 0.264], 0.083, 0.03, 0.006)
  p.box(s.shell, 0.102, 0.121, 0.026, 0, -0.025, 0.266, 0.01)
  p.box(carbon, 0.086, 0.098, 0.012, 0, -0.025, 0.281, 0.005)
  if (!p.simple) {
    for (let i = 0; i < 3; i++) {
      p.box(carbon, 0.144, 0.065, 0.012, 0, 0.016, -0.165 + i * 0.023, 0.003, [-0.42, 0, 0])
    }
    p.box(0x475660, 0.062, 0.014, 0.109, 0, 0.047, 0.205, 0.004, [0.092, 0, 0])
    for (let i = 0; i < 4; i++) {
      p.box(rubber, 0.043, 0.008, 0.006, 0, 0.056 - i * 0.002, 0.176 + i * 0.021, 0.002, [0.09, -0.16, 0])
    }
    p.box(s.trim, 0.012, 0.01, 0.059, 0, 0.07, 0.13, 0.003, [0.12, 0, 0])
    serial(p, s.name, -0.0732, 0.009, 0.093, .013)
  }
}

function vectorBody(p, s) {
  p.fairing(carbon, [
    [-0.441, 0.083, 0.067], [-0.329, 0.103, 0.098],
    [0.135, 0.116, 0.121], [0.245, 0.087, 0.088, -0.003],
  ])
  p.fairing(s.dark, [
    [-0.403, 0.104, 0.082, -0.002], [-0.348, 0.116, 0.098, 0.002, 0.017],
    [-0.156, 0.121, 0.106, 0.006, 0.014], [-0.105, 0.111, 0.081, 0.01],
  ])
  p.fairing(s.shell, [
    [-0.152, 0.12, 0.091, 0.013], [-0.102, 0.136, 0.12, 0.008, 0.019],
    [0.123, 0.136, 0.12, 0.008, 0.019], [0.204, 0.112, 0.087, 0.011, 0.015],
  ], 'alloy')
  p.fairing(s.dark, [
    [0.144, 0.124, 0.089, 0.011, 0.013], [0.177, 0.123, 0.093, 0.008, 0.013],
    [0.287, 0.112, 0.085, -0.01, 0.014], [0.31, 0.108, 0.106, -0.021, 0.011],
  ])
  p.box(inset, 0.119, 0.125, 0.034, 0, -0.029, 0.311, 0.012, [0.1, 0, 0], 'soft')
  p.box(carbon, .084, .02, .308, 0, .062, -.008, .004)
  for (let i = 0; i < 14; i++) {
    const z = -.146 + i * .021
    if (z > .004 && z < .09) continue
    p.box(0x383a38, .081, .008, .012, 0, .074, z, .001, null, 'alloy')
  }
  p.box(s.dark, 0.142, 0.046, 0.18, 0, -0.028, 0.022, 0.008)
  p.box(s.trim, 0.14, 0.099, 0.024, 0, 0.01, -0.081, 0.006, [-0.33, 0, 0])
  if (p.simple) return
  for (const side of [-1, 1]) {
    p.box(inset, 0.008, 0.017, 0.197, side * 0.059, 0.015, -0.271, 0.003)
    p.box(rubber, 0.004, 0.0045, 0.169, side * 0.064, 0.016, -0.277, 0.001, null, 'soft')
    p.box(s.trim, 0.012, 0.012, 0.036, side * 0.057, 0.015, 0.23, 0.003)
    p.box(inset, 0.006, 0.029, 0.075, side * 0.0675, 0.022, 0.055, 0.004)
    p.box(s.dark, 0.005, 0.008, 0.017, side * 0.069, 0.022, -0.02, 0.001, [0.52, 0, 0])
    p.box(s.dark, 0.005, 0.008, 0.017, side * 0.069, 0.006, -0.03, 0.001, [0.52, 0, 0])
    for (let i = 0; i < 5; i++) {
      p.box(0x242725, 0.009, 0.024, 0.007, side * 0.056, -0.002, 0.187 + i * 0.015, 0.002, [-0.44, 0, 0])
    }
  }
  p.box(carbon, 0.076, 0.017, 0.146, 0, 0.044, 0.228, 0.006, [0.156, 0, 0])
  p.box(0x343732, 0.067, 0.011, 0.137, 0, 0.051, 0.228, 0.004, [0.156, 0, 0])
  for (let i = 0; i < 4; i++) {
    p.box(inset, 0.04, 0.006, 0.009, 0, 0.065 - 0.0033 * i, 0.181 + i * 0.021, 0.002, [0.156, 0, 0])
  }
  p.box(s.trim, 0.023, 0.006, 0.012, 0, 0.05, 0.273, 0.002, [0.156, 0, 0])
  insetPin(p, -.069, .024, -.045, .009)
  insetPin(p, -.069, .026, .107, .006)
  p.box(0x191b1a, .003, .008, .099, -.068, .04, .021, .001, null, 'soft')
  p.box(0x555652, .005, .003, .046, -.069, .041, .039, .0008, null, 'alloy')
  rub(p, -.068, .049, -.055, .079, .0021)
  rub(p, -.068, .048, .041, .062, .0015)
  rub(p, -.071, -.014, -.043, .05, .0024)
  serial(p, s.name, -.0712, .022, .055, .016)
  for (let i = 0; i < 5; i++) {
    p.box(metal, 0.081, 0.011, 0.012, 0, 0.05, -0.351 + i * 0.025, 0.003)
  }
}

function prismBody(p, s) {
  p.fairing(s.dark, [
    [-0.55, 0.092, 0.068], [-0.394, 0.111, 0.089],
    [0.162, 0.132, 0.137, 0.002, 0.019], [0.307, 0.089, 0.091, -0.011],
  ])
  p.fairing(s.shell, [
    [-0.285, 0.13, 0.101, 0.005], [-0.209, 0.146, 0.117, 0.009, 0.017],
    [0.116, 0.146, 0.132, 0.002, 0.017], [0.185, 0.138, 0.12, 0.002],
  ], 'alloy')
  p.fairing(carbon, [
    [0.139, 0.149, 0.121, 0.002, 0.021], [0.206, 0.12, 0.112, 0.003, 0.015],
    [0.313, 0.127, 0.138, -0.014, 0.017], [0.335, 0.119, 0.128, -0.016, 0.014],
  ], 'soft')
  p.box(s.trim, 0.148, 0.013, 0.324, 0, -0.026, -0.029, 0.004)
  p.box(s.dark, 0.153, 0.058, 0.123, 0, 0.011, 0.057, 0.009)
  for (const sign of [-1, 1]) {
    p.box(s.shell, 0.038, 0.079, 0.303, sign * 0.053, 0.005, -0.423, 0.01)
    p.box(rubber, 0.012, 0.007, 0.252, sign * 0.07, 0.012, -0.423, 0.002, null, 'soft')
    if (p.simple) continue
    for (let i = 0; i < 4; i++) {
      p.box(s.dark, 0.012, 0.04, 0.008, sign * 0.073, 0.012, -0.138 + i * 0.021, 0.002, [-0.45, 0, 0])
    }
  }
  p.box(s.trim, 0.155, 0.093, 0.021, 0, 0.005, -0.191, 0.005)
  if (!p.simple) {
    p.box(0x303132, 0.082, 0.015, 0.101, 0, 0.058, 0.243, 0.005, [0.065, 0, 0])
    for (const sign of [-1, 1]) {
      p.box(s.trim, 0.006, 0.006, 0.07, 0.028 * sign, 0.066, 0.242, 0.002, [0.065, 0, 0])
      p.box(inset, 0.021, 0.05, 0.098, 0.058 * sign, -0.004, 0.254, 0.006)
    }
    p.box(carbon, 0.025, 0.01, 0.069, 0, 0.065, 0.24, 0.004, [0.065, 0, 0])
    serial(p, s.name, -0.077, 0.013, 0.057, .013)
  }
}

function emitters(p, s, small) {
  const z = s.nose
  p.fairing(inset, [
    [z, 0.078, 0.072], [z + 0.01, 0.095, 0.085],
    [z + 0.038, 0.095, 0.085], [z + 0.046, 0.082, 0.075],
  ], 'alloy')
  p.box(s.leading, 0.098, 0.084, 0.011, 0, 0, z + 0.032, 0.005)
  p.rod(0x353739, .029, .028, 0, 0, z - .008, 'z', 16)
  p.rod(0x0c0d0d, .020, .002, 0, 0, z - .022, 'z', 16)
  if (small) return
  p.box(rubber, 0.104, 0.048, 0.156, 0, -0.053, -0.208, 0.014, null, 'soft')
  if (!p.simple) for (let i = 0; i < 7; i++) {
    p.box(inset, 0.108, 0.036, 0.012, 0, -0.065, -0.143 - i * 0.02, 0.004, null, 'soft')
  }
}

function targetingFrame(p, s, gun) {
  const high = gun === 'prism'
  const small = gun === 'pulse'
  const y = s.lens
  const z = high ? 0.074 : small ? 0.115 : 0.049
  if (small || gun === 'gust') {
    // Open rear notch, protected post and dull ivory sight inserts.
    p.box(0x343636, .068, y - .086, .038, 0, (y + .04) / 2, z, .002, null, 'alloy')
    for (const side of [-1, 1]) {
      const guard = [[.009,-.026],[.034,-.026],[.034,-.017],[.024,-.006],[.012,-.006]]
      if (side < 0) guard.reverse()
      const rings = [-.018,.009,.014].map(d => guard.map(([x, h]) => [
        x * side, y + h - (d < 0 ? .009 : 0), z + d,
      ]))
      p.add(loft(rings, false, true), s.dark, 0, 0, 0, null, 'alloy')
      p.rod(0xe3dcc2, .0031, .001, side * .018, y - .012, z + .014, 'z', 10)
    }
    const post = small ? -.099 : -.202
    p.box(s.dark, .011, y - .071, .014, 0, (y + .055) / 2, post, .0015, null, 'alloy')
    p.box(0xe4dbc0, .005, .007, .001, 0, y - .014, post + .0073)
    return
  }
  const r = high ? .054 : .042
  const depth = high ? .174 : .057
  p.box(0x292c2c, .079, .026, depth + .026, 0, y - r - .009, z, .003)
  if (!high) p.box(carbon, .074, .014, .078, 0, .074, z, .002)
  for (const sign of [-1, 1]) {
    const offset = z + sign * depth * .37
    p.box(0x3d4140, .09, .022, .017, 0, y - r - .013, offset, .002, null, 'alloy')
    insetPin(p, -.045, y - r - .013, offset, .0064)
  }
  if (high) p.box(s.dark, 0.108, 0.038, 0.242, 0, 0.078, 0.016, 0.009)
  // Revolve each hollow housing as a continuous turned part. The two
  // internal shoulders keep the aperture clear through the full travel.
  function collar(radius, length, position, color, thickness, finish = 'alloy') {
    const outside = radius + thickness / 2, inside = radius - thickness / 2
    const lip = Math.min(.0013, length * .24, thickness * .28)
    const end = length / 2
    const section = [
      [outside, -end + lip], [outside, end - lip], [outside - lip, end],
      [inside + lip, end], [inside, end - lip], [inside, -end + lip],
      [inside + lip, -end], [outside - lip, -end], [outside, -end + lip],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const ring = new THREE.LatheGeometry(section, 32)
    p.add(ring, color, 0, y, position, [Math.PI / 2, 0, 0], finish)
  }
  const back = z + depth / 2
  collar(r, depth, z, 0x272a2a, high ? .012 : .009)
  collar(r + .004, .016, back - .011, s.dark, .011, 'soft')
  collar(r - .0035, .003, back + .0008, 0x70716b, .0025)
  collar(r - .005, .004, back - .006, rubber, .003)
  if (high) {
    collar(r + .004, .021, z - depth * .42, s.trim, .014)
    p.rod(inset, .021, .029, -.062, y, z, 'x', 16)
    p.rod(s.trim, .017, .005, -.078, y, z, 'x', 16)
    p.rod(carbon, .012, .007, -.08, y, z, 'x', 16)
  }
  // Moulded thumb ridges on the eyepiece and a single stamped zero line.
  for (let i = 0; i < 28; i++) {
    const a = 2 * Math.PI * i / 28
    p.box(i ? rubber : 0xaaa38d, .004, .002, .012, -(r + .0097) * Math.sin(a),
      y + (r + .0097) * Math.cos(a), back - .011, 0, [0, 0, a], i ? 'soft' : 'alloy')
  }
}

// Recessed witness slots read by reflected light. Keep the five original draw ranges.
function telemetry(p, s, gun) {
  const y = gun === 'gust' ? 0 : gun === 'prism' ? 0.014 : 0.009
  const z = s.tail + (gun === 'gust' ? 0.01 : 0.004)
  p.box(0x262928, .076, .04, .015, 0, y, z, .005, null, 'soft')
  p.box(0x535650, .065, .027, .005, 0, y, z + .008, .002, null, 'alloy')
  const bars = new Parts()
  for (let i = 0; i < 5; i++) {
    const x = -.018 + i * .009
    p.box(0x101110, .006, .014, .001, x, y, z + .0107, .0004, null, 'alloy')
    bars.box(i ? 0xa6a395 : 0x965f41, .003, .009, .0007, x, y + .001, z + .0112, 0, null, 'alloy')
  }
  for (const side of [-1, 1]) {
    for (const [x, height, extent] of [[0.031, y - 0.024, z - 0.004], [0.031, y + 0.024, z - 0.004]]) {
      p.rod(metal, 0.0041, 0.0042, x * side, height, extent, 'z', 8)
      p.rod(rubber, 0.0022, 0.0045, x * side, height, extent + 0.0003, 'z', 6)
    }
  }
  const gauge = bars.build('chargeMeter')
  gauge.children[0].name = 'chargeMeter/light'
  return gauge
}

function powerCell(body, s, small) {
  // At arena distance the whole cell can share the athlete's rigid shell.
  const p = body.simple ? body : new Parts()
  const h = small ? 0.039 : 0.079
  const dockY = small ? -0.052 : -0.073, dockZ = small ? -0.039 : -0.044
  const y = body.simple ? dockY : 0, z = body.simple ? dockZ : 0
  p.box(inset, 0.074, h, 0.104, 0, y, z, 0.011)
  p.box(s.leading, 0.078, 0.016, 0.107, 0, y - h / 2 + 0.01, z, 0.005)
  p.box(carbon, 0.081, 0.014, 0.11, 0, y - h / 2 - 0.003, z, 0.005)
  if (body.simple) return null
  for (const side of [-1, 1]) {
    p.box(0x373936, .003, .009, .046, side * .038, h / 2 - .015, -.01, .001)
  }
  const group = p.build('powerCell')
  group.position.set(0, dockY, dockZ)
  return group
}

const bodies = { pulse: pulseBody, gust: gustBody, vector: vectorBody, prism: prismBody }

function build(gun, simple) {
  if (!Object.hasOwn(equipment, gun)) throw new RangeError('Unknown tagger ' + gun)
  const s = { ...equipment[gun], ...fieldFinish[gun] }
  const p = new Parts(simple)
  rearGrip(p, s)
  bodies[gun](p, s)
  emitters(p, s, gun === 'pulse')
  targetingFrame(p, s, gun)
  const meter = !simple && telemetry(p, s, gun)
  const cell = powerCell(p, s, gun === 'pulse')
  const model = p.build('tagger/' + gun)
  if (meter) model.add(meter)
  if (cell) model.add(cell)
  return model
}

// At match distance a metre of equipment can occupy fewer than 100 pixels.
// Gang the side inlays into the same two indexed batches as the shell. Each
// inlay needs just two faces, including the slanted machined parting lines.
function inlay(p, color, x, z, y, length, height, rake = 0, lit = false) {
  const a = length / 2, b = height / 2, d = rake / 2
  for (const sign of [-1, 1]) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, -b, -a - d, 0, b, -a + d, 0, b, a + d, 0, -b, a - d,
    ], 3))
    g.setIndex(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
    g.computeVertexNormals()
    p.add(g, color, sign * x, y, z, null, lit ? 'light' : 'shell')
  }
}

function athleteTagger(gun) {
  if (!Object.hasOwn(equipment, gun)) throw new RangeError('Unknown tagger ' + gun)
  const { nose, tail } = equipment[gun]
  const small = gun === 'pulse', heavy = gun === 'prism', short = gun === 'gust'
  const power = small || short ? 0xffb260 : 0x5cdeed
  const slate = heavy ? 0x435065 : short ? 0x434748 : 0x3b4b57
  const steel = 0x738390, edge = 0x526571
  const p = new Parts(true)
  const width = small ? .094 : heavy ? .12 : .108
  const x = width / 2, head = small ? nose + .061 : -.117
  const back = small ? tail : .173

  // Graphite chassis, sloping rear cover and a separate lower grip cradle.
  p.fairing(carbon, [
    [head - .014, width * .74, .064], [head + .012, width, .093],
    [.101, width, .103, -.004], [back - .015, width * .8, .075, .004],
    [back, width * .64, .054, .004],
  ])
  p.fairing(slate, [
    [head, width * .91, .053, .018], [head + .025, width + .009, .078, .021, .013],
    [.095, width + .009, .078, .021, .013], [.126, width, .056, .022],
  ])
  const face = x + .005
  inlay(p, rubber, face, .019, .013, .132, .037, .012)
  inlay(p, edge, face + .0007, .021, .013, .12, .026, .007)
  inlay(p, rubber, face + .0014, .019, .013, .111, .017, .004)
  inlay(p, power, face + .002, .012, .013, .078, .0075, .003, true)
  inlay(p, steel, face + .002, .063, .013, .009, .009, .003)
  for (let i = 0; i < 3; i++) {
    inlay(p, rubber, face, head + .035 + i * .012, .019, .006, .035, -.011)
  }
  inlay(p, rubber, face + .0003, .087, .021, .0045, .049, .011)
  p.box(rubber, width * .66, .015, .16, 0, .064, .009)
  p.box(edge, width * .77, .008, .075, 0, .071, -.026)
  p.bridge(rubber, [0, -.028, .102], [0, -.184, .138], .055, .068)
  p.bridge(slate, [0, -.062, .113], [0, -.164, .137], .059, .055)
  p.box(carbon, .066, .022, .081, 0, -.184, .137, 0, [-.15, 0, 0])
  p.box(edge, .067, .005, .071, 0, -.176, .133, 0, [-.15, 0, 0])
  p.bridge(inset, [0, -.041, -.013], [0, -.093, .016], .038, .021)
  p.bridge(inset, [0, -.09, .009], [0, -.085, .095], .038, .016)

  if (small) {
    p.box(inset, .052, .042, .055, 0, .075, .084, 0, [.24, 0, 0])
    p.box(steel, .056, .012, .049, 0, .096, .087, 0, [.24, 0, 0])
    p.box(power, .03, .007, .007, 0, .079, .114, 0, null, 'light')
  } else {
    // A negative-space shoulder loop and angled lower brace break the long
    // silhouette up. The forward sleeve meets the support hand on the rig.
    p.bridge(slate, [0, .026, .131], [0, .016, tail - .012], .071, .038)
    p.bridge(carbon, [0, -.028, .125], [0, -.074, tail - .011], .053, .023)
    p.box(rubber, .083, .135, .029, 0, -.022, tail - .012, 0, [.093, 0, 0])
    p.box(edge, .085, .025, .03, 0, .024, tail - .018, 0, [.093, 0, 0])
    p.box(slate, .071, .061, .087, 0, -.068, -.039, 0, [.22, 0, 0])
    p.box(rubber, .078, .035, .09, 0, -.105, -.051, 0, [.22, 0, 0])
    inlay(p, edge, .0396, -.049, -.106, .067, .008, .002)
    p.box(rubber, .081, .043, .134, 0, -.053, -.197)
    p.bridge(inset, [0, -.064, -.238], [0, -.098, -.166], .072, .028)
    const start = nose + .054, end = head + .014
    const length = end - start, center = (start + end) / 2
    p.fairing(inset, [
      [start - .014, .064, .054], [start + .02, .09, .082],
      [end - .022, width * .94, .095], [end, width * .72, .073],
    ])
    const flank = heavy ? .061 : .051
    p.box(slate, flank * 2, .054, length * .79, 0, .011, center)
    inlay(p, rubber, flank + .0005, center, .019, length * .68, .018, -.009)
    inlay(p, power, flank + .0012, center, .019, length * .57, .007, -.004, true)
    const cuts = short ? 3 : heavy ? 7 : 5
    for (let i = 0; i < cuts; i++) {
      inlay(p, rubber, flank + .0005, center + length * .6 * (i / (cuts - 1) - .5), -.003, .009, .017, .008)
    }
    const sensor = heavy ? .16 : short ? .048 : .073
    p.box(carbon, .059, .031, sensor, 0, .081, .029)
    p.rod(inset, heavy ? .041 : .03, sensor, 0, .112, .029)
    p.rod(edge, heavy ? .044 : .033, .014, 0, .112, .029 - sensor * .46)
    p.rod(power, heavy ? .029 : .019, .003, 0, .112, .029 - sensor * .46 - .008, 'z', 6, 'light')
  }

  // A dark octagonal emitter lip with a luminous recessed aperture. Side
  // windows stay readable when an operator turns perpendicular to the view.
  p.fairing(metal, [
    [nose, .074, .069, 0, .017], [nose + .012, .088, .079, 0, .018],
    [nose + .045, .088, .079, 0, .018], [nose + .056, .071, .064, 0, .014],
  ])
  p.box(rubber, .092, .055, .011, 0, 0, nose + .041)
  p.box(power, .093, .035, .007, 0, 0, nose + .038, 0, null, 'light')
  p.rod(rubber, .033, .004, 0, 0, nose - .001)
  p.add(new THREE.RingGeometry(.016, .027, 10), power, 0, 0, nose - .0035, [0, Math.PI, 0], 'light')
  p.rod(0xb1d9db, .008, .002, 0, 0, nose - .004, 'z', 6, 'light')
  p.rod(rubber, .019, 2 * (face + .003), 0, .006, .104, 'x')
  for (const sign of [-1, 1]) {
    p.add(new THREE.RingGeometry(.008, .013, 8), power, sign * (face + .0036), .006, .104,
      [0, sign * Math.PI / 2, 0], 'light')
  }
  return p.build('tagger/' + gun)
}

export function createTagger(gun, compact = false) {
  const key = gun + (compact ? '/athlete' : '/view')
  if (!cache.has(key)) cache.set(key, compact ? athleteTagger(gun) : build(gun, false))
  return cache.get(key).clone()
}

export function createFlash(gun) {
  const spec = equipment[gun]
  const group = new THREE.Group()
  group.name = 'pulseFlash'
  group.position.z = spec.nose - 0.026
  const mat = new THREE.MeshBasicMaterial({
    color: spec.light, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(.045, .05, 24), mat)
  const rays = new THREE.Mesh(new THREE.OctahedronGeometry(1), mat)
  rays.scale.set(.024, .024, .077)
  rays.position.z = -.05
  group.add(ring, rays)
  group.visible = false
  return group
}

// The close-view field emitter is a knuckle-mounted instrument. Its coil,
// exchangeable cell and charge readout each move independently from the
// fixed shell. All four modules use the same mechanical docking footprint.
const modules = {
  pulse:  { width: .079, length: .085, radius: .023, vents: 3, lobes: 3, rpm: 1.1 },
  gust:   { width: .098, length: .091, radius: .021, vents: 7, lobes: 6, rpm: 3.7 },
  vector: { width: .088, length: .114, radius: .025, vents: 4, lobes: 4, rpm: 1.8 },
  prism:  { width: .104, length: .12, radius: .031, vents: 5, lobes: 3, rpm: -.62 },
}

function powerDeck(p, s, spec, id) {
  const { width: w, length: h, radius: r } = spec
  const color = id === 'pulse' ? 0xa5b5b6 : id === 'gust' ? 0xe6791e : id === 'vector' ? 0x1b797c : 0x575973
  // Chamfered and stepped seats keep the seams legible in oblique poses.
  p.fairing(rubber, [
    [-.013, w * .73, h * .83, 0, .013], [-.004, w, h, 0, .017],
    [.005, w, h, 0, .017], [.008, w * .94, h * .91, 0, .011],
  ])
  p.fairing(color, [
    [.005, w * .97, h * .97, 0, .015], [.009, w, h, 0, .018],
    [.016, w * .87, h * .89, 0, .013], [.017, w * .72, h * .85, 0, .012],
  ])
  p.fairing(carbon, [
    [.015, w * .83, h * .84, .001, .012], [.019, w * .79, h * .8, .001, .013],
    [.02, w * .69, h * .76, .001, .01],
  ], 'alloy')
  for (const sign of [-1, 1]) {
    const x = sign * (w * .5 - .002)
    const overhang = id === 'vector' ? .016 : id === 'prism' ? .009 : 0
    const rail = id === 'gust' ? .017 : .01
    const end = h * .29 + overhang
    p.box(s.dark, rail, h * .65 + overhang, .023, x, .004 + overhang / 2, .005, .004)
    p.box(color, rail + .0015, h * .32, .019, x, end, .007, .003, [0, 0, sign * .09])
    p.box(rubber, rail * .67, h * .52, .004, x, .004, .016, .0015)
    p.box(s.light, .0014, h * .45, .0017, x + sign * .0013, .005, .0181, 0, null, 'light')
    if (p.simple) continue
    for (let i = 0; i < spec.vents; i++) {
      const y = (.18 - i / spec.vents * .42) * h
      p.box(metal, rail * .77, .0028, .0028, x, y, .0186, .0006, [0, 0, sign * .35], 'alloy')
    }
    for (const direction of [-1, 1]) {
      const bx = sign * w * .302, by = direction * h * .342
      p.rod(0x9ba9af, .003, .0035, bx, by, .018, 'z', 10)
      p.rod(rubber, .00145, .0014, bx, by, .01945, 'z', 6)
    }
    if (id === 'vector' || id === 'prism') {
      const tip = h * .47 + overhang
      p.bridge(color, [x, .012, .007], [x * .67, tip, .004], .012, .017, .003)
      p.bridge(s.light, [x * .91, .026, .0171], [x * .70, tip - .003, .012], .0025, .0035, 0, 'light')
    }
  }
  const count = id === 'prism' ? 8 : id === 'gust' ? 12 : 36
  const y = .007
  if (p.simple) {
    p.rod(metal, r + .0042, .006, 0, y, .021)
    p.rod(rubber, r, .007, 0, y, .023)
    p.add(new THREE.RingGeometry(.54 * r, .77 * r, 12), s.light, 0, y, .027, null, 'light')
    p.rod(s.light, .31 * r, .002, 0, y, .0275, 'z', 6, 'light')
    p.box(s.leading, .027, .011, .013, 0, -.46 * h, .01)
    return
  }
  p.rod(metal, r + .0042, .006, 0, y, .021, 'z', count)
  p.rod(rubber, r + .0022, .007, 0, y, .022, 'z', count)
  p.rod(s.dark, r - .0012, .007, 0, y, .023, 'z', count)
  p.rod(0x09202a, r - .0047, .008, 0, y, .023, 'z', count)
  p.add(new THREE.TorusGeometry(r + .0005, .00095, 6, count), titaniumEdge(id), 0, y, .0257, null, 'alloy')
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2
    p.box(i % 3 === 0 ? s.light : metal, .00095, i % 3 ? .0018 : .0033, .001,
      Math.sin(angle) * (r - .0027), y + Math.cos(angle) * (r - .0027), .027,
      0, [0, 0, -angle], i % 3 === 0 ? 'light' : 'alloy')
  }
  p.rod(s.light, r * .39, .002, 0, y, .0276, 'z', count, 'light')
  p.rod(0x162e38, r * .32, .002, 0, y, .028, 'z', count)
  if (id === 'prism') {
    const crystal = new THREE.OctahedronGeometry(r * .33)
    crystal.scale(.73, 1.2, .72)
    p.add(crystal, s.light, 0, y, .03, null, 'light')
  } else {
    p.rod(0xe0fff7, r * .18, .002, 0, y, .029, 'z', 16, 'light')
  }
}

function titaniumEdge(id) {
  return id === 'gust' ? 0xcaa36d : id === 'prism' ? 0xbab7ce : 0x9eacaa
}

function wristModule(id) {
  const spec = modules[id], s = equipment[id]
  if (!Object.hasOwn(modules, id)) throw new RangeError('Unknown emitter ' + id)
  const p = new Parts()
  powerDeck(p, s, spec, id)
  const cy = -.315 * spec.length
  p.box(rubber, .046, .013, .004, 0, cy, .021, .0015)
  p.box(0x0b242c, .041, .009, .0022, 0, cy, .023, .0008)
  const bars = new Parts()
  for (let i = 0; i < 5; i++) {
    bars.box(i ? s.light : s.trim, .0052, .0057, .0007, -.0153 + .0076 * i,
      cy, .0244, 0, [0, 0, -.29], 'light')
  }
  const cell = new Parts()
  cell.box(carbon, .038, .013, .017, 0, 0, 0, .0028)
  cell.box(s.leading, .023, .010, .011, 0, -.0025, .004, .0023)
  cell.box(s.light, .018, .0022, .0016, 0, -.0025, .0099, 0, null, 'light')
  const cartridge = cell.build('powerCell')
  cartridge.position.set(0, -.46 * spec.length, .008)
  const rotor = new Parts()
  for (let i = 0; i < spec.lobes; i++) {
    const a = 2 * Math.PI * i / spec.lobes
    const angle = 2 * Math.PI / spec.lobes
    const ring = new THREE.RingGeometry(spec.radius * .487, spec.radius * .727, 16, 1, a, angle * .69)
    rotor.add(ring, i === 0 ? 0xf1ffff : s.light, 0, 0, 0, null, 'light')
    rotor.add(new THREE.RingGeometry(spec.radius * .76, spec.radius * .8, 8, 1, a, angle * .37),
      s.light, 0, 0, 0, null, 'light')
  }
  const dial = rotor.build('inductionRotor')
  dial.position.set(0, .007, .0276)
  const model = p.build('tagger/' + id)
  model.userData.rpm = spec.rpm
  model.add(cartridge, dial, bars.build('chargeMeter'))
  return model
}

export function createWristModule(id) {
  const key = id + '/wrist'
  if (!cache.has(key)) cache.set(key, wristModule(id))
  return cache.get(key).clone()
}

// Remote players wear the same instrument as the first-person hand. Keep the
// two existing world material batches, with no per-peer dial or lens passes.
export function peerWrist(id) {
  const key = id + '/peer'
  if (!cache.has(key)) {
    const p = new Parts(true)
    powerDeck(p, equipment[id], modules[id], id)
    const deck = p.build('Peer coil')
    deck.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'ZXY')
    deck.position.set(.052, 0, -.002)
    const frame = new THREE.Group()
    frame.name = 'Wrist / ' + id
    frame.add(deck)
    cache.set(key, frame)
  }
  return cache.get(key).clone()
}

// These rings expand above the coil, separately from the charge rotor. They
// share a transient additive material and cast no shadows on the landscape.
export function createWristFlash(id) {
  const s = equipment[id], radius = modules[id].radius
  const group = new THREE.Group()
  group.name = 'pulseFlash'
  group.position.set(0, .007, .031)
  const mat = new THREE.MeshBasicMaterial({
    color: s.light, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  })
  for (let i = 0; i < 2; i++) {
    const radiusScale = i ? 1.19 : .89
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * radiusScale, radius * (radiusScale + .085), 36), mat)
    ring.position.z = .006 * i
    group.add(ring)
  }
  group.visible = false
  return group
}

let glowMask

// Local optical scatter costs one tiny transparent quad. Keep the brightest
// pixel under the lens and let the surrounding paint retain its texture.
export function createCoilGlow(id) {
  if (!glowMask) {
    const side = 64, bytes = new Uint8Array(side * side * 4)
    for (let i = 0; i < side * side; i++) {
      const d = Math.hypot((i % side + .5) / side - .5, (Math.floor(i / side) + .5) / side - .5)
      const falloff = Math.max(0, 1 - 2 * d)
      bytes.set([255, 255, 255, Math.round(255 * falloff ** 2.2)], i * 4)
    }
    glowMask = new THREE.DataTexture(bytes, side, side)
    glowMask.magFilter = THREE.LinearFilter
    glowMask.needsUpdate = true
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    color: equipment[id].light, map: glowMask, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, transparent: true, toneMapped: false,
  }))
  sprite.name = 'coilGlow'
  sprite.userData.radius = modules[id].radius
  sprite.position.set(0, .007, .031)
  return sprite
}
