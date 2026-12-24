// The night boat, warped in under the Jetty wall: the coastal steamer that sounds its horn before the
// tide turns. Only what stands above the wall is seen from the quay, so the height is in the funnel,
// the bridge and the masts. Its lit ports and lamps are real sources; nothing else glows.
import * as THREE from 'three'
import { District } from './scenery-mesh.js'

export const steamer = Object.freeze({ x: -45.8, z: -3, length: 31, beam: 7 })
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const tau = Math.PI * 2
const black = 0x17181a, white = 0xc9c5b6, red = 0x6e2c22, teak = 0x6b5138, iron = 0x2c3033, rust = 0x5c3420, rope = 0x8a7a5c, canvas = 0x8d8468, brass = 0x8a6a34

// Along the hull, stern to stem (local +z): half breadth, and the height of the deck above the water.
/** @type {[number, number, number][]} */
const stations = [
  [-15.5, 1.9, 3.9], [-14, 2.9, 3.9], [-11, 3.4, 3.8], [-10.9, 3.4, 3], [-5, 3.5, 3], [1, 3.5, 3], [7, 3.35, 3],
  [8.9, 3, 3.1], [9, 3, 4.2], [12, 2.1, 4.45], [14.4, .9, 4.75], [15.6, .05, 5]
]

function hull(m) {
  // Keel to bulwark: red boot-top, then black plating in strakes that do not quite match.
  /** @type {[number, number, number][]} */
  const rows = [[.62, -.9, red], [.93, .15, red], [.985, .62, 0xbdb7a4], [.99, .74, black], [1, 1.9, 0x1d1e20]]
  const side = (s, [z, w, deck]) => [...rows.map(([k, y]) => v(s * w * k, y, z)), v(s * w * 1.01, deck - .08, z), v(s * w * 1.035, deck + .82, z)]
  const hues = [red, red, 0xbdb7a4, black, 0x1d1e20, black]
  const quad = (a, b, c, d, hue) => { m.triangle(a, b, c, hue); m.triangle(a, c, d, hue) }
  for (let i = 1; i < stations.length; i++) {
    for (const s of [-1, 1]) {
      const a = side(s, stations[i - 1]), b = side(s, stations[i])
      for (let j = 0; j < hues.length; j++) quad(a[j], b[j], b[j + 1], a[j + 1], hues[j])
      m.span(a[6], b[6], .07, teak, 5)
      m.span(a[5].clone().setX(a[5].x * 1.02), b[5].clone().setX(b[5].x * 1.02), .09, 0x26272a, 5)
    }
    const [z0, w0, d0] = stations[i - 1], [z1, w1, d1] = stations[i]
    quad(v(-w0, d0, z0), v(w0, d0, z0), v(w1, d1, z1), v(-w1, d1, z1), 0x6e6350)
  }
  const stern = [side(-1, stations[0]), side(1, stations[0])]
  for (let j = 0; j < hues.length; j++) quad(stern[0][j], stern[1][j], stern[1][j + 1], stern[0][j + 1], hues[j])
}

// A rounded boat on davits, under a laced canvas cover.
function lifeboat(m, x, y, z) {
  const at = (t, up, out) => v(x + out * Math.sin(t * Math.PI) ** .6 * .62, y + up + .12 * (2 * t - 1) ** 2, z + (t - .5) * 4.2)
  for (let i = 0; i < 10; i++) {
    const a = i / 10, b = (i + 1) / 10
    for (const s of [-1, 1]) {
      const low = [at(a, 0, s * .45), at(b, 0, s * .45)], mid = [at(a, .42, s), at(b, .42, s)], top = [at(a, .72, s), at(b, .72, s)]
      for (const [p, q, hue] of [[low, mid, white], [mid, top, white]]) { m.triangle(p[0], p[1], q[1], hue); m.triangle(p[0], q[1], q[0], hue) }
      const ridge = [at(a, .98, 0), at(b, .98, 0)]
      m.triangle(top[0], top[1], ridge[1], canvas); m.triangle(top[0], ridge[1], ridge[0], canvas)
      m.span(top[0], top[1], .045, teak, 4)
    }
  }
  for (const dz of [-1.6, 1.6]) {
    m.span(v(x - .55, y - .9, z + dz), v(x - .4, y + 1.3, z + dz), .07, white, 6)
    m.span(v(x - .4, y + 1.3, z + dz), v(x + .15, y + 1.55, z + dz), .07, white, 6)
    m.span(v(x + .15, y + 1.55, z + dz), v(x + .1, y + .95, z + dz), .02, rope, 4)
  }
}

