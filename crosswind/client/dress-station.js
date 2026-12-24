// The 1947 tram station hall: glazed 15 cm tiling, riveted iron painted long ago, York flags worn along
// the walking line, enamel pendant lamps and the booking window. The three surfaces are painted here as
// data textures, sized in real metres, so that headless geometry tests build them too.
import * as THREE from 'three'
import { weather } from './weathering.js'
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
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const west = (x0 % cells + cells) % cells, east = west + 1 === cells ? 0 : west + 1
    const south = (y0 % cells + cells) % cells, row = south * cells, next = south + 1 === cells ? 0 : row + cells
    const a = lattice[row + west] + (lattice[row + east] - lattice[row + west]) * sx
    const b = lattice[next + west] + (lattice[next + east] - lattice[next + west]) * sx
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

// The one pixel every painter fills: a million fresh arrays a texture kept the collector busy at load.
const PIXEL = [0, 0, 0, 0, 0]
function px(r, g, b, h, gloss) {
  PIXEL[0] = r; PIXEL[1] = g; PIXEL[2] = b; PIXEL[3] = h; PIXEL[4] = gloss
  return PIXEL
}

// Run one painter over a `size` texture, in 1024-unit coordinates. It returns px(r, g, b, height, roughness).
// Row 0 is v = 0.
function paint(name, size, painter, relief, extra = {}) {
  const colour = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size), unit = SIZE / size
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4, p = painter(x * unit, y * unit)
    colour[o] = clamp(p[0], 0, 255); colour[o + 1] = clamp(p[1], 0, 255); colour[o + 2] = clamp(p[2], 0, 255); colour[o + 3] = 255
    rough[o] = 255; rough[o + 1] = clamp(p[4]) * 255; rough[o + 3] = 255
    height[i] = p[3]
  }
  const slope = relief / unit
  for (let y = 0; y < size; y++) {
    const row = y * size, below = (y ? y - 1 : size - 1) * size, above = (y + 1 === size ? 0 : y + 1) * size
    for (let x = 0; x < size; x++) {
      const nx = (height[row + (x ? x - 1 : size - 1)] - height[row + (x + 1 === size ? 0 : x + 1)]) * slope
      const ny = (height[below + x] - height[above + x]) * slope
      const length = Math.sqrt(nx * nx + ny * ny + 1), o = (row + x) * 4
      normal[o] = (nx / length * .5 + .5) * 255; normal[o + 1] = (ny / length * .5 + .5) * 255
      normal[o + 2] = (1 / length * .5 + .5) * 255; normal[o + 3] = 255
    }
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
    // Two tiles in the whole repeat were put in later and never quite matched.
    const repair = i === 8 * T + 5 || i === 8 * T + 6
    const base = band === 'green' ? [30, 62, 44] : band === 'mould' ? [66, 40, 24] : repair ? [218, 209, 178] : [208, 191, 150]
    return { band, base, tone: .975 + rand() * .05, warm: (rand() - .5) * .12, tx: (rand() - .5) * 1.1, ty: (rand() - .5) * 1.1,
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
      return px(74 * g, 66 * g, 52 * g, -.5, .88)
    }
    let h = step(1.3, 7, edge) * 1.1 + t.tx * (u - P / 2) / P + t.ty * (v - P / 2) / P
    let gloss = .13 + mottle(x, y) * .09
    const shade = t.tone * (.91 + broad(x, y) * .12 + cloud(x, y) * .05 + mottle(x, y) * .02)
    let r = (t.base[0] + t.warm * 14) * shade, g = t.base[1] * shade, b = (t.base[2] - t.warm * 12) * shade
    // Water has carried soot down the face from the joints above.
    const run = step(.6, .97, streak(x + (mottle(x, y) - .5) * 3, y * .03)) * step(.45, .85, broad(x, y)) * .34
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
      if (d < reach) { const k = .72 + fine(x, y) * .4; return px(150 * k, 122 * k, 90 * k, .15, .82) }
    }
    return px(r, g, b, h, gloss)
  }, 1.5)
}

// A column face is laid out once, here, so that the paint knows where the iron is: the rivets and splice
// plates below are the ones stationColumn builds, and the rust starts from them.
const FACE = .7, TALL = STATION_METRES.ironwork, STRIP = .25
const PLATES = [.55, 1.95, 3.3]
const FLANGE_ROWS = Array.from({ length: 16 }, (_, i) => .5 + i * .2)
const PLATE_COLUMNS = Array.from({ length: 5 }, (_, i) => .1 + i * .12)
const RIVETS = [
  ...FLANGE_ROWS.flatMap(y => [[.055, y], [FACE - .055, y]]),
  ...PLATES.flatMap(y => PLATE_COLUMNS.flatMap(x => [[x, y - .045], [x, y + .045]]))
]

