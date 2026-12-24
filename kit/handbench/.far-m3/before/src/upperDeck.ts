import { Kit, type Point } from './upperKit'
import type { Boards } from './upperSigns'

// Construction and collision share the same endpoints, including the two grades
// of the lookout path. Sloped rail collision stays close to each local tread.
function rail(k: Kit, a: Point, b: Point) {
  const [x, y, z] = a
  const dx = b[0] - x
  const dy = b[1] - y
  const dz = b[2] - z
  const steps = Math.ceil(Math.hypot(dx, dz) / 3.1)
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    k.block(x + dx * f, y + dy * f + 0.54, z + dz * f, 0.13, 1.08, 0.13, 'navy')
    if (i % 2 === 0) k.block(x + dx * f, y + dy * f + 1.1, z + dz * f, 0.16, 0.09, 0.16, 'warm')
  }
  for (const h of [0.11, 0.55, 1.04]) {
    k.bar([x, y + h, z], [b[0], b[1] + h, b[2]], 0.12, h === 0.11 ? 0.22 : 0.08, h === 1.04 ? 'brass' : 'teal')
  }
  const segments = dy === 0 ? 1 : steps
  for (let i = 0; i < segments; i++) {
    const f = (i + 0.5) / segments
    const rise = Math.abs(dy / segments) / 2
    k.w.solid(x + dx * f, z + dz * f, Math.abs(dx) / segments + 0.14, Math.abs(dz) / segments + 0.14,
      y + dy * f - 0.15 - rise, y + dy * f + 1.13 + rise)
  }
}

function entry(k: Kit, boards: Boards, z: number) {
  k.w.ramp(38, z, 62, z, 7.2, 0, 8)
  k.bar([38, -0.33, z], [62, 7.67, z], 7.2, 0.63, 'ceramic')
  for (const side of [-1, 1]) {
    const edge = z + side * 3.6
    rail(k, [38, 0, edge], [62, 8, edge])
    k.bar([38, -0.48, edge], [62, 7.52, edge], 0.28, 0.96, 'navy')
    k.bar([38, -0.25, edge + 0.15 * side], [62, 7.75, edge + 0.15 * side], 0.07, 0.085, 'ice')
    k.bar([38, 0.014, z + side * 2.88], [62, 8.014, z + side * 2.88], 0.14, 0.02, 'brass')
    for (const x of [46, 54, 61]) {
      const height = (x - 38) / 3
      k.block(x, height / 2 - 1.3, edge, 0.64, height + 1.7, 0.64, 'navy')
      k.bar([x, height - 2.4, edge], [x + 2.4, height - 0.17, edge], 0.33, 0.4, 'teal')
    }
    for (const x of [39, 51, 61]) {
      const base = (x - 38) / 3
      k.wall(x, base + 2.1, edge, 0.42, 4.2, 0.42, 'teal')
      k.block(x - 0.22, base + 2.65, edge, 0.05, 2.25, 0.17, 'warm')
      k.bar([x, base + 3.1, edge], [x, base + 4.25, edge - side * 1.15], 0.25, 0.28, 'brass')
      if (side === 1) k.block(x, base + 4.24, z, 0.43, 0.29, 7.66, 'teal')
    }
  }
  k.block(61.94, 7.97, z, 0.12, 0.06, 7.2, 'brass')
  for (let j = 1; j < 24; j++) {
    k.block(38 + j, j / 3 + 0.012, z, 0.035, 0.025, 5.68, 'seam')
    if (j % 4 === 2) {
      for (const side of [-1, 1]) {
        k.bar([37.54 + j, (j - 0.46) / 3 + 0.035, z + side * 0.78],
          [38.34 + j, (j + 0.34) / 3 + 0.035, z], 0.16, 0.016, 'teal')
      }
    }
  }
  boards.label('SKY GARDEN', z === -20 ? 'SOUTH ASCENT   /   08' : 'NORTH ASCENT   /   08', 38.68, 4.42, z, 5.26, -Math.PI / 2)
  boards.label(z === -20 ? '← OBSERVATORY' : 'OBSERVATORY →', 'SKY GARDEN   /   08', 60.68, 11.83, z, 5.12, -Math.PI / 2, 2)
  boards.label('WATERFRONT', 'DESCENT   /   00', 61.32, 11.83, z, 4.6, Math.PI / 2, 1)
}

