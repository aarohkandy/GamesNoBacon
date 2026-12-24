import * as T from 'three'
import { amber, bronze, glass, ice, ink, light, mint, pearl, rust, sea, steel, Yard } from './harborKit'
import type { Point } from './harborKit'

function wake(y: Yard, width: number, length: number) {
  // Broken strokes dip in and out of the procedural water as the hull pitches.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const u = i / 12, offset = width * (.98 + .13 * Math.sin(i * 4.31) + u * 1.4)
      const streak = y.box(side * offset, .02 + .018 * Math.cos(i * .84), length * (u * 1.81 - .21),
        width * (.105 + .054 * Math.cos(i * 2)), .037, length * (.25 + .16 * Math.sin(i * .7)), 0x91cfcd, true)
      streak.rotation.y = side * (.237 + .051 * Math.cos(i))
    }
  }
}

function glider(y: Yard) {
  y.hull(0, .07, 0, 3.8, 1.24, 10.5, 1.79, sea, .71)
  y.hull(0, .517, 0, 3.74, .101, 10.41, 1.76, ice, 1, true)
  y.hull(0, .784, 0, 3.88, .24, 10.64, 1.81, pearl)
  y.hull(0, 1.421, -.42, 3.13, 1.07, 6.37, 1.16, glass, 1.16)
  y.hull(0, 2, -.42, 3.35, .21, 6.64, 1.13, pearl)
  y.hull(0, 2.24, .54, 2.48, .3, 4.09, .78, rust)
  for (const s of [-1, 1]) {
    y.hull(s * 1.949, .21, 2.91, 1.16, .99, 5.45, .49, mint, .69)
    y.hull(s * 1.949, .632, 2.91, 1.19, .201, 5.49, .49, pearl)
    y.beam([s * 1.958, .55, 4.27], [s * 1.941, 2.12, 5.91], .15, rust)
    y.post(s * 1.941, 2.15, 5.91, .14, .22, s > 0 ? ice : 0xff573b, true)
    y.post(s * 1.04, 1.068, -4.27, .14, .26, light, true)
    for (let i = -1; i <= 1; i++) {
      y.box(s * 1.71, 1.4, i * 1.63 - .44, .09, 1.12, .11, bronze).rotation.z = .189 * s
    }
  }
  wake(y, 2.1, 8.91)
}

function tender(y: Yard) {
  y.hull(0, .14, 0, 6.93, 2.87, 18.1, 2.56, ink, .79)
  y.hull(0, 1.07, 0, 6.85, .29, 17.88, 2.54, rust)
  y.hull(0, 1.61, 0, 7.13, .26, 18.31, 2.56, steel)
  y.hull(0, 2.74, -3.5, 5.37, 2.06, 5.8, 1.17, pearl)
  y.hull(0, 4.4, -3.5, 5.95, 1.27, 6.43, 1.25, glass, .84)
  y.hull(0, 5.14, -3.5, 6.21, .28, 6.76, 1.27, sea)
  y.post(0, 6.69, -3.21, .132, 3, steel)
  y.post(0, 8.29, -3.21, .19, .22, light, true)
  y.box(0, 7.21, -3.21, 2.18, .135, .174, steel)
  for (const s of [-1, 1]) {
    y.post(s * 1.92, 3.11, .31, .59, 3.37, rust)
    y.post(s * 1.92, 4.68, .31, .61, .42, ink)
    y.box(s * 2.72, 4.35, -3.51, .18, 1.31, .18, pearl).rotation.z = -.21 * s
    y.post(s * 2.28, 5.51, -3.48, .19, .46, s > 0 ? ice : 0xff8d5a, true)
    for (let i = -2; i <= 2; i++) {
      y.part(new T.TorusGeometry(.62, .179, 5, 10), ink, s * 3.51, 1.03, i * 2.72).rotation.y = Math.PI / 2
    }
  }
  for (let i = 0; i < 3; i++) {
    y.box((i - 1) * 1.81, 2.59, 4.28, 1.76, 1.69, 5.16, [bronze, sea, mint][i])
    for (const s of [-1, 1]) y.box((i - 1) * 1.81, 2.59, 4.28 + s * 1.82, 1.8, 1.73, .13, ink)
  }
  wake(y, 3.53, 14.91)
}

