import { Kit, type Paint, type Point, tau } from './upperKit'
import type { Boards } from './upperSigns'

const cx = 72, cz = -44
const radial = (r: number, a: number, y: number): Point => [cx + r * Math.sin(a), y, cz + r * Math.cos(a)]

function gallery(k: Kit, boards: Boards) {
  k.drum(cx, 8.019, cz, 9.66, 9.66, 0.019, 'teal', 48)
  k.drum(cx, 8.036, cz, 8.2, 8.2, 0.02, 'shadow', 48)
  k.drum(cx, 8.052, cz, 4.18, 4.18, 0.02, 'glass', 48)
  for (const r of [3.1, 4.2, 7.75, 8.21, 9.41]) k.ring(cx, 8.064, cz, r, 0.035, r === 4.2 ? 'ice' : 'brass', 64)
  for (let i = 0; i < 64; i++) {
    const a = tau * i / 64
    k.block(...radial(7.26, a, 8.058), i % 4 ? 0.057 : 0.145, 0.018, i % 4 ? 0.31 : 0.75, i % 4 ? 'brass' : 'lamp', a)
    if (i % 8 === 0) {
      k.block(...radial(5.2, a, 8.061), 0.28, 0.02, 0.28, 'warm', a + Math.PI / 4)
      k.block(...radial(5.86, a, 8.061), 0.035, 0.02, 0.95, 'brass', a)
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8
    const [x, , z] = radial(9, a, 8)
    k.contact(x, 8.07, z, 1.84, 1.84, 0.49)
    k.w.solid(x, z, 1.08, 1.08, 8, 15.3)
    k.drum(x, 8.47, z, 0.55, 0.81, 0.94, 'navy', 8)
    k.drum(x, 11.56, z, 0.42, 0.51, 5.52, 'ceramic', 8)
    k.drum(x, 9.08, z, 0.55, 0.55, 0.19, 'brass', 8)
    k.drum(x, 13.94, z, 1.12, 0.43, 1.49, 'teal', 8)
    k.block(...radial(8.54, a, 11.19), 0.14, 3.86, 0.13, 'warm', a)
    k.block(...radial(9.46, a, 11.19), 0.14, 3.86, 0.13, 'ice', a)
    k.bar(radial(8.9, a, 12.8), radial(6.85, a, 14.86), 0.33, 0.42, 'brass')
    k.bar(radial(2.1, a, 14.97), radial(10.4, a, 14.97), 0.36, 0.42, 'navy')
    k.bar(radial(5, a, 14.73), radial(7.2, a, 14.73), 0.23, 0.05, 'warm')
  }
  for (const side of [1, -1]) {
    const z = cz + side * 8.65
    boards.label('OBSERVATORY', 'MERIDIAN   /   08', cx, 13.5, z, 5.73, side > 0 ? 0 : Math.PI, 2)
    for (const dx of [-2.3, 2.3]) k.block(cx + dx, 14.53, z, 0.08, 0.76, 0.08, 'brass')
  }

  // Star catalogues and the old mechanical registration board inside the east bay.
  k.wall(80.73, 11.5, cz, 0.4, 7, 6.61, 'navy')
  k.block(80.47, 11.57, cz, 0.14, 4.94, 5.76, 'glass')
  boards.label('EPHEMERIS', 'REFERENCE   /   03', 80.24, 13.36, cz, 3.12, -Math.PI / 2)
  for (let i = 0; i < 4; i++) {
    const orbit = k.ring(80.29 - i * 0.025, 11.17, cz, 0.54 + i * 0.32, 0.024, i === 3 ? 'warm' : 'ice', 32)
    orbit.rotation.set(0, -Math.PI / 2, 0)
    const a = 1.3 + 1.9 * i
    k.stone(80.22, 11.17 + Math.sin(a) * (0.54 + i * 0.32), cz + Math.cos(a) * (0.54 + i * 0.32),
      0.095, 0.095, 0.095, 'lamp', 1)
  }
  k.stone(80.17, 11.17, cz, 0.29, 0.29, 0.29, 'warm', 1)
  k.wall(79.85, 8.53, cz, 1.38, 1.06, 5.41, 'teal')
  k.block(79.85, 9.09, cz, 1.48, 0.17, 5.61, 'brass')
  for (const z of [-45.7, -44, -42.3]) {
    k.block(79.75, 9.23, z, 0.79, 0.16, 1.46, 'shadow').rotation.z = 0.17
    for (let i = 0; i < 5; i++) {
      k.block(79.7 + k.random() * 0.17, 9.34, z - 0.45 + 0.22 * i, 0.31, 0.032, 0.07, i === 0 ? 'signal' : 'ice').rotation.z = 0.17
    }
  }
}

function tower(k: Kit) {
  // The observation capsule balances on six twisting, hollow structural ribs.
  const drum = (y: number, top: number, bottom: number, height: number, paint: Paint) =>
    k.drum(cx, y, cz, top, bottom, height, paint, 40)
  drum(15.32, 10.77, 10.77, 0.62, 'navy')
  drum(15.83, 11.28, 10.77, 0.4, 'ceramic')
  drum(16.12, 11.33, 11.33, 0.18, 'ice')
  drum(16.47, 10.33, 11.33, 0.53, 'teal')
  drum(17.92, 4.8, 9.89, 2.37, 'pane')
  drum(19.46, 4.37, 5.22, 0.71, 'brass')
  drum(20.46, 3.5, 4.17, 1.42, 'navy')
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24
    k.bar(radial(10.06, a, 16.77), radial(4.86, a, 19.26), 0.24, 0.24, 'ceramic')
  }
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    const rib = [radial(4.37, a, 18.7), radial(2.33, a + 0.45, 24.5), radial(1.74, a + 1.06, 32.9),
      radial(3.65, a + 1.61, 38), radial(7.45, a + 1.94, 40.01)]
    for (let j = 0; j < rib.length - 1; j++) {
      k.bar(rib[j], rib[j + 1], 0.67, 0.85, i % 2 ? 'teal' : 'cloud')
      const strip = (p: Point): Point => [cx + (p[0] - cx) * 1.31, p[1], cz + (p[2] - cz) * 1.31]
      if (i % 2 === 0) k.bar(strip(rib[j]), strip(rib[j + 1]), 0.11, 0.11, 'warm')
    }
  }
  drum(29.9, 0.27, 0.48, 20.1, 'ice')
  drum(38.49, 3.17, 1.48, 1, 'brass')
  drum(39.97, 9.62, 3.17, 2.01, 'ceramic')
  drum(41.1, 9.81, 9.81, 0.25, 'warm')
  drum(41.49, 9.29, 9.91, 0.54, 'navy')
  drum(42.73, 8.18, 8.93, 2.02, 'glass')
  drum(43.88, 9.42, 9.42, 0.35, 'brass')
  drum(44.38, 5.29, 9.42, 0.69, 'cloud')
  drum(45.38, 3.15, 4.53, 1.42, 'teal')
  for (let i = 0; i < 36; i++) {
    const a = tau * i / 36
    k.bar(radial(9.03, a, 41.72), radial(8.32, a, 43.72), 0.2, 0.27, 'navy')
    if (i % 3 !== 0) {
      const pane = k.block(...radial(8.72, a + tau / 72, 42.54), 1.22, 1.14, 0.12, i % 5 ? 'warm' : 'ice')
      pane.rotation.set(-0.36, a + tau / 72, 0, 'YXZ')
    }
  }
  drum(46.27, 2.22, 3.17, 0.53, 'lamp')
  drum(49.23, 0.51, 2.14, 5.47, 'navy')
  const halo = k.ring(cx, 43.5, cz, 12.5, 0.22, 'brass', 80)
  halo.rotation.set(1.08, 0.18, 0.16)
  const light = k.ring(cx, 43.5, cz, 12.86, 0.154, 'ice', 80)
  light.rotation.copy(halo.rotation)
  for (const y of [51.2, 52, 53.4]) k.ring(cx, y, cz, 0.68, 0.09, 'warm', 16)
}

