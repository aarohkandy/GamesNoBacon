import * as THREE from 'three'
import { boxes } from '../shared/arena.js'
import { buildCoast, seaLevel } from './scenery-coast.js'
import { District } from './scenery-mesh.js'
import { buildWeather } from './scenery-sky.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const tau = 2 * Math.PI
const iron = 0x41545a
const silvery = 0xb5c4bf
const vermilion = 0xf65a31
const shell = 0xffedcd
const plants = [0x587934, 0x719437, 0x436038, 0x8b9d43, 0x637e40]
const blossoms = [0xea3873, 0xc7185e, 0xff7382, 0xdf2757]
const houses = boxes.filter(b => b.kind === 'house')
function rooftop(x, z) {
  const roof = houses.find(h => Math.abs(h.x - x) <= h.w / 2 + 1e-5 && Math.abs(h.z - z) <= h.d / 2 + 1e-5)
  if (!roof) throw new Error(`No rooftop at ${x}, ${z}`)
  return roof.h
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function radome(mesh, random) {
  const x = 7.55, z = -12.5
  const y = rooftop(x, z)
  mesh.post(x, y, z, 2.35, .6, iron, 2.24, 24)
  mesh.post(x, y + .6, z, 2.14, 1.03, 0xe2d6be, 2.14, 24)
  mesh.post(x, y + 1.44, z, 2.34, .23, 0xc77939, 2.36, 24)
  mesh.post(x, y + 1.67, z, 2.35, .13, iron, 2.35, 24)
  for (let i = 0; i < 18; i++) {
    const theta = tau * i / 18
    const u = Math.cos(theta), w = Math.sin(theta)
    mesh.box(x + u * 2.16, y + 1.06, z + w * 2.16, .15, .48, .42, iron, -theta)
  }
  const center = v(x, y + 2.86, z)
  const panels = new THREE.IcosahedronGeometry(2.5, 3)
  const data = panels.attributes.position
  for (let i = 0; i < data.count; i += 3) {
    const points = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(data, i + j).add(center))
    const [a, b, c] = points
    const mid = v(0, 0, 0).add(a).add(b).add(c).multiplyScalar(1 / 3)
    if (mid.y < y + 1.28) continue
    mesh.triangle(a, b, c, 0x6a939f)
    for (const p of points) p.lerp(mid, .047).addScaledVector(p.clone().sub(center), .0018)
    mesh.triangle(a, b, c, [0xfff7e3, 0xf1f4f1, 0xe9f2f0, 0xe8e6dd][Math.floor(random() * 4)])
  }
  panels.dispose()
}

function equipment(mesh) {
  // A weather mast at the north station and aerials on the residential roofs.
  const x = -18.6, z = -34
  const y = rooftop(x, z)
  const leg = (j, t) => v(x + (.86 - t * .064) * Math.cos(j * tau / 3), y + t,
    z + (.86 - t * .064) * Math.sin(j * tau / 3))
  for (let i = 0; i < 9; i++) {
    const paint = i % 4 < 2 ? shell : vermilion
    for (let j = 0; j < 3; j++) {
      mesh.span(leg(j, i), leg(j, i + 1), .069, paint)
      mesh.span(leg(j, i), leg(j + 1, i + 1), .029, paint)
      mesh.span(leg(j, i), leg(j + 1, i), .039, paint)
    }
  }
  mesh.post(x, y + 9, z, .14, 2.7, iron, .055)
  mesh.stone(x, y + 11.7, z, .12, .18, .12, vermilion)
  for (const a of [0, Math.PI]) {
    const u = Math.cos(a)
    mesh.box(x + .62 * u, y + 8.3, z, .26, 1.83, .53, silvery)
    mesh.box(x + .38 * u, y + 8.2, z, .31, .17, .12, iron)
  }
  for (const [u, w, h] of [[-9, 19, 3.1], [-28, 15, 2.63], [-12, 3, 2.55],
    [24, 10, 3.48], [19, -22, 2.93], [33.5, -23, 2.12], [-34, -31, 2.49]]) {
    const floor = rooftop(u, w)
    mesh.post(u, floor, w, .082, h, iron, .045)
    mesh.box(u, floor + h, w, 2.44, .064, .071, silvery)
    for (let i = -3; i <= 3; i++) mesh.box(u + i * .35, floor + h + .04, w, .039, .038, 1.1 + i * .12, iron)
    mesh.post(u, floor, w, .31, .26, 0x897c6c)
  }
  for (const [u, w] of [[16, 21], [-25, -21], [-33.5, -16], [18, -3.5], [12, 5.5], [15, -33]]) {
    const floor = rooftop(u, w)
    mesh.post(u, floor, w, .46, .76, 0xbbc1be, .39, 10)
    mesh.post(u, floor + .76, w, .37, .33, iron)
    mesh.post(u, floor + 1.09, w, .52, .24, silvery, .12, 10)
  }
}

