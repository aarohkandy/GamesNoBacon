import { Group } from 'three'
import {
  type Kit, ink, night, sea, jade, glass, ivory, white, brass, copper, rust, orange,
  mint, honey, gray, dark, tau, west, east, north,
} from './districtKit'

/** The four entrances share an unobstructed cross aisle through the stalls.
 * A raised, curved barrel vault gives the market a silhouette from the ferry. */
export function market(k: Kit) {
  const { box, wall, beam, pillar, cyl, panel, ellipse, shade, poster, rng } = k
  box(-20, 0.006, -16, 20, 0.012, 20, 0x927562)
  for (let i = 0; i <= 10; i++) {
    box(-30 + 2 * i, 0.014, -16, 0.032, 0.003, 20, 0x705744)
    box(-20, 0.014, -26 + 2 * i, 20, 0.003, 0.032, 0x705744)
  }
  for (const x of [-28, -24]) box(x, 0.016, -16, 0.084, 0.004, 20, brass)
  for (const z of [-18, -14]) box(-20, 0.016, z, 20, 0.004, 0.084, brass)

  for (const x of [-29.8, -10.2]) {
    for (const z of [-25.8, -21.5, -19.5, -12.5, -9, -6.2]) {
      pillar(x, z, 4.9, sea, 0.21)
      shade(x, z, 0.68, 0.68)
    }
    box(x, 4.74, -16, 0.54, 0.65, 21.7, ink)
    box(x, 4.45, -16, 0.58, 0.075, 21.7, brass)
    box(x, 4.98, -16, 0.58, 0.075, 21.7, mint, true)
  }
  // A scalloped metal roof with deep structural ribs, alternating skylights,
  // and a continuous luminous ridge. Each bay is tangent to one ellipse.
  const segments = 12
  for (let i = 0; i < segments; i++) {
    const t = Math.PI * i / segments
    const u = Math.PI * (i + 1) / segments
    const x = -20 - 10.65 * Math.cos(t)
    const y = 4.84 + 4.54 * Math.sin(t)
    const nx = -20 - 10.65 * Math.cos(u)
    const ny = 4.84 + 4.54 * Math.sin(u)
    const skylight = i === 4 || i === 7
    const plate = box((x + nx) / 2, (y + ny) / 2, -16, Math.hypot(nx - x, ny - y) + 0.08, 0.17, 21.9,
      skylight ? 0x558d90 : i % 2 === 0 ? sea : glass)
    plate.rotation.z = Math.atan2(ny - y, nx - x)
    for (const z of [-26.85, -21.4, -16, -10.6, -5.15]) {
      beam([x, y - 0.02, z], [nx, ny - 0.02, z], 0.19, z === -26.85 || z === -5.15 ? brass : ink)
    }
    if (skylight) box((x + nx) / 2, (y + ny) / 2 - 0.22, -16, 0.08, 0.11, 21.5, 0xb6f9eb, true)
  }
  for (const z of [-26.86, -5.14]) {
    box(-20, 5.13, z, 21.24, 0.53, 0.4, ink)
    box(-20, 4.82, z, 21.2, 0.11, 0.43, brass)
    for (let i = -4; i <= 4; i++) {
      const h = 3.9 * Math.sqrt(1 - (i * 2.1 / 10.4) ** 2)
      box(-20 + i * 2.1, 5.27 + h / 2, z, 0.17, h, 0.17, brass)
    }
    const face = z < -16 ? -1 : 1
    box(-20, 6.25, z + face * 0.24, 12.4, 2.19, 0.37, ink)
    if (face > 0) k.pool(-20, 6.25, z + 0.47, 8.43, 2.71, 0xff9141, 0.167, true)
    panel('market', -20, 6.25, z + face * 0.45, 12.05, 1.91, face > 0 ? 0 : north)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) box(-20 + side * (7.46 - i * 0.22), 5.8 + i * 0.34, z + face * 0.24, 2.35 - i * 0.44, 0.09, 0.12, honey, true)
    }
  }
  box(-9.83, 4.18, -16, 0.48, 1.52, 8.9, ink)
  panel('market', -9.573, 4.18, -16, 8.57, 1.32, east)
  for (const z of [-20.3, -11.7]) {
    box(-9.43, 4.19, z, 0.18, 1.86, 0.16, honey, true)
  }

  function stall(x: number, z: number, facing: number, kind: 'fish' | 'fruit' | 'coffee' | 'records') {
    const tint = kind === 'fruit' ? orange : kind === 'fish' ? sea : kind === 'coffee' ? rust : dark
    shade(x, z, 4.44, 2.58)
    wall(x, z, 4.3, 0.91, 2.3, tint)
    box(x, 0.94, z, 4.47, 0.15, 2.48, ivory)
    box(x, 0.24, z + facing * 1.157, 4.22, 0.053, 0.043, brass)
    box(x, 0.69, z + facing * 1.157, 4.22, 0.053, 0.043, brass)
    for (const dx of [-2, 2]) {
      cyl(x + dx, 1.95, z - facing * 0.72, 0.07, 2.62, ink, 8)
      cyl(x + dx, 3.43, z - facing * 0.72, 0.103, 0.39, brass, 8)
    }
    for (let i = 0; i < 9; i++) {
      const xx = x + (i - 4) * 0.523
      const color = i % 2 ? white : tint
      box(xx, 3.14, z, 0.522, 0.092, 3.14, color).rotation.x = facing * 0.18
      box(xx, 2.7, z + facing * 1.522, 0.522, 0.34, 0.095, color)
    }
    box(x, 2.66, z + facing * 1.614, 3.37, 0.84, 0.1, brass)
    panel(kind, x, 2.66, z + facing * 1.68, 3.27, 0.73, facing === 1 ? 0 : north)
    box(x, 2.89, z, 3.34, 0.08, 0.24, honey, true)
    for (let j = -1; j <= 1; j++) {
      const xx = x + j * 1.32
      box(xx, 1.11, z, 1.17, 0.22, 1.62, copper)
      if (kind === 'fish') {
        box(xx, 1.225, z, 1.07, 0.045, 1.48, 0xaed8dd)
        for (const offset of [-0.45, 0, 0.45]) {
          ellipse(xx, 1.34, z + offset, 0.44, 0.135, 0.14, 0x79a8b5)
          ellipse(xx - 0.35, 1.34, z + offset, 0.12, 0.16, 0.05, 0xf29365)
          ellipse(xx + 0.26, 1.422, z + offset + 0.067, 0.04, 0.04, 0.04, night)
        }
      } else if (kind === 'fruit') {
        for (let n = 0; n < 12; n++) ellipse(xx + (n % 3 - 1) * 0.31, 1.34 + rng() * 0.08,
          z + (Math.floor(n / 3) - 1.5) * 0.31, 0.165, 0.17, 0.161, [0xffaa31, 0xc6432b, 0x8cad43][j + 1])
      } else if (kind === 'coffee') {
        for (const oz of [-0.42, 0.24]) {
          cyl(xx, 1.49, z + oz, 0.24, 0.56, j === 0 ? ink : ivory)
          cyl(xx, 1.79, z + oz, 0.25, 0.06, brass)
        }
      } else {
        for (let n = 0; n < 8; n++) box(xx, 1.5 + rng() * 0.06, z + n * 0.169 - 0.62,
          0.89, 0.7, 0.112, [ink, burgundy, jade, brass][n % 4]).rotation.x = 0.18
      }
    }
  }
  const burgundy = 0x813634
  stall(-20.5, -10.47, -1, 'fruit')
  stall(-14.55, -11.22, -1, 'coffee')
  stall(-20.4, -21.82, 1, 'fish')
  stall(-14.54, -21.42, 1, 'records')
  // West market picture walls, interrupted by the broad exit to the pier.
  for (const z of [-22.6, -9.25]) {
    wall(-29.82, z, 0.3, 3.1, 5.55, ink)
    for (const delta of [-1.31, 1.31]) poster(delta < 0 ? 'poster' : 'orbits', -29.617, 1.55, z + delta, east, 1.39)
  }
  for (const x of [-25.85, -20, -14.15]) {
    for (const z of [-23.1, -16, -8.9]) {
      const y = x === -20 ? 5.62 : 4.24
      cyl(x, (y + 8.29) / 2, z, 0.033, 8.29 - y, night, 6)
      cyl(x, y, z, 0.54, 0.48, orange, 10, false, 0.46)
      cyl(x, y - 0.26, z, 0.49, 0.058, honey, 10, true)
      k.pool(x, 0.042, z, 3.84, 3.48, 0xffbc68, 0.174)
      k.bulb(x, y - 0.29, z)
      ellipse(x, y - 0.29, z, 0.23, 0.22, 0.23, white, true)
    }
  }
}

