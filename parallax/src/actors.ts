import { OctahedronGeometry } from 'three'
import { Outfit, amber, coral, ice, lavender, mint, pearl, rig } from './actorMesh'
import type { Paint, Point } from './actorMesh'
export { makePerson } from './actorPeople'
export type { Role } from './actorPeople'

const ink = 0x0c1c32
const slate = 0x354562
const alloy = 0xafcfda
const bone = 0xffedd1
const signal = 0xfa582a
const half = Math.PI / 2
const sides = [-1, 1] as const
const diamond = new OctahedronGeometry(1, 0)
const up: Point = [half, 0, 0]

function surveyor() {
  const g = new Outfit()
  g.oval([0, 0, 0], [0.313, 0.287, 0.292], ink, undefined, true)
  // Independent sampler and rear optical port.
  for (const s of sides) {
    g.tube([0, 0, s * 0.166], [0, 0, s * 0.26], 0.254, 0.213, slate, 16)
    g.ring([0, 0, s * 0.259], 0.2, 0.021, signal)
    g.ring([0, 0, s * 0.276], 0.167, 0.012, coral)
    g.oval([0, 0, s * 0.227], [0.157, 0.157, 0.094], ink, undefined, true)
    // Split white ceramic shell, hazard stripe and underbody vents.
    g.oval([0, s * 0.188, -0.014], [0.29, 0.129, 0.216], bone)
    g.box([0, s * 0.294, -0.01], [0.097, 0.044, 0.155], signal)
    g.box([0, s * 0.315, -0.01], [0.072, 0.011, 0.085], ink)
    for (let i = -1; i <= 1; i++) g.box([0.021 * i, s * 0.322, -0.01], [0.009, 0.005, 0.061], amber)
  }
  const eye = g.pivot([0, 0, 0])
  for (const s of sides) {
    g.oval([0, 0, s * 0.319], [0.089, 0.089, 0.031], coral)
    g.oval([0, 0, s * 0.344], [0.042, 0.042, 0.011], pearl)
  }

  const ring = g.pivot([0, 0, 0])
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3
    g.ring([0, 0, 0], 0.367, 0.026, slate, [0, 0, angle], [1, 1, 1], 12, 1.94)
    g.ring([0, 0, 0.012], 0.381, 0.01, coral, [0, 0, angle], [1, 1, 1], 12, 1.92)
    g.ring([0, 0, -0.012], 0.381, 0.01, coral, [0, 0, angle], [1, 1, 1], 12, 1.92)
  }
  const wings = sides.map(s => {
    const vane = g.pivot([s * 0.3, 0, 0])
    g.tube([s * 0.236, 0, -0.068], [s * 0.46, 0, -0.068], 0.055, 0.046, ink)
    g.loft(s * 0.459, -0.052, [
      [-0.205, 0.035, 0.055, -0.015], [-0.112, 0.074, 0.13],
      [0.086, 0.087, 0.15], [0.249, 0.037, 0.078, -0.087],
    ], signal, 8)
    g.tube([s * 0.462, -0.153, -0.055], [s * 0.462, -0.22, -0.055], 0.073, 0.055, ink)
    g.tube([s * 0.462, -0.207, -0.055], [s * 0.462, -0.235, -0.055], 0.057, 0.046, amber)
    g.box([s * 0.465, 0.01, 0.088], [0.063, 0.119, 0.026], ink)
    g.box([s * 0.465, 0.015, 0.103], [0.022, 0.084, 0.011], pearl)
    return vane
  })
  return { model: g.finish(), eye, ring, wings }
}

let droneKit: ReturnType<typeof surveyor> | undefined