function connect(mesh, a, b, flags, quality) {
  const from = v(a[0], rooftop(a[0], a[1]) + 1.37, a[1])
  const to = v(b[0], rooftop(b[0], b[1]) + 1.37, b[1])
  const sag = Math.min(1.53, from.distanceTo(to) * .067)
  const cable = (t, k) => {
    const p = from.clone().lerp(to, t)
    p.y += k * .18 - sag * (1 + k * .095) * 4 * t * (1 - t)
    p.z += k * .13
    return p
  }
  for (const p of [from, to]) {
    mesh.post(p.x, p.y - 1.37, p.z, .074, 1.84, iron)
    for (const h of [0, .18]) mesh.post(p.x, p.y + h, p.z, .092, .089, shell)
  }
  const steps = quality === 'low' ? 8 : 13
  for (let k = 0; k < (flags ? 1 : 2); k++) {
    for (let j = 0; j < steps; j++) {
      mesh.span(cable(j / steps, k), cable((j + 1) / steps, k), .024 - k * .007, 0x35444a, 4)
    }
  }
  if (flags) {
    const colors = [0x1c9298, shell, 0xf78250, shell, 0xefb44c, 0x288095]
    const n = Math.round(from.distanceTo(to) / .78)
    for (let i = 1; i < n - 1; i++) {
      const left = cable(i / n, 0)
      const right = cable((i + .64) / n, 0)
      const tip = left.clone().lerp(right, .5).add(v(.14, -.56 + .06 * Math.sin(i), -.14))
      mesh.triangle(left, right, tip, colors[i % colors.length])
    }
  }
}

function agave(mesh, origin, size, random, leaves) {
  const colors = [0x55876a, 0x739b62, 0x82a875, 0x46786a, 0xa6b866]
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.4
    const t = i / leaves
    const length = size * (.54 + .39 * t + .12 * random())
    const flat = length * (1.1 - t)
    const p = (r, y, side) => v(origin.x + r * Math.cos(a) + side * Math.sin(a),
      origin.y + y, origin.z + r * Math.sin(a) - side * Math.cos(a))
    const tip = p(flat, length * (.67 + .44 * t), 0)
    const l = p(flat * .44, length * .5, .088 * size)
    const r = p(flat * .44, length * .5, -.088 * size)
    const mid = p(flat * .38, length * .54, 0)
    const hue = colors[i % colors.length]
    mesh.triangle(l, origin, mid, hue)
    mesh.triangle(r, mid, origin, hue)
    mesh.triangle(l, mid, tip, hue)
    mesh.triangle(r, tip, mid, hue)
  }
}

function leafCluster(mesh, p, size, random, count) {
  for (let i = 0; i < count; i++) {
    const a = 2.4 * i + random() * .5
    const radius = size * (.71 + random() * .6)
    const y = size * (.26 + random() * .69)
    const east = Math.cos(a), south = Math.sin(a)
    const tip = v(p.x + east * radius, p.y + y * .76, p.z + south * radius)
    const fold = v(p.x + east * radius * .6, p.y + y, p.z + south * radius * .6)
    const left = fold.clone().add(v(-south * size * .24, -.23 * size, east * size * .24))
    const right = fold.clone().add(v(south * size * .24, -.15 * size, -east * size * .24))
    const paint = plants[Math.floor(random() * plants.length)]
    mesh.triangle(p, left, fold, paint)
    mesh.triangle(p, fold, right, paint)
    mesh.triangle(left, tip, fold, paint)
    mesh.triangle(right, fold, tip, paint)
  }
}

