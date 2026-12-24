// The company's harbour launch, built to be seen from underneath: lofted plating with rivets and rust,
// red lead below a white strake, propeller, rudder, bilge keels, and above the bulwark a white
// deckhouse, a red funnel and one mast. Local axes: +x bow, +y up, +z starboard; y 0 is mid-hull.
import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { weather } from './weathering.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const smooth = t => t * t * (3 - 2 * t)
const black = 0x2d3238, lead = 0x9a2a1c, white = 0xd8d2c0, iron = 0x26292d, rust = 0x6a3a1e, bronze = 0x8a6a2c, teak = 0x6b4a30

const HALF = 11, WATER = -.6
const beam = x => x < 0 ? 3.8 * (1 - .22 * (-x / HALF) ** 3) : 3.8 * Math.max(0, 1 - (x / HALF) ** 2.4) ** .72
const keel = x => -2.9 + (x < -6 ? 1.7 * smooth((-6 - x) / 5) : 0) + (x > 7.5 ? 1.5 * smooth((x - 7.5) / 3.5) : 0)
const deck = x => 2.2 + .7 * (x / HALF) ** 2

/** One side of a cross-section from keel to bulwark top, as [half breadth, height] pairs. */
export function section(x) {
  const w = beam(x), k = keel(x), d = deck(x), up = f => k + (WATER - k) * f
  return [[0, k], [.34 * w, up(.04)], [.7 * w, up(.14)], [.9 * w, up(.35)], [.98 * w, up(.66)], [w, WATER],
    [1.045 * w, WATER + .12], [1.045 * w, WATER + .42], [w, WATER + .5], [w, .9], [.985 * w, d], [.985 * w, d + .75]]
}
// Which points of the section each colour runs between.
const BANDS = [[0, 5, lead], [5, 8, white], [8, 11, black]]

// Plate seams with their rivets, and rust run down from them: 8 m by 4 m, wrapping.
function plating() {
  const W = 512, H = 256, height = new Float32Array(W * H), colour = new Uint8Array(W * H * 4)
  let state = 9127
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
  const tone = new Float32Array(W * H).fill(1), stain = new Float32Array(W * H)
  const at = (x, y) => ((y + H) % H) * W + (x + W) % W
  const ROW = 51, PLATE = 171
  for (let y = 0; y < H; y++) {
    const row = Math.floor(y / ROW)
    for (let x = 0; x < W; x++) {
      const along = x + row * 77, plate = Math.floor(along / PLATE)
      const u = along % PLATE, w = y % ROW
      // Each plate sits a little differently and has weathered on its own.
      tone[at(x, y)] = .86 + .14 * (((row * 31 + plate * 17) % 7) / 6)
      height[at(x, y)] = w < 6 ? 1 : .25 * (w / ROW)
      if (w < 2 || u < 2) { tone[at(x, y)] *= .5; height[at(x, y)] = -.6 }
    }
  }
  const rivet = (cx, cy) => {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const r = Math.hypot(dx, dy) / 3
      if (r > 1) continue
      const i = at(cx + dx, cy + dy)
      height[i] = Math.max(height[i], 1 + 1.6 * Math.sqrt(1 - r * r))
      tone[i] *= dy < 0 ? .72 : 1.1
    }
  }
  const streak = (cx, cy, long, wide, strength) => {
    for (let s = 0; s < long; s++) for (let dx = -wide; dx <= wide; dx++) {
      const i = at(cx + dx + Math.round(Math.sin(s * .11 + cx) * 1.5), cy - s)
      stain[i] = Math.min(1, stain[i] + strength * (1 - s / long) * (1 - Math.abs(dx) / (wide + 1)))
    }
  }
  for (let row = 0; row * ROW < H; row++) {
    for (let x = 4; x < W; x += 13) { rivet(x, row * ROW + 6); if (random() < .14) streak(x, row * ROW + 5, 12 + random() * 60, 1 + random() * 2, .7) }
    for (let p = 0; p * PLATE < W + PLATE; p++) for (let y = 12; y < ROW - 4; y += 9) rivet(p * PLATE - row * 77 + 6, row * ROW + y)
  }
  for (let n = 0; n < 70; n++) streak(Math.floor(random() * W), Math.floor(random() * H), 20 + random() * 90, 2 + random() * 7, .2 + random() * .4)
  const normal = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y), grain = .93 + random() * .14, s = stain[i]
    const t = Math.min(1, tone[i] * grain)
    colour.set([255 * t, 255 * t * (1 - .42 * s), 255 * t * (1 - .68 * s), 255], i * 4)
    const n = v(height[at(x - 1, y)] - height[at(x + 1, y)], height[at(x, y - 1)] - height[at(x, y + 1)], 1.6).normalize()
    normal.set([128 + 127 * n.x, 128 + 127 * n.y, 128 + 127 * n.z, 255], i * 4)
  }
  return [colour, normal].map((data, k) => {
    const map = new THREE.DataTexture(data, W, H)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    if (k === 0) map.colorSpace = THREE.SRGBColorSpace
    map.needsUpdate = true
    return map
  })
}