/** The survey lens is centered on the root. World motion and facing belong to the encounter. */
export function makeDrone(seed: number) {
  const { model, eye, ring, wings } = droneKit ??= surveyor()
  const { mesh: root, bones } = rig(model)
  root.name = 'Stray surveyor'
  const phase = 2.4 * seed
  const update = (t: number, activity: number) => {
    bones[0].rotation.z = 0.083 * Math.sin(2.1 * t + phase)
    bones[0].rotation.x = 0.047 * Math.cos(2.4 * t + phase)
    bones[ring].rotation.z = t * 1.25 + phase + activity * 0.47 * Math.sin(6 * t)
    bones[eye].rotation.set(0.076 * Math.cos(4 * t + phase), 0.083 * Math.sin(2.8 * t + phase), 0)
    const pulse = 1 + 0.1 * Math.sin(4.3 * t + phase) + activity * (0.25 + 0.19 * Math.cos(t * 11))
    bones[eye].scale.set(pulse, pulse, 1)
    for (let i = 0; i < 2; i++) {
      bones[wings[i]].rotation.z = sides[i] * (0.16 * Math.sin(4.2 * t + phase) + 0.56 * activity)
    }
  }
  update(0, 0)
  return { root, update }
}

function echo() {
  const g = new Outfit()
  // A suspended memory prism. The opposing facets have a brighter conductive seam.
  g.append(diamond, 0x7553be, [0, 0, 0], [0.178, 0.31, 0.178])
  for (let i = 0; i < 4; i++) {
    const a = i * half
    const point: Point = [0.178 * Math.cos(a), 0, 0.178 * Math.sin(a)]
    for (const s of sides) g.tube(point, [0, s * 0.31, 0], 0.012, 0.007, i % 2 ? ice : lavender, 5)
    g.append(diamond, i % 2 ? ice : pearl, point, [0.021, 0.043, 0.021])
    const x = 0.095 * Math.cos(a + half / 2)
    const z = 0.095 * Math.sin(a + half / 2)
    g.append(diamond, lavender, [x, 0, z], [0.042, 0.116, 0.042])
  }
  const orbit = g.pivot([0, 0, 0])
  g.ring([0, 0, 0], 0.234, 0.006, ice, up, [1, 1, 1], 24)
  for (let i = 0; i < 3; i++) {
    const a = 2 * Math.PI * i / 3
    g.append(diamond, pearl, [0.235 * Math.sin(a), 0, 0.235 * Math.cos(a)], [0.019, 0.045, 0.019])
  }
  return { model: g.finish(), orbit }
}

let crystalKit: ReturnType<typeof echo> | undefined

export function makeCrystal(seed: number) {
  const { model, orbit } = crystalKit ??= echo()
  const { mesh: root, bones } = rig(model)
  root.name = 'Memory prism'
  const phase = 2.4 * seed
  const update = (t: number, _activity: number) => {
    bones[0].rotation.y = t * 1.24 + phase
    bones[0].position.y = 0.059 * Math.sin(t * 2.15 + phase)
    bones[orbit].rotation.set(0.46 * Math.sin(t * 1.87 + phase), -3.18 * t, 0.37)
  }
  update(0, 0)
  return { root, update }
}