function cowl(m, x, y, z) {
  m.post(x, y, z, .24, 1.3, white, .24, 10)
  m.stone(x, y + 1.42, z, .42, .4, .42, white, 0, 1)
  m.stone(x + .24, y + 1.44, z, .26, .28, .28, red, 0, 1)
}

// `glass` is every pane that is dark most nights and lit on hers.
function build(m, lit, glass, random) {
  hull(m)
  // Plating: seams, rust weeping from the scuppers and the hawse, ports with brass rims.
  for (const s of [-1, 1]) {
    for (let z = -12; z <= 6; z += 1.5) {
      m.box(s * 3.55, 2.12 + random() * .1, z, .03, 1.5 + random() * .4, .04, 0x232427)
      if (random() < .55) m.box(s * 3.555, 1.9 + random() * .3, z + .5 + random() * .4, .03, .7 + random() * 1.4, .06 + random() * .14, rust)
    }
    for (let z = -9; z <= 6; z += 2.5) {
      m.box(s * 3.55, 1.95, z, .09, .42, .42, brass)
      if ((z + 9) % 7.5 === 0) lit.box(s * 3.61, 1.95, z, .02, .27, .27, 0xffbd73)
      else glass.box(s * 3.6, 1.95, z, .02, .3, .3, 0xffffff)
    }
    m.stone(s * 1.55, 3.5, 12.9, .28, .7, .5, iron, 0, 0)
    m.box(s * 1.75, 2.6, 12.95, .04, 1.7, .22, rust)
  }
  // Deckhouse, boat deck and the varnished wheelhouse above it.
  m.box(0, 4.25, -3.4, 5.3, 2.5, 8.6, white)
  m.box(0, 5.58, -3.4, 6.5, .16, 9.4, teak)
  for (const s of [-1, 1]) {
    for (let z = -7.2; z <= .4; z += 1.5) {
      const home = random() < .3
      m.box(s * 2.66, 4.45, z, .03, .66, .56, brass)
      ;(home ? lit : glass).box(s * 2.685, 4.45, z, .02, .54, .44, home ? 0xffb765 : 0xffffff)
    }
    for (let z = -7.9; z <= 1.2; z += 1.3) m.post(s * 3.2, 5.66, z, .035, .95, white)
    for (const h of [6.12, 6.6]) m.span(v(s * 3.2, h, -7.9), v(s * 3.2, h, 1.2), .03, teak, 4)
  }
  m.box(0, 6.85, .1, 4.2, 2.35, 2.5, teak)
  m.box(0, 8.12, .1, 4.8, .2, 3.1, white)
  for (let x = -1.6; x <= 1.7; x += .8) {
    ;(x > .5 ? lit : glass).box(x, 7.25, 1.36, .6, .68, .02, x > .5 ? 0xd9a25c : 0xffffff)
    m.box(x + .4, 7.25, 1.37, .09, .8, .05, 0x3f2d1f)
  }
  for (const s of [-1, 1]) {
    for (const z of [-.6, .6]) glass.box(s * 2.11, 7.25, z, .03, .68, .8, 0xffffff)
    m.box(s * 2.9, 6.6, 1.5, 1.4, .9, .12, white)
    // Sidelights in their screens: red to port, green to starboard.
    lit.box(s * 3.6, 6.75, 1.45, .2, .24, .12, s > 0 ? 0xb02a1c : 0x1f8a52)
  }
  // One tall raked funnel, black with a red band, wire stays and the brass whistle.
  const foot = v(0, 5.6, -3.6), top = v(0, 11.6, -4.5)
  const ring = (t, r) => i => foot.clone().lerp(top, t).add(v(Math.cos(i / 16 * tau) * r, 0, Math.sin(i / 16 * tau) * r * 1.12))
  const bands = [[0, black], [.55, red], [.68, white], [.71, red], [.82, black], [1, black]]
  for (let k = 0; k < bands.length - 1; k++) {
    const a = ring(bands[k][0], 1.12 - bands[k][0] * .12), b = ring(bands[k + 1][0], 1.12 - bands[k + 1][0] * .12)
    const hue = k === 1 || k === 3 ? red : bands[k][1]
    for (let i = 0; i < 16; i++) { m.triangle(a(i), b(i), b(i + 1), hue); m.triangle(a(i), b(i + 1), a(i + 1), hue) }
  }
  const lip = ring(1, 1.06)
  for (let i = 0; i < 16; i++) m.span(lip(i), lip(i + 1), .09, iron, 5)
  for (const s of [-1, 1]) for (const z of [-7.6, .2]) m.span(foot.clone().lerp(top, .86), v(s * 3.2, 5.7, z), .022, iron, 3)
  m.span(v(.5, 5.6, -2.55), v(.5, 10.1, -3.2), .06, brass, 6)
  m.post(.5, 10.1, -3.2, .13, .5, brass, .1, 8)
  lifeboat(m, -2.55, 6.4, -5.6)
  lifeboat(m, 2.55, 6.4, -5.6)
  cowl(m, -1.7, 5.66, -1.2)
  cowl(m, 1.7, 5.66, -1.2)
  cowl(m, -2.1, 3, 2.2)
  cowl(m, 2.2, 3.85, -12.4)
  // Masts with derricks; the fore one holds a sling of casks over the open hold.
  for (const [z, deck, high] of [[6.2, 3, 15.5], [-9.6, 3, 13.5]]) {
    m.post(0, deck, z, .2, high - deck, 0x7a5c3c, .09, 10)
    m.box(0, high - 3.2, z, 2.6, .12, .12, 0x6a5034)
    lit.stone(0, high - 1.6, z + .22, .13, .17, .13, 0xffd39a, 0, 1)
    m.box(0, high - 1.36, z + .22, .34, .08, .34, iron)
    for (const s of [-1, 1]) for (const k of [-2.2, -.8]) m.span(v(s * 3.45, deck + .85, z + k), v(0, high - .9, z), .022, iron, 3)
    m.span(v(0, high, z), v(0, deck + 1.9, z > 0 ? 15.4 : -15.4), .018, iron, 3)
  }
  m.span(v(0, 15.5, 6.2), v(0, 13.5, -9.6), .014, iron, 3)
  const head = v(1.7, 9.4, 3.2)
  m.span(v(.1, 4.2, 5.9), head, .12, 0x7a5c3c, 8)
  m.span(v(0, 13.4, 6.2), head, .022, rope, 4)
  m.span(head, v(1.7, 6.7, 3.2), .025, rope, 4)
  for (const [dx, dz] of [[-.35, -.3], [.35, -.3], [-.35, .3], [.35, .3]]) m.span(v(1.7, 6.7, 3.2), v(1.7 + dx, 5.6, 3.2 + dz), .02, rope, 3)
  for (const [dx, dz] of [[-.32, -.02], [.32, .04]]) {
    m.post(1.7 + dx, 4.7, 3.2 + dz, .3, .9, 0x6a4a2c, .3, 12)
    for (const h of [4.85, 5.4]) m.post(1.7 + dx, h, 3.2 + dz, .315, .07, iron, .315, 12)
  }
  m.box(0, 3.3, 3.4, 3.4, .6, 3.6, 0x4a3a28)
  m.box(0, 3.66, 3.9, 3.6, .1, 2.4, canvas, .03)
  // Deck cargo aft and forward, roped down.
  for (let i = 0; i < 26; i++) {
    const z = i < 16 ? -14 + random() * 3 : 9.8 + random() * 2.4, x = (random() - .5) * (i < 16 ? 4.4 : 2.4)
    const deck = i < 16 ? 3.85 : 4.35
    if (random() < .5) m.post(x, deck, z, .32, .8 + random() * .2, 0x6a4a2c, .3, 10)
    else m.box(x, deck + .3, z, .5 + random() * .7, .6, .5 + random() * .6, [0x6b5638, 0x57452f, canvas][Math.floor(random() * 3)], random() * 1.5)
  }
  for (const s of [-1, 1]) m.post(s * .5, 4.6, 13.1, .2, .45, iron, .2, 10)
}

