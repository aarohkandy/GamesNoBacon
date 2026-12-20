import * as THREE from 'three'
import { contactWear, emitterSocket, pulseHardware, vectorHardware } from './kit-hardware.js'
import { fieldHardware } from './field-receiver.js'
import { Parts } from './model-parts.js'
import { hoodDimensions, instrumentHood } from './instrument-glass.js'

export const equipment = {
  pulse: {
    name: 'P-04', nose: -0.163, tail: 0.183, lens: 0.109, leading: 0x75684d,
    shell: 0x66737a, dark: 0x343f48, trim: 0x887655, light: 0xffb978,
  },
  gust: {
    name: 'G-16', nose: -0.318, tail: 0.279, lens: 0.135, leading: 0x8d7956,
    shell: 0x93714e, dark: 0x29363c, trim: 0xb09a75, light: 0xc1ff7d,
  },
  vector: {
    name: 'VX-7', nose: -0.478, tail: 0.326, lens: 0.14, leading: 0x646657,
    shell: 0x898674, dark: 0x37454b, trim: 0x70644e, light: 0x78fff1,
  },
  prism: {
    name: 'PR-8', nose: -0.596, tail: 0.335, lens: 0.158, leading: 0x716e81,
    shell: 0x737582, dark: 0x3a404b, trim: 0xa29d92, light: 0xf1baff,
  },
}

// Identical industrial scale for the first-person mount and athlete kit.
export const kitScale = new THREE.Vector3(0.8, 0.87, 0.9)

const carbon = 0x19232d
const rubber = 0x10181f
const metal = 0x52606a
const inset = 0x26333c
const pale = 0xbab5a0
const cache = new Map()

// Stamped equipment number, drawn as geometry so it stays sharp offline.
const alphabet = {
  P: ['110','101','110','100','100'], G: ['111','100','101','101','111'],
  V: ['101','101','101','101','010'], X: ['101','101','010','101','101'],
  R: ['110','101','110','101','101'], '-': ['000','000','111','000','000'],
  0: ['111','101','101','101','111'], 1: ['010','110','010','010','111'],
  4: ['101','101','111','001','001'], 6: ['111','100','111','101','111'],
  7: ['111','001','010','010','010'], 8: ['111','101','111','101','111'],
}

