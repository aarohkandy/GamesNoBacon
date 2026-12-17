import * as T from 'three'
import { amber, bronze, glass, ice, ink, light, mint, pearl, rust, sea, steel, Yard } from './harborKit'

function terminal(y: Yard) {
  const { w } = y
  w.floor(-51, -74, 14, 9, 0)
  y.box(-51, -.28, -74, 14, .56, 9, steel)
  for (let i = 0; i < 14; i++) {
    y.box(-44.5 - i, -.03, -74, .984, .072, 8.7, i % 3 ? 0x829698 : 0x91a5a1)
  }
  for (const s of [-1, 1]) {
    const z = -74 + 4.33 * s
    y.rail(-57.93, z, -44.05, z)
    y.box(-51, -.05, z, 14, .2, .29, bronze)
    y.box(-51, .008, -74 + s * 1.8, 13.9, .013, .08, light, true)
    y.box(-51, .009, -74 + s * 1.68, 13.9, .012, .05, sea)
    for (const x of [-45.2, -50.8, -56.4]) {
      y.post(x, -1, z, .33, 2.7, ink)
      y.post(x, .28, z, .37, .11, amber, true)
      y.block(x, 1.7, -74 + s * 3.66, .45, 3.4, .48, sea)
      y.box(x, 2.8, -74 + s * 3.65, .51, .45, .52, pearl)
      y.box(x + .24, 1.65, -74 + s * 3.66, .06, 1.55, .145, ice, true)
      y.beam([x, 2.87, -74 + s * 3.65], [x, 4.34, -74 + s * 2.22], .2, pearl)
    }
    y.box(-50.8, 4.31, -74 + s * 2.48, 12.9, .27, .32, sea)
    y.box(-50.8, 4.119, -74 + s * 2.41, 12.5, .14, .1, light, true)
    for (let i = 0; i < 12; i++) {
      y.box(-57.53, .02, -74 + s * (.21 + i * .34), .48, .018, .16, rust).rotation.y = s * .37
    }
  }
  // Louvered canopy and back-lit route board over the gangway.
  for (let i = 0; i < 20; i++) {
    const x = -44.7 - .65 * i
    y.box(x, 4.55, -74, .36, .13, 5.75, i % 5 === 0 ? bronze : pearl).rotation.z = -.24
  }
  y.box(-45.16, 3.72, -74, .29, 1.41, 5.56, ink)
  y.sign(-45, 3.72, -74, 5.33, 1.27, Math.PI / 2, 'MORROW', 'PASSENGER FERRY     /     BOARD HERE', '06')
  for (const i of [-47.4, -51, -54.6]) {
    for (const side of [-1, 1]) {
      y.box(i, .019, -74 + side * .29, .19, .014, .82, pearl).rotation.y = side * .85
    }
  }
}

