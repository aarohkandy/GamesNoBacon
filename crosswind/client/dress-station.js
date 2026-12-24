// The 1947 tram station hall: glazed 15 cm tiling, riveted iron painted long ago, York flags worn along
// the walking line, enamel pendant lamps and the booking window. The three surfaces are painted here as
// data textures, sized in real metres, so that headless geometry tests build them too.
import * as THREE from 'three'
import { turned } from './city-fittings.js'

/** World metres one repeat of each surface covers, for the masonry batch's projection. */
export const STATION_METRES = Object.freeze({ glazed: 2.4, ironwork: 4.2 })
/** Where the six lamps hang, under the light owner's six station lights: [x, bulb height, z]. */
export const STATION_LAMPS = [11.95, 17.55].flatMap(x => [8, 11, 14].map(z => [x, 2.98, z]))

const SIZE = 1024
const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

// Value noise that wraps with the texture: `cells` lattice points across.
function noise(cells, rand) {
  const lattice = Float32Array.from({ length: cells * cells }, rand)
  return (x, y) => {
    const fx = x / SIZE * cells, fy = y / SIZE * cells
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0
    const at = (i, j) => lattice[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)]
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx, b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
    return a + (b - a) * sy
  }
}

function map(data, size, srgb) {
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

// Run one painter over a `size` texture, in 1024-unit coordinates. It returns [r, g, b, height, roughness].
// Row 0 is v = 0.
function paint(name, size, painter, relief, extra = {}) {
  const colour = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size), unit = SIZE / size
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, [r, g, b, h, gloss] = painter(x * unit, y * unit)
    colour.set([clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255), 255], i * 4)
    rough.set([255, clamp(gloss) * 255, 0, 255], i * 4)
    height[i] = h
  }
  const slope = relief / unit
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (i, j) => height[((j + size) % size) * size + (i + size) % size]
    const nx = (at(x - 1, y) - at(x + 1, y)) * slope, ny = (at(x, y - 1) - at(x, y + 1)) * slope
    const length = Math.hypot(nx, ny, 1)
    normal.set([(nx / length * .5 + .5) * 255, (ny / length * .5 + .5) * 255, (1 / length * .5 + .5) * 255, 255], (y * size + x) * 4)
  }
  return new THREE.MeshStandardMaterial({ name: 'Station / ' + name, vertexColors: true, map: map(colour, size, true),
    normalMap: map(normal, size), roughnessMap: map(rough, size), roughness: 1, metalness: 0, ...extra })
}

// Cream above, bottle green to the dado and along the frieze: sixteen 15 cm tiles to the repeat.
function glazed() {
  const rand = seeded(1947), T = 16, P = SIZE / T
  const tiles = Array.from({ length: T * T }, (_, i) => {
    const row = Math.floor(i / T)
    // Rows count up from the floor: green dado, a brown moulded course, cream, a green border.
    const band = row < 6 ? 'green' : row === 6 ? 'mould' : row < 15 ? 'cream' : 'green'
    const repair = band === 'cream' && rand() < .06
    const base = band === 'green' ? [30, 62, 44] : band === 'mould' ? [66, 40, 24] : repair ? [226, 224, 208] : [212, 196, 154]
    return { band, base, tone: .9 + rand() * .2, warm: rand() - .5, tx: (rand() - .5) * 1.1, ty: (rand() - .5) * 1.1,
      chip: rand() < .15 ? [Math.floor(rand() * 4), 4 + rand() * rand() * 17] : null,
      crack: rand() < .05 ? [rand() * P, rand() * P, rand() * 3.14] : null, crazed: rand() < .22 }
  })
  const mottle = noise(96, rand), cloud = noise(9, rand), soot = noise(5, rand), fine = noise(384, rand)
  const streak = noise(128, rand), broad = noise(11, rand)
  return paint('glazed tiling', 1024, (x, y) => {
    const col = Math.floor(x / P), row = Math.floor(y / P), t = tiles[row * T + col], u = x - col * P, v = y - row * P
    const edge = Math.min(u, P - u, v, P - v)
    const grime = step(.55, .85, cloud(x, y) * .6 + soot(x, y) * .5)
    if (edge < 1.3) {
      const g = .75 + fine(x, y) * .5
      return [74 * g, 66 * g, 52 * g, -.5, .88]
    }
    let h = step(1.3, 7, edge) * 1.1 + t.tx * (u - P / 2) / P + t.ty * (v - P / 2) / P
    let gloss = .13 + mottle(x, y) * .09
    const shade = t.tone * (.93 + mottle(x, y) * .14)
    let r = (t.base[0] + t.warm * 14) * shade, g = t.base[1] * shade, b = (t.base[2] - t.warm * 12) * shade
    // Water has carried soot down the face from the joints above.
    const run = step(.55, .95, streak(x + (mottle(x, y) - .5) * 26, y * .09)) * step(.42, .8, broad(x, y)) * .42
    const dirt = clamp(grime * .42 + run)
    r += (78 - r) * dirt; g += (66 - g) * dirt; b += (46 - b) * dirt
    gloss += grime * .3 + run * .2
    if (t.crazed && Math.abs(fine(x * 2.3, y * 2.3) - .5) < .025) { r *= .78; g *= .76; b *= .72 }
    if (t.crack) {
      const [cx, cy, a] = t.crack
      const d = Math.abs((u - cx) * Math.sin(a) - (v - cy) * Math.cos(a) + (fine(x, y) - .5) * 7)
      if (d < 1) { r *= .42; g *= .38; b *= .34; h -= .5; gloss = .7 }
    }
    if (t.chip) {
      const [corner, reach] = t.chip
      const d = (corner & 1 ? P - u : u) + (corner & 2 ? P - v : v) + (fine(x, y) - .5) * 9
      // The white biscuit under the glaze, gone brown.
      if (d < reach) { const k = .72 + fine(x, y) * .4; return [150 * k, 122 * k, 90 * k, .15, .82] }
    }
    return [r, g, b, h, gloss]
  }, 1.5)
}

