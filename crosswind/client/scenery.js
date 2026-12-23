import * as THREE from 'three'
import { boxes } from '../shared/arena.js'
import { buildCoast, seaLevel } from './scenery-coast.js'
import { District } from './scenery-mesh.js'
import { buildWeather } from './scenery-sky.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const tau = 2 * Math.PI
const iron = 0x41545a
const silvery = 0xb5c4bf
const vermilion = 0x8a3a28
const shell = 0xffedcd
const houses = boxes.filter(b => b.kind === 'house' || b.kind === 'upper')
function rooftop(x, z) {
  const roof = houses.find(h => Math.abs(h.x - x) <= h.w / 2 + 1e-5 && Math.abs(h.z - z) <= h.d / 2 + 1e-5)
  if (!roof) throw new Error(`No rooftop at ${x}, ${z}`)
  return (roof.y || 0) + roof.h
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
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
    const colors = [0x35505a, 0x8e8a80, 0x6a4236, 0x7d796e]
    const n = Math.round(from.distanceTo(to) / .78)
    for (let i = 1; i < n - 1; i++) {
      const left = cable(i / n, 0)
      const right = cable((i + .64) / n, 0)
      const tip = left.clone().lerp(right, .5).add(v(.14, -.56 + .06 * Math.sin(i), -.14))
      mesh.triangle(left, right, tip, colors[i % colors.length])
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

export function buildScenery(scene, quality = 'medium') {
  const weather = buildWeather(scene, quality, seaLevel)
  const coast = buildCoast(scene, seededRandom(38601), quality)
  const roofs = new District()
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
  roofs.finish(scene, 'Radio and weather station', true, 0x9a989a).castShadow = quality === 'high'

  return time => {
    weather(time)
    coast(time)
    instruments(time)
  }
}