function sail(y: Yard, color: number) {
  y.hull(0, .24, 0, 3.3, 1.58, 12.4, 1.619, pearl, .6)
  y.hull(0, .92, 0, 3.31, .18, 12.47, 1.619, sea)
  y.post(0, 8.25, 0, .093, 15.2, steel)
  y.post(0, 16, 0, .144, .33, light, true)
  // A cambered lateen sail with independently shaded port and starboard faces.
  function cloth(a: Point, b: Point, c: Point, tint: number) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3))
    g.computeVertexNormals()
    y.part(g, tint, 0, 0, 0)
  }
  const tip: Point = [0, 15.75, 0], clew: Point = [2.16, 2.53, 5]
  const edge: Point = [1.51, 6.5, 3.49], center: Point = [1.79, 6.5, 2.09]
  cloth(tip, [0, 6.5, 0], center, pearl)
  cloth(tip, center, edge, pearl)
  cloth([0, 6.5, 0], [0, 2.15, 0], center, color)
  cloth([0, 2.15, 0], clew, center, color)
  cloth(center, clew, edge, color)
  cloth([0, 13.5, -.32], [0, 2.18, -.54], [.92, 1.94, -5.73], pearl)
  y.beam([0, 2.04, 0], clew, .099, bronze)
}

function markerLights(y: Yard) {
  const markers = [[-49, -53], [-56, -45], [-50, 3], [-57, 9], [-84, -7], [-81, -76],
    [-89, -96], [-103, 3], [-83, 36], [-65, 39], [-105, 33], [-104, 55]]
  const body = y.moving('Channel • port markers', () => {
    y.post(0, .05, 0, .63, .51, rust)
    y.post(0, .35, 0, .53, .22, pearl)
    y.post(0, .71, 0, .24, .64, rust)
    y.post(0, 1.38, 0, .062, .8, steel)
    y.post(0, 1.81, 0, .175, .33, amber, true)
    y.post(0, 2, 0, .208, .11, rust)
  })
  const floats = body.children.map(child => {
    const mesh = child as T.Mesh
    const set = new T.InstancedMesh(mesh.geometry, mesh.material, markers.length)
    set.name = body.name
    set.boundingSphere = new T.Sphere(new T.Vector3(-75, 0, -21), 84)
    set.instanceMatrix.setUsage(T.DynamicDrawUsage)
    y.w.scene.add(set)
    return set
  })
  const transform = new T.Matrix4()
  const drift = (t: number) => {
    for (let i = 0; i < markers.length; i++) {
      const [x, z] = markers[i]
      const phase = i * 7.753 + 1.2 * t
      transform.makeRotationZ(.097 * Math.sin(phase)).setPosition(x, -1.3 + .109 * Math.cos(phase), z)
      for (const set of floats) set.setMatrixAt(i, transform)
    }
    for (const set of floats) set.instanceMatrix.needsUpdate = true
  }
  drift(0)
  y.w.animate(drift)
}

export function traffic(y: Yard) {
  // Closed lanes keep boats outside the playable ferry, wheel, and lookout footprints.
  function lane(name: string, build: () => void, x: number, z: number, rx: number, rz: number,
    period: number, phase: number) {
    const ship = y.moving(name, build)
    y.w.scene.add(ship)
    const cruise = (t: number) => {
      const a = phase + t * 2 * Math.PI / period
      const c = Math.cos(a), s = Math.sin(a)
      ship.position.set(x + rx * c, -1.297 + .046 * Math.sin(1.4 * t + phase), z + rz * s)
      ship.rotation.set(.009 * Math.sin(t * .88), Math.atan2(rx * s, -rz * c), .013 * Math.sin(t * 1.02 + phase), 'YXZ')
    }
    cruise(0)
    y.w.animate(cruise)
  }
  lane('Harbor • packet launch', () => glider(y), -96, -59, 9.6, 51, 84, .63)
  lane('Harbor • cargo tender', () => tender(y), -136, -29, 13, 85, 230, 2.18)
  lane('Harbor • saffron sloop', () => sail(y, bronze), -167, -80, 12, 61, 390, .89)
  lane('Harbor • lagoon sloop', () => sail(y, sea), -194, 21, 11, 58, 330, 4.53)
  markerLights(y)
}
