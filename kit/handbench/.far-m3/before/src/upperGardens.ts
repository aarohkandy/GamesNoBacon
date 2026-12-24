import * as THREE from 'three'
import { Kit, type Paint, type Point, tau } from './upperKit'
import type { Boards } from './upperSigns'

function tree(k: Kit, x: number, z: number, scale: number, blossom: boolean) {
  const bed = 2.42 * scale
  k.contact(x, 8.022, z, bed * 1.27, bed * 1.2, 0.55)
  k.wall(x, 8.26, z, bed, 0.52, bed, 'teal')
  k.block(x, 8.52, z, bed + 0.12, 0.11, bed + 0.12, 'brass')
  k.block(x, 8.6, z, bed - 0.14, 0.09, bed - 0.14, 'umber')
  const point = (a: number, height: number, r: number): Point =>
    [x + Math.cos(a) * r * scale, 8.61 + height * scale, z + Math.sin(a) * r * scale]
  for (let i = 0; i < 16; i++) {
    const a = tau * i / 16
    const leaf = k.stone(...point(a, 0.1, 0.76 + 0.24 * k.random()), 0.36 * scale, 0.16, 0.21 * scale, i % 3 ? 'moss' : 'leaf')
    leaf.rotation.set(0.13, -a, k.random() * 0.62)
  }
  const lower = point(2, 1.25, 0.18)
  const joint = point(0.54, 2.4, 0.36)
  k.bar([x, 8.59, z], lower, 0.31 * scale, 0.36 * scale, 'umber')
  k.bar(lower, joint, 0.26 * scale, 0.29 * scale, 'wood')
  const shades: Paint[] = blossom ? ['rose', 'pink', 'blossom'] : ['jade', 'moss', 'leaf']
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39996 + 0.14 * k.random()
    const h = 2.83 + 0.157 * i + 0.33 * k.random()
    const r = 1.81 - i * 0.11 + k.random() * 0.31
    const elbow = point(a, h - 0.84, r * 0.75)
    const tip = point(a, h, r)
    k.bar(i < 4 ? lower : joint, elbow, 0.137 * scale, 0.154 * scale, 'umber')
    k.bar(elbow, tip, 0.083 * scale, 0.099 * scale, 'wood')
    for (let j = 0; j < 4; j++) {
      const size = scale * (0.79 + k.random() * 0.32) * (j > 1 ? 0.57 : 1)
      const crown = k.stone(tip[0] + (k.random() - 0.5) * scale,
        tip[1] + j * 0.17 * scale, tip[2] + (k.random() - 0.5) * scale,
        size, size * 0.56, size * 0.83, shades[j === 0 ? 0 : j === 3 ? 2 : 1], j === 1 ? 1 : 0)
      crown.rotation.set(0.06 + 0.2 * k.random(), a, 0.12 * k.random())
    }
  }
}

function bench(k: Kit, x: number, z: number, side: number) {
  k.contact(x, 8.022, z, 2.46, 1.1)
  k.w.solid(x, z, 3.18, 0.85, 8, 9.13)
  for (const dx of [-1.22, 1.22]) {
    k.block(x + dx, 8.28, z, 0.18, 0.56, 0.78, 'navy')
    k.block(x + dx, 8.74, z + side * 0.34, 0.15, 0.85, 0.13, 'teal')
    k.block(x + dx, 8.74, z, 0.13, 0.12, 0.76, 'brass')
  }
  for (let i = 0; i < 4; i++) {
    k.block(x, 8.52, z - 0.28 + i * 0.18, 3.2, 0.09, 0.15, 'clay')
    if (i < 3) k.block(x, 8.77 + i * 0.16, z + side * 0.34, 3.2, 0.13, 0.1, 'wood')
  }
}

function pond(k: Kit) {
  const cx = 80, cz = -15
  k.contact(cx, 8.022, cz, 5.45, 5.45, 0.68)
  for (const [w, d] of [[7.6, 3.6], [6.3, 6.3], [3.6, 7.6]]) k.w.solid(cx, cz, w, d, 8, 8.69)
  k.drum(cx, 8.29, cz, 4.12, 3.72, 0.56, 'navy', 40)
  k.drum(cx, 8.54, cz, 4.14, 4.14, 0.14, 'brass', 40)
  k.drum(cx, 8.63, cz, 3.86, 3.86, 0.06, 'pane', 40)
  k.ring(cx, 8.68, cz, 4, 0.13, 'ceramic')
  k.ring(cx, 8.66, cz, 3.68, 0.04, 'ice')
  k.drum(cx, 9.16, cz, 0.55, 0.92, 1.2, 'teal')
  k.drum(cx, 9.82, cz, 1.16, 0.54, 0.23, 'brass')
  k.ring(cx, 9.97, cz, 1.1, 0.07, 'lamp')
  for (let i = 0; i < 7; i++) {
    const a = tau * i / 7
    const spray = (f: number): Point => [cx + Math.cos(a) * (1 + 1.46 * f),
      9.94 + f * (2.5 - 3.78 * f), cz + Math.sin(a) * (1 + 1.46 * f)]
    for (let j = 0; j < 7; j++) k.bar(spray(j / 7), spray((j + 1) / 7), 0.053, 0.043, 'ice')
    const [x, y, z] = spray(1)
    k.ring(x, y + 0.025, z, 0.37, 0.017, 'lamp', 20)
  }
  const fish = k.moving(cx, 8.681, cz, () => {
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      const r = 3.02 + 0.38 * k.random()
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      k.stone(x, 0, z, 0.29, 0.054, 0.12, i % 2 ? 'vermilion' : 'cloud', 1).rotation.y = a
      for (const side of [1, -1]) {
        k.stone(x - 0.29 * Math.cos(a), 0.01, z + 0.29 * Math.sin(a), 0.13, 0.028, 0.051, 'clay').rotation.y = a + side * 0.55
      }
    }
  })
  fish.name = 'Lantern koi'
  k.w.animate(t => { fish.rotation.y = t * 0.23 })
}

