import * as THREE from 'three'
import { boxes } from '../shared/arena.js'
import { roofHeight } from './arena-facades.js'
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
  // Up the slates from the eaves, so nothing on a roof is buried in it.
  return (roof.y || 0) + roof.h + roofHeight(roof, x, z)
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A brick stack laid in courses, a stone cap, clay pots. w is along x.
function chimney(mesh, x, z, w, d, h, pots, seed) {
  const floor = rooftop(x, z), rand = seededRandom(seed)
  const bricks = [0x9a5540, 0x8a4a38, 0xa8644a, 0x7c4636, 0x99604c]
  mesh.box(x, floor + h / 2, z, w - .03, h, d - .03, 0xaea08a)
  mesh.box(x, floor - .5, z, w - .03, 1, d - .03, 0x8a4a38)
  const courses = Math.round(h / .09), ht = h / courses, n = Math.max(2, Math.round(w / .24))
  for (let c = 0; c < courses; c++) {
    let left = -w / 2
    for (let i = 0; i <= n; i++) {
      const right = Math.min(w / 2, -w / 2 + (i + (c % 2 ? .5 : 1)) * w / n)
      if (right - left < .02) continue
      mesh.box(x + (left + right) / 2, floor + (c + .5) * ht, z, right - left - .014, ht - .016, d,
        c > courses - 4 && rand() < .5 ? 0x4c3a32 : bricks[Math.floor(rand() * bricks.length)])
      left = right
    }
  }
  mesh.box(x, floor + h + .045, z, w + .14, .09, d + .14, 0xa9a493)
  mesh.box(x, floor + h + .11, z, w - .06, .05, d - .06, 0x8d8779)
  for (let i = 0; i < pots; i++) {
    const px = x + (i - (pots - 1) / 2) * (w / pots), tall = .34 + rand() * .2
    mesh.post(px, floor + h + .12, z, .13, tall, 0xa4603e, .098, 10)
    mesh.post(px, floor + h + .12 + tall - .06, z, .122, .07, 0x2e2724, .122, 10)
  }
}

// A spar with a cross yard near its head, held by four stays with egg insulators.
function mast(mesh, x, z, h) {
  const y = rooftop(x, z)
  mesh.post(x, y, z, .16, .2, iron)
  mesh.post(x, y, z, .105, h, 0x8a6a48, .055, 10)
  mesh.box(x, y + h - .45, z, .07, .07, 1.5, 0x7a5c3e)
  mesh.post(x, y + h, z, .075, .09, shell, .03)
  const head = v(x, y + h * .78, z)
  for (const [dx, dz] of [[-1.25, -1.2], [1.25, -1.2], [-1.25, 1.2], [1.25, 1.2]]) {
    const foot = v(x + dx, y + .05, z + dz)
    mesh.span(head, foot, .011, 0x4a4d4c, 4)
    const egg = head.clone().lerp(foot, .84)
    mesh.stone(egg.x, egg.y, egg.z, .05, .075, .05, 0x5a3a28)
  }
}

function equipment(mesh) {
  // The wireless station on the north roof: two spars and a flat-top aerial between them.
  const z = -34
  mast(mesh, -22.3, z, 8.6)
  mast(mesh, -14.7, z, 7.7)
  const y = rooftop(-18.6, z)
  for (const off of [-.62, .62]) {
    const a = v(-22.3, y + 8.15, z + off), b = v(-14.7, y + 7.25, z + off)
    const at = t => {
      const p = a.clone().lerp(b, t)
      p.y -= .5 * 4 * t * (1 - t)
      return p
    }
    for (let i = 0; i < 12; i++) mesh.span(at(i / 12), at((i + 1) / 12), .012, 0x6a4a36, 4)
    for (const t of [.07, .93]) mesh.stone(at(t).x, at(t).y, at(t).z, .1, .06, .06, shell)
    // The lead comes down off the middle to a bushing above the eaves.
    mesh.span(at(.5), v(-18.6 + off * .1, y + .7, z + 1.6), .009, 0x6a4a36, 4)
  }
  mesh.box(-18.6, y + .34, z + 1.6, .1, .68, .1, 0x7a5c3e)
  mesh.stone(-18.6, y + .72, z + 1.6, .1, .09, .1, shell)

  for (const [i, [u, w, width, h, pots]] of [[-9, 19, 1.05, 1.35, 3], [-28, 15, .72, 1.15, 2], [-12, 3, .72, 1.55, 2],
    [24, 10, 1.2, 1.25, 4], [19, -22, .95, 1.5, 3], [33.5, -23, .72, 1.1, 2], [-34, -31, .9, 1.3, 2],
    [16, 21, .62, .95, 1], [-25, -21, .62, 1.05, 2], [-33.5, -16, .55, .9, 1], [18, -3.5, .7, 1, 2], [12, 5.5, .55, .85, 1],
    [15, -33, .9, 1.2, 3]].entries()) chimney(mesh, u, w, width, .48, h, pots, 700 + i * 37)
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