function serial(parts, text, x, y, z, size, color) {
  const step = size / 5
  for (let i = 0; i < text.length; i++) {
    const rows = alphabet[text[i]]
    for (let j = 0; j < 5; j++) for (let col = 0; col < 3; col++) {
      if (rows[j][col] === '0') continue
      const offset = (i * 4 + col - (text.length * 4 - 2) / 2) * step
      parts.box(color, 0.0008, step * 0.98, step * 0.98, x, y + (2 - j) * step, z + offset)
    }
  }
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

function pulseBody(p, s) {
  p.fairing(carbon, [
    [p.simple ? -.112 : -.151, .077, .07], [p.simple ? -.091 : -.132, .099, .101],
    [0.156, 0.099, 0.103], [0.183, 0.083, 0.08, 0.003],
  ])
  p.fairing(s.shell, [
    [p.simple ? -.108 : -.132, .098, .069, .015], [p.simple ? -.085 : -.107, .111, .085, .017, .016],
    [0.089, 0.111, 0.085, 0.017, 0.016], [0.133, 0.102, 0.059, 0.028, 0.012],
  ])
  p.fairing(s.trim, [
    [0.093, 0.115, 0.075, 0.016], [0.109, 0.115, 0.075, 0.016],
    [0.126, 0.112, 0.061, 0.022],
  ])
  p.fairing(s.dark, [
    [0.126, 0.113, 0.087, 0.009], [0.155, 0.111, 0.087, 0.009],
    [0.18, 0.092, 0.07, 0.008],
  ])
  p.box(s.dark, 0.084, 0.026, 0.194, 0, 0.057, -0.008, 0.008)
  p.box(carbon, 0.065, 0.016, 0.071, 0, 0.062, 0.109, 0.005)
  if (!p.simple) {
    for (let i = 0; i < 4; i++) {
      p.box(carbon, 0.115, 0.028, 0.007, 0, 0.014, -0.061 - i * 0.013, 0.002, [0.4, 0, 0])
    }
    p.box(carbon, 0.041, 0.005, 0.112, 0, 0.071, -0.033, 0.002)
    for (let i = 0; i < 7; i++) {
      const z = -0.069 + i * 0.015
      for (const side of [-1, 1]) {
        p.box(metal, 0.015, 0.006, 0.005, side * 0.029, 0.071, z, 0, [0, side * 0.34, 0], 'alloy')
      }
    }
    p.box(inset, 0.033, 0.005, 0.055, 0, 0.055, 0.143, 0.002, [0.17, 0, 0])
    p.rod(metal, 0.0136, 0.005, -0.056, 0.016, 0.145, 'x', 18)
    p.rod(rubber, 0.0107, 0.0055, -0.057, 0.016, 0.145, 'x', 16)
    p.rod(0x707f84, 0.0054, 0.006, -0.0575, 0.016, 0.145, 'x', 7)
    p.box(rubber, 0.014, 0.004, 0.086, 0, 0.072, -0.033, 0.001)
    p.box(s.dark, 0.057, 0.016, 0.026, 0, 0.064, -0.096, 0.005)
    p.box(0xbfb791, 0.006, 0.007, 0.007, 0, 0.072, -0.085, 0.001)
    pulseHardware(p, s)
    serial(p, s.name, -0.06, 0.016, 0.027, 0.013, pale)
  }
}

function gustBody(p, s) {
  p.fairing(s.dark, [
    [p.simple ? -.249 : -.294, .089, .09], [p.simple ? -.224 : -.27, .119, .12],
    [0.128, 0.119, 0.12], [0.196, 0.1, 0.089, 0.002],
  ])
  p.fairing(s.shell, [
    [-0.227, 0.124, 0.088, 0.015], [-0.195, 0.138, 0.122, 0.009, 0.019],
    [0.094, 0.138, 0.122, 0.009, 0.019], [0.158, 0.125, 0.092, 0.021, 0.011],
  ])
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
    serial(p, s.name, -0.0732, 0.009, 0.093, 0.015, s.trim)
  }
}

function vectorBody(p, s) {
  p.fairing(carbon, [
    [p.simple ? -.375 : -.441, .083, .067], [-0.329, 0.103, 0.098],
    [0.135, 0.116, 0.121], [0.245, 0.087, 0.088, -0.003],
  ])
  p.fairing(s.dark, [
    [p.simple ? -.367 : -.403, .104, .082, -.002], [-0.348, 0.116, 0.098, 0.002, 0.017],
    [-0.156, 0.121, 0.106, 0.006, 0.014], [-0.105, 0.111, 0.081, 0.01],
  ])
  p.fairing(s.shell, [
    [-0.152, 0.12, 0.091, 0.013], [-0.102, 0.136, 0.12, 0.008, 0.019],
    [0.123, 0.136, 0.12, 0.008, 0.019], [0.204, 0.112, 0.087, 0.011, 0.015],
  ])
  p.fairing(s.dark, [
    [0.144, 0.124, 0.089, 0.011, 0.013], [0.177, 0.123, 0.093, 0.008, 0.013],
    [0.287, 0.112, 0.085, -0.01, 0.014], [0.31, 0.108, 0.106, -0.021, 0.011],
  ])
  p.box(inset, 0.119, 0.125, 0.034, 0, -0.029, 0.311, 0.012, [0.1, 0, 0], 'soft')
  p.box(carbon, 0.095, 0.029, 0.308, 0, 0.061, -0.008, 0.008)
  p.box(s.dark, 0.142, 0.046, 0.18, 0, -0.028, 0.022, 0.008)
  p.box(inset, 0.14, 0.099, 0.016, 0, 0.009, -0.081, 0.004, [-0.33, 0, 0])
  if (p.simple) return
  vectorHardware(p, s)
  for (const side of [-1, 1]) {
    p.box(inset, 0.006, 0.029, 0.075, side * 0.0675, 0.022, 0.055, 0.004)
    p.box(metal, 0.002, 0.002, 0.066, side * 0.07, 0.034, 0.055, 0, null, 'alloy')
  }
  serial(p, s.name, -0.0712, 0.022, 0.055, 0.013, pale)
  // The split drainage channel is inset between two raised wear strips.
  p.box(inset, 0.071, 0.017, 0.233, 0, 0.058, -0.249, 0.006)
  p.box(rubber, 0.046, 0.009, 0.207, 0, 0.065, -0.246, 0.003)
  for (const side of [-1, 1]) {
    p.box(0x52646a, 0.011, 0.009, 0.198, side * 0.027, 0.066, -0.243, 0.003, null, 'alloy')
    for (let i = 0; i < 9; i++) {
      const z = -0.333 + i * 0.022
      p.box(0x5a686c, 0.023, 0.008, 0.007, side * 0.011, 0.069, z,
        0, [0, -side * 0.27, 0], 'alloy')
    }
  }
  p.box(0x303a3e, 0.007, 0.033, 0.136, -0.072, -0.026, 0.018, 0.002)
  for (let i = 0; i < 6; i++) {
    p.box(0x5d6361, 0.006, 0.021, 0.005, -0.075, -0.026, -0.028 + i * 0.016,
      0, [-0.38, 0, 0], 'alloy')
  }
}