function terminal() {
  const g = new Outfit()
  // Weights and stacked flanges keep the relay planted on both pavement and piers.
  g.tube([0, 0, 0], [0, 0.1, 0], 0.49, 0.462, ink, 12)
  g.tube([0, 0.098, 0], [0, 0.16, 0], 0.46, 0.399, alloy, 12)
  g.tube([0, 0.16, 0], [0, 0.236, 0], 0.375, 0.333, slate, 12)
  g.tube([0, 0.233, 0], [0, 0.304, 0], 0.286, 0.231, ink, 12)
  g.loft(0, -0.03, [
    [0.284, 0.224, 0.187], [0.364, 0.2, 0.165], [0.915, 0.196, 0.153],
    [1.027, 0.301, 0.203], [1.121, 0.31, 0.195], [1.228, 0.267, 0.163],
  ], slate, 8)
  for (const s of sides) {
    g.box([s * 0.2, 0.624, -0.034], [0.062, 0.592, 0.189], bone)
    g.box([s * 0.204, 0.788, -0.034], [0.066, 0.05, 0.191], signal)
    g.tube([s * 0.265, 0.229, -0.112], [s * 0.263, 1.267, -0.111], 0.046, 0.041, alloy)
    g.box([s * 0.31, 1.203, -0.098], [0.087, 0.317, 0.178], bone)
    g.box([s * 0.31, 1.296, -0.098], [0.09, 0.033, 0.181], signal)
    g.box([s * 0.321, 1.232, 0.001], [0.033, 0.087, 0.023], ink)
    for (let k = 0; k < 3; k++) {
      g.box([0, 0.45 + 0.065 * k, s > 0 ? 0.127 : -0.199], [0.18, 0.028, 0.034], ink)
    }
  }
  g.box([0, 1.12, 0.171], [0.61, 0.335, 0.136], bone, [-0.42, 0, 0])
  g.box([0, 1.153, 0.242], [0.548, 0.287, 0.028], ink, [-0.42, 0, 0])
  g.box([-0.218, 1.155, 0.259], [0.023, 0.208, 0.012], slate, [-0.42, 0, 0])
  for (let i = 0; i < 4; i++) {
    const y = 1.222 - 0.037 * i
    g.box([-0.128, y, 0.261 - (y - 1.151) * 0.45], [0.116 - i * 0.013, 0.012, 0.012], i ? alloy : pearl, [-0.42, 0, 0])
  }
  g.tube([0, 1.205, -0.07], [0, 1.306, -0.07], 0.237, 0.225, ink, 16)
  g.tube([0, 1.302, -0.07], [0, 1.338, -0.07], 0.226, 0.18, alloy, 16)
  g.ring([0, 1.34, -0.07], 0.144, 0.029, slate, up)

  const status = (lamp: Paint) => {
    const joint = g.pivot([0, 1.329, -0.07])
    g.ring([0, 0.164, 0], 0.387, 0.011, lamp, up, [1, 1, 1], 24)
    g.ring([0, 1.35, -0.07], 0.118, 0.012, lamp, up)
    g.ring([0.109, 1.164, 0.256], 0.078, 0.011, lamp, [-0.42, 0, 0])
    g.box([0.109, 1.163, 0.258], [0.045, 0.045, 0.013], lamp, [-0.42, 0, Math.PI / 4])
    for (const s of sides) {
      g.box([s * 0.309, 1.233, 0.014], [0.019, 0.054, 0.008], lamp)
      g.box([s * 0.235, 0.612, -0.034], [0.01, 0.279, 0.034], lamp)
    }
    const beacon = g.pivot([0, 1.625, -0.07], joint)
    g.append(diamond, lamp, [0, 1.625, -0.07], [0.091, 0.157, 0.091])
    g.ring([0, 1.625, -0.07], 0.212, 0.013, lamp, [0, 0, Math.PI / 4], [1, 1, 1], 4)
    g.ring([0, 1.625, -0.07], 0.213, 0.008, lamp, [0, half, Math.PI / 4], [1, 1, 1], 4)
    return { joint, beacon }
  }
  const off = status(amber)
  const on = status(mint)
  return { model: g.finish(), off, on }
}

let relayKit: ReturnType<typeof terminal> | undefined

export function makeRelay(seed: number) {
  const { model, off, on } = relayKit ??= terminal()
  const { mesh: root, bones } = rig(model)
  root.name = 'Tide relay'
  const phase = seed * 2.4
  const update = (t: number, activity: number) => {
    const powered = activity >= 0.5
    bones[off.joint].scale.setScalar(powered ? 0.0001 : 1)
    bones[on.joint].scale.setScalar(powered ? 1 : 0.0001)
    const beacon = bones[(powered ? on : off).beacon]
    beacon.position.y = 0.296 + 0.028 * Math.sin(2.7 * t + phase)
    beacon.rotation.y = t * (powered ? 1.64 : 0.75) + phase
  }
  update(0, 0)
  return { root, update }
}