function cabin(y: Yard) {
  // Forward lounge. The center aisle is open through the full length.
  const z = -83
  y.hull(-65, 3.42, z, 10.22, .39, 10.13, .9, pearl)
  y.hull(-65, 3.14, z, 9.62, .23, 9.67, .65, sea)
  y.block(-65, .51, -87.54, 9.22, 1.02, .26, pearl)
  y.block(-65, 1.99, -87.54, 9.1, 2, .19, glass)
  y.box(-65, 2.96, -87.54, 9.22, .22, .29, pearl)
  for (let i = -2; i <= 2; i++) y.box(-65 + 1.6 * i, 1.97, -87.54, .085, 1.86, .25, steel)
  for (const side of [-1, 1]) {
    const x = -65 + side * 4.49
    y.block(x, .51, z, .24, 1.02, 9, pearl)
    y.block(x, 1.93, z, .16, 1.96, 9, glass)
    y.box(x, 2.94, z, .26, .18, 9, pearl)
    y.box(x, 1.1, z, .32, .125, 9.1, bronze)
    for (let i = 0; i < 6; i++) y.box(x, 2, -87.4 + i * 1.75, .27, 1.89, .103, pearl)
    y.block(-65 + side * 3.14, 1.53, -78.52, 2.9, 3.06, .23, sea)
    y.box(-65 + side * 3.12, 1.8, -78.37, 2.52, 1.34, .12, glass)
    y.box(-65 + side * 1.76, 1.45, -78.39, .094, 2.9, .12, ice, true)
    y.box(-65 + side * 2.69, 2.97, z, .22, .14, 8, light, true)
    y.box(-65 + side * 1.65, .018, z, .075, .018, 8.7, amber, true)
    for (let row = 0; row < 3; row++) {
      const seatX = -65 + side * 3.04, seatZ = -80.42 - row * 2.24
      y.block(seatX, .33, seatZ, 2.05, .66, .72, ink)
      y.box(seatX, .69, seatZ, 2.12, .17, .81, 0xbc6540)
      y.box(seatX, 1, seatZ + .335, 2.13, .9, .19, sea).rotation.x = .15
      for (const offset of [-.52, .52]) {
        y.box(seatX + offset, 1.34, seatZ + .335, .8, .28, .255, mint)
      }
      for (const offset of [-1.015, 0, 1.015]) {
        y.box(seatX + offset, .82, seatZ, .065, .2, .8, bronze)
      }
    }
  }
  y.box(-65, 2.87, -78.49, 3.4, .42, .25, ink)
  y.box(-65, 2.61, -78.48, 3.43, .103, .21, amber, true)
  y.box(-65, 1.7, -87.24, 3.7, 1.24, .35, ink)
  y.sign(-65, 1.7, -87.05, 3.5, 1.04, 0, 'NORTH TIDE', 'PASSENGER LOUNGE     /     DECK 07', '06')
  // A warm cup, an unsent note, and an empty spot across the table.
  y.block(-67.95, .59, -86.72, 1.19, 1.18, .56, ink)
  y.box(-67.95, 1.19, -86.72, 1.88, .087, .85, bronze)
  y.box(-68.27, 1.242, -86.68, .49, .016, .36, pearl).rotation.y = .14
  y.box(-68.3, 1.254, -86.68, .059, .009, .38, rust).rotation.y = .14
  y.post(-67.51, 1.248, -86.73, .207, .031, pearl, false, 12)
  y.post(-67.51, 1.369, -86.73, .123, .21, sea, false, 12)
  y.post(-67.51, 1.475, -86.73, .103, .008, 0x693c30, false, 12)
  y.part(new T.TorusGeometry(.069, .019, 5, 12), sea, -67.374, 1.374, -86.73)
  // Upper pilot house. An inverted taper makes the smoked windows overhang the bridge.
  y.hull(-65, 3.92, -83.7, 8.62, .63, 6, 1.22, sea, 1.05)
  y.hull(-65, 4.99, -83.7, 8.99, 1.63, 6.55, 1.22, glass, .94)
  y.hull(-65, 5.8, -83.7, 9.47, .28, 6.93, 1.3, pearl)
  y.hull(-65, 5.99, -83.7, 8.66, .16, 6.4, 1.2, mint)
  for (const s of [-1, 1]) {
    y.box(-65 + s * 4.4, 4.92, -83.7, .16, 1.67, .15, steel).rotation.z = -.16 * s
    y.post(-65 + s * 3.35, 6.28, -82.07, .15, .56, steel)
    y.post(-65 + s * 3.35, 6.63, -82.07, .16, .19, s > 0 ? ice : 0xff6346, true)
    for (let i = -1; i <= 1; i++) {
      y.box(-65 + i * 2.32, 4.92, -83.7 + s * 3.18, .12, 1.72, .17, pearl).rotation.x = s * .13
    }
  }
  y.post(-65, 7.51, -82.9, .16, 3.19, steel)
  y.post(-65, 9.22, -82.9, .149, .26, amber, true)
  const radar = y.moving('Morrow • rotating marine radar', () => {
    y.box(0, 0, 0, 3.3, .25, .38, pearl)
    y.box(0, .01, .195, 2.85, .08, .03, ice, true)
  })
  radar.position.set(-65, 8.52, -82.9)
  y.w.scene.add(radar)
  y.w.animate(t => { radar.rotation.y = t * 1.8 })
}