/** Archive doors are on the plaza and south sides. The suspended model is
 * above head height, so the mission marker can sit directly below it. */
export function archive(k: Kit) {
  const { box, wall, pillar, beam, halo, cyl, panel, ellipse, poster, shade } = k
  box(23, 0.006, -45.5, 28, 0.012, 23, 0x435562)
  for (let i = 0; i < 7; i++) {
    box(11 + i * 4, 0.014, -45.5, 0.041, 0.003, 22.8, gray)
    box(23, 0.014, -56 + 3.5 * i, 27.7, 0.003, 0.041, gray)
  }
  for (const r of [4.9, 5.1, 6.85]) halo(23, -0.012, -46, r, 0.033, brass, false, 48)
  wall(23, -56.73, 28, 7.01, 0.54, ink)
  wall(36.73, -45.5, 0.54, 7.01, 22.8, ink)
  for (const z of [-39.15, -52.35]) {
    wall(9.27, z, 0.54, 6.81, 9.4, ivory)
    for (const dz of [-3.43, -1.03, 1.37, 3.77]) {
      k.pane(8.919, 3.36, z + dz, 1.7, 5.09, west, dz === -1.03 || dz === 3.77 ? 5 : 2)
      box(8.976, 3.36, z + dz, 0.08, 5.16, 1.75, glass)
      box(8.921, 3.65, z + dz, 0.1, 4.56, 0.09, brass)
      box(8.914, 1.18, z + dz, 0.1, 0.1, 1.72, brass)
    }
  }
  for (const x of [14.17, 31.83]) {
    wall(x, -34.27, 10.34, 6.81, 0.54, ivory)
    for (const dx of [-3.64, -1.2, 1.2, 3.64]) {
      k.pane(x + dx, 3.17, -33.897, 1.83, 5.15, 0, dx === -1.2 || dx === 3.64 ? 3 : 7)
      box(x + dx, 3.17, -33.965, 1.92, 5.21, 0.1, glass)
      box(x + dx, 3.49, -33.89, 0.14, 4.54, 0.11, brass)
      box(x + dx, 1.03, -33.89, 1.86, 0.12, 0.1, brass)
    }
  }
  box(23, 6.94, -45.48, 29.84, 0.8, 24.94, ink)
  for (const [y, c, shrink] of [[6.48, brass, 0], [7.38, ivory, 0.3], [7.61, sea, 0.65], [7.9, brass, 0.95]]) {
    box(23, y, -45.48, 29.94 - shrink, 0.23, 25 - shrink, c)
  }
  box(23, 9.62, -45.5, 23.8, 3.43, 18, glass)
  for (let i = -6; i <= 6; i++) {
    if (i < 6) k.pane(23.93 + i * 1.86, 9.6, -36.48, 1.47, 3.25, 0, i % 3 ? 0 : 1)
    if (i >= -4 && i < 4) k.pane(11.07, 9.6, -44.57 + i * 1.86, 1.47, 3.25, west, i % 3 ? 2 : 3)
    box(23 + i * 1.86, 9.6, -36.31, 0.39, 3.55, 0.52, ivory)
    if (Math.abs(i) < 5) box(10.92, 9.6, -45.5 + i * 1.86, 0.43, 3.55, 0.39, ivory)
  }
  box(23, 11.56, -45.5, 24.78, 0.52, 19.24, ink)
  box(23, 11.88, -45.5, 24.83, 0.15, 19.3, brass)
  for (let i = 0; i < 5; i++) cyl(23, 12.31 + i * 0.63, -46, 7.18 - i * 0.88, 0.79, i % 2 ? sea : glass, 24, false, 0.91)
  cyl(23, 15.61, -46, 1.49, 0.48, brass, 20)
  cyl(23, 16.22, -46, 0.77, 0.84, honey, 16, true)
  cyl(23, 16.74, -46, 1.14, 0.26, ink, 16)

  box(23, 5.44, -33.41, 10.2, 1.98, 0.46, ink)
  panel('archive', 23, 5.44, -33.166, 9.93, 1.91)
  box(8.49, 5.44, -46, 0.46, 1.98, 10.2, ink)
  panel('archive', 8.24, 5.44, -46, 9.93, 1.91, west)
  for (const x of [18.75, 27.25]) pillar(x, -33.16, 5.81, sea, 0.42)
  for (const z of [-41.79, -50.21]) pillar(8.21, z, 5.81, sea, 0.42)
  poster('orbits', 16.77, 2.1, -33.74, 0, 1.54)
  poster('poster', 29.23, 2.1, -33.74, 0, 1.54)

  // The archival shelves use the illustrated spines in the same atlas as signage.
  function shelves(x: number, z: number, yaw: number, n: number) {
    const dx = Math.cos(yaw)
    const dz = -Math.sin(yaw)
    const nx = -dz
    const nz = dx
    const span = 2.94 * n
    wall(x, z, Math.abs(dx * span) + Math.abs(dz * 0.68), 3.68, Math.abs(dz * span) + Math.abs(dx * 0.68), rust)
    shade(x, z, Math.abs(dx * span) + Math.abs(dz * 1.36), Math.abs(dz * span) + Math.abs(dx * 1.36))
    box(x, 3.72, z, span + 0.24, 0.22, 0.99, copper).rotation.y = yaw
    box(x + nx * 0.41, 3.57, z + nz * 0.41, span, 0.049, 0.09, honey, true).rotation.y = yaw
    for (let i = 0; i < n; i++) {
      const d = (i - (n - 1) / 2) * 2.94
      panel('books', x + dx * d + nx * 0.351, 1.92, z + dz * d + nz * 0.351, 2.78, 3.14, yaw)
    }
  }
  shelves(14.43, -55.91, 0, 3)
  shelves(31.5, -55.91, 0, 3)
  shelves(35.87, -46, west, 5)
  shelves(14.33, -35.17, north, 3)
  shelves(31.67, -35.17, north, 3)
  box(23, 3.08, -56.31, 7.06, 5.13, 0.22, brass)
  panel('mountain', 23, 3.08, -56.18, 6.77, 4.88)
  panel('reading', 23, 5.97, -56.41, 6.48, 0.92)
  for (const x of [15.11, 31.39]) {
    for (const z of [-51.74, -40.12]) {
      k.pool(x, 0.047, z, 3.67, 2.96, 0xffca6c, 0.112)
      wall(x, z, 3.75, 0.8, 1.15, ink)
      shade(x, z, 3.85, 1.37)
      box(x, 0.83, z, 3.93, 0.18, 1.36, copper)
      for (let i = 0; i < 3; i++) {
        box(x + 0.98, 0.985 + i * 0.118, z, 0.69, 0.102, 0.49, i === 1 ? orange : sea).rotation.y = 0.21 * i
      }
      const dx = x - 1.22
      cyl(dx, 1.26, z, 0.043, 0.72, brass, 8)
      cyl(dx, 0.964, z, 0.23, 0.091, brass)
      ellipse(dx, 1.58, z, 0.39, 0.23, 0.276, jade)
      box(dx, 1.48, z, 0.59, 0.08, 0.42, honey, true)
    }
  }
  for (const x of [13, 19, 27, 33]) {
    for (const z of [-51, -41]) {
      box(x, 6.36, z, 3.64, 0.17, 0.95, brass)
      box(x, 6.24, z, 3.42, 0.08, 0.76, honey, true)
    }
  }
  for (const r of [2.76, 4.93]) halo(23, 6.15, -46, r, 0.115, brass)
  for (const r of [2.52, 4.7]) halo(23, 6.15, -46, r, 0.072, honey, true)
  for (let i = 0; i < 12; i++) {
    const a = tau * i / 12
    beam([23 + 2.75 * Math.cos(a), 6.2, -46 + 2.75 * Math.sin(a)], [23 + 4.92 * Math.cos(a), 6.2, -46 + 4.92 * Math.sin(a)], 0.059, brass)
  }
  cyl(23, 5.78, -46, 0.046, 1.58, brass)
  ellipse(23, 4.64, -46, 1.09, 1.09, 1.09, 0x52c2c8, true)
  k.pool(23, 0.049, -46, 5.89, 5.89, 0x7bece0, 0.13)
  // The library's mechanical orrery keeps each moon on its own inclined ring.
  // Even at the lowest point the models clear the player and the archivist.
  for (let i = 0; i < 3; i++) {
    const orbit = new Group()
    orbit.name = 'Archive / orbit ' + i
    orbit.position.set(23, 4.63, -46)
    orbit.rotation.set(1.17 + i * 0.33, 0.28, 0)
    const r = 1.47 + 0.44 * i
    const ring = halo(23, 4.63, -46, r, 0.051, i === 1 ? honey : brass, i === 1)
    ring.rotation.copy(orbit.rotation)
    ring.castShadow = false
    const size = [0.137, 0.284, 0.216][i]
    const moon = ellipse(r, 0, 0, size, size, size, [mint, orange, brass][i], i === 0)
    moon.castShadow = false
    orbit.add(moon)
    k.w.scene.add(orbit)
    k.w.animate(t => { orbit.rotation.z = 2.21 * i + t * 0.48 / (1 + i * 0.72) })
  }
}