// Old green paint, smooth where it has held. Rust comes out at rivet heads and seams and the foot and runs
// down; boots and shoulders have knocked small flakes off; stove smoke has blackened the top.
const NONE = []
function ironwork() {
  const rand = seeded(8), M = SIZE / TALL
  const tone = noise(9, rand), wob = noise(70, rand), grit = noise(330, rand), flake = noise(96, rand), where = noise(17, rand), runs = noise(150, rand)
  // Each rivet weeps differently, most not at all.
  const weeps = RIVETS.map(([x, y]) => ({ x, y, long: rand() < .42 ? .05 + rand() * rand() * .42 : 0, wide: .006 + rand() * .008, halo: rand() }))
  const rows = new Map()
  for (const rivet of weeps) {
    for (let k = Math.floor((rivet.y - rivet.long - .05) * 8); k <= Math.floor((rivet.y + .05) * 8); k++) {
      if (!rows.has(k)) rows.set(k, [])
      rows.get(k).push(rivet)
    }
  }
  return paint('riveted iron', 1024, (x, y) => {
    const m = y / M, column = x < SIZE * STRIP, across = x / (SIZE * STRIP) * FACE
    let rust = 0
    // Down the foot, where the wet mop and boots reach.
    rust = Math.max(rust, step(.42, 0, m + (wob(x, y) - .5) * .34) * (.55 + grit(x, y) * .7))
    if (column) {
      const lean = (wob(x * 2, y) - .5) * .012
      for (const r of rows.get(Math.floor(m * 8)) ?? NONE) {
        const dx = across - r.x, dy = m - r.y, d = Math.hypot(dx, dy)
        if (d < .034 && r.halo < .7) rust = Math.max(rust, step(.034, .018, d + (grit(x, y) - .5) * .02) * (.45 + r.halo))
        if (r.long && dy < 0 && -dy < r.long) {
          const fall = -dy / r.long
          rust = Math.max(rust, step(r.wide, r.wide * .2, Math.abs(dx + lean)) * (1 - fall) * (.6 + grit(x, y) * .6))
        }
      }
      // Under each splice plate the seam has opened and bled.
      for (const plate of PLATES) {
        const under = plate - .085 - m
        if (under < -.02 || under > .55) continue
        rust = Math.max(rust, step(.028, .006, Math.abs(under) + (grit(x, y) - .5) * .02) * step(.3, .7, where(x, y)) * 1.1)
        const long = .08 + runs(x, plate * 200) ** 3 * .6
        if (under > 0 && under < long) rust = Math.max(rust, step(.55, .92, runs(x + (wob(x, y) - .5) * 8, plate * 200)) * (1 - under / long) * .9)
      }
    } else {
      // Girders: a few faint weeps, nothing round.
      rust = Math.max(rust, step(.7, .96, runs(x, y * .07)) * step(.45, .8, where(x, y)) * .5)
    }
    const k = .9 + tone(x, y) * .2
    let r = 33 * k, g = 55 * k, b = 43 * k, gloss = .3 + tone(x, y) * .1, h = 0
    const t = clamp(rust), core = step(.55, 1, t)
    const brown = .82 + grit(x, y) * .4
    r += ((92 - core * 34) * brown - r) * t; g += ((56 - core * 22) * brown - g) * t; b += ((35 - core * 12) * brown - b) * t
    gloss += t * .42
    // Small sharp flakes at boot and shoulder height: red lead showing, black iron in the deepest.
    const knocked = Math.max(1 - step(.62, .85, m), step(1.18, 1.38, m) * (1 - step(1.55, 1.75, m)))
    const chip = flake(x, y) * .62 + grit(x, y) * .38
    if (knocked > 0 && chip > .86 - knocked * .1) {
      const deep = chip > .84
      r = deep ? 34 : 108; g = deep ? 29 : 60; b = deep ? 26 : 44
      h = deep ? -.7 : -.4; gloss = .5
    }
    const soot = step(2.2, 3.95, m + (where(x, y) - .5) * .5) * .62, foot = (1 - step(0, .22, m)) * .5
    const dim = (1 - soot) * (1 - foot)
    return px(r * dim, g * dim, b * dim, h, gloss + soot * .35)
  }, 1.2, { metalness: .2 })
}

// York stone in four courses of 60 cm, joints full of grit.
function flagstones() {
  const rand = seeded(62)
  const C = SIZE / 8
  const courses = Array.from({ length: 8 }, () => {
    const cuts = [rand() * 70]
    while (cuts.at(-1) < SIZE - 190) cuts.push(cuts.at(-1) + 120 + rand() * 100)
    return cuts.map(at => ({ at, tone: .82 + rand() * .32, warm: rand() - .5, lift: (rand() - .5) * .8 }))
  })
  const grain = noise(340, rand), cloud = noise(12, rand), pit = noise(130, rand), stain = noise(7, rand)
  return paint('worn flags', 512, (x, y) => {
    const course = Math.floor(y / C), v = y % C, list = courses[course]
    let k = list.length - 1
    for (let i = 0; i < list.length; i++) if (x >= list[i].at) k = i
    const stone = list[k], left = (x - stone.at + SIZE) % SIZE, right = (list[(k + 1) % list.length].at - x + SIZE) % SIZE
    const edge = Math.min(left, right, v, C - v) + (grain(x, y) - .5) * 3
    if (edge < 2.4) { const g = .7 + grain(x, y) * .6; return px(46 * g, 41 * g, 34 * g, -.9, .93) }
    const shade = stone.tone * (.84 + cloud(x, y) * .2 + grain(x, y) * .14)
    const dark = step(.45, .95, stain(x, y) * .7 + cloud(x, y) * .3) * .34 + step(.74, .92, pit(x, y)) * .14
    return px((110 + stone.warm * 22) * shade * (1 - dark), (101 + stone.warm * 8) * shade * (1 - dark), (86 - stone.warm * 12) * shade * (1 - dark),
      step(2.4, 9, edge) * .8 + stone.lift + grain(x, y) * .35 - step(.7, .85, pit(x, y)) * .5,
      .66 + grain(x, y) * .2 - step(.5, .9, stain(x, y)) * .2)
  }, 1.4)
}

