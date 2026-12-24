import {
  type Kit, ink, night, sea, jade, ivory, white, brass, copper, orange,
  mint, honey, tau, west, east, north,
} from './districtKit'

function streetLamp(k: Kit, x: number, z: number, side: number) {
  const { w, cyl, box, beam, ellipse, shade } = k
  w.solid(x, z, 0.41, 0.41, 0, 5.31)
  shade(x, z, 0.6, 0.6)
  cyl(x, 0.26, z, 0.317, 0.52, ink, 8, false, 0.77)
  cyl(x, 0.58, z, 0.23, 0.16, brass, 8)
  cyl(x, 2.97, z, 0.151, 4.82, ink, 8, false, 0.72)
  for (const y of [0.97, 4.53, 5.11]) cyl(x, y, z, 0.169, 0.108, brass, 8)
  beam([x, 5.27, z], [x + 0.45 * side, 5.62, z], 0.12, ink)
  beam([x + 0.45 * side, 5.62, z], [x + 1.39 * side, 5.62, z], 0.12, ink)
  beam([x, 4.71, z], [x + 0.83 * side, 5.61, z], 0.054, brass)
  const xx = x + 1.39 * side
  cyl(xx, 5.34, z, 0.071, 0.59, brass, 8)
  cyl(xx, 5.08, z, 0.43, 0.26, sea, 12, false, 0.44)
  cyl(xx, 4.91, z, 0.48, 0.117, brass)
  ellipse(xx, 4.72, z, 0.323, 0.38, 0.323, honey, true)
  k.bulb(xx, 4.72, z)
  k.pool(xx, 0.043, z, 3.86, 3.67, 0xffc775, 0.212)
  cyl(xx, 4.38, z, 0.19, 0.092, ink)
  box(x, 2.25, z, 0.06, 0.92, 0.306, mint, true)
}

function bench(k: Kit, x: number, z: number, yaw: number) {
  const { w, box, shade } = k
  const dx = Math.cos(yaw)
  const dz = -Math.sin(yaw)
  const width = Math.abs(dx * 2.81) + Math.abs(dz * 0.84)
  const depth = Math.abs(dz * 2.81) + Math.abs(dx * 0.84)
  w.solid(x, z, width, depth, 0, 0.98)
  shade(x, z, width, depth)
  for (let i = 0; i < 5; i++) {
    const depth = (i - 2) * 0.152
    box(x - depth * dz, 0.48, z + depth * dx, 2.86, 0.108, 0.127, i % 2 ? copper : 0xcd8150).rotation.y = yaw
  }
  for (const y of [0.74, 0.93]) {
    box(x + dz * 0.366, y, z - dx * 0.366, 2.86, 0.15, 0.115, copper).rotation.y = yaw
  }
  for (const s of [-1, 1]) {
    const xx = x + dx * s * 1.18
    const zz = z + dz * s * 1.18
    box(xx, 0.233, zz, 0.168, 0.466, 0.7, ink).rotation.y = yaw
    box(xx + dz * 0.409, 0.68, zz - dx * 0.409, 0.112, 0.722, 0.095, ink).rotation.y = yaw
    box(xx, 0.682, zz, 0.13, 0.112, 0.81, brass).rotation.y = yaw
  }
}

function planter(k: Kit, x: number, z: number, tree: 'pine' | 'maple' | 'herbs') {
  const { w, cyl, shade } = k
  shade(x, z, 1.91, 1.91)
  w.solid(x, z, 1.83, 1.83, 0, tree === 'herbs' ? 0.9 : 3.45)
  cyl(x, 0.34, z, 1.012, 0.68, ivory, 10, false, 1.055)
  cyl(x, 0.17, z, 1.06, 0.15, ink, 10)
  cyl(x, 0.318, z, 1.043, 0.041, sea, 10)
  cyl(x, 0.599, z, 1.079, 0.069, sea, 10)
  cyl(x, 0.67, z, 1.107, 0.117, brass, 10)
  cyl(x, 0.735, z, 1.031, 0.05, 0x554435, 10)
  k.plant(x, z, tree)
}