// Coal smoke leaning inland off the funnel, soft puffs that swell and thin as they go.
export function softPuff() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1
    const soft = Math.max(0, 1 - Math.hypot(dx, dy) - .12 * Math.sin(dx * 9 + dy * 4) * Math.sin(dy * 11 - dx * 3))
    data.set([255, 255, 255, Math.round(255 * soft * soft)], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function smoke(boat) {
  const map = softPuff()
  const puffs = Array.from({ length: 14 }, (_, i) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x5d5e60, transparent: true, depthWrite: false }))
    puff.name = 'Solis / funnel smoke ' + i
    puff.renderOrder = 23
    boat.add(puff)
    return puff
  })
  return time => {
    for (const [i, puff] of puffs.entries()) {
      // From the funnel's lip, in the boat's own frame.
      const age = (time * .09 + i / puffs.length) % 1
      puff.position.set(age * 5 + Math.sin(i * 2.1 + time * .4) * age, 11.9 + age * 6, 4.5 + age * 9)
      puff.scale.setScalar(1.5 + age * 7)
      puff.material.opacity = .62 * (1 - age) * Math.min(1, age * 9)
      puff.material.rotation = i + age * 1.3
    }
  }
}

// Head and stern ropes up to the wall, and the plank gangway the passengers came down. `sea`, `scale`
// and `z` are where the boat lies.
export function shoreLines(parent, name, sea, scale = 1, z0 = /** @type {number} */ (steamer.z)) {
  const shore = new District()
  const line = (a, b, sag, radius, hue) => {
    for (let i = 0; i < 8; i++) {
      const at = t => a.clone().lerp(b, t).add(v(0, -sag * 4 * t * (1 - t), 0))
      shore.span(at(i / 8), at((i + 1) / 8), radius, hue, 4)
    }
  }
  for (const [from, to] of [[-13.5, -9], [-15.5, -20], [10.5, 3.5], [13.5, 11]]) {
    line(v(steamer.x + 2.6 * scale, sea + 4.4 * scale, z0 - from * scale), v(-36.62, 1.08, z0 - to * scale), .55, .045, rope)
    shore.post(-36.7, 1.04, z0 - to * scale, .11, .12, iron, .13, 8)
  }
  const down = v(steamer.x + 3.3 * scale, sea + 3.95 * scale, z0 + .6), up = v(-36.7, 1.12, down.z + .8)
  const run = up.clone().sub(down)
  for (const side of [-.55, .55]) {
    const off = v(0, 0, side)
    shore.span(down.clone().add(off), up.clone().add(off), .08, teak, 4)
    shore.span(down.clone().add(off).add(v(0, .95, 0)), up.clone().add(off).add(v(0, .95, 0)), .025, rope, 4)
    for (let t = 0; t <= 1; t += .25) shore.span(down.clone().addScaledVector(run, t).add(off), down.clone().addScaledVector(run, t).add(off).add(v(0, .95, 0)), .03, iron, 4)
  }
  for (let t = .03; t < 1; t += .055) {
    const p = down.clone().addScaledVector(run, t)
    shore.box(p.x, p.y + .03, p.z, .24, .07, 1.14, t % .11 < .055 ? teak : 0x5a432e)
  }
  return shore.finish(parent, name, false, 0xc4c8ca)
}