function orrery(k: Kit) {
  k.drum(cx, 14.82, cz, 3.96, 3.45, 0.46, 'teal', 32)
  k.ring(cx, 14.56, cz, 3.49, 0.101, 'ice')
  k.drum(cx, 13.76, cz, 0.15, 0.105, 1.94, 'brass')
  const system = k.moving(cx, 12.62, cz, () => {
    k.stone(0, 0, 0, 0.81, 0.81, 0.81, 'warm', 2)
    k.ring(0, 0, 0, 0.99, 0.029, 'lamp').rotation.x = 1.12
    for (const [r, slope, p, size, color] of [[1.54, 0.45, 1.84, 0.21, 'ice'],
      [2.31, -0.28, 3.56, 0.32, 'vermilion'], [3.21, 0.18, 5.21, 0.18, 'lamp']] as const) {
      k.ring(0, 0, 0, r, 0.034, 'brass').rotation.x = Math.PI / 2 + slope
      const x = Math.cos(p) * r, y = -Math.sin(p) * r * Math.sin(slope), z = Math.sin(p) * r * Math.cos(slope)
      k.stone(x, y, z, size, size, size, color, 1)
      if (r === 2.31) k.ring(x, y, z, 0.5, 0.047, 'lamp', 24).rotation.x = 1.14
    }
  })
  k.w.animate(t => { system.rotation.y = t * 0.18 })
}

export function buildObservatory(k: Kit, boards: Boards) {
  gallery(k, boards)
  tower(k)
  orrery(k)
}