function hull() {
  const position = [], colour = [], uv = [], index = []
  const tint = new THREE.Color(), brown = new THREE.Color(rust)
  const stations = 150
  const weed = new THREE.Color(0x1f2e16), orange = new THREE.Color(0x8a4418)
  // Rust weeps from a scupper every 2.4 m, and the weed grows where the water has been to.
  const weep = x => { let w = 0; for (let k = -4; k <= 4; k++) w += Math.exp(-(((x - k * 2.4 - .35) / .17) ** 2)); return Math.min(1, w) }
  const xs = Array.from({ length: stations + 1 }, (_, i) => -HALF + i / stations * 2 * HALF)
  const push = (p, c, u, w) => { position.push(p.x, p.y, p.z); colour.push(c.r, c.g, c.b); uv.push(u, w); return position.length / 3 - 1 }
  for (const side of [-1, 1]) for (const [from, to, hue] of BANDS) {
    const base = position.length / 3, n = to - from + 1
    for (const [i, x] of xs.entries()) {
      const ring = section(x)
      let girth = 0
      for (let j = 1; j <= to; j++) {
        if (j - 1 >= from) continue
        girth += Math.hypot(ring[j][0] - ring[j - 1][0], ring[j][1] - ring[j - 1][1])
      }
      for (let j = from; j <= to; j++) {
        if (j > from) girth += Math.hypot(ring[j][0] - ring[j - 1][0], ring[j][1] - ring[j - 1][1])
        const [w, y] = ring[j]
        tint.set(hue)
        // Rust eats hardest along the waterline, in patches.
        const near = Math.max(0, 1 - Math.abs(y - WATER) / .8)
        const patch = .5 + .5 * Math.sin(x * 2.3 + side * 2 + Math.sin(x * 5.9) * 1.7)
        tint.lerp(brown, near * patch * .75)
        if (hue === black) tint.lerp(orange, weep(x) * Math.min(1, Math.max(0, (y + .1) / 2.6)) ** 1.4 * (.55 + .45 * Math.sin(x * 31 + side)))
        const green = Math.max(0, 1 - Math.abs(y - WATER + .15) / .55) * (.5 + .5 * Math.sin(x * 3.7 + side * 4 + Math.sin(x * 9.1) * 2)) ** 2
        if (hue !== black) tint.lerp(weed, green * .8)
        push(v(x, y, side * w), tint, (x + side * 3.1) / 8, girth / 4)
      }
      if (i === 0) continue
      for (let j = 0; j < n - 1; j++) {
        const a = base + (i - 1) * n + j, b = base + i * n + j
        if (side > 0) index.push(a, b, b + 1, a, b + 1, a + 1)
        else index.push(a, b + 1, b, a, a + 1, b + 1)
      }
    }
  }
  // The transom, and the planked deck.
  const flat = (points, hex, scale) => {
    tint.set(hex)
    const ids = points.map(p => push(p, tint, p.z / scale, (p.y + p.x) / scale))
    for (let i = 1; i < ids.length - 1; i++) index.push(ids[0], ids[i], ids[i + 1])
  }
  const stern = section(-HALF)
  flat([...stern.map(([w, y]) => v(-HALF, y, -w)), ...stern.slice().reverse().map(([w, y]) => v(-HALF, y, w))], black, 4)
  for (let i = 1; i < xs.length; i++) {
    const [a, b] = [xs[i - 1], xs[i]]
    flat([v(a, deck(a), -beam(a) * .98), v(a, deck(a), beam(a) * .98), v(b, deck(b), beam(b) * .98), v(b, deck(b), -beam(b) * .98)], teak, 1.3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const [map, normalMap] = plating()
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap, roughness: .58, metalness: .25, side: THREE.DoubleSide })
  paint.normalScale.setScalar(1.6)
  // Chipped paint, and still wet from the harbour. She hangs well clear of any splash from the ground.
  weather(paint, { chips: .6, wet: .7, splash: 0, streak: .9, base: 18 })
  return new THREE.Mesh(geometry, paint)
}

