import { amber, bronze, glass, ice, ink, light, mint, pearl, rust, sea, steel, Yard } from './harborKit'

/** Northern container berth, well past the playable promenade. */
export function northBerth(y: Yard) {
  y.box(-77, -.47, -141, 68, 3.62, 21, steel)
  y.box(-77, 1.39, -141, 68.4, .21, 21.12, bronze)
  for (let i = 0; i < 17; i++) {
    const x = -109 + i * 4
    y.box(x, -.08, -130.32, 1.12, 3.23, .59, ink)
    y.box(x, 1.68, -130.31, .86, .26, .53, amber, true)
  }

  function gantry(x: number, height: number, outreach: number, accent: number) {
    // Open cable webs preserve the light behind the skyline.
    for (const s of [-1, 1]) {
      const baseX = x + s * 4.2, beamX = x + s * 1.63
      for (const d of [-1, 1]) {
        const z = -139 + d * 5.18
        y.box(baseX, 2.39, z, 1.72, 1.89, 2.86, steel)
        y.beam([baseX, 2.82, z], [beamX, height, z + d * .63], .56, accent, false, 5)
        y.beam([baseX, 3.14, z], [beamX, height, -139 - d * 5.62], .17, steel)
      }
      y.box(baseX, 3.23, -139, .89, .56, 12.72, steel)
      y.box(beamX, height, -139 + (outreach - 13) / 2, .78, 1.17, outreach + 13, accent)
      y.beam([beamX, height, -145], [beamX, height + 8, -136], .39, accent)
      y.beam([beamX, height, -132.9], [beamX, height + 8, -136], .39, pearl)
      for (const dz of [outreach, outreach * .62, -12.94]) {
        y.beam([beamX, height + 8, -136], [beamX, height + .45, -139 + dz], .079, ink)
      }
      y.post(beamX, height + 8.48, -136, .196, .64, 0xff694c, true)
      y.box(beamX, height - .63, -133, .21, .24, 20.64, amber, true)
      for (let i = 0; i < 4; i++) {
        y.box(beamX, height, -139 + outreach - .95 - 1.19 * i, .81, 1.19, .48, pearl)
      }
    }
    y.box(x, height + 8, -136, 3.43, .55, .66, accent)
    y.box(x, height + 1.49, -149, 5.72, 3.06, 5.14, steel)
    y.box(x, height + 3.03, -149, 5.86, .33, 5.33, pearl)
    y.box(x, height - 1.42, -131, 2.91, 2.82, 3.03, pearl)
    y.box(x, height - 1.32, -130.87, 2.99, 1.18, 3.04, glass)
    y.box(x, height - .71, -129.34, 2.21, .12, .2, light, true)
    y.box(x, height - .6, -124.44, 4.24, 1.02, 2.21, ink)
    for (const s of [-1, 1]) {
      y.beam([x + 1.38 * s, height - .69, -124.44], [x + 2.14 * s, 9.61, -124.44], .07, steel)
    }
    y.box(x, 9.41, -124.44, 5.86, .52, 2.34, bronze)
    y.box(x, 9.13, -123.23, 3.2, .16, .13, ice, true)
  }
  gantry(-58, 14.8, 22.3, rust)
  gantry(-86.5, 17.38, 25.8, bronze)

  y.hull(-75.4, .08, -124.26, 55.24, 5.15, 10.07, 4.62, ink, .91)
  y.hull(-75.4, 1.48, -124.26, 55, .31, 9.91, 4.52, rust)
  y.hull(-75.4, 2.69, -124.26, 55.45, .31, 10.24, 4.64, sea)
  const colors = [sea, rust, mint, steel, bronze, pearl, ink]
  for (let col = 0; col < 6; col++) {
    for (let row = 0; row < 3; row++) {
      const n = 1 + ((row + 3 * col) % 4 ? 1 : 0)
      for (let level = 0; level < n; level++) {
        const x = -94.5 + col * 6.47, z = -126.97 + row * 2.71
        const h = 4.02 + level * 2.39
        const color = colors[(col * 2 + row + level * 4) % colors.length]
        y.box(x, h, z, 6.37, 2.32, 2.61, color)
        if (row === 2) {
          for (let i = 0; i < 9; i++) y.box(x - 2.85 + i * .71, h, z + 1.32, .085, 2.19, .09, steel)
          y.box(x, h, z + 1.38, 1.33, .51, .064, pearl)
        }
      }
    }
  }
  y.hull(-54.07, 5.61, -124.26, 7.34, 5.75, 7.05, 1.12, pearl)
  y.hull(-54.07, 8.34, -124.26, 8.24, 1.68, 8.12, 1.34, glass, .85)
  y.hull(-54.07, 9.36, -124.26, 8.55, .41, 8.49, 1.42, sea)
  y.post(-54.07, 11.28, -124.26, .163, 3.86, ink)
  y.post(-54.07, 13.26, -124.26, .225, .37, light, true)
}
