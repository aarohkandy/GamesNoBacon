import { Group } from 'three'
import {
  type Kit, ink, night, sea, glass, ivory, brass, copper, orange,
  mint, honey, gray, dark, tau, west, east, north,
} from './districtKit'

/** Finely stepped ferry-clock tower on the east edge of Tide Plaza. */
export function tideTower(k: Kit) {
  const { w, box, wall, cyl, beam, halo, panel, pillar, poster, rng } = k
  // Ticket concourse. The concave arcade under the marquee stays walkable.
  wall(24.5, 2.9, 24, 10.6, 17.6, ivory)
  for (const [y, h, c] of [[0.57, 1.11, ink], [2.67, 2.92, glass], [4.62, 0.53, brass],
    [5.29, 0.35, orange], [7.81, 2.51, glass], [10.41, 0.72, sea], [10.88, 0.21, brass]]) {
    box(24.5, y, 2.9, 24.19, h, 17.81, c)
  }
  for (let i = 0; i <= 9; i++) {
    const x = 13.1 + i * 2.54
    box(x, 5.35, 11.92, 0.22, 9.87, 0.38, i % 3 === 0 ? brass : ivory)
    box(x, 8.02, -6.06, 0.25, 3.66, 0.28, ink)
    if (i < 9) {
      k.pane(x + 1.27, 2.65, 11.829, 2.29, 2.79, 0, [2, 6, 5, 1, 4, 7, 3, 2, 0][i])
      k.pane(x + 1.27, 7.83, 11.915, 2.24, 2.37, 0, [0, 3, 4, 0, 1, 2, 0, 5, 4][i])
    }
    if (i !== 0 && i % 3 === 0) poster(i === 3 ? 'directory' : 'poster', x - 1.24, 2.39, 11.93, 0, 1.27)
    if (i % 3 === 1) box(x + 1.27, 7.83, 11.84, 2.25, 2.3, 0.085, 0xe99952, true)
  }
  for (const z of [-4.96, -1.25, 2.45, 6.15, 9.85]) {
    box(36.75, 5.23, z, 0.36, 10.41, 0.46, sea)
    box(12.25, 5.23, z, 0.36, 10.41, 0.46, sea)
  }
  for (const x of [19.9, 26.91, 33.92]) pillar(x, 15.42, 4.31, sea, 0.31)
  box(24.42, 4.33, 13.79, 24.99, 0.59, 5.34, ink)
  box(24.42, 4.62, 13.79, 25.22, 0.19, 5.48, brass)
  box(24.42, 4.8, 13.79, 25.38, 0.16, 5.57, orange)
  for (let i = 0; i < 11; i++) box(14.38 + i * 2.05, 4.013, 15.1, 1.07, 0.08, 0.67, honey, true)
  box(26.97, 5.94, 12.18, 11.86, 2.12, 0.26, ink)
  panel('transit', 26.97, 5.94, 12.33, 11.61, 1.95)
  // A rounded glass corner and precise tangent panels below the clock.
  const x = 12.21
  const z = 7.87
  const r = 4.28
  const bands = 6
  for (let i = 0; i < bands; i++) {
    const half = Math.sqrt(1 - ((i + 0.5) * 2 / bands - 1) ** 2) * r
    w.solid(x, z + ((i + 0.5) * 2 / bands - 1) * r, half * 2, r * 2 / bands, 0, 10)
  }
  cyl(x, 5.19, z, r, 10.35, sea, 32)
  for (const [y, h, c, radius] of [[0.5, 0.99, ink, 4.31], [2.5, 2.81, glass, 4.32], [4.26, 0.39, honey, 4.46],
    [4.76, 0.58, ink, 5.04], [5.18, 0.23, brass, 5.14], [5.49, 0.38, orange, 4.94], [7.72, 2.46, glass, 4.32],
    [9.5, 0.71, ivory, 4.52], [10.01, 0.22, brass, 4.71], [10.31, 0.37, orange, 4.55]]) {
    cyl(x, y, z, radius, h, c, 32, c === honey)
  }
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 4 + i * tau / 24
    const px = x - Math.sin(a) * 4.34
    const pz = z + Math.cos(a) * 4.34
    if (i < 12) {
      const yaw = -a - Math.PI / 24
      const wx = x + Math.sin(yaw) * 4.334
      const wz = z + Math.cos(yaw) * 4.334
      k.pane(wx, 2.5, wz, 1.074, 2.77, yaw, [2, 3, 5, 7, 4, 1, 6, 1, 5, 0, 4, 3][i])
      k.pane(wx, 7.72, wz, 1.074, 2.35, yaw, [3, 4, 6, 6, 1, 0, 2, 5, 7, 6, 4, 1][i])
      for (const y of [1.23, 3.61, 8.58]) {
        box(wx, y, wz, 1.117, 0.052, 0.061, y === 1.23 ? brass : ink).rotation.y = yaw
      }
    }
    box(px, 2.63, pz, 0.15, 3.38, 0.17, brass).rotation.y = -a
    box(px, 7.64, pz, 0.19, 3.12, 0.23, i % 2 ? ivory : brass).rotation.y = -a
  }
  // A pair of enamel direction plaques set tangentially against the rotunda.
  for (const a of [-Math.PI / 6, -Math.PI * 5 / 12]) {
    const nx = Math.sin(a)
    const nz = Math.cos(a)
    box(x + nx * 4.53, 2.38, z + nz * 4.53, 1.82, 1.82, 0.17, brass).rotation.y = a
    panel('wave', x + nx * 4.632, 2.38, z + nz * 4.632, 1.73, 1.73, a)
  }
  box(x, 14.82, z, 7.71, 9.47, 7.48, ivory)
  box(x, 16.58, z, 6.29, 12.96, 6.03, sea)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const h = 9.61 + i * 1.07
      box(x + s * (3.75 - i * 0.42), 10.52 + h / 2, z + 3.8, 0.27, h, 0.46, i === 1 ? brass : sea)
      box(x - 3.91, 10.52 + h / 2, z + s * (3.52 - i * 0.42), 0.41, h, 0.27, i === 1 ? brass : sea)
    }
  }
  for (const [y, size, color] of [[19.8, 7.76, ink], [20.15, 7.66, brass], [22.94, 7.08, ivory], [23.2, 7.23, brass],
    [23.53, 6.65, sea], [24.07, 5.79, orange], [24.63, 4.93, ink], [25.17, 3.89, ivory], [25.73, 2.75, brass]]) {
    box(x, y, z, size, 0.56, size, color)
  }
  for (let i = -2; i <= 2; i++) {
    box(x + i * 1.06, 21.58, z + 3.06, 0.55, 1.8, 0.18, honey, true)
    box(x - 3.18, 21.58, z + i * 1.06, 0.18, 1.8, 0.55, honey, true)
  }
  cyl(x, 26.81, z, 0.84, 1.83, glass, 16)
  cyl(x, 27.2, z, 0.9, 0.37, mint, 16, true)
  cyl(x, 29.52, z, 0.11, 4.36, ink, 8, false, 0.5)
  cyl(x, 31.75, z, 0.12, 0.24, orange, 8, true)
  // Clock dial sits flush on a square enamel surround.
  box(x, 15.48, z + 3.845, 5.23, 5.23, 0.24, ink)
  panel('clock', x, 15.48, z + 3.982, 5.18, 5.18)
  box(x - 3.94, 15.48, z, 0.24, 5.23, 5.23, ink)
  panel('clock', x - 4.078, 15.48, z, 5.18, 5.18, west)
  // A pair of long second hands share one oscillator behind the cladding.
  for (const heading of [0, west]) {
    const dial = new Group()
    dial.name = 'Tide Tower / clock'
    dial.position.set(x + Math.sin(heading) * 4.099, 15.48, z + Math.cos(heading) * 4.004)
    dial.rotation.y = heading
    const hand = box(0, 0.786, 0, 0.059, 2.52, 0.037, orange, true)
    hand.castShadow = false
    const spindle = new Group()
    spindle.add(hand)
    dial.add(spindle)
    w.scene.add(dial)
    w.animate(t => { spindle.rotation.z = -Math.floor(t + 26) * tau / 60 })
  }
  const bladeX = 7.89
  const bladeZ = 12.33
  for (const y of [6.32, 9.68]) {
    beam([bladeX, y, bladeZ], [11.23, y, 10.44], 0.12, ink)
    beam([bladeX, y, bladeZ], [8.86, y + 0.8, 9.6], 0.091, brass)
  }
  box(bladeX, 8.03, bladeZ, 2.35, 5.52, 0.54, ink)
  panel('tower', bladeX, 8.03, bladeZ + 0.287, 2.21, 5.36)
  panel('tower', bladeX, 8.03, bladeZ - 0.287, 2.21, 5.36, north)
  for (const side of [-1, 1]) {
    box(bladeX + 1.19 * side, 8.03, bladeZ, 0.08, 5.61, 0.59, honey, true)
    for (let i = 0; i < 3; i++) box(bladeX + side * (1.64 - i * 0.15), 10.44 - i * 0.29, bladeZ, 1.02 - i * 0.29, 0.12, 0.46, brass)
  }
  for (const side of [-1, 1]) {
    k.pool(bladeX + side * 1.17, 8.03, bladeZ + 0.34, 1.27, 4.32, 0xff9b4a, 0.22, true)
  }
  k.pool(8.26, 0.046, 12.58, 4.73, 4.11, 0xff9c52, 0.178)
  for (const dx of [19.31, 23.52, 27.61, 31.84]) k.pool(dx, 0.049, 14.78, 3.12, 2.76, 0xffc676, 0.15)
  // Roof equipment is visible from Sky Garden.
  for (let i = 0; i < 4; i++) {
    const dx = 19.83 + i * 4.26
    box(dx, 11.53, 1.33, 3.03, 1.35, 4.83, gray)
    cyl(dx, 12.27, 1.33, 1.24, 0.27, night, 12)
    halo(dx, 12.43, 1.33, 1.09, 0.08, copper, false, 12)
    box(dx, 12.45, 1.33, 0.24, 0.07, 1.99, dark).rotation.y = rng() * Math.PI
  }
}