function prismBody(p, s) {
  p.fairing(s.dark, [
    [p.simple ? -.488 : -.55, .092, .068], [-0.394, 0.111, 0.089],
    [0.162, 0.132, 0.137, 0.002, 0.019], [0.307, 0.089, 0.091, -0.011],
  ])
  p.fairing(s.shell, [
    [-0.285, 0.13, 0.101, 0.005], [-0.209, 0.146, 0.117, 0.009, 0.017],
    [0.116, 0.146, 0.132, 0.002, 0.017], [0.185, 0.138, 0.12, 0.002],
  ])
  p.fairing(carbon, [
    [0.139, 0.149, 0.121, 0.002, 0.021], [0.206, 0.12, 0.112, 0.003, 0.015],
    [0.313, 0.127, 0.138, -0.014, 0.017], [0.335, 0.119, 0.128, -0.016, 0.014],
  ], 'soft')
  p.box(s.trim, 0.148, 0.013, 0.324, 0, -0.026, -0.029, 0.004)
  p.box(s.dark, 0.153, 0.058, 0.123, 0, 0.011, 0.057, 0.009)
  for (const sign of [-1, 1]) {
    p.box(s.shell, 0.038, 0.079, p.simple ? .199 : .303, sign * 0.053, 0.005, p.simple ? -.371 : -.423, 0.01)
    p.box(inset, 0.012, 0.012, p.simple ? .158 : .252, sign * 0.07, 0.012, p.simple ? -.371 : -.423, 0.002, null, 'alloy')
    if (p.simple) continue
    for (let i = 0; i < 4; i++) {
      p.box(s.dark, 0.012, 0.04, 0.008, sign * 0.073, 0.012, -0.138 + i * 0.021, 0.002, [-0.45, 0, 0])
    }
  }
  p.box(s.trim, 0.155, 0.093, 0.021, 0, 0.005, -0.191, 0.005)
  if (!p.simple) {
    p.box(0x494d55, 0.082, 0.015, 0.101, 0, 0.058, 0.243, 0.005, [0.065, 0, 0])
    for (const sign of [-1, 1]) {
      p.box(s.trim, 0.006, 0.006, 0.07, 0.028 * sign, 0.066, 0.242, 0.002, [0.065, 0, 0])
      p.box(inset, 0.021, 0.05, 0.098, 0.058 * sign, -0.004, 0.254, 0.006)
    }
    p.box(carbon, 0.025, 0.01, 0.069, 0, 0.065, 0.24, 0.004, [0.065, 0, 0])
    serial(p, s.name, -0.077, 0.013, 0.057, 0.021, s.trim)
  }
}

