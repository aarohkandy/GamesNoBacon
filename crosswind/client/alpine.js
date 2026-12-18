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
const supports = [[-138, 50], [-83, 17.5], [-46, 21], [47, 24], [98, 35], [146, 48]]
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
    mesh.span(v(x, top - 4.46, z), v(x, top - 1.37, z + lane * 1.09), .16, steel)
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

// A pressed shell with chamfered corners and inward-sloping glass. The
// tinted panes catch a pale strip of sky over the darker reflected valley.
function cabinShell(cab, frame) {
  const enamel = 0xb93521
  function ring(y, x, z, cut) {
    return [[x - cut, z], [x, z - cut], [x, cut - z], [x - cut, -z],
      [cut - x, -z], [-x, cut - z], [-x, z - cut], [cut - x, z]].map(([u, w]) => v(u, y, w))
  }
  let edge = ring(-2.02, 1.11, .84, .25)
  function band(y, x, z, cut, paint, base = paint) {
    const next = ring(y, x, z, cut)
    const hi = new THREE.Color(paint), lo = new THREE.Color(base)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      const a = edge[i], b = next[i], c = next[j], d = edge[j]
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      const p = cab.positions.length / 3
      for (const vertex of [a, b, c, d]) {
        const color = vertex === b || vertex === c ? lo : hi
        cab.positions.push(vertex.x, vertex.y, vertex.z)
        cab.normals.push(normal.x, normal.y, normal.z)
        cab.colors.push(color.r, color.g, color.b)
      }
      cab.indices.push(p, p + 1, p + 2, p, p + 2, p + 3)
    }
    edge = next
  }
  for (let i = 1; i < 7; i++) cab.triangle(edge[0], edge[i], edge[i + 1], snow)
  band(-2.1, 1.27, 1.03, .31, snow)
  band(-2.22, 1.33, 1.08, .33, 0xe66842, enamel)
  band(-2.31, 1.25, 1.01, .32, frame)
  const seals = edge
  band(-2.6, 1.28, 1.03, .32, 0x304559, 0x7495aa)
  band(-2.85, 1.31, 1.05, .32, 0x527389, 0x243946)
  band(-3.47, 1.37, 1.09, .32, 0x15232d, 0x354956)
  for (let i = 0; i < 8; i++) cab.span(seals[i], edge[i], .043, frame, 4)
  band(-3.54, 1.39, 1.11, .32, frame)
  band(-3.62, 1.4, 1.12, .32, 0xf8ddbb)
  band(-3.98, 1.35, 1.08, .32, 0xdb492c, enamel)
  band(-4.23, 1.15, .94, .27, enamel, 0x74221a)
  band(-4.32, 1.11, .9, .24, frame)
  for (let i = 1; i < 7; i++) cab.triangle(edge[0], edge[i + 1], edge[i], frame)
}

function cabin(scene) {
  const cab = new District(), frame = 0x202c35
  // The grip rides on the line. A swan-neck hanger passes outside the
  // tower rollers, then turns under the beam to pick up the cabin roof.
  cab.box(0, .045, 0, .94, .17, .21, frame)
  cab.span(v(0, .045, 0), v(0, .045, .7), .107, steel)
  cab.span(v(0, .045, .7), v(0, -.45, 1.12), .107, steel)
  cab.span(v(0, -.45, 1.12), v(0, -1.73, 1.12), .093, steel)
  cab.span(v(0, -1.73, 1.12), v(0, -1.92, 0), .102, steel)
  cab.box(0, -1.96, 0, 1.62, .19, .37, frame)
  cabinShell(cab, frame)
  for (const side of [-1, 1]) {
    for (const x of [-.59, 0, .59]) {
      cab.span(v(x, -2.31, side * 1.01), v(x, -3.55, side * 1.107), .043, frame, 4)
      cab.span(v(x, -3.55, side * 1.12), v(x, -3.99, side * 1.086), .018, frame, 4)
    }
    cab.span(v(1.25 * side, -2.31, 0), v(1.38 * side, -3.55, 0), .04, frame, 4)
    cab.box(0, -4.19, side * 1.018, 1.39, .074, .18, steel)
    cab.box(side * 1.146, -4.24, 0, .09, .096, 1.28, frame)
  }
  return cab.finish(scene, 'Pass gondola')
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
      car.rotation.set(Math.sin(i + time * 1.25) * .025, lane > 0 ? yaw : yaw + Math.PI, 0, 'YXZ')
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