function blossom(mesh, p, size, offset) {
  // Groups of folded bracts, with a pale flower in the centre.
  for (let i = 0; i < 5; i++) {
    const a = tau * (i / 5 + offset * .18)
    const q = a + .57
    const left = v(p.x + size * Math.cos(a), p.y + size * .52, p.z + size * Math.sin(a))
    const tip = v(p.x + size * 1.14 * Math.cos(q), p.y + size * .91, p.z + size * 1.14 * Math.sin(q))
    const right = v(p.x + size * Math.cos(q + .57), p.y + size * .57, p.z + size * Math.sin(q + .57))
    mesh.triangle(p, left, tip, blossoms[(i + offset) % 4])
    mesh.triangle(p, tip, right, blossoms[(i + offset + 1) % 4])
  }
  mesh.stone(p.x, p.y + size * .41, p.z, size * .24, size * .45, size * .24, 0xffd872)
}

function planters(mesh, quality) {
  const random = seededRandom(421)
  for (const { x, z, w, d, h } of boxes.filter(b => b.kind === 'planter')) {
    const count = Math.round(w * d * 2.8)
    for (let j = 0; j < count; j++) {
      const u = x + (random() - .5) * (w - .55)
      const s = z + (random() - .5) * (d - .55)
      const size = .19 + random() * .19
      const origin = v(u, h - .018, s)
      leafCluster(mesh, origin, size, random, quality === 'low' ? 6 : quality === 'medium' ? 8 : 11)
      if (j % 3 === 0) {
        const top = v(u + .06, h + .31 + random() * .125, s)
        mesh.span(origin, top, .012, 0x436839)
        blossom(mesh, top, .085, j)
        const branch = v(top.x - .102, top.y - .052, top.z + .035)
        mesh.span(origin.clone().lerp(top, .69), branch, .008, 0x4c7f31)
        blossom(mesh, branch, .066, j + 1)
      }
    }
    const span = Math.max(w, d)
    for (let j = -.5 * span + .55; j < .5 * span - .3; j += .9) {
      agave(mesh, v(x + (w > d ? j : 0), h - .03, z + (w > d ? 0 : j)), .38 + random() * .23,
        random, quality === 'low' ? 10 : quality === 'medium' ? 14 : 18)
    }
  }
}

function vines(mesh, quality) {
  const random = seededRandom(41887)
  for (const [x, z, sign] of [[5.5, 23.5, 1], [-15.7, 25, 1], [-23.4, -18.5, 1], [23.5, 4.75, -1],
    [-22, 4.75, 1], [22.2, -25.65, -1], [12, 9, 1], [14.4, -31, 1]]) {
    const h = rooftop(x, z)
    for (let j = 0; j < 9; j++) {
      const length = .43 + random() * 1.22
      const u = x + j * .285 - 1.14
      const angle = random() - .5
      const segments = Math.ceil(length * (quality === 'low' ? 2.1 : quality === 'medium' ? 2.8 : 3.6))
      for (let k = 0; k <= segments; k++) {
        const t = k / segments
        const size = .31 - t * .2
        const px = u + angle * t
        const py = h + .34 - t * length
        const pz = z + sign * (.12 + random() * .135)
        mesh.stone(px, py, pz, size * .74, size * .96, size * .73, plants[(j + k) % plants.length], angle)
        leafCluster(mesh, v(px, py - .06, pz), size * .91, random, quality === 'low' ? 3 : quality === 'medium' ? 4 : 5)
        if (random() < .67) {
          blossom(mesh, v(px + .069, py + .05, pz + sign * size * .61), .54 * size, j + k)
        }
      }
    }
  }
}