function emitters(p, s, small) {
  const z = s.nose
  p.fairing(inset, [
    [z + 0.01, 0.076, 0.071, 0, 0.018], [z + 0.027, 0.094, 0.084, 0, 0.018],
    [z + 0.046, 0.082, 0.075],
  ], 'alloy')
  p.fairing(s.leading, [
    [z + 0.028, 0.096, 0.086, 0, 0.018], [z + 0.035, 0.096, 0.086, 0, 0.018],
  ])
  emitterSocket(p, s)
  if (small) return
  p.box(rubber, 0.104, 0.048, 0.156, 0, -0.053, -0.208, 0.014, null, 'soft')
  if (!p.simple) for (let i = 0; i < 7; i++) {
    p.box(inset, 0.108, 0.036, 0.012, 0, -0.065, -0.143 - i * 0.02, 0.004, null, 'soft')
  }
}

// The rear display is a charge indicator, deliberately separate from the HUD.
function telemetry(p, s, gun) {
  const y = gun === 'gust' ? 0 : gun === 'prism' ? 0.014 : 0.009
  const z = s.tail + (gun === 'gust' ? 0.01 : 0.004)
  p.box(rubber, 0.075, 0.04, 0.015, 0, y, z, 0.005)
  p.box(0x252a2a, 0.065, 0.027, 0.005, 0, y, z + 0.008, 0.002)
  const bars = new Parts()
  const { bottom, back } = hoodDimensions(s, gun)
  for (let i = 0; i < 5; i++) {
    // Pair each charge LED with its repeat on the upper instrument pod.
    // One draw range lights the same number of segments on both panels.
    const tint = new THREE.Color(i === 0 ? 0xba7647 : 0xb0b9a3)
    p.rod(rubber, 0.003, 0.001, -0.0172 + i * 0.0086, bottom - 0.007, back + 0.0199, 'z', 8, 'shell')
    bars.box(tint, 0.0033, 0.0033, 0.0008, -0.0172 + i * 0.0086,
      bottom - 0.007, back + 0.0202, 0, null, 'light')
    bars.box(tint.multiplyScalar(0.64), 0.0036, 0.0042, 0.001, -0.02 + i * 0.01,
      y, z + 0.011, 0, null, 'light')
  }
  for (const side of [-1, 1]) {
    for (const [x, height, extent] of [[0.031, y - 0.024, z - 0.004], [0.031, y + 0.024, z - 0.004]]) {
      p.rod(metal, 0.0041, 0.0042, x * side, height, extent, 'z', 8)
      p.rod(rubber, 0.0022, 0.0045, x * side, height, extent + 0.0003, 'z', 6)
    }
  }
  return bars.build('chargeMeter')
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
    p.box(s.trim, 0.003, 0.007, 0.035, side * 0.038, h / 2 - 0.015, -0.01, 0.001)
  }
  const group = p.build('powerCell')
  group.position.set(0, dockY, dockZ)
  return group
}

// Local wear collects around the removable side panel and the edge touched
// by the support glove. It is part of the existing batches, including the
// fine alignment ticks, rather than an extra layer of transparent decals.
function panelFinish(p, s, gun) {
  const [x, low, high, start, stop, owner, tab] = {
    pulse: [-0.0555, -0.009, 0.04, -0.104, 0.087, 0.077, -0.02],
    gust: [-0.069, -0.018, 0.047, -0.185, 0.091, -0.078, 0.021],
    vector: [-0.068, -0.004, 0.043, -0.097, 0.118, 0.096, -0.037],
    prism: [-0.073, -0.033, 0.044, -0.196, 0.113, -0.029, -0.066],
  }[gun]
  const trim = gun === 'prism' ? 0x9a9aac : 0x8b8e82
  const gap = gun === 'gust' ? 0x453729 : 0x2b3134
  const face = x - 0.00055
  const centre = (start + stop) * 0.5
  p.box(gap, 0.0013, 0.0014, stop - start, face, high, centre)
  p.box(trim, 0.0014, 0.001, stop - start, face, low, centre)
  p.box(gap, 0.0017, high - low, 0.0017, face, (high + low) * 0.5, owner, 0, [-0.07, 0, 0])
  for (const [height, z] of [[high - 0.008, start + 0.011], [high - 0.008, stop - 0.01]]) {
    p.rod(gap, 0.0056, 0.002, face, height, z, 'x', 12, 'shell')
    p.rod(0x989e97, 0.0037, 0.0023, face - 0.0004, height, z, 'x', 9)
    p.rod(carbon, 0.0018, 0.0025, face - 0.0006, height, z, 'x', 6)
  }
  for (let i = 0; i < 8; i++) {
    const h = i % 4 === 0 ? 0.005 : 0.0028
    p.box(trim, 0.001, h, 0.0012, face, low + 0.003 + h * 0.5, tab + i * 0.0032)
  }
  contactWear(p, gun, hoodDimensions(s, gun), x, start, stop)
  const wear = gun === 'prism' ? 0xaaa8b0 : 0xb5b1a2
  for (let i = 0; i < 13; i++) {
    const t = 0.5 + 0.48 * Math.sin(i * 13.72)
    const length = 0.0015 + 0.008 * (1 + Math.cos(i * 8.46)) * 0.5
    const height = (i % 3 ? high + 0.0017 : low + 0.0021) + 0.0012 * Math.cos(i * 19.57)
    p.box(i % 5 ? wear : gap, 0.0007, i % 2 ? 0.00065 : 0.0011, length,
      face - 0.0004, height, start + (stop - start) * t, 0, [0.16 * Math.cos(i), 0, 0])
  }
}