function balcony(k: Kit, boards: Boards) {
  const landings = [[-26.8, 8, 6.4], [-48, 12, 12], [-69.2, 8, 6.4]]
  for (const [z, y, depth] of landings) {
    k.w.floor(56, z, 12, depth, y)
    k.block(56, y - 0.47, z, 12, 0.94, depth, 'tile')
    k.block(56, y - 1.07, z, 11.78, 0.32, depth, 'navy')
    rail(k, [50, y, z - depth / 2], [50, y, z + depth / 2])
  }
  rail(k, [62, 12, -54], [62, 12, -42])
  for (const direction of [-1, 1]) {
    const from = -48 + direction * 18
    const to = -48 + direction * 6
    k.w.ramp(56, from, 56, to, 12, 8, 12)
    k.bar([56, 7.67, from], [56, 11.67, to], 12, 0.63, 'tile')
    for (const x of [50, 62]) {
      rail(k, [x, 8, from], [x, 12, to])
      k.bar([x, 7.43, from], [x, 11.43, to], 0.27, 1.13, 'teal')
      k.bar([x, 7.74, from], [x, 11.74, to], 0.3, 0.08, 'warm')
    }
    for (let i = 1; i < 12; i++) k.block(56, 8.019 + i / 3, from - direction * i, 11.84, 0.028, 0.035, 'seam')
    const z = from + direction * 6.4
    k.wall(55, 10.08, z, 0.26, 4.16, 0.26, 'teal')
    boards.label('LOOKOUT', 'PANORAMA   /   12', 55.22, 11.5, z, 3.5, Math.PI / 2, 2)
    // An optical viewer on a swivelling bronze mounting.
    const scopeZ = -48 + direction * 3.6
    k.w.solid(51.65, scopeZ, 0.76, 0.76, 12, 13.65)
    k.drum(51.65, 12.16, scopeZ, 0.27, 0.43, 0.32, 'navy')
    k.drum(51.65, 12.82, scopeZ, 0.11, 0.11, 1.18, 'brass')
    k.stone(51.65, 13.39, scopeZ, 0.28, 0.28, 0.28, 'navy', 1)
    for (const [dx, r, len, paint] of [[0, 0.2, 1.52, 'teal'], [-0.66, 0.255, 0.26, 'brass'],
      [-0.81, 0.19, 0.045, 'pane'], [0.8, 0.11, 0.21, 'navy']] as const) {
      const part = k.drum(51.65 + dx, 13.58 - dx * 0.22, scopeZ, r, r, len, paint)
      part.rotation.z = Math.PI / 2 - 0.216
    }
  }
  for (const z of [-44, -52]) {
    k.bar([61, -2, z], [50.5, 10.92, z], 0.95, 1.15, 'teal')
    k.bar([52, -2, z], [60, 11.15, z], 0.72, 0.85, 'navy')
  }
  k.block(49.93, 11.55, -48, 0.29, 0.87, 12, 'navy')
  k.block(49.76, 11.75, -48, 0.06, 0.12, 12, 'ice')
  k.ring(56, 12.02, -48, 3.4, 0.048, 'brass')
  k.ring(56, 12.02, -48, 3.25, 0.04, 'patina')
}

export function buildDeck(k: Kit, boards: Boards) {
  k.w.floor(80, -48, 36, 84, 8)
  k.block(80, 7.4, -48, 36, 1.2, 84, 'stone')
  k.block(80, 6.5, -48, 35.92, 0.66, 83.8, 'navy')
  k.block(80, 6.77, -48, 36.1, 0.1, 84.12, 'ice')
  for (let j = 0; j < 14; j++) {
    for (let i = 0; i < 6; i++) {
      const x = 65 + i * 6
      const z = -9 - j * 6
      k.block(x, 8.003, z, 5.956, 0.012, 5.956, (i + j) % 3 === 0 ? 'tile' : 'ceramic')
    }
    k.block(80, 5.92, -9 - 6 * j, 35.9, 0.8, 0.82, 'teal')
  }
  for (let z = -12; z >= -84; z -= 12) {
    for (const x of [65, 92]) {
      k.drum(x, 1.55, z, 1.32, 1.98, 8.82, 'navy', 8)
      k.drum(x, 5.24, z, 3.4, 1.3, 1.97, 'teal', 8)
      k.drum(x, 4.2, z, 1.63, 1.63, 0.25, 'brass', 8)
    }
  }
  for (const z of [-6, -90]) rail(k, [62, 8, z], [98, 8, z])
  rail(k, [98, 8, -90], [98, 8, -6])
  for (const [a, b] of [[-90, -79.6], [-66, -30], [-16.4, -6]]) rail(k, [62, 8, a], [62, 8, b])
  for (const z of [-20, -76]) entry(k, boards, z)
  balcony(k, boards)
}