/** A freight depot wraps a small, hidden arcade court west of the avenue. */
export function depots(k: Kit) {
  const { box, wall, panel, pillar, beam, poster, cyl, shade, rng } = k
  function hall(x: number, z: number, width: number, depth: number, h: number, trim: number) {
    wall(x, z, width, h, depth, dark)
    box(x, 0.58, z, width + 0.13, 1.16, depth + 0.13, ink)
    box(x, h - 1.82, z, width + 0.25, 1.83, depth + 0.25, glass)
    box(x, h + 0.15, z, width + 0.61, 0.38, depth + 0.61, trim)
    box(x, h + 0.48, z, width + 0.75, 0.18, depth + 0.75, ink)
    box(x, h - 2.87, z, width + 0.44, 0.22, depth + 0.44, ivory)
    for (const s of [-1, 1]) {
      const faceX = x + s * (width / 2 + 0.14)
      const faceZ = z + s * (depth / 2 + 0.14)
      const nx = Math.max(2, Math.round(width / 3.22))
      const nz = Math.max(2, Math.round(depth / 3.22))
      for (let i = 0; i <= nx; i++) {
        const xx = x - width / 2 + i * width / nx
        box(xx, h / 2, faceZ, 0.23, h, 0.32, trim)
        if (i < nx) {
          k.pane(xx + width / nx / 2, 2.72, faceZ + s * 0.125, width / nx - 0.81, 1.44, s > 0 ? 0 : north, [0, 6, 3, 4, 7][i % 5])
          box(xx + width / nx / 2, 2.46, faceZ, width / nx - 0.48, 2.21, 0.09, ink)
          box(xx + width / nx / 2, 2.72, faceZ + s * 0.06, width / nx - 0.76, 1.48, 0.08, rng() > 0.73 ? 0xce8a52 : glass)
        }
      }
      for (let i = 0; i <= nz; i++) {
        const zz = z - depth / 2 + i * depth / nz
        box(faceX, h / 2, zz, 0.32, h, 0.23, trim)
        if (i < nz) {
          k.pane(faceX + s * 0.166, 3.21, zz + depth / nz / 2, depth / nz - 0.71, 1.42, s > 0 ? east : west, [4, 6, 0, 3, 6, 2][i % 6])
          box(faceX, 2.71, zz + depth / nz / 2, 0.17, 3.17, depth / nz - 0.47, ink)
          box(faceX + s * 0.11, 3.21, zz + depth / nz / 2, 0.07, 1.44, depth / nz - 0.68, glass)
          box(faceX + s * 0.13, 1.44, zz + depth / nz / 2, 0.09, 0.081, depth / nz - 0.73, brass)
        }
      }
    }
  }
  hall(-14.52, -48.54, 11.79, 28.54, 9.21, sea)
  hall(-25.13, -40.23, 9.36, 11.91, 6.89, copper)
  hall(-25.12, -59.37, 9.38, 6.93, 7.16, orange)
  for (let i = 0; i < 6; i++) {
    const z = -35.7 - i * 4.52
    box(-14.52, 10.76, z - 0.81, 12.51, 0.22, 4.78, glass).rotation.x = -0.36
    box(-14.52, 10.72, z + 1.44, 12.35, 1.77, 0.17, sea)
    for (let j = 0; j < 4; j++) box(-19.04 + j * 3.04, 10.77, z + 1.56, 2.56, 1.34, 0.095, j % 2 ? 0xbc8d62 : 0x86b7ae)
  }
  box(-14.52, 5.04, -33.87, 10.3, 2.15, 0.38, ink)
  panel('freight', -14.52, 5.04, -33.659, 10.12, 1.97)
  box(-7.88, 5.29, -48.52, 1.94, 0.24, 27.93, orange)
  for (const z of [-36.1, -43.6, -51.09, -58.54]) {
    beam([-8.52, 6.91, z], [-7.14, 5.33, z], 0.06, brass)
    box(-7.86, 5.12, z, 0.57, 0.11, 2.21, honey, true)
  }
  box(-8.21, 6.82, -48.12, 0.38, 1.94, 11.18, ink)
  panel('freight', -7.997, 6.82, -48.12, 10.98, 1.76, east)
  // A glazed canopy spans the minor court, with old route posters tucked below.
  for (const x of [-29.24, -25.59, -21.94]) {
    box(x, 5.41, -51, 3.53, 0.12, 9.72, glass)
    box(x - 1.78, 5.26, -51, 0.18, 0.25, 9.72, brass)
  }
  for (const z of [-46.85, -55.13]) pillar(-29.47, z, 5.37, brass, 0.23)
  for (const z of [-53.62, -51, -48.38]) poster(z === -51 ? 'directory' : 'orbits', -20.91, 2.31, z, west, 1.85)
  for (const x of [-28.12, -22.84]) {
    wall(x, -54.62, 1.72, 1.36, 1.4, copper)
    shade(x, -54.62, 1.83, 1.49)
    for (const side of [-1, 1]) box(x + side * 0.51, 0.69, -54.62, 0.13, 1.4, 1.43, ink)
  }
  // A low industrial strip leaves both transverse approaches to Sky Garden open.
  hall(22.5, -68.42, 22.82, 5.15, 7.03, sea)
  hall(23.6, -85.76, 25.12, 8.57, 8.68, copper)
  hall(22.34, 40.93, 27.5, 11.52, 8.02, sea)
  for (const [x, z, h] of [[29.42, -85.82, 8.84], [28.83, 41.73, 8.2], [-23.66, -40.18, 7.22]]) {
    for (const offset of [-1.48, 1.48]) {
      cyl(x + offset, h + 2.4, z, 1.29, 4.82, ivory, 16)
      for (const y of [0.58, 3.42, 4.86]) cyl(x + offset, h + y, z, 1.34, 0.37, orange, 16)
      cyl(x + offset, h + 5.27, z, 1.32, 0.58, ink, 16, false, 0.42)
    }
  }
}