const bodies = { pulse: pulseBody, gust: gustBody, vector: vectorBody, prism: prismBody }

function build(gun, simple) {
  if (!Object.hasOwn(equipment, gun)) throw new RangeError('Unknown tagger ' + gun)
  const s = equipment[gun]
  const p = new Parts(simple)
  rearGrip(p, s)
  bodies[gun](p, s)
  if (simple) fieldHardware(p, s, gun, hoodDimensions(s, gun))
  else {
    panelFinish(p, s, gun)
    emitters(p, s, gun === 'pulse')
  }
  const glass = !simple && instrumentHood(p, s, gun)
  const meter = !simple && telemetry(p, s, gun)
  const cell = powerCell(p, s, gun === 'pulse')
  const model = p.build('tagger/' + gun)
  if (simple) model.scale.copy(kitScale)
  if (glass) model.add(glass)
  if (meter) model.add(meter)
  if (cell) model.add(cell)
  return model
}

export function createTagger(gun, compact = false) {
  const key = gun + (compact ? '/athlete' : '/view')
  if (!cache.has(key)) cache.set(key, build(gun, compact))
  return cache.get(key).clone()
}

// A brief ring of ionised colour around the sport emitter. The centre
// fades out quickly and the edge breaks into small tapered streaks.
function burstGeometry(streaks) {
  const points = [], color = [], indices = []
  const profile = streaks
    ? [[0.003, 0.95], [0.042, 0.64], [0.075, 0.21], [0.12, 0]]
    : [[0.043, 0], [0.07, 0.2], [0.077, 0.62], [0.083, 0.15], [0.092, 0]]
  const segments = 36
  for (const [radius, opacity] of profile) {
    for (let i = 0; i < segments; i++) {
      const a = 2 * Math.PI * i / segments
      const shape = streaks && i % 4 === 0 ? 1.34 + 0.19 * Math.cos(i) : 1
      const r = radius * shape
      points.push(Math.cos(a) * r, Math.sin(a) * r, streaks ? -0.063 + r * 0.42 : 0)
      color.push(1, 1, 1, opacity)
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = ring * segments + i, b = ring * segments + (i + 1) % segments
      indices.push(a, a + segments, b, a + segments, b + segments, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  geometry.setIndex(indices)
  return geometry
}

export function createFlash(gun) {
  const spec = equipment[gun]
  const group = new THREE.Group()
  group.name = 'pulseFlash'
  group.position.z = spec.nose - 0.026
  const mat = new THREE.MeshBasicMaterial({
    color: spec.light, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexColors: true,
  })
  mat.forceSinglePass = true
  const ring = new THREE.Mesh(burstGeometry(false), mat)
  const rays = new THREE.Mesh(burstGeometry(true), mat)
  group.add(ring, rays)
  group.visible = false
  return group
}
