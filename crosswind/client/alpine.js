import * as THREE from 'three'
import { boxes } from '../shared/ridge.js'
import { District } from './scenery-mesh.js'
import { buildSky, buildSnow } from './alpine-weather.js'
import { buildTerrain, ground } from './alpine-terrain.js'
import { forest } from './alpine-forest.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const steel = 0x424e58, snow = 0xeaf4ff, bright = 0xfab343

function generator(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

// Two lanes run on a shallow catenary between support towers. The moving
// cabins and the triangulated cables share one path, including its sag.
const supports = [[-138, 35], [-92, 10], [-46, 21], [47, 24], [98, 32], [146, 48]]
const tilt = .31
const yaw = -Math.atan(tilt)
function cablePoint(x, lane) {
  const end = Math.max(1, supports.findIndex(([u]) => u >= x))
  const [from, y0] = supports[end - 1], [to, y1] = supports[end]
  const t = (x - from) / (to - from), sag = (to - from) * .041
  return v(x, y0 * (1 - t) + y1 * t - 4 * t * (1 - t) * sag, x * tilt - 2 + lane * 2.38)
}

function pylon(mesh, x, top) {
  const z = x * tilt - 2
  const base = ground(x, z) - 1.35
  if (base >= top - 1) return
  mesh.post(x, base, z, 1.25, 3.1, 0x8d949c, 1.05)
  mesh.post(x, base + 2, z, .79, top - base - 3, steel, .33, 10)
  for (let i = 0; i < 2; i++) mesh.post(x, base + 3.2 + i * .94, z, .81, .43, bright, .79, 10)
  mesh.box(x, top - 1.26, z, .96, .59, 6.38, steel)
  mesh.box(x, top - .91, z, 1.02, .12, 6.4, snow)
  for (const lane of [-1, 1]) {
    const tip = cablePoint(x, lane)
    mesh.span(v(x, top - 4.46, z), v(x, top - 1.37, tip.z), .16, steel)
    mesh.box(x, top - .63, tip.z, 2.1, .22, .54, steel, yaw)
    mesh.box(x, top - .94, tip.z, .37, .59, .48, steel)
    for (let i = -1; i <= 1; i++) {
      const hub = cablePoint(x + i * .735, lane)
      hub.y -= .245
      mesh.span(v(hub.x, hub.y, hub.z - .12), v(hub.x, hub.y, hub.z + .12), .24, 0x222b37, 10)
      mesh.span(v(hub.x, hub.y, hub.z - .13), v(hub.x, hub.y, hub.z + .13), .12, 0xa8a9a8, 8)
    }
  }
  mesh.box(x, top - .48, z, .88, 2.37, .86, steel)
  mesh.box(x, top + .72, z, .89, .26, .87, bright)
  mesh.box(x, top + .95, z, .95, .22, .95, snow)
}

function cabin(scene) {
  const cab = new District()
  const red = 0xe64628, cream = 0xffedcc, frame = 0x252c36
  // Origin is the hanger's grip. The body hangs beneath and can rock about it.
  cab.box(0, -.074, 0, 1.03, .23, .22, frame)
  cab.span(v(.22, -.1, 0), v(-.18, -.88, 0), .08, steel)
  cab.span(v(-.18, -.88, 0), v(.12, -1.38, 0), .085, steel)
  cab.box(0, -1.45, 0, 1.61, .22, .6, frame)
  cab.box(0, -1.65, 0, 2.78, .24, 2.27, red)
  cab.box(0, -1.48, 0, 2.68, .125, 2.15, snow)
  cab.box(0, -3.3, 0, 2.66, .66, 2.17, red)
  cab.box(0, -3.04, 0, 2.69, .13, 2.19, cream)
  cab.box(0, -3.69, 0, 2.28, .17, 1.96, frame)
  for (const side of [-1, 1]) {
    for (const x of [-1.28, -.56, .56, 1.28]) cab.box(x, -2.36, side * 1.055, .086, 1.31, .092, frame)
    for (const x of [-.54, .54]) cab.box(x, -3.32, side * 1.093, .035, .57, .025, frame)
    cab.box(0, -2.01, side * 1.06, 2.47, .043, .055, 0x7999ac)
    cab.box(1.302 * side, -2.37, 0, .063, 1.31, .097, frame)
    cab.box(1.344 * side, -3.32, 0, .036, .34, .092, cream)
    cab.box(1.346 * side, -3.32, 0, .036, .092, .34, cream)
  }
  const car = cab.finish(scene, 'Pass gondola')
  // Lit from inside, so the cars read as warm lanterns against the dusk.
  const windows = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.28, 2.1),
    new THREE.MeshBasicMaterial({ color: 0xffc084 }))
  windows.position.y = -2.38
  car.add(windows)
  return car
}

function cableway(scene, quality) {
  const steelwork = new District()
  for (const [x, y] of supports.slice(1, -1)) pylon(steelwork, x, y)
  const sections = quality === 'low' ? 12 : 22
  for (const lane of [-1, 1]) {
    for (let i = 1; i < supports.length; i++) {
      const x0 = supports[i - 1][0], x1 = supports[i][0]
      let p = cablePoint(x0, lane)
      for (let j = 1; j <= sections; j++) {
        const q = cablePoint(x0 + (x1 - x0) * j / sections, lane)
        steelwork.span(p, q, .035, 0x243039, 4)
        p = q
      }
    }
  }
  steelwork.finish(scene, 'Cableway towers and running lines')
  const first = cabin(scene)
  const cars = [first]
  for (let i = 1; i < 8; i++) {
    const clone = first.clone()
    scene.add(clone)
    cars.push(clone)
  }
  const [start] = supports[0], [end] = supports.at(-1)
  return time => {
    for (const [i, car] of cars.entries()) {
      const lane = i % 2 ? -1 : 1
      const f = (i / 8 + .107 + lane * time * .0074) % 1
      const u = f < 0 ? f + 1 : f
      const point = cablePoint(start + (end - start) * u, lane)
      car.position.copy(point)
      car.rotation.set(Math.sin(i + time * 1.25) * .031, yaw, 0, 'YXZ')
      car.scale.setScalar(Math.min(1, Math.min(u, 1 - u) * 22))
    }
  }
}

export function buildAlpine(scene, quality = 'high') {
  const { uniforms, stone } = buildSky(scene, quality)
  const contact = buildTerrain(scene, quality, generator(273570), stone)
  forest(scene, quality, generator(55997), contact)
  buildSnow(scene, quality, generator(61445), boxes, uniforms)
  const moveCars = cableway(scene, quality)
  moveCars(0)
  return time => {
    uniforms.time.value = time
    moveCars(time)
  }
}
