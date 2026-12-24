import * as T from 'three'
import { amber, bronze, glass, ice, ink, light, mint, pearl, rust, sea, steel, Yard } from './harborKit'
import type { Point } from './harborKit'

/** The Octant is cantilevered out over the basin so the ring remains
 * visible from both the ferry deck and the promenade. */
export function wheel(y: Yard) {
  const root = new T.Group()
  root.rotation.y = .863
  root.position.set(-70, 17.95, -43)
  const count = 22, span = Math.PI * 2 / count, rim = 15.11
  const p = (a: number, r: number, depth: number): Point => [r * Math.cos(a), r * Math.sin(a), depth]

  const save = y.group
  y.group = root
  for (const s of [-1, 1]) {
    const depth = s * 4.65
    for (const foot of [-6.8, 6.8]) {
      y.post(foot, -19.4, depth, 1.74, 3, ink, false, 12)
      y.post(foot, -18.03, depth, 1.8, .29, bronze, false, 12)
      y.post(foot, -17.6, depth, 1.21, .71, steel)
      y.post(foot, -17.2, depth, 1.26, .17, amber, true)
      y.beam([foot, -17.12, depth], [0, 0, s * 2.82], .61, pearl, false, 8)
      y.beam([foot * .92, -17.12, depth + s * .45], [0, 0, s * 3.29], .12, bronze)
      y.beam([foot, -17.1, depth + s * .52], [0, 0, s * 3.41], .05, ice, true)
      y.beam([foot, -17.45, depth], [foot, -17.45, 0], .24, steel)
    }
    y.beam([-6.8, -17.55, depth], [6.8, -17.55, depth], .28, sea)
    y.beam([-4.5, -11.3, s * 4.07], [4.5, -11.3, s * 4.07], .2, mint)
    y.beam([0, 0, s * 2.38], [0, 0, s * 3.41], 1.71, steel, false, 20)
    y.beam([0, 0, s * 3.4], [0, 0, s * 3.66], 1.39, amber, true, 24)
    y.beam([0, 0, s * 3.65], [0, 0, s * 3.74], 1.21, sea, false, 24)
    y.beam([-.66, -.4, s * 3.77], [0, .64, s * 3.77], .117, light, true)
    y.beam([0, .64, s * 3.77], [.66, -.4, s * 3.77], .117, light, true)
  }
  y.beam([0, 0, -3.25], [0, 0, 3.25], 1.45, ink, false, 20)
  y.group = save
  save.add(root)

  const frame = y.moving('Octant • sea wheel', () => {
    for (const s of [-1, 1]) {
      const d = s * 1.58
      for (const [radius, tube, color, glow] of [
        [rim, .162, pearl, false], [rim - .93, .16, sea, false],
        [rim + .12, .068, ice, true], [rim - 1, .044, amber, true],
        [rim - 3, .068, mint, false], [2.72, .087, amber, true],
      ] as const) {
        y.part(new T.TorusGeometry(radius, tube, 6, 88), color, 0, 0, d, glow)
      }
      for (let i = 0; i < count; i++) {
        const a = span * i, b = span * (i + .5), c = span * (i + 1)
        y.beam(p(a, 1.16, d), p(a, rim, d), .093, pearl)
        y.beam(p(a, 1.6, d), p(b, rim - 1, d), .036, bronze)
        y.beam(p(a, rim, d), p(b, rim - 1, d), .072, pearl)
        y.beam(p(b, rim - 1, d), p(c, rim, d), .072, pearl)
        y.beam(p(a, rim - 3, d), p(b, rim - 1, d), .045, sea)
        y.beam(p(a, rim, d), p(a, rim, d * 1.17), .24, i % 2 ? light : ice, true)
      }
    }
    for (let i = 0; i < count; i++) {
      y.beam(p(span * i, rim, -1.72), p(span * i, rim, 1.72), .09, bronze)
    }
  })
  const cabin = y.moving('Octant • cabin', () => {
    y.hull(0, -1.48, 0, 2.02, .46, 2.15, .47, rust, .81)
    y.hull(0, -.88, 0, 2.06, .91, 2.19, .48, glass, .98)
    y.hull(0, -.416, 0, 2.11, .1, 2.21, .48, light, 1, true)
    y.hull(0, -.255, 0, 2.16, .25, 2.28, .46, pearl)
    y.post(0, -.079, 0, .18, .28, steel)
    for (const s of [-1, 1]) {
      y.box(0, -.875, s * 1.099, .073, .9, .05, steel)
      y.box(s * 1.023, -.875, 0, .05, .9, .073, steel)
    }
  })
  const instances = cabin.children.map(piece => {
    const mesh = piece as T.Mesh
    const pods = new T.InstancedMesh(mesh.geometry, mesh.material, count)
    // All cabins travel inside this bound even after a full revolution.
    pods.boundingSphere = new T.Sphere(new T.Vector3(), 17.5)
    pods.instanceMatrix.setUsage(T.DynamicDrawUsage)
    return pods
  })
  const wheel = new T.Group()
  wheel.name = 'Octant • moving frame'
  wheel.rotation.copy(root.rotation)
  wheel.position.copy(root.position)
  wheel.add(frame, ...instances)
  y.w.scene.add(wheel)
  const transform = new T.Matrix4()
  const spin = (time: number) => {
    const angle = .035 * time
    frame.rotation.z = angle
    for (let i = 0; i < count; i++) {
      transform.makeTranslation(...p(i * span + angle, rim, 0))
      for (const set of instances) set.setMatrixAt(i, transform)
    }
    for (const set of instances) set.instanceMatrix.needsUpdate = true
  }
  spin(0)
  y.w.animate(spin)
}
