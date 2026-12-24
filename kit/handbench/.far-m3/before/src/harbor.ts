import * as T from 'three'
import type { World } from './world'
import { amber, bronze, glass, ice, ink, light, mint, pearl, rust, sea, steel, Yard } from './harborKit'
import type { Point } from './harborKit'
import { ferry } from './harborFerry'
import { wheel } from './harborWheel'
import { traffic } from './harborTraffic'
import { northBerth } from './harborPort'

/** Piers use a shared deck elevation and explicit perimeter gaps for every connection. */
function pier(y: Yard, west: number, east: number, north: number, south: number, h = 0) {
  const dx = east - west, dz = south - north, x = (east + west) / 2, z = (north + south) / 2
  y.w.floor(x, z, dx, dz, h)
  y.box(x, h - .32, z, dx, .55, dz, ink)
  const alongX = dx > dz, length = alongX ? dx : dz
  const count = Math.ceil(length / .48)
  const pitch = length / count
  const boards = [0xbd8e68, 0xaa795c, 0xc59569, 0xb58866, 0xb08363, 0xac805f, 0xb98c6a]
  for (let i = 0; i < count; i++) {
    const offset = (i + .5) * pitch - length / 2
    y.box(x + (alongX ? offset : 0), h - .048, z + (alongX ? 0 : offset),
      alongX ? pitch - .012 : dx - .015, .095, alongX ? dz - .015 : pitch - .012, boards[i % boards.length])
  }
  for (const s of [-1, 1]) {
    y.box(x, h - .23, z + s * dz / 2, dx, .37, .09, steel)
    y.box(x + s * dx / 2, h - .23, z, .09, .37, dz, steel)
    const n = Math.ceil(length / 7)
    for (let j = 0; j <= n; j++) {
      const offset = (length - 1) * (j / n - .5)
      const px = x + (alongX ? offset : s * (dx / 2 - .5))
      const pz = z + (alongX ? s * (dz / 2 - .5) : offset)
      y.post(px, (h - 2.95) / 2, pz, .33, h + 2.2, steel)
      y.post(px, h - .76, pz, .402, .27, bronze)
    }
  }
}

function lamp(y: Yard, x: number, z: number, h = 0) {
  y.w.solid(x, z, .49, .49, h, h + 3.36)
  y.post(x, h + .23, z, .31, .46, ink)
  y.post(x, h + .52, z, .24, .16, bronze)
  y.post(x, h + 1.8, z, .099, 2.7, steel)
  y.post(x, h + 2.84, z, .29, .16, sea)
  y.post(x, h + 3.19, z, .22, .62, light, true)
  y.post(x, h + 3.52, z, .35, .083, bronze, false, 12)
  y.part(new T.CylinderGeometry(.09, .4, .26, 12), sea, x, h + 3.68, z)
  y.post(x, h + 3.83, z, .08, .18, ink)
  for (const i of [-1, 1]) y.box(x + i * .214, h + 3.21, z, .04, .65, .055, steel)
}

function festoon(y: Yard, a: Point, b: Point) {
  const count = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.07)
  let last = a
  for (let i = 1; i <= count; i++) {
    const u = i / count
    const point: Point = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 2.14 * u * (1 - u),
      a[2] + (b[2] - a[2]) * u]
    y.beam(last, point, .021, ink)
    if (i < count) {
      y.post(point[0], point[1] - .1, point[2], .04, .18, ink)
      y.post(point[0], point[1] - .246, point[2], .097, .17, i % 3 === 2 ? ice : light, true, 8)
    }
    last = point
  }
}

function crate(y: Yard, x: number, z: number, h: number, color: number) {
  y.block(x, h + .4, z, 1.29, .8, .94, color)
  for (const s of [-1, 1]) {
    y.box(x, h + .75, z + s * .48, 1.38, .11, .056, steel)
    y.box(x, h + .226, z + s * .48, 1.38, .075, .056, steel)
    y.box(x + .42 * s, h + .422, z, .09, .844, 1.03, bronze)
    y.box(x, h + .49, z + .481 * s, .39, .17, .04, pearl)
  }
}