function terminal(k: Kit) {
  const { box, wall, pillar, beam, panel, poster, cyl, shade } = k
  // The twin roof leaves rise towards the two open sides, sheltering the ferry line.
  for (const z of [-79.8, -68.2]) {
    for (const x of [-41.2, -35.9, -28.4]) {
      pillar(x, z, 4.51, sea, 0.22)
      for (const s of [-1, 1]) beam([x, 3.28, z], [x + 1.42 * s, 4.67, z], 0.112, brass)
    }
    box(-35.25, 4.51, z, 16.91, 0.46, 0.55, ink)
    box(-35.25, 4.28, z, 16.91, 0.072, 0.57, honey, true)
  }
  for (const side of [-1, 1]) {
    const z = -74 + side * 3.32
    box(-35.25, 4.79, z, 17.11, 0.21, 6.78, ivory).rotation.x = -side * 0.157
    box(-35.25, 5.29, -74 + side * 6.65, 17.28, 0.42, 0.19, orange)
    box(-35.25, 5.04, -74 + side * 6.65, 17.31, 0.088, 0.198, brass)
    for (const x of [-42.47, -38.9, -35.31, -31.72, -28.13]) {
      box(x, 4.68, z, 0.25, 0.23, 6.83, sea).rotation.x = -side * 0.157
      box(x, 4.53, z, 0.1, 0.07, 5.71, honey, true).rotation.x = -side * 0.157
    }
  }
  for (const x of [-41.1, -35.31, -29.26]) {
    for (const z of [-77.06, -70.94]) k.pool(x, 0.046, z, 3.41, 4.11, 0xffcb77, 0.127)
  }
  box(-26.54, 4.23, -74, 0.42, 1.79, 10.63, ink)
  panel('ferry', -26.311, 4.23, -74, 10.33, 1.62, east)
  box(-35.28, 4.42, -67.24, 9.7, 1.61, 0.31, ink)
  panel('departure', -35.28, 4.42, -67.061, 9.49, 1.47)
  wall(-39.11, -78.83, 2.83, 2.96, 1.41, ink)
  shade(-39.11, -78.83, 3.04, 1.61)
  panel('directory', -39.8, 1.49, -78.108, 1.17, 2.49)
  panel('poster', -38.43, 1.49, -78.108, 1.17, 2.49)
  poster('orbits', -39.11, 1.52, -79.639, north, 1.48)
  bench(k, -38.54, -69.11, north)
  bench(k, -31.55, -69.11, north)
  for (const x of [-28.56, -41.19]) {
    for (const z of [-71.54, -76.46]) {
      cyl(x, 0.46, z, 0.142, 0.94, ink, 10)
      cyl(x, 0.93, z, 0.17, 0.111, mint, 10, true)
      k.w.solid(x, z, 0.28, 0.28, 0, 1.05)
    }
  }
}

function seaRail(k: Kit) {
  const { w, box, cyl } = k
  for (const [start, end] of [[-100, -79], [-69, -18], [-10, 19.5], [26.5, 48]]) {
    const n = Math.ceil((end - start) / 3.8)
    const span = end - start
    const z = (start + end) / 2
    w.solid(-43.72, z, 0.22, span, 0, 1.12)
    for (const y of [0.29, 0.64, 1.03]) box(-43.72, y, z, 0.11, y === 1.03 ? 0.121 : 0.07, span, y === 1.03 ? brass : ink)
    for (let i = 0; i <= n; i++) {
      const zz = start + span * i / n
      box(-43.72, 0.553, zz, 0.18, 1.11, 0.18, ink)
      if (i === 0 || i === n || i % 3 === 0) {
        cyl(-43.72, 1.144, zz, 0.161, 0.17, brass, 8)
        cyl(-43.72, 1.283, zz, 0.132, 0.12, mint, 8, true)
      }
    }
  }
}

/** Festoon lighting follows a suspended cable. The two anchors are physical
 * structures at the tower and the market. Tiny enamel flags catch the sun. */
function festival(k: Kit) {
  const { beam, cyl, ellipse, box } = k
  const point = (t: number): [number, number, number] => [
    -10.17 + 18.2 * t, 5.19 + 3.63 * t - 1.71 * Math.sin(Math.PI * t), -6.21 + 13.76 * t,
  ]
  for (let i = 0; i < 24; i++) {
    beam(point(i / 24), point((i + 1) / 24), 0.026, night)
    const [x, y, z] = point((i + 0.5) / 24)
    if (i % 2) {
      const c = [orange, jade, brass][(i >> 1) % 3]
      const flag = box(x, y - 0.29, z, 0.54, 0.56, 0.038, c)
      flag.rotation.set(0.12 + 0.2 * Math.sin(i), -0.645, 0.11 * Math.cos(i))
      const whiteBar = box(x, y - 0.12, z + 0.049, 0.52, 0.047, 0.039, white)
      whiteBar.rotation.copy(flag.rotation)
    } else {
      cyl(x, y - 0.071, z, 0.058, 0.162, ink, 6)
      ellipse(x, y - 0.246, z, 0.101, 0.141, 0.101, honey, true)
    }
  }
}