function weatherInstruments(scene, roofs) {
  const x = -5.54, z = -15.49
  const y = rooftop(x, z)
  roofs.post(x, y, z, .18, .4, iron)
  roofs.post(x, y + .4, z, .076, 2.7, silvery, .044)
  roofs.post(x, y + 2.56, z, .14, .18, vermilion)
  const sensor = new District()
  const cup = new THREE.SphereGeometry(.26, 10, 5, 0, Math.PI)
  for (let i = 0; i < 3; i++) {
    const angle = i * tau / 3
    const rim = v(.81 * Math.cos(angle), 0, -.81 * Math.sin(angle))
    sensor.span(v(0, 0, 0), rim, .04, iron)
    sensor.shape(cup, i === 0 ? vermilion : shell, rim, v(1, 1, 1),
      new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), angle))
  }
  cup.dispose()
  const rotor = sensor.finish(scene, 'Cup anemometer')
  rotor.position.set(x, y + 2.9, z)

  const postX = 6.37, postZ = 21.64
  const base = rooftop(postX, postZ)
  roofs.post(postX, base, postZ, .19, .32, iron)
  roofs.post(postX, base + .32, postZ, .08, 2.43, iron, .052)
  roofs.stone(postX, base + 2.73, postZ, .11, .13, .11, 0xf1b557, 0, 1)
  const vane = new District()
  vane.box(0, 0, 0, 2.14, .071, .081, iron)
  vane.triangle(v(-1.41, 0, 0), v(-.86, -.31, 0), v(-.86, .31, 0), vermilion)
  vane.triangle(v(.42, 0, 0), v(1.13, .39, 0), v(1.13, -.39, 0), vermilion)
  vane.triangle(v(.56, 0, .005), v(.78, .12, .005), v(.78, -.12, .005), shell)
  const arrow = vane.finish(scene, 'Weather vane')
  arrow.position.set(postX, base + 2.38, postZ)
  return time => {
    rotor.rotation.y = time * 1.86
    arrow.rotation.y = -.37 + .15 * Math.sin(time * .77) + .048 * Math.cos(time * 1.79)
  }
}

function seabirds(scene) {
  const gulls = new District()
  for (let i = 0; i < 7; i++) {
    const x = Math.sin(i * 5) * 4, z = i * 2.23, y = Math.cos(i * 2) * 1.16
    for (const side of [-1, 1]) {
      const bend = v(x, y + .18 + Math.sin(i) * .14, z + .49 * side)
      gulls.triangle(v(x - .18, y, z), bend, v(x + .17, y, z), 0xf4eee0)
      gulls.triangle(v(x + .17, y, z), bend, v(x + .2, y + .035, z + .86 * side), 0x45575b)
    }
  }
  const flock = gulls.finish(scene, 'Gulls above the strait')
  return time => {
    const theta = time * .085
    flock.position.set(-58 + 21 * Math.cos(theta), 14.1 + 1.23 * Math.sin(theta * 1.6), -8 + 29 * Math.sin(theta))
    flock.rotation.y = theta * -1 + Math.PI / 2
    flock.rotation.x = .09 * Math.sin(theta * 3)
  }
}

export function buildScenery(scene, quality = 'medium') {
  const weather = buildWeather(scene, quality, seaLevel)
  const coast = buildCoast(scene, seededRandom(38601), quality)
  const flock = seabirds(scene)
  const roofs = new District()
  radome(roofs, seededRandom(274))
  equipment(roofs)
  const instruments = weatherInstruments(scene, roofs)
  for (const [a, b, flags] of [
    [[-25.2, 31.3], [-18.7, 23.3]], [[-8.2, 21.4], [8.8, 22.1], true],
    [[17.1, 24], [30.3, 28.1]], [[-26.4, 14], [-14, 6.6]],
    [[-28.3, 11.4], [-33.4, -14.5]], [[-21, -1.4], [-21.7, -20.5]],
    [[-7.5, -14.3], [-14.9, -15.2]], [[-5.3, -6.6], [9.5, .55]],
    [[13.3, 8.5], [22.4, 8], true], [[24.8, 5.7], [32, -7.7]],
    [[18.8, -5.6], [21.3, -21.1]], [[20.7, -32.6], [31.5, -31.4]]
  ]) connect(roofs, a, b, flags, quality)
  roofs.finish(scene, 'Radio and weather station', true).castShadow = quality === 'high'

  const greenery = new District()
  planters(greenery, quality)
  vines(greenery, quality)
  greenery.finish(scene, 'Agaves and bougainvillea', true).castShadow = quality !== 'low'

  return time => {
    weather(time)
    coast(time)
    flock(time)
    instruments(time)
  }
}