function bench(y: Yard, x: number, z: number, face: -1 | 1) {
  y.w.solid(x, z, 2.47, .7, 0, 1.03)
  for (const s of [-1, 1]) {
    y.box(x + s, .24, z, .16, .48, .68, steel)
    y.box(x + s, .58, z - face * .28, .125, .85, .16, steel)
    y.box(x, .46, z + s * .16, 2.47, .11, .26, bronze)
  }
  for (const h of [.72, .95]) y.box(x, h, z - face * .31, 2.47, .18, .11, sea)
}

function brine(y: Yard) {
  // Brine counter faces the market pier, with hanging copper shades and a striped awning.
  const x = -69.5, z = -8
  y.block(x, .58, z, 7, 1.16, 4, sea)
  y.block(x, 1.91, -6.09, 7, 2.2, .18, ink)
  y.box(x, 1.17, -9.87, 7.36, .13, 1.24, pearl)
  for (const s of [-1, 1]) {
    y.block(x + s * 3.43, 1.62, z, .18, 3.24, 4, sea)
    y.box(x + s * 3.53, 1.89, z, .06, 1.78, 2.63, glass)
    y.box(x + s * 3.42, 1.69, -10.06, .17, 3.37, .14, bronze)
  }
  for (let i = 0; i < 9; i++) y.box(x + (i - 4) * .68, .584, -10.05, .054, .92, .13, mint)
  for (let i = 0; i < 10; i++) {
    const tint = i % 2 === 0 ? rust : pearl
    y.box(x + (i - 4.5) * .77, 3.25, -8.77, .767, .14, 5.74, tint).rotation.x = -.117
    y.box(x + (i - 4.5) * .77, 2.84, -11.56, .767, .28, .117, tint)
  }
  for (const h of [1.6, 2.37]) {
    y.box(x, h, -6.55, 6.9, .096, .78, bronze)
    for (let i = 0; i < 12; i++) {
      const tint = [rust, mint, pearl, bronze][i % 4], px = x + (i - 5.5) * .493
      y.post(px, h + .226, -6.62, .153, .366, tint)
      y.post(px, h + .454, -6.62, .082, .092, light)
    }
  }
  for (const i of [-1, 0, 1]) {
    y.post(x + i * 2, 2.79, -9.23, .032, .7, ink)
    y.part(new T.CylinderGeometry(.082, .33, .25, 10), bronze, x + i * 2, 2.45, -9.23)
    y.post(x + i * 2, 2.31, -9.23, .23, .098, light, true)
  }
  y.box(x, 3.86, -9.85, 5.6, 1.46, .21, ink)
  y.sign(x, 3.86, -9.967, 5.37, 1.26, Math.PI, 'BRINE', 'SOUP     /     HOT TEA     /     BAIT', '03')
  for (let i = 0; i < 4; i++) {
    const px = x + (i - 1.5) * .32
    y.post(px, 1.347, -9.99, .11, .231, pearl)
    y.post(px, 1.469, -9.99, .092, .013, i % 2 ? bronze : 0x783627)
  }
  crate(y, -74.02, -9.3, 0, rust)
  crate(y, -74.02, -9.3, .844, ink)
  crate(y, -74.3, -10.53, 0, sea)
  crate(y, -60.25, -6.2, 0, mint)
}