// Dark green over red lead over iron, scraped at boot and hand height, weeping rust under each plate.
function ironwork() {
  const rand = seeded(8), M = SIZE / STATION_METRES.ironwork
  const big = noise(14, rand), mid = noise(56, rand), fine = noise(300, rand), runs = noise(160, rand), tone = noise(7, rand)
  return paint('riveted iron', 512, (x, y) => {
    const m = y / M
    const worn = Math.max(1 - step(.1, .55, m), step(.75, 1.05, m) * (1 - step(1.45, 1.8, m)) * .8)
    const chip = big(x, y) * .45 + mid(x, y) * .4 + fine(x, y) * .25 + worn * .2
    // Below each splice plate (heights in stationColumn) the rust has run.
    let weep = 0
    for (const plate of [.55, 1.95, 3.3]) if (m < plate && m > plate - .6) weep = Math.max(weep, (1 - (plate - m) / .6) * step(.5, .95, runs(x + (mid(x, y) - .5) * 30, y * .12)) * step(.3, .7, mid(x, y)))
    const k = .84 + tone(x, y) * .32
    let r = 36 * k, g = 58 * k, b = 45 * k, gloss = .36 + fine(x, y) * .2, h = fine(x, y) * .25
    r += (74 - r) * weep * .7; g += (48 - g) * weep * .7; b += (30 - b) * weep * .7
    gloss += weep * .3
    if (chip > .85) {
      const bare = chip > .89
      ;[r, g, b] = bare ? [46 + fine(x, y) * 38, 32 + fine(x, y) * 20, 24 + fine(x, y) * 12] : [88, 54, 42]
      h -= bare ? .9 : .5
      gloss = bare ? .62 : .55
    }
    const dirt = (1 - step(0, .3, m)) * .6
    return [r * (1 - dirt), g * (1 - dirt), b * (1 - dirt * 1.1), h, gloss]
  }, 1.2, { metalness: .2 })
}

// York stone in four courses of 60 cm, joints full of grit.
function flagstones() {
  const rand = seeded(62)
  const courses = Array.from({ length: 4 }, () => {
    const cuts = [rand() * 120]
    while (cuts.at(-1) < SIZE - 260) cuts.push(cuts.at(-1) + 250 + rand() * 140)
    return cuts.map(at => ({ at, tone: .82 + rand() * .32, warm: rand() - .5, lift: (rand() - .5) * .8 }))
  })
  const grain = noise(340, rand), cloud = noise(12, rand), pit = noise(130, rand), stain = noise(7, rand)
  return paint('worn flags', 512, (x, y) => {
    const course = Math.floor(y / (SIZE / 4)), v = y % (SIZE / 4), list = courses[course]
    let k = list.length - 1
    for (let i = 0; i < list.length; i++) if (x >= list[i].at) k = i
    const stone = list[k], left = (x - stone.at + SIZE) % SIZE, right = (list[(k + 1) % list.length].at - x + SIZE) % SIZE
    const edge = Math.min(left, right, v, SIZE / 4 - v) + (grain(x, y) - .5) * 3
    if (edge < 2.4) { const g = .7 + grain(x, y) * .6; return [46 * g, 41 * g, 34 * g, -.9, .93] }
    const shade = stone.tone * (.84 + cloud(x, y) * .2 + grain(x, y) * .14)
    const dark = step(.45, .95, stain(x, y) * .7 + cloud(x, y) * .3) * .34 + step(.74, .92, pit(x, y)) * .14
    const c = [110 + stone.warm * 22, 101 + stone.warm * 8, 86 - stone.warm * 12].map(n => n * shade * (1 - dark))
    return [c[0], c[1], c[2], step(2.4, 9, edge) * .8 + stone.lift + grain(x, y) * .35 - step(.7, .85, pit(x, y)) * .5,
      .66 + grain(x, y) * .2 - step(.5, .9, stain(x, y)) * .2]
  }, 1.4)
}

