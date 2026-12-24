import { Kit, tau } from './upperKit'
import type { Boards } from './upperSigns'

function dispatch(k: Kit, boards: Boards) {
  // Open arches on three sides keep the dispatch room on the pedestrian loop.
  k.block(90, 8.033, -62, 12.8, 0.045, 13.9, 'glass')
  for (const x of [83.7, 96.3]) {
    for (const z of [-68.7, -55.3]) {
      k.wall(x, 10.56, z, 0.53, 5.12, 0.53, 'navy')
      k.block(x - 0.28, 10.56, z, 0.055, 4.16, 0.24, 'warm')
    }
  }
  for (const z of [-68.7, -55.3]) {
    for (const x of [85.82, 94.18]) {
      k.wall(x, 8.65, z, 4.1, 1.3, 0.42, 'ceramic')
      k.block(x, 9.32, z, 4.1, 0.12, 0.57, 'brass')
      k.block(x, 12.28, z, 4.1, 0.83, 0.43, 'teal')
      for (const off of [-1.86, 0, 1.86]) k.wall(x + off, 10.57, z, 0.13, 2.68, 0.29, 'navy')
    }
    k.block(90, 12.62, z, 12.8, 0.8, 0.59, 'ceramic')
    k.block(90, 12.25, z, 4.05, 0.12, 0.62, 'warm')
  }
  for (const [z, length] of [[-66.13, 5.25], [-57.62, 4.75]]) {
    k.wall(83.7, 10.45, z, 0.45, 4.9, length, 'teal')
    k.block(83.45, 10.4, z, 0.08, 2.51, 4.21, 'navy')
    for (let i = 0; i < 6; i++) {
      k.block(83.38, 10.4, z - 1.71 + i * 0.68, 0.08, 2.2, 0.46, i === 4 ? 'warm' : 'pane')
    }
    k.block(83.4, 8.41, z, 0.23, 0.82, length, 'ceramic')
  }
  k.wall(96.26, 10.35, -62, 0.48, 4.7, 13.4, 'teal')
  k.block(90, 12.98, -62, 14.31, 0.42, 15.46, 'navy')
  k.block(90, 13.24, -62, 14.44, 0.14, 15.58, 'warm')
  k.block(90, 13.51, -62, 14.6, 0.44, 15.64, 'ceramic')
  k.block(90, 13.86, -62, 12.5, 0.34, 13.28, 'teal')
  boards.label('DISPATCH', 'SKY RAIL   /   04', 83.07, 12.54, -61.74, 5, -Math.PI / 2, 1)
  for (const z of [-65.4, -58.6]) {
    k.block(90, 12.69, z, 9.6, 0.19, 0.52, 'teal')
    k.block(90, 12.56, z, 9.42, 0.07, 0.27, 'lamp')
    k.block(90, 8.067, z, 12.4, 0.012, 0.081, 'brass')
    k.wall(84.66, 8.54, z, 0.89, 1.08, 3.84, 'wood')
    for (let i = 0; i < 4; i++) {
      const pos = z - 1.39 + i * 0.91
      k.block(85.11, 8.62, pos, 0.07, 0.72, 0.8, 'clay')
      k.block(85.16, 8.82, pos, 0.07, 0.05, 0.33, 'brass')
      for (let j = 0; j < 3; j++) {
        k.block(84.72 + k.random() * 0.12, 9.12 + j * 0.108, pos, 0.45, 0.095, 0.6,
          j === 1 ? 'ceramic' : k.random() < 0.5 ? 'vermilion' : 'teal', k.random() * 0.3)
      }
    }
  }
  // A brass clock and illuminated route diagram above the operator's desk.
  boards.label('SOUND LOOP', 'TRAFFIC CONTROL   /   17', 95.81, 11.86, -61.9, 4.06, -Math.PI / 2, 0)
  k.block(95.89, 10.28, -62, 0.11, 1.88, 7, 'shadow')
  k.block(95.8, 10.28, -62, 0.055, 0.095, 6.17, 'ice')
  for (let i = 0; i < 7; i++) {
    const z = -65 + i
    k.stone(95.72, 10.28, z, 0.096, 0.13, 0.13, i === 2 ? 'signal' : 'lamp', 1)
    k.block(95.78, i % 2 ? 10.71 : 9.85, z, 0.045, 0.1, 0.56, 'warm')
  }
  k.wall(94.71, 8.58, -62, 1.54, 1.16, 7.92, 'navy')
  k.block(94.71, 9.22, -62, 1.75, 0.15, 8.07, 'clay')
  for (const z of [-64, -60]) {
    k.block(94.3, 9.36, z, 0.52, 0.16, 1.38, 'shadow')
    for (let i = 0; i < 5; i++) k.block(94.3, 9.46, z - 0.52 + i * 0.26, 0.21, 0.06, 0.13, i === 1 ? 'signal' : 'ice')
  }
  k.drum(95.88, 10.69, -67, 0.97, 0.97, 0.28, 'brass', 24).rotation.z = Math.PI / 2
  k.drum(95.71, 10.69, -67, 0.85, 0.85, 0.08, 'lamp', 24).rotation.z = Math.PI / 2
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    k.block(95.64, 10.69 + Math.cos(a) * 0.71, -67 + Math.sin(a) * 0.71, 0.03, 0.15, 0.051, 'navy').rotation.x = a
  }
  k.bar([95.6, 10.69, -67], [95.6, 11.03, -67.41], 0.05, 0.07, 'navy')
  k.bar([95.6, 10.69, -67], [95.6, 10.92, -66.68], 0.07, 0.084, 'navy')
}