/** Returns { group, hawse, keelAt(x), sling(x) }: the last three are points in the launch's own axes. */
export function buildLaunch() {
  const group = new THREE.Group()
  const plates = hull()
  plates.name = 'Night / launch plating'
  plates.castShadow = plates.receiveShadow = true
  group.add(plates)

  const m = new District(), lit = new District()
  const box = (x, y, z, w, h, d, hue) => m.box(x, y, z, w, h, d, hue)
  const solid = (geometry, hue, at, scale = v(1, 1, 1), turn = new THREE.Quaternion()) => m.shape(geometry, hue, at, scale, turn)
  const ball = new THREE.TorusGeometry(1, .28, 6, 14)

  // Along the sides: the timber rubbing strake's rail, bulwark capping, and the ten lit ports.
  for (const side of [-1, 1]) {
    for (let x = -HALF; x < HALF - .1; x += 1) {
      const a = Math.min(HALF, x + 1)
      m.span(v(x, deck(x) + .76, side * beam(x) * .99), v(a, deck(a) + .76, side * beam(a) * .99), .11, teak, 6)
      m.span(v(x, WATER + .27, side * beam(x) * 1.07), v(a, WATER + .27, side * beam(a) * 1.07), .09, teak, 5)
    }
    for (const x of [-7.6, -5, -2.4, .2, 2.8]) {
      const z = side * beam(x) * 1.005
      solid(ball, bronze, v(x, .95, z), v(.34, .34, .34))
      lit.box(x, .95, z, .46, .46, .05, 0xffffff)
    }
    // Bilge keel, mooring bitts, a lifebuoy.
    for (let x = -5; x < 4; x += 1) m.span(v(x, keel(x) + .7, side * beam(x) * .92), v(x + 1, keel(x + 1) + .7, side * beam(x + 1) * .92), .09, lead, 4)
    for (const x of [-9.3, 7.4]) box(x, deck(x) + .9, side * beam(x) * .9, .5, .5, .24, iron)
    solid(ball, 0xb8341f, v(-3.4, deck(-3.4) + .25, side * (beam(-3.4) + .14)), v(.42, .42, .42))
  }
  // Under the water: keel bar, stem, shaft, a four-bladed screw and the rudder behind it.
  for (let x = -6.5; x < 9.5; x += 1) m.span(v(x, keel(x) - .06, 0), v(x + 1, keel(x + 1) - .06, 0), .14, iron, 5)
  m.span(v(9.5, keel(9.5), 0), v(HALF, deck(HALF) + .75, 0), .15, iron, 6)
  m.span(v(-6.4, -2.7, 0), v(-9.6, -2.3, 0), .17, iron, 8)
  m.stone(-9.75, -2.3, 0, .34, .24, .24, bronze, 0, 1)
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + .35
    const turn = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), a).multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), .6))
    const reach = v(0, .62, 0).applyAxisAngle(v(1, 0, 0), a)
    solid(new THREE.SphereGeometry(1, 8, 6), bronze, v(-9.75, -2.3, 0).add(reach), v(.07, .62, .36), turn)
  }
  // The rudder: a plated blade with its frame, rust running down it and weed on its trailing edge.
  for (const [k, hue] of [0x9a2a1c, 0x7a2a1a, 0x6a3a1e, 0x8a2e1c].entries()) box(-10.5 - k * .22, -2.05 - k * .05, 0, .22, 1.7 - k * .1, .14, hue)
  for (const y of [-2.85, -2.05, -1.25]) box(-10.9, y, 0, 1.0, .08, .2, iron)
  box(-11.4, -2.3, 0, .06, 1.4, .17, 0x1f2e16)
  m.span(v(-10.25, -3, 0), v(-10.25, -.9, 0), .09, iron, 6)
  m.span(v(-10.25, -3, 0), v(-7, -2.9, 0), .08, iron, 5)

  // Deckhouse and wheelhouse, windows in their frames.
  box(-2.4, deck(0) + 1.15, 0, 7.4, 2.3, 4.6, white)
  box(-2.4, deck(0) + 2.36, 0, 7.9, .12, 5.1, teak)
  box(.1, deck(0) + 3.35, 0, 2.8, 1.9, 3.6, white)
  box(.1, deck(0) + 4.36, 0, 3.3, .12, 4.1, teak)
  for (const side of [-1, 1]) {
    for (let x = -5.3; x <= .6; x += 1.45) { box(x, deck(0) + 1.4, side * 2.31, .82, .82, .05, bronze); lit.box(x, deck(0) + 1.4, side * 2.33, .66, .66, .04, 0xffffff) }
    for (const x of [-.6, .75]) { box(x, deck(0) + 3.6, side * 1.81, 1, .76, .05, teak); box(x, deck(0) + 3.6, side * 1.83, .86, .62, .04, 0x141c20) }
  }
  for (const z of [-1.1, 0, 1.1]) { box(1.52, deck(0) + 3.6, z, .05, .76, .96, teak); box(1.54, deck(0) + 3.6, z, .04, .62, .82, 0x141c20) }
  // The funnel, raked, red with a black top and the whistle on it.
  const foot = v(-3.6, deck(0) + 2.3, 0), top = v(-4.4, deck(0) + 6.3, 0)
  m.span(foot, foot.clone().lerp(top, .74), .95, lead, 18)
  m.span(foot.clone().lerp(top, .74), top, .97, black, 18)
  solid(ball, iron, top, v(.98, .98, .5), new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), Math.PI / 2))
  solid(ball, white, foot.clone().lerp(top, .55), v(.99, .99, .35), new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), Math.PI / 2))
  m.span(v(-2.6, deck(0) + 2.3, .5), v(-2.8, deck(0) + 5.2, .5), .07, bronze, 6)
  // One mast with its yard and stays.
  const mast = v(5.2, deck(5.2), 0), head = v(5.2, deck(5.2) + 8, 0)
  m.span(mast, head, .16, 0x7a5c3c, 10)
  m.span(v(5.2, head.y - 2, -1.6), v(5.2, head.y - 2, 1.6), .07, 0x7a5c3c, 6)
  for (const end of [v(HALF, deck(HALF) + .75, 0), v(-.2, deck(0) + 4.4, 0), v(5.6, deck(5.6) + .75, beam(5.6) * .98), v(5.6, deck(5.6) + .75, -beam(5.6) * .98)]) m.span(head, end, .025, iron, 4)
  for (const x of [3.6, 7.2]) { m.post(x, deck(x), 1.1, .24, 1, white, .24, 10); m.stone(x, deck(x) + 1.15, 1.1, .4, .36, .4, lead, 0, 1) }
  // Hawse pipes at the bow.
  const hawse = v(8.4, .95, beam(8.4) * 1.01)
  for (const side of [-1, 1]) solid(ball, iron, v(8.4, .95, side * beam(8.4) * 1.01), v(.36, .36, .36))
  ball.dispose()
  const fittings = m.finish(group, 'Night / launch fittings')
  fittings.castShadow = true
  const ports = lit.finish(group, 'Night / launch ports')
  ;/** @type {any} */ (ports).material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb860).multiplyScalar(4) })

  return {
    group, hawse,
    keelAt: x => v(x, keel(x) - .15, 0),
    /** The points of a sling under the hull at x, from the port bulwark under the keel to starboard. */
    sling: x => {
      const ring = section(x)
      return [...ring.slice().reverse().map(([w, y]) => v(x, y - .1, -w * 1.09)), ...ring.slice(1).map(([w, y]) => v(x, y - .1, w * 1.09))]
    }
  }
}
