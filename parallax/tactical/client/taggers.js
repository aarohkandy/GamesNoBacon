import * as THREE from 'three'
import { athleteTagger } from './peer-gear.js'
import { PeerParts } from './peer-finish.js'
import { powerDeck, modules } from './power-deck.js'
import { Parts } from './model-parts.js'
import { fieldHardware } from './field-hardware.js'
import { fieldOptics } from './field-optics.js'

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
  pulse:  { shell: 0x777b7c, dark: 0x494c4d, trim: 0x655d4f, leading: 0x575958 },
  gust:   { shell: 0x887b61, dark: 0x45453c, trim: 0x58584a, leading: 0x6c5e4f },
  vector: { shell: 0x636c68, dark: 0x3e4543, trim: 0x89836c, leading: 0x686a5c },
  prism:  { shell: 0x656974, dark: 0x3c3c46, trim: 0x534f51, leading: 0x616466 },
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
  const s = { ...equipment[gun], ...fieldFinish[gun] }
  const p = new Parts(simple)
  rearGrip(p, s)
  bodies[gun](p, s)
  emitters(p, s, gun === 'pulse')
  if (!simple) fieldHardware(p, gun, s.lens, insetPin)
  const meter = fieldOptics(p, s, gun, insetPin)
  const cell = powerCell(p, s, gun === 'pulse')
  const model = p.build('tagger/' + gun)
  if (meter) model.add(meter)
  if (cell) model.add(cell)
  return model
}

export function createTagger(gun, compact = false) {
  if (!Object.hasOwn(equipment, gun)) throw new RangeError('Unknown tagger ' + gun)
  const key = gun + (compact ? '/athlete' : '/view')
  if (!cache.has(key)) cache.set(key, compact ? athleteTagger(gun,equipment[gun],fieldFinish[gun]) : build(gun, false))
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
    const p = new PeerParts()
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