function aft(y: Yard) {
  // Twin swept exhaust stacks over the passenger saloon, with a central passage below.
  for (const s of [-1, 1]) {
    const x = -65 + s * 3.33
    y.block(x, 1.63, -64.2, 3.36, 3.26, 7.25, pearl)
    y.box(x, 1.45, -64.2, 3.48, .89, 7.36, sea)
    y.box(x, .37, -64.2, 3.52, .32, 7.42, ink)
    for (let i = -2; i <= 2; i++) {
      const port = y.post(x, 2.11, -64.2 + i * 1.34, .45, 3.54, bronze, false, 12)
      port.rotation.z = Math.PI / 2
      const window = y.post(x, 2.11, -64.2 + i * 1.34, .36, 3.59, glass, false, 12)
      window.rotation.z = Math.PI / 2
    }
    y.hull(x, 3.46, -64.1, 3.92, .42, 7.97, .56, steel)
    y.hull(x, 4.39, -64.14, 2.46, 1.7, 3.77, .6, sea, 1.13).rotation.x = .28
    y.hull(x, 5.39, -63.85, 2.52, .51, 3.96, .5, pearl).rotation.x = .28
    y.hull(x, 5.84, -63.7, 2.51, .48, 3.9, .64, rust).rotation.x = .28
    y.hull(x, 6.14, -63.61, 2.31, .23, 3.6, .65, ink).rotation.x = .28
    for (let i = 0; i < 6; i++) {
      y.box(x, 2.76 - .24 * i, -67.91, 2.59, .113, .17, ink)
    }
    // Lifebuoy on the aft bulkhead.
    const ring = new T.TorusGeometry(.49, .105, 6, 22)
    y.part(ring, rust, x, 1.55, -68.2)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 * i
      y.box(x + .49 * Math.cos(a), 1.55 + .49 * Math.sin(a), -68.2, .23, .18, .224, pearl).rotation.z = a
    }
    for (const z of [-68.25, -77.89]) {
      y.beam([-65 + s * 4, 2.63, z], [-65 + s * 2.97, 4.6, z], .16, pearl)
      y.beam([-65 + s * 2.97, 4.6, z], [-65, 5.15, z], .16, bronze)
    }
    y.beam([-65 + s * 2.91, 4.65, -68.25], [-65 + s * 2.91, 4.65, -77.89], .094, mint)
  }
  y.box(-65, 3.14, -64.4, 3.33, .3, 7.25, sea)
  y.box(-65, 2.94, -64.4, .23, .11, 6.72, light, true)
  y.beam([-65, 5.15, -68.42], [-65, 5.15, -77.9], .1, amber, true)
}

export function ferry(y: Yard) {
  terminal(y)
  const { w } = y
  w.floor(-65, -74, 14, 34, 0)
  w.floor(-65, -74, 8, 40, 0)
  // Approximate the chamfers with small steps in collision space.
  for (const s of [-1, 1]) for (let i = 1; i < 6; i++) {
    w.floor(-65, -74 + s * (17 + i * .5 - .25), 14 - i, .5, 0)
  }
  y.hull(-65, -1.52, -74, 14, 2.84, 40, 3, sea, .79)
  y.hull(-65, -.59, -74, 13.83, .11, 39.22, 3.06, rust)
  y.hull(-65, -.26, -74, 14.19, .34, 40.21, 3.09, ink)
  y.hull(-65, -.056, -74, 14, .112, 40, 3, 0xc0ae92)
  y.box(-65, .006, -74, 3.24, .012, 32, 0x7c9090)
  for (const s of [-1, 1]) {
    const x = -65 + 6.87 * s
    if (s === -1) y.rail(x, -90.93, x, -57.07)
    else {
      y.rail(x, -90.93, x, -78.35)
      y.rail(x, -69.65, x, -57.07)
    }
    y.box(-65 + s * 5.7, .016, -74, .12, .014, 32, pearl)
    for (const d of [-1, 1]) {
      const end = -74 + d * 19.87
      y.rail(x, -74 + d * 16.93, -65 + 3.93 * s, end)
      y.rail(-65, end, -65 + 3.93 * s, end)
      const cleatX = -65 + 2.9 * s, cleatZ = -74 + 18.65 * d
      y.block(cleatX, .19, cleatZ, 1.1, .38, .59, steel)
      y.box(cleatX, .46, cleatZ, 1.37, .16, .4, bronze)
    }
    for (const z of [-86.7, -83.65, -65.4, -61.2]) {
      y.post(-65 + 7.1 * s, -.84, z, .27, 1.29, ink)
      y.post(-65 + 7.1 * s, -.49, z, .281, .127, rust)
    }
  }
  cabin(y)
  aft(y)
}