function pergola(k: Kit, boards: Boards) {
  for (const x of [84.9, 94.1]) {
    k.block(x, 12.52, -43, 0.35, 0.48, 17.04, 'navy')
    k.block(x, 12.23, -43, 0.18, 0.11, 16.84, 'warm')
    for (const z of [-35.2, -43, -50.8]) {
      k.wall(x, 10.29, z, 0.48, 4.58, 0.48, 'teal')
      k.block(x, 8.66, z, 0.65, 1.32, 0.65, 'navy')
      k.block(x, 9.33, z, 0.68, 0.14, 0.68, 'brass')
      for (const side of [1, -1]) {
        k.bar([x, 11.05, z], [x, 12.39, z + side * 1.29], 0.19, 0.22, 'brass')
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const z = -35.1 - i * 1.04
    k.block(89.5, 12.84, z, 10.71, 0.31, 0.29, 'ceramic')
    for (const side of [1, -1]) {
      const x = 89.5 + side * (4.22 + 0.66 * k.random())
      for (let j = 0; j < 4; j++) {
        k.stone(x + k.random() * 0.61, 13.18 - j * 0.35, z - 0.51 + k.random(), 0.54, 0.47, 0.76,
          (['moss', 'jade', 'leaf', 'pink'] as const)[j])
      }
    }
  }
  boards.label('ARBORETUM', 'SUSPENDED GARDEN   /   08', 89.5, 11.88, -35.1, 4.64, 0, 2)
  for (const x of [87.3, 91.7]) k.block(x, 12.49, -35.1, 0.08, 0.67, 0.08, 'brass')
  for (const z of [-39.5, -46.4]) {
    tree(k, 85.23, z, 0.71, false)
    tree(k, 93.74, z, 0.72, true)
    k.block(89.5, 8.022, z, 5.16, 0.019, 4.73, 'clay')
    for (let i = 0; i < 11; i++) k.block(89.5, 8.033, z - 2.08 + i * 0.417, 5.1, 0.018, 0.36, 'wood')
  }
}

function petals(k: Kit) {
  const count = 84
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xffbf9f }), count)
  leaves.name = 'Apricot petals'
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(80, 10, -48), 49)
  const dummy = new THREE.Object3D()
  dummy.scale.set(0.066, 0.014, 0.036)
  const origins = [[65, -11], [80, -27], [77, -69], [86, -81]]
  const drift = Array.from({ length: count }, (_, i) => ({
    seed: k.random() * tau, fall: 0.45 + k.random() * 0.42,
    x: origins[i % 4][0] + k.random() * 4 - 2, z: origins[i % 4][1] + k.random() * 4 - 2,
  }))
  k.w.scene.add(leaves)
  k.w.animate(t => {
    for (let i = 0; i < count; i++) {
      const { seed, fall, x, z } = drift[i]
      const down = (t * fall + seed) % 5
      dummy.position.set(x + 0.54 * down + Math.sin(seed + t), 13.02 - down, z + Math.cos(t * 0.71 + seed))
      dummy.rotation.set(t + seed, t * fall, seed + Math.sin(2.3 * t))
      dummy.updateMatrix()
      leaves.setMatrixAt(i, dummy.matrix)
    }
    leaves.instanceMatrix.needsUpdate = true
  })
}

export function buildGardens(k: Kit, boards: Boards) {
  for (const [x, z, size, pink] of [
    [65, -11, 1.38, true], [73, -10, 1.03, false], [88, -11, 1.31, false], [94, -16, 1.18, true],
    [95, -25, 1.14, false], [80, -27, 1.34, true], [65, -31, 0.91, false], [66, -58, 0.92, true],
    [79, -56, 0.87, false], [77, -69, 1.21, true], [65, -85, 1.28, false], [76, -84, 1.25, true],
    [86, -81, 1.41, true], [94, -74, 1.09, false],
  ] as const) tree(k, x, z, size, pink)
  for (const [x, z, side] of [[69, -9, 1], [81, -9, 1], [78, -22, -1], [83, -22, -1],
    [71, -86, -1], [81, -86, -1], [89, -86, -1], [83, -75, 1], [68, -57, 1]]) bench(k, x, z, side)
  for (const side of [-1, 1]) {
    const z = side > 0 ? -20 : -76
    const end = -44 + side * 9.78
    for (const off of [-1.76, 1.76]) {
      const x = 72 + off
      const dz = z + off * side
      k.block((62 + x) / 2, 8.023, dz, x - 62, 0.014, 0.14, 'teal')
      k.block(x, 8.023, (dz + end) / 2, 0.14, 0.014, Math.abs(dz - end), 'teal')
      for (let i = 0; i < 5; i++) {
        k.block(x, 8.038, end + side * (i * 2.46 + 0.8), 0.19, 0.02, 0.57, 'warm')
      }
    }
  }
  pond(k)
  pergola(k, boards)
  petals(k)
}