/** 'Solis / steamer' holds 'Solis / night boat' (moves with her) and her shore lines and gangway. */
export function buildSteamer(scene, seaLevel, random) {
  const ship = new District(), lit = new District(), glass = new District()
  build(ship, lit, glass, random)
  const whole = new THREE.Group(), boat = new THREE.Group()
  whole.name = 'Solis / steamer'
  boat.name = 'Solis / night boat'
  boat.position.set(steamer.x, seaLevel, steamer.z)
  whole.add(boat)
  scene.add(whole)
  // Bow to the north, towards the light on the breakwater.
  const hullMesh = ship.finish(boat, 'Solis / night boat hull', false, 0xc4c4c8)
  const lamps = /** @type {THREE.Mesh} */ (lit.finish(boat, 'Solis / night boat lamps'))
  const windows = /** @type {THREE.Mesh} */ (glass.finish(boat, 'Solis / night boat windows'))
  for (const [part, look] of /** @type {[THREE.Mesh, THREE.MeshBasicMaterialParameters][]} */ ([[lamps, { vertexColors: true }], [windows, { color: 0x10181c }]])) {
    /** @type {THREE.Material} */ (part.material).dispose()
    part.material = new THREE.MeshBasicMaterial({ ...look, side: THREE.DoubleSide })
  }
  for (const part of [hullMesh, lamps, windows]) part.rotation.y = Math.PI
  shoreLines(whole, 'Solis / steamer shore lines', seaLevel)
  return smoke(boat)
}