function railCar(k: Kit) {
  const x = 90
  k.block(x, 20.68, -45, 1.08, 0.71, 163.6, 'navy')
  for (const side of [-1, 1]) {
    k.block(x + side * 0.44, 20.27, -45, 0.24, 0.16, 163.6, 'brass')
    k.block(x + side * 0.55, 20.67, -45, 0.035, 0.1, 163.6, 'ice')
  }
  for (const z of [-126, -83, -32, 5, 36]) {
    const base = z < -6 && z >= -90 ? 8 : -2
    k.wall(x + 4.8, (base + 22) / 2, z, 1.25, 22 - base, 1.24, 'navy')
    k.block(x + 4.8, base + 1.5, z, 1.47, 3, 1.49, 'teal')
    k.bar([x + 4.8, 17, z], [x + 0.2, 21.67, z], 0.42, 0.57, 'ceramic')
    k.block(x + 2.06, 21.71, z, 6.72, 0.68, 0.91, 'teal')
    k.block(x, 21.96, z, 1.23, 0.38, 1.1, 'warm')
  }
  const cabin = k.moving(x, 20.19, 0, () => {
    for (const z of [-2.53, 2.53]) {
      k.block(0, -0.23, z, 1.46, 0.47, 1.58, 'navy')
      k.bar([0, -0.31, z], [0, -2.54, z * 0.71], 0.46, 0.55, 'brass')
    }
    k.block(0, -2.53, 0, 3.25, 0.34, 8.13, 'cloud')
    k.block(0, -2.77, 0, 3.13, 0.18, 8, 'ice')
    k.block(0, -3.58, 0, 2.99, 1.49, 7.93, 'glass')
    k.block(0, -4.74, 0, 3.06, 0.93, 8, 'vermilion')
    k.block(0, -5.28, 0, 2.8, 0.23, 7.43, 'navy')
    for (const side of [-1, 1]) {
      k.block(0, -3.63, side * 3.98, 2.43, 1.08, 0.05, 'pane')
      k.block(0, -4.7, side * 4.03, 2.98, 0.12, 0.08, 'brass')
      k.block(side * 1.54, -4.33, 0, 0.08, 0.16, 7.98, 'warm')
      for (const corner of [-1, 1]) {
        k.block(corner * 1.14, -4.87, side * 4.13, 0.41, 0.19, 0.16, 'lamp')
      }
      for (let i = 0; i < 6; i++) {
        const z = -3.22 + i * 1.29
        k.block(side * 1.51, -3.57, z, 0.06, 1.13, 1.08, i === 4 ? 'pane' : 'warm')
        k.block(side * 1.56, -4.02, z, 0.056, 0.19, 1.09, 'pane')
      }
      k.block(side * 1.58, -4.83, 0, 0.05, 0.51, 1.94, 'ceramic')
      k.block(side * 1.62, -4.83, 0, 0.05, 0.12, 1.51, 'teal')
    }
  })
  cabin.name = 'Sound Loop overhead tram'
  k.w.animate(t => {
    cabin.position.z = -45 - Math.sin(t * 0.11 + 0.22) * 74
    cabin.rotation.z = Math.sin(t * 0.78) * 0.024
  })
}

export function buildTransit(k: Kit, boards: Boards) {
  dispatch(k, boards)
  railCar(k)
}