function market(y: Yard) {
  pier(y, -56, -44, -17.5, -10.5)
  pier(y, -76, -56, -25, -4.5)
  pier(y, -65, -59, -36, -25)
  pier(y, -66.5, -57.5, -40, -36)
  pier(y, -67, -61, -4.5, 16)

  for (const z of [-17.4, -10.6]) y.rail(-55.95, z, -44.04, z)
  y.rail(-56.1, -24.9, -56.1, -17.46)
  y.rail(-56.1, -10.54, -56.1, -4.6)
  y.rail(-56.1, -4.6, -61.02, -4.6)
  y.rail(-66.98, -4.6, -75.9, -4.6)
  y.rail(-75.9, -4.6, -75.9, -24.9)
  y.rail(-75.9, -24.9, -65, -24.9)
  y.rail(-59, -24.9, -56.1, -24.9)
  for (const x of [-66.9, -61.1]) y.rail(x, -4.5, x, 16)
  for (const x of [-64.9, -59.1]) y.rail(x, -36, x, -25)
  y.rail(-66.4, -36.09, -65, -36.09)
  y.rail(-57.6, -36.09, -59, -36.09)
  y.rail(-66.4, -36.09, -66.4, -39.9)
  y.rail(-57.6, -36.09, -57.6, -39.9)
  y.rail(-57.6, -39.9, -66.4, -39.9)
  for (const x of [-64.5, -59.5]) lamp(y, x, -33)
  for (const x of [-45.42, -55.02, -74.8]) for (const z of [-16.9, -11.1]) lamp(y, x, z)
  for (const z of [-16.9, -11.1]) festoon(y, [-45.42, 3.66, z], [-55.02, 3.66, z])
  for (const x of [-61.56, -66.44]) {
    for (const z of [-3, 6, 15]) lamp(y, x, z)
    for (const z of [-3, 6]) festoon(y, [x, 3.58, z], [x, 3.58, z + 9])
  }
  y.box(-62, 3.07, -33, 4.58, 1.05, .16, ink)
  y.sign(-62, 3.07, -32.91, 4.35, .93, 0, 'OCTANT', 'WHEEL     /     OBSERVATION PIER', '08')
  brine(y)
  bench(y, -71, -23.7, 1)
  bench(y, -68.2, -23.7, 1)
  bench(y, -58.19, -5.52, -1)
  crate(y, -57.45, -22.5, 0, sea)
  crate(y, -57.45, -21.27, 0, rust)
}

function beacon(y: Yard) {
  const x = -92, z = 23
  y.w.solid(x, z, 3.7, 3.7, 3, 15)
  y.post(x, 3.31, z, 2.08, .62, ink, false, 16)
  y.post(x, 3.65, z, 1.99, .11, ice, true, 16)
  y.part(new T.CylinderGeometry(1.01, 1.84, 6.77, 16), pearl, x, 7.08, z)
  for (let i = 0; i < 3; i++) {
    const r = 1.72 - .247 * i, h = 4.9 + i * 2
    y.part(new T.CylinderGeometry(r - .097, r, .77, 16), rust, x, h, z)
  }
  for (const s of [-1, 1]) {
    y.box(x, 5.21, z + s * 1.56, .81, 2.33, .28, glass)
    y.box(x, 5.21, z + s * 1.72, .11, 1.71, .051, amber, true)
  }
  y.post(x, 10.6, z, 2.2, .38, sea, false, 16)
  y.post(x, 10.8, z, 2.31, .11, amber, true, 16)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, cs = Math.cos(a), sn = Math.sin(a)
    y.beam([x + cs, 9.25, z + sn], [x + cs * 2, 10.51, z + sn * 2], .072, bronze)
    y.post(x + cs * 2.11, 11.27, z + sn * 2.11, .05, .94, steel)
    if (i % 2 === 0) y.post(x + cs * 1.24, 12.26, z + sn * 1.24, .11, 3.02, ink)
  }
  y.part(new T.TorusGeometry(2.11, .056, 5, 24), pearl, x, 11.72, z).rotation.x = Math.PI / 2
  y.post(x, 12.36, z, .73, 2.63, light, true, 16)
  for (let i = 0; i < 7; i++) y.post(x, 11.37 + .33 * i, z, .84, .085, bronze, false, 16)
  y.post(x, 13.8, z, 1.85, .21, steel, false, 16)
  y.part(new T.CylinderGeometry(.32, 1.89, 1.19, 16), sea, x, 14.47, z)
  y.post(x, 15.53, z, .1, 1.15, bronze)
  y.post(x, 16.21, z, .16, .31, 0xff7345, true)
  const vanes = y.moving('West Light • rotating shutters', () => {
    for (const s of [-1, 1]) {
      y.box(0, 0, s * .95, 1.25, 2.51, .18, steel)
      y.box(0, 0, s * 1.05, .17, 1.74, .087, ice, true)
    }
  })
  vanes.position.set(x, 12.31, z)
  y.w.scene.add(vanes)
  y.w.animate(t => { vanes.rotation.y = t * .82 })
}