export function streets(k: Kit) {
  const { wall, panel, shade, box, poster } = k
  terminal(k)
  seaRail(k)
  festival(k)
  for (const [x, z] of [[6.93, 36], [4.96, 14.81], [8.51, -1.74], [6.93, -27.91], [6.93, -57.4], [6.93, -82.89]]) {
    streetLamp(k, -x, z, 1)
    streetLamp(k, x, z, -1)
  }
  for (const z of [39, 12, -5.3, -26.4, -45.6, -62.1, -85.6]) streetLamp(k, -39.23, z, 1)
  for (const [x, z] of [[-10.46, 19.79], [-18.73, 34.06], [10.7, 29.06], [13.78, -9.9],
    [32.2, -12.94], [12.16, -28.73], [-11.49, -30.51], [-9.31, -66.25], [13.18, -93.53], [-15.3, -88.21]]) {
    planter(k, x, z, 'maple')
  }
  for (const [x, z] of [[-20.38, 5.48], [-16.18, 6.17], [-28.63, 16.32], [-28.57, 29], [-25.71, 37.24],
    [-8.43, 32.21], [36.3, 23.6], [32.29, 24.22], [32.17, -27.31], [28.32, -27.77], [-25.66, -30.91],
    [32.21, -61.25], [27.74, -60.7], [-24.32, -89.28], [-28.47, -88.41], [-39.9, -92.23]]) planter(k, x, z, 'pine')
  for (const [x, z] of [[-7.42, 23.3], [7.62, 23.3], [-28, 4.14], [-7.6, -11.51], [-7.6, -21.44],
    [7.21, -39.03], [7.21, -53.01], [-23.43, -67.62], [-23.43, -80.38]]) planter(k, x, z, 'herbs')
  for (const z of [8.72, 28.68, -23.73, -42.75, -58.62, -84.37]) bench(k, -40.3, z, west)
  bench(k, -8.4, 9.57, east)
  bench(k, -8.65, 17.36, east)
  bench(k, 11.12, 25.19, west)
  bench(k, 23.38, -61.22, north)
  bench(k, -21.22, 9.2, 0)

  // Windblown leaves collect at the curb and below the two benches.
  for (const [x, z] of [[-8.4, 17.78], [-7.32, 15.68], [-6.46, 19.76], [-4.14, 19.77],
    [-4.12, 15.28], [11.64, -26.18], [6.14, 16.73], [12.09, -95.01]]) {
    for (let i = 0; i < 12; i++) {
      const radius = k.rng() * 1.37
      const angle = k.rng() * tau
      k.fallen(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius,
        k.rng() * tau, 0.13 + k.rng() * 0.116, [0xd3622a, 0xe68f30, 0xb3472a, 0xcc8035][i % 4])
    }
  }
  // A traveller left a paper cup and a little stack of field notes.
  box(-8.63, 0.579, 17.69, 0.392, 0.091, 0.51, sea).rotation.y = 0.11
  box(-8.63, 0.641, 17.69, 0.381, 0.032, 0.488, ivory).rotation.y = 0.11
  box(-8.66, 0.673, 17.68, 0.317, 0.031, 0.42, orange).rotation.y = -0.21
  k.cyl(-8.55, 0.659, 18.13, 0.084, 0.247, white, 10, false, 1.23)
  k.cyl(-8.55, 0.683, 18.13, 0.099, 0.116, copper, 10)
  k.cyl(-8.55, 0.796, 18.13, 0.109, 0.044, ink, 10)

  // Freestanding transit placards, including the first visible map on arrival.
  for (const [x, z] of [[6.91, 18.48], [-28.37, 0.2], [5.62, -31.79], [-24.35, -72.09]]) {
    wall(x, z, 1.41, 2.76, 0.25, ink)
    shade(x, z, 1.61, 0.54)
    box(x, 0.088, z, 1.55, 0.176, 0.44, sea)
    box(x, 0.192, z, 1.54, 0.042, 0.43, brass)
    for (const side of [-1, 1]) box(x + side * 0.684, 1.44, z, 0.054, 2.59, 0.304, brass)
    panel('directory', x, 1.48, z + 0.141, 1.18, 2.31)
    poster('poster', x, 1.49, z - 0.19, north, 1.15)
    box(x, 2.81, z, 1.64, 0.18, 0.48, brass)
    box(x, 2.69, z + 0.191, 1.34, 0.043, 0.13, honey, true)
  }
}