/** The open lattice at the north end frames the horizon and terminal. */
export function northGate(k: Kit) {
  const { wall, box, beam, panel, cyl } = k
  for (const side of [-1, 1]) {
    const x = side * 8.4
    wall(x, -95.7, 3.13, 12.82, 4.11, ink)
    for (let i = -1; i <= 1; i++) {
      const height = 14.28 - Math.abs(i) * 1.37
      box(x + i * 0.94, height / 2, -93.49, 0.77, height, 0.71, i ? sea : ivory)
      box(x + i * 0.94, height / 2 + 1.2, -93.08, 0.12, height - 3.21, 0.13, i ? brass : mint, !i)
    }
    cyl(x, 14.34, -95.47, 0.61, 3.27, brass)
    cyl(x, 16.19, -95.47, 0.49, 0.86, honey, 12, true)
    beam([x, 4.68, -95.72], [x * 0.51, 8.6, -95.72], 0.32, brass)
  }
  for (const y of [8.53, 10.62]) {
    box(0, y, -95.71, 18.4, 0.5, 2.2, sea)
    box(0, y - 0.22, -94.58, 18.4, 0.09, 0.09, mint, true)
  }
  for (let i = 0; i < 10; i++) beam([-8 + i * 1.6, i % 2 ? 10.62 : 8.53, -95.74], [-6.4 + i * 1.6, i % 2 ? 8.53 : 10.62, -95.74], 0.19, copper)
  box(0, 9.5, -94.34, 10.88, 2.45, 0.51, ink)
  panel('north', 0, 9.5, -94.062, 10.52, 2.14)
}