let made
export function stationSurfaces() {
  return made ??= { glazed: glazed(), ironwork: ironwork(), flags: flagstones() }
}

/**
 * The hall floor: a grid of flags, polished pale along the lines people walk between the four doors
 * and left black with grit against the walls. @param {any} room @param {number} y
 */
export function stationFloor(room, y) {
  const x0 = room.x - room.w / 2, z0 = room.z - room.d / 2, nx = 42, nz = 40
  const hub = [14.8, 10.9]
  const doors = /** @type {[number, number][]} */ ([[13.7, 5.2], [8.8, 11], [20.7, 10], [16.7, 16.7]])
  const away = (px, pz, [ax, az]) => {
    const [bx, bz] = hub
    const t = clamp(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
    return Math.hypot(px - ax - (bx - ax) * t, pz - az - (bz - az) * t)
  }
  const position = [], uv = [], colour = [], index = []
  const rand = seeded(5)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + room.w * i / nx, z = z0 + room.d * j / nz
    const walked = 1 - step(.3, 1.5, Math.min(...doors.map(door => away(x, z, door))))
    const wall = 1 - step(.5, 1.5, Math.min(x - x0, x0 + room.w - x, z - z0, z0 + room.d - z))
    const shade = (.8 + walked * .42 - wall * .4) * (.93 + rand() * .14)
    position.push(x, y, z)
    uv.push(x / 2.4, -z / 2.4)
    colour.push(shade, shade * .985, shade * .955)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1
    index.push(a, b, b + 1, a, b + 1, a + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// A rivet head: a low four-sided stud standing off a face that looks toward +v.
function rivet(f, u, y, v, tint) {
  const r = .019
  const [a, b, c, d] = [[r, 0], [0, r], [-r, 0], [0, -r]].map(([du, dy]) => f.pt(u + du, y + dy, v))
  const top = f.pt(u, y, v + .013)
  f.quad('ironwork', tint, a, b, c, top)
  f.quad('ironwork', tint, a, top, c, d)
}

/** One face of a built-up iron column: flanges, three splice plates, their rivets and a stone foot. */
export function stationColumn(f, w, height) {
  f.relief(0, .2, .075, w + .09, .4, .09, 0x8c867a, 'stone')
  for (const s of [-1, 1]) {
    const u = s * (w / 2 - .055)
    f.relief(u, (.4 + 3.7) / 2, .03, .11, 3.3, .032, 0xffffff, 'ironwork')
    f.detail(() => { for (let y = .5; y < 3.66; y += .15) rivet(f, u, y, .031, 0xf4f4ee) })
  }
  for (const y of [.55, 1.95, 3.3]) {
    f.relief(0, y, .042, w - .02, .17, .02, 0xe4e4dc, 'ironwork')
    f.detail(() => { for (let u = -w / 2 + .1; u <= w / 2 - .09; u += .12) for (const dy of [-.045, .045]) rivet(f, u, y + dy, .043, 0xf4f4ee) })
  }
  f.relief(0, 3.74, .085, w + .1, .12, .1, 0xffffff, 'ironwork')
  f.relief(0, Math.min(height - .2, 3.88), .13, w + .2, .14, .145, 0xd8d8d0, 'ironwork')
  for (const s of [-1, 1]) f.beam([s * (w / 2 - .06), 3.3, .04], [s * (w / 2 - .06), 3.72, .12], .018, 0xd8d8d0, 'ironwork', 5)
}

/** An enamel pendant: rod from the ceiling, green shade with a white inside, and the bare bulb it throws light from. */
export function stationLamp(world, x, bulb, z) {
  const f = world.frame(x, z)
  turned(f, 0, 0, 0, [[4.14, .075], [4.09, .07], [4.07, .012], [bulb + .24, .012]], 0x1c1d1b, 'iron', 10)
  turned(f, 0, bulb, 0, [[.24, .012], [.215, .055], [.17, .065], [.13, .1], [.055, .26], [.015, .31], [.012, .3]], 0x1d3a2c, 'tile', 24)
  // The white enamel underneath, seen from below.
  turned(f, 0, bulb, 0, [[.012, .3], [.05, .25], [.12, .09], [.14, .02]], 0xe8e0cc, 'tile', 24)
  turned(f, 0, bulb, 0, [[.14, .022], [.075, .03], [.06, .028]], 0x6b5630, 'iron', 10)
  turned(f, 0, bulb, 0, [[.06, .02], [.035, .052], [0, .062], [-.035, .048], [-.055, .001]], 0xffcf8a, 'fixture', 12)
}

// Enamel lettering cut from strokes on a 4 x 6 grid.
const strokes = {
  T: [[0, 6, 4, 6], [2, 0, 2, 6]], I: [[2, 0, 2, 6], [1, 0, 3, 0], [1, 6, 3, 6]], C: [[0, 1, 0, 5], [0, 5, 1, 6], [1, 6, 4, 6], [0, 1, 1, 0], [1, 0, 4, 0]],
  K: [[0, 0, 0, 6], [0, 2, 4, 6], [1, 3, 4, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3, 3], [0, 0, 4, 0]],
  S: [[4, 5, 3, 6], [3, 6, 1, 6], [1, 6, 0, 5], [0, 5, 0, 4], [0, 4, 4, 2], [4, 2, 4, 1], [4, 1, 3, 0], [3, 0, 1, 0], [1, 0, 0, 1]]
}
function lettering(f, text, u, y, v, size, tint) {
  const cell = size / 6, advance = cell * 5.6
  let at = u - (text.length * advance - cell * 1.6) / 2
  for (const letter of text) {
    for (const [a, b, c, d] of strokes[letter]) f.beam([at + a * cell, y + b * cell, v], [at + c * cell, y + d * cell, v], cell * .42, tint, 'tile', 4)
    at += advance
  }
}

/** The booking window, let into a tiled wall: panelled walnut, brass bars, a worn ledge and its enamel sign. */
export function ticketWindow(f) {
  const wood = 0x8a6b4c, brass = 0xa8854a
  // The glazed opening with the clerk's blind half down.
  f.plane(0, 1.62, .03, 1.02, .98, 0x2a2118, 'walnut')
  f.plane(0, 1.93, .034, 1.02, .36, 0x8d7c58, 'cloth')
  f.plane(0, 1.57, .038, 1.02, 1.04, 0x6d7f7a, 'glass')
  for (let i = 0; i <= 8; i++) f.beam([-.48 + i * .12, i > 2 && i < 6 ? 1.3 : 1.12, .07], [-.48 + i * .12, 2.1, .07], .007, brass, 'iron', 6)
  for (const y of [1.3, 1.95]) f.beam([-.52, y, .07], [.52, y, .07], .011, brass, 'iron', 6)
  for (const s of [-1, 1]) f.relief(s * .6, 1.62, .095, .15, 1.16, .095, wood, 'walnut')
  f.relief(0, 2.18, .11, 1.42, .14, .11, wood, 'walnut')
  f.relief(0, 2.27, .15, 1.52, .05, .15, wood, 'walnut')
  // The ledge, its brass coin dish, and the panelling below.
  f.relief(0, 1.085, .19, 1.4, .07, .19, 0xa9855c, 'walnut', true)
  f.horizontal(0, 1.123, .1, .26, .11, brass, 'iron')
  f.relief(0, .55, .06, 1.34, 1.0, .06, wood, 'walnut')
  for (const u of [-.42, 0, .42]) {
    f.relief(u, .56, .082, .32, .72, .022, 0x6f5038, 'walnut')
    f.relief(u, .56, .09, .22, .6, .012, 0x9a7956, 'walnut')
  }
  f.relief(0, .09, .09, 1.4, .18, .09, 0x4c3627, 'walnut')
  f.relief(0, 2.5, .05, 1.16, .34, .05, 0x1d3a2c, 'tile')
  f.relief(0, 2.5, .056, 1.08, .26, .006, 0x22402f, 'tile')
  lettering(f, 'TICKETS', 0, 2.42, .068, .16, 0xe6dcc0)
}