function telescope(y: Yard, x: number, z: number) {
  y.w.solid(x, z, .56, .57, 3, 4.7)
  y.post(x, 3.085, z, .37, .17, ink)
  y.post(x, 3.68, z, .117, 1.32, bronze)
  y.post(x, 4.22, z, .186, .24, sea)
  for (const s of [-1, 1]) {
    y.box(x, 4.38, z + s * .24, .13, .39, .078, steel)
    y.beam([x + .32, 4.5, z + s * .11], [x - .36, 4.55, z + s * .11], .102, bronze, false, 10)
    y.beam([x - .31, 4.55, z + s * .11], [x - .417, 4.56, z + s * .11], .108, glass)
    y.beam([x + .32, 4.5, z + s * .11], [x + .38, 4.49, z + s * .11], .094, ink)
  }
}

function promenade(y: Yard) {
  pier(y, -61, -44, 20, 26)
  pier(y, -78, -61, 16, 30)
  pier(y, -98, -88, 16, 30, 3)
  y.w.ramp(-78, 23, -88, 23, 6, 0, 3)
  const incline = -Math.atan(.3)
  const span = Math.hypot(10, 3)
  y.box(-83 + Math.sin(incline) * .17, 1.5 - Math.cos(incline) * .17, 23, span, .34, 6, steel).rotation.z = incline
  for (const s of [-1, 1]) {
    y.rail(-60.94, 23 + s * 2.91, -44.04, 23 + s * 2.91)
    y.rail(-77.91, 23 + s * 2.91, -88.09, 23 + s * 2.91, 0, 3)
    y.box(-83, 1.51, 23 + s * 2.47, span, .035, .15, amber, true).rotation.z = incline
    for (const x of [-61.08, -77.92, -88.08]) {
      y.rail(x, 23 + s * 3, x, 23 + s * 6.91, x < -80 ? 3 : 0)
    }
    y.rail(-97.91, 23 + s * 6.91, -88.08, 23 + s * 6.91, 3)
    for (const x of [-46.2, -59.9, -77.29, -88.38]) lamp(y, x, 23 + s * 2.45, x < -80 ? 3 : 0)
  }
  y.rail(-97.91, 16.09, -97.91, 29.91, 3)
  y.rail(-77.92, 29.91, -61.08, 29.91)
  y.rail(-77.92, 16.09, -67, 16.09)
  for (let i = 0; i < 14; i++) {
    const u = (i + .5) / 14
    y.box(-78 - 10 * u, 3 * u + .009, 23, .112, .021, 4.32, pearl).rotation.z = incline
  }
  y.box(-46.2, 3.09, 23, .18, 1.04, 4.64, ink)
  y.sign(-46.1, 3.09, 23, 4.49, .96, Math.PI / 2, 'WEST LIGHT', 'LOOKOUT     /     SUNSET WALK', '01')
  for (const x of [-67, -70.5, -74]) bench(y, x, 28.87, -1)
  crate(y, -76.7, 17.66, 0, sea)
  crate(y, -75.18, 17.66, 0, rust)
  crate(y, -75.18, 17.66, .844, sea)
  telescope(y, -97.1, 18.33)
  telescope(y, -97.1, 27.6)
  beacon(y)
}

export function buildHarbor(w: World) {
  const y = new Yard(w)
  ferry(y)
  wheel(y)
  market(y)
  promenade(y)
  traffic(y)
  northBerth(y)
}
