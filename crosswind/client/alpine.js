import * as THREE from 'three'
import { boxes } from '../shared/ridge.js'
import { District } from './scenery-mesh.js'
import { buildSky, buildSnow } from './alpine-weather.js'
import { buildTerrain, ground } from './alpine-terrain.js'
import { forest } from './alpine-forest.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const steel = 0x424e58, snow = 0xeaf4ff, bright = 0x7c4a34
const slab = new THREE.BoxGeometry()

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

// A wood-framed aerial tram car of the period: bottle green below the waist,
// cream above, a bowed tin roof, and one weak lamp showing who is aboard.
function cabin(scene) {
  const cab = new District()
  const green = 0x2c4a3d, cream = 0xcabd97, frame = 0x2a2420, tin = 0x5d6264, coat = 0x17191c
  const long = 1.34, wide = .98
  // Origin is the hanger's grip. The body hangs beneath and can rock about it.
  cab.box(0, -.074, 0, 1.03, .23, .22, frame)
  cab.span(v(.22, -.1, 0), v(-.18, -.88, 0), .075, steel)
  cab.span(v(-.18, -.88, 0), v(.02, -1.42, 0), .08, steel)
  for (const x of [-.62, .62]) cab.span(v(.02, -1.4, 0), v(x, -1.72, 0), .05, steel)
  // Bowed roof: slats stepping down to the eaves, with a lip of snow on the crown.
  const bow = [[0, -1.66], [.4, -1.69], [.74, -1.77], [1.06, -1.92]]
  for (const side of [-1, 1]) {
    for (let i = 1; i < bow.length; i++) {
      const [z0, y0] = bow[i - 1], [z1, y1] = bow[i]
      const turn = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), side * Math.atan2(y0 - y1, z1 - z0))
      cab.shape(slab, i < 3 ? snow : tin, v(0, (y0 + y1) / 2, side * (z0 + z1) / 2),
        v(2.86 - i * .09, .075, Math.hypot(z1 - z0, y1 - y0) + .03), turn)
    }
  }
  cab.box(0, -1.97, 0, long * 2 + .06, .11, wide * 2 + .06, frame)
  // Waist, skirt and floor; the corners are turned posts so the plan reads round.
  cab.box(0, -3.22, 0, long * 2 - .3, .78, wide * 2, green)
  cab.box(0, -3.22, 0, long * 2, .78, wide * 2 - .3, green)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) cab.post(x * (long - .15), -3.61, z * (wide - .15), .15, .78, green, .15, 6)
  }
  cab.box(0, -2.8, 0, long * 2 + .05, .09, wide * 2 + .05, cream)
  cab.box(0, -3.68, 0, long * 2 - .16, .14, wide * 2 - .16, frame)
  cab.box(0, -3.8, 0, long * 2 - .7, .12, wide * 2 - .7, tin)
  for (const side of [-1, 1]) {
    cab.box(0, -3.22, side * (wide + .008), long * 2 - .34, .035, .014, cream)
    for (let i = 0; i <= 5; i++) cab.box(-long + .14 + i * (long * 2 - .28) / 5, -2.39, side * (wide - .02), i % 5 ? .045 : .11, .76, .06, i % 5 ? frame : cream)
    cab.box(0, -2.05, side * (wide - .02), long * 2 - .2, .09, .065, cream)
    cab.box(0, -2.29, side * (wide - .015), long * 2 - .24, .03, .04, frame)
    for (let i = 0; i <= 3; i++) cab.box(side * (long - .02), -2.39, -wide + .14 + i * (wide * 2 - .28) / 3, .06, .76, i % 3 ? .045 : .11, i % 3 ? frame : cream)
    cab.box(side * (long - .02), -2.05, 0, .065, .09, wide * 2 - .2, cream)
    // Running rail and a destination board.
    cab.box(0, -3.53, side * (wide + .03), long * 2 - .4, .035, .035, tin)
    cab.box(side * (long + .02), -3.08, 0, .02, .2, .62, cream)
    // Heads and shoulders against the lamp.
    for (const [x, tall] of [[-.72, .02], [.18, -.05], [.66, .05]]) {
      cab.box(x * side, -2.66 + tall, side * (wide - .075), .27, .22, .03, coat)
      cab.box(x * side, -2.43 + tall, side * (wide - .075), .15, .17, .03, coat)
      cab.box(x * side, -2.35 + tall, side * (wide - .06), .23, .035, .03, coat)
    }
  }
  const car = cab.finish(scene, 'Pass gondola')
  const lamplight = new THREE.Mesh(new THREE.BoxGeometry(long * 2 - .26, .72, wide * 2 - .24),
    new THREE.MeshBasicMaterial({ color: 0x8e6138 }))
  lamplight.position.y = -2.38
  car.add(lamplight)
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