let made
export function stationSurfaces() {
  return made ??= {
    glazed: weather(glazed(), { splash: .7, streak: .35, crevice: .5, patches: .7, rough: .35 }),
    ironwork: weather(ironwork(), { splash: .7, streak: .5, crevice: .6, patches: .8, rough: .35, soot: .3 }),
    flags: flagstones()
  }
}

/**
 * The hall floor: a grid of flags, polished pale along the lines people walk between the four doors
 * and left black with grit against the walls and around the columns.
 * @param {any} room @param {number} y @param {number[][]} [columns] [x, z] of each
 */
export function stationFloor(room, y, columns = []) {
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
    const post = columns.reduce((most, [cx, cz]) => Math.max(most, 1 - step(.15, .85, Math.hypot(x - cx, z - cz))), 0)
    const shade = (.8 + walked * .42 - Math.max(wall, post) * .42) * (.93 + rand() * .14)
    position.push(x, y, z)
    uv.push(x / 2.4, -z / 2.4)
    colour.push(shade, shade * .985, shade * .955)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1
    index.push(a, b, b + 1, a, b + 1, a + 1)
  }
  // Each street door has a few people's wet prints leading off it, fading as they dry.
  for (const [dx, dz] of doors) for (let walker = 0; walker < 3; walker++) {
    const heading = Math.atan2(hub[0] - dx, hub[1] - dz) + (rand() - .5) * .9
    const fx = Math.sin(heading), fz = Math.cos(heading), start = (rand() - .5) * .8
    for (let n = 0; n < 8; n++) {
      const side = n % 2 ? .1 : -.1, along = .25 + n * .34 + rand() * .06
      const px = dx + fx * along + fz * (side + start), pz = dz + fz * along - fx * (side + start)
      if (px < x0 + .2 || px > x0 + room.w - .2 || pz < z0 + .2 || pz > z0 + room.d - .2) continue
      const dark = .42 + n * .055
      // A sole and a heel.
      for (const [off, long, wide] of [[.05, .085, .052], [-.09, .045, .04]]) {
        const base = position.length / 3, cx = px + fx * off, cz = pz + fz * off
        position.push(cx, y + .004, cz)
        uv.push(cx / 2.4, -cz / 2.4)
        colour.push(dark, dark, dark)
        for (let k = 0; k < 8; k++) {
          const turn = k / 8 * Math.PI * 2, a = Math.cos(turn) * long, c = Math.sin(turn) * wide
          const qx = cx + fx * a + fz * c, qz = cz + fz * a - fx * c
          position.push(qx, y + .004, qz)
          uv.push(qx / 2.4, -qz / 2.4)
          colour.push(dark * 1.06, dark * 1.06, dark * 1.06)
          index.push(base, base + 1 + k, base + 1 + (k + 1) % 8)
        }
      }
    }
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
  const panel = (u0, u1, y0, y1, v, tint = 0xffffff) => {
    const a = (u0 / w + .5) * STRIP, b = (u1 / w + .5) * STRIP
    f.quad('ironwork', tint, f.pt(u0, y0, v), f.pt(u1, y0, v), f.pt(u1, y1, v), f.pt(u0, y1, v),
      [a, y0 / TALL, b, y0 / TALL, b, y1 / TALL, a, y1 / TALL])
  }
  panel(-w / 2, w / 2, 0, height, 0)
  f.relief(0, .2, .075, w + .09, .4, .09, 0x8c867a, 'stone')
  for (const s of [-1, 1]) {
    const u = s * (w / 2 - .055)
    f.relief(u, (.4 + 3.7) / 2, .028, .11, 3.3, .028, 0xd8d8d0, 'ironwork')
    panel(u - .055, u + .055, .4, 3.7, .031)
    f.detail(() => { for (const y of FLANGE_ROWS) rivet(f, u, y, .032, 0xd8d8d0) })
  }
  for (const y of PLATES) {
    f.relief(0, y, .04, w - .02, .17, .02, 0xd8d8d0, 'ironwork')
    panel(-w / 2 + .01, w / 2 - .01, y - .085, y + .085, .043)
    f.detail(() => { for (const x of PLATE_COLUMNS) if (x < w - .08) for (const dy of [-.045, .045]) rivet(f, x - w / 2, y + dy, .044, 0xd8d8d0) })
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
