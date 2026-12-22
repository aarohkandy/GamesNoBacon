// The bar and the gallery as furnished rooms on the night of the tram strike.
// Geometry goes into the city's material batches; scanned models are instanced.
// Nothing here blocks movement: loose furniture stays against walls.
import { rooms } from '../shared/storm.js'
import { turned } from './city-fittings.js'
import { placeProps } from './dress-kit.js'

const brass = 0xc9a45e, iron = 0x2b2a29, glassGreen = 0x2f5238, paleGlass = 0x93a89c
const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const blotch = (a, b) => Math.sin(a * 2.3 + b * 1.7) * Math.sin(b * 3.1 - a * 1.2) + .5 * Math.sin(a * 6.1 + 2) * Math.sin(b * 5.3)

// A wall surface with its own grime: smoke under the ceiling, scuffing above the
// wainscot, dark corners and slow blotches, so the tiling scan never reads flat.
function aged(f, w, y0, y1, v, tint, mat) {
  const nx = Math.max(1, Math.ceil(w / .5)), ny = Math.max(1, Math.ceil((y1 - y0) / .45))
  const seed = f.x * 3.1 + f.z * 2.7
  const shade = (u, y) => (1 - .36 * smooth(y, 2.6, 4.1) - .2 * (1 - smooth(y, y0, y0 + .7))
    - .24 * (1 - smooth(w / 2 - Math.abs(u), 0, .55))) * (1 + .085 * blotch(u + seed, y))
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = -w / 2 + w * i / nx, b = -w / 2 + w * (i + 1) / nx
    const c = y0 + (y1 - y0) * j / ny, d = y0 + (y1 - y0) * (j + 1) / ny
    f.quad(mat, tint, f.pt(a, c, v), f.pt(b, c, v), f.pt(b, d, v), f.pt(a, d, v), null,
      [shade(a, c), shade(b, c), shade(b, d), shade(a, d)])
  }
}

export function interiorWall(f, w, id) {
  const bar = id === 'bar'
  const dado = bar ? 1.36 : .92
  aged(f, w, dado, 4.02, .012, bar ? 0xc9b896 : 0x6f8272, 'limewash')
  // Boarded walnut wainscot with stiles, a moulded cap and a brass picture rail.
  f.relief(0, dado / 2, .03, w, dado, .045, 0x8d7a69, 'walnut')
  const n = Math.max(1, Math.round(w / .62))
  for (let i = 0; i <= n; i++) {
    const u = -w / 2 + .035 + (w - .07) * i / n
    f.relief(u, dado / 2 + .04, .056, .07, dado - .14, .03, 0xb29a84, 'walnut')
  }
  f.relief(0, .09, .07, w, .18, .045, 0x6d5c4f, 'walnut')
  f.relief(0, dado, .088, w, .075, .08, 0xb89a80, 'walnut')
  f.relief(0, dado - .12, .06, w, .09, .035, 0xa08770, 'walnut')
  f.relief(0, 2.86, .05, w, .045, .04, brass, 'iron')
  f.relief(0, 3.99, .14, w, .11, .14, 0x9b8068, 'walnut')
}

export function bill(f, art, u, y, tile, width = .46, depth = .02) {
  const h = width * 1.5
  f.plane(u, y, depth, width, h, 0xd9d2c4, 'bill', art.dress.tiles[tile])
}

// Pasted handbills overlap like a strike committee hung them in a hurry.
export function billWall(f, art, w, centre = 0, y = 1.98) {
  const n = Math.max(1, Math.min(4, Math.floor(w / .75)))
  const start = Math.abs(Math.round(f.x * 3 + f.z * 5))
  for (let i = 0; i < n; i++) {
    const u = centre + (i - (n - 1) / 2) * .53
    bill(f, art, u, y + ((i + start) % 3 - 1) * .075, (start + i) % 6, .58, .02 + i * .002)
  }
}

export function photograph(f, art, u, y, tile, width = .62) {
  const h = width * 1.5
  f.relief(u, y, .05, width + .17, h + .17, .045, brass, 'iron')
  f.relief(u, y, .057, width + .09, h + .09, .012, 0x1d1a17, 'walnut')
  f.plane(u, y, .062, width, h, 0xe8ddc8, 'bill', art.dress.tiles[6 + tile % 6])
  f.relief(u, y + h / 2 + .2, .15, width * .55, .035, .1, brass, 'iron')
  f.plane(u, y + h / 2 + .177, .14, width * .48, .02, 0xffd9a0, 'fixture')
}

function bottle(f, x, y, v, tint = glassGreen, tall = .27) {
  turned(f, x, y, v, [[0, .001], [0, .042], [tall * .62, .042], [tall * .76, .016], [tall, .015], [tall, .001]], tint, 'glass', 9)
  turned(f, x, y, v, [[tall * .18, .043], [tall * .46, .043]], 0xd9cba6, 'tile', 9)
}
function glass(f, x, y, v) {
  turned(f, x, y, v, [[0, .001], [0, .028], [.012, .026], [.11, .036], [.105, .032], [.018, .022]], paleGlass, 'glass', 9)
}
function paper(f, x, y, v, art, tile, turn = 0) {
  const p = f.child(x, v, turn)
  p.horizontal(0, y, 0, .21, .3, 0xa9a294, 'bill', true, art.dress.tiles[tile])
}

function tabletop(f, art, y) {
  bottle(f, -.04, y, .12)
  glass(f, .1, y, -.05)
  glass(f, -.13, y, -.2)
  paper(f, .02, y + .004, .26, art, 0, .4)
  paper(f, -.03, y + .006, -.33, art, 4, -.3)
  turned(f, .12, y, .2, [[0, .001], [0, .05], [.022, .066], [.02, .052], [.008, .04]], 0x4a4a46, 'iron', 10)
}

// A greatcoat hanging by its collar: flat folded back, sloped shoulders, open
// lapels and two sleeves that fall clear of the body.
function coat(f, u, tint, hem, cap, scarf) {
  const rings = /** @type {[number, number, number][]} */ ([[1.83, .05, .04], [1.76, .13, .065], [1.68, .215, .075], [1.5, .185, .07], [1.22, .15, .068],
    [.95, .185, .085], [hem, .25, .11]])
  const sides = 22
  const at = (i, [y, rx, rz]) => {
    const a = i / sides * Math.PI * 2
    const fold = 1 + .2 * Math.sin(a * 7 + u * 5) * smooth(1.55 - y, 0, .6)
    return f.pt(u + Math.cos(a) * rx * fold, y + (y === hem ? .045 * Math.sin(a * 3 + u * 9) : 0), .15 + Math.sin(a) * rz * fold)
  }
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < sides; i++) {
    const s = .78 + .22 * (.5 + .5 * Math.sin(i / sides * Math.PI * 14 + u * 5))
    f.quad('cloth', tint, at(i, rings[j]), at(i + 1, rings[j]), at(i + 1, rings[j - 1]), at(i, rings[j - 1]), null, [s, s, 1, 1])
  }
  for (const s of [-1, 1]) {
    f.beam([u + s * .17, 1.7, .16], [u + s * .285, 1.4, .17], .055, tint, 'cloth', 9)
    f.beam([u + s * .285, 1.4, .17], [u + s * .3, 1.02 + s * .03, .2], .045, tint, 'cloth', 9)
    f.beam([u + s * .3, 1.02 + s * .03, .2], [u + s * .302, .97 + s * .03, .2], .05, 0x3b332b, 'cloth', 9)
    // Turned-back lapel.
    f.quad('cloth', 0xd9d0c0, f.pt(u + s * .018, 1.45, .228), f.pt(u + s * .11, 1.66, .232), f.pt(u + s * .08, 1.78, .22), f.pt(u + s * .012, 1.74, .228))
    f.beam([u + s * .012, 1.45, .232], [u + s * .03, hem + .08, .262], .006, 0x1d1a17, 'iron', 4)
  }
  for (let k = 0; k < 4; k++) turned(f, u + .055, 1.4 - k * .16, .24, [[0, .001], [0, .017], [.017, .001]], brass, 'iron', 8)
  if (scarf) for (const [dx, y] of [[-.06, 1.08], [.035, 1.24]]) f.beam([u + dx * .5, 1.76, .24], [u + dx, y, .27], .033, scarf, 'cloth', 6)
  if (cap !== undefined) turned(f, u + .03, 1.93, .15, [[0, .09], [.018, .145], [.06, .125], [.092, .001]], cap, 'cloth', 16)
}

export function coats(f, w) {
  const span = Math.min(w - .7, 3.8)
  f.relief(0, 1.9, .09, span + .3, .13, .08, 0xa58a72, 'walnut')
  const tints = [0x8a93a3, 0xa57e5c, 0x8d8a74, 0x67615c, 0x9a8c78]
  const n = Math.floor(span / .74)
  for (let i = 0; i <= n; i++) {
    const u = -span / 2 + .14 + i * (span - .28) / n
    f.beam([u, 1.88, .08], [u, 1.9, .2], .018, brass, 'iron', 6)
    // One hook is bare: somebody already left for the depot.
    if (i === 2) continue
    coat(f, u + (i % 3 - 1) * .03, tints[i % 5], [.66, .78, .58, .72, .63][i % 5], i % 3 ? undefined : 0x56504a, i % 3 === 1 ? 0xc0493a : undefined)
  }
}

// Brass foot rail and rubbed walnut edge along one face of the bar counter.
export function barRail(f, w) {
  if (w < 1) return
  f.beam([-w / 2 + .06, .21, .13], [w / 2 - .06, .21, .13], .028, brass, 'iron', 10)
  for (let u = -w / 2 + .2; u < w / 2; u += .75) f.beam([u, .21, .13], [u, .14, .0], .016, brass, 'iron', 6)
}

export function barTop(f, b, art) {
  const y = b.h + .034
  const along = b.w > b.d
  const len = along ? b.w : b.d
  const p = f.child(0, 0, along ? 0 : Math.PI / 2)
  for (let i = 0, u = -len / 2 + .22; u < len / 2 - .15; i++, u += .31) {
    if (i % 3 === 0) bottle(p, u, y, -.16, i % 2 ? 0x5b3519 : glassGreen, .29)
    else if (i % 3 === 1) glass(p, u, y, .11 - (i % 2) * .2)
    else paper(p, u, y + .002 + i * .0004, .08, art, i % 5, i * .7)
  }
  // A two-handled brass beer column.
  p.beam([len * .18, y, -.05], [len * .18, y + .3, -.05], .04, brass, 'iron', 12)
  p.beam([len * .18 - .11, y + .3, -.05], [len * .18 + .11, y + .3, -.05], .028, brass, 'iron', 10)
  for (const s of [-1, 1]) p.beam([len * .18 + s * .09, y + .3, -.05], [len * .18 + s * .09, y + .45, -.05], .017, 0x221b16, 'walnut', 8)
}

// Gallery counters read as glazed document cases over walnut plinths.
export function caseTop(f, b, art) {
  const y = b.h + .034
  f.horizontal(0, y, 0, b.w - .12, b.d - .12, 0x33463a, 'cloth')
  const n = Math.max(2, Math.floor(b.w / .42))
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (b.w - .3) / n
    paper(f, x, y + .006, ((i % 2) - .5) * .3, art, (i * 2 + 1) % 12, (i % 3 - 1) * .12)
  }
  for (const s of [-1, 1]) {
    f.relief(0, y + .02, s * (b.d / 2 - .03) + .02, b.w - .02, .045, .04, brass, 'iron')
    f.relief(s * (b.w / 2 - .03), y + .02, b.d / 2 - .02, .04, .045, b.d - .04, brass, 'iron')
  }
}

function floor(world, room, mat, size, tint, y) {
  const nx = Math.ceil(room.w / .8), nz = Math.ceil(room.d / .8)
  const x0 = room.x - room.w / 2 + .02, z0 = room.z - room.d / 2 + .02
  const dx = (room.w - .04) / nx, dz = (room.d - .04) / nz
  const shade = (x, z) => (1 - .42 * (1 - smooth(Math.min(x - x0, x0 + room.w - x, z - z0, z0 + room.d - z), .3, 1.7)))
    * (1 + .11 * blotch(x * .7, z * .7))
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + i * dx, b = a + dx, c = z0 + j * dz, d = c + dz
    world.quad(mat, tint, [a, y, d], [b, y, d], [b, y, c], [a, y, c],
      [a / size, -d / size, b / size, -d / size, b / size, -c / size, a / size, -c / size],
      [shade(a, d), shade(b, d), shade(b, c), shade(a, c)])
  }
}

function plinth(f, h, size = .36) {
  f.relief(0, .06, size / 2 + .04, size + .08, .12, size + .08, 0x8d7565, 'walnut', true)
  f.relief(0, h / 2, size / 2, size, h - .04, size, 0xb29781, 'walnut', true)
  f.relief(0, h - .03, size / 2 + .035, size + .07, .06, size + .07, 0xc4a68d, 'walnut', true)
}

function ropes(world, x0, z0, x1, z1) {
  const f = world
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.35))
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n
    f.beam([x, .08, z], [x, .1, z], .14, brass, 'iron', 14)
    f.beam([x, .1, z], [x, .96, z], .022, brass, 'iron', 8)
    f.beam([x, .96, z], [x, 1.02, z], .042, brass, 'iron', 10)
    if (i === n) continue
    let last = [x, .94, z]
    for (let k = 1; k <= 8; k++) {
      const t = k / 8
      const next = [x + (x1 - x0) / n * t, .94 - .17 * 4 * t * (1 - t), z + (z1 - z0) / n * t]
      f.beam(last, next, .024, 0x7d2028, 'cloth', 7)
      last = next
    }
  }
}

function strewn(world, art, x0, z0, x1, z1, y, n, seed) {
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < n; i++) {
    paper(world, x0 + rand() * (x1 - x0), y + i * .00012, z0 + rand() * (z1 - z0), art, [0, 2, 4, 5, 3][i % 5], rand() * 6.3)
  }
}

export function furnish(world, art, scene) {
  const bar = rooms.find(r => r.id === 'bar')
  const at = (x, z, turn = 0) => world.child(x, z, turn)
  floor(world, bar, 'parquet', 2.6, 0xb7a796, .0855)

  // Bar: two drinking tables under the coats, a stove, barrels behind the counter.
  for (const z of [19.25, 21.75]) tabletop(at(-9.46, z), art, .8)
  world.beam([-13.55, .8, 11.93], [-13.55, 2.7, 11.93], .085, iron, 'iron', 12)
  world.beam([-13.55, 2.7, 11.93], [-13.55, 2.95, 11.6], .085, iron, 'iron', 12)
  strewn(world, art, -10.6, 18.4, -9.2, 23.2, .089, 11, 71)
  strewn(world, art, -13.8, 21.8, -10.8, 23.3, .089, 9, 5)
  strewn(world, art, -14.5, 11.8, -9.4, 16, .089, 7, 23)
  strewn(world, art, -20.2, 11.8, -17, 14, .089, 6, 17)
  // Chalked notice beside the north door.
  at(-9.9, 23.43, Math.PI).plane(0, 1.95, .02, .78, 1.17, 0xd9d2c4, 'bill', art.dress.tiles[4])
  billWall(at(-16.9, 11.57), art, 2.4)
  placeProps(scene, 'bar', [
    ['wooden_table_02', -9.46, .085, 19.25, Math.PI / 2],
    ['wooden_table_02', -9.46, .085, 21.75, Math.PI / 2],
    ['painted_wooden_chair_01', -9.55, .085, 18.3, -.2],
    ['painted_wooden_chair_01', -9.62, .085, 20.3, Math.PI - .35],
    ['painted_wooden_chair_01', -9.5, .085, 22.72, Math.PI + .25],
    ['painted_wooden_chair_01', -10.2, .085, 21.6, -Math.PI / 2 + .3],
    ['painted_wooden_chair_01', -12.75, .085, 11.95, .5],
    ['bar_chair_round_01', -15.0, .085, 19.95, .4],
    ['bar_chair_round_01', -14.94, .085, 20.78, 1.3],
    ['bar_chair_round_01', -15.05, .085, 21.55, 2.2],
    ['bar_chair_round_01', -17.7, .085, 17.9, .9],
    ['bar_chair_round_01', -16.5, .085, 17.92, 2.9],
    ['barrel_stove', -13.55, .085, 12.0, 0],
    ['wine_barrel_01', -19.95, .085, 22.9, .5],
    ['wine_barrel_01', -19.95, .085, 22.05, 2.1],
    ['wine_barrel_01', -20.0, .085, 12.05, 1.2],
    ['painted_wooden_bench', -14.75, .085, 23.12, Math.PI],
    ['wooden_bucket_01', -12.7, .085, 11.9, 1]
  ])

  // Gallery: busts and vases in the corners, roped-off canvases, benches.
  const busts = [[15.9, -17.6, .75], [28.1, -17.6, -.75], [28.05, -4.45, -2.4]]
  for (const [x, z] of busts) plinth(at(x, z - .18), 1.18)
  const vases = [[19.45, -4.35], [23.7, -4.35], [15.85, -12.75], [15.85, -8.45]]
  for (const [x, z] of vases) plinth(at(x, z - .16), .82, .32)
  ropes(world, 17.2, -17.25, 21.2, -17.25)
  ropes(world, 16.25, -16.6, 16.25, -13.7)
  ropes(world, 27.75, -15.6, 27.75, -11.4)
  strewn(world, art, 16.2, -17, 27.8, -5, .093, 30, 29)
  placeProps(scene, 'gallery', [
    ...busts.map(([x, z, yaw]) => ['marble_bust_01', x, 1.18, z, yaw, 1.1]),
    ...vases.map(([x, z], i) => ['ceramic_vase_01', x, .82, z, i * 1.9, 1.15]),
    ['painted_wooden_bench', 28.1, .085, -10.05, -Math.PI / 2],
    ['painted_wooden_bench', 26.7, .085, -17.55, 0],
    ['painted_wooden_bench', 26.9, .085, -4.45, Math.PI],
    ['painted_wooden_chair_01', 28.05, .085, -8.75, -1.9]
  ])

  // Station hall: passengers' benches and abandoned luggage.
  placeProps(scene, 'metro', [
    ['painted_wooden_bench', 20.1, .085, 14.3, -Math.PI / 2],
    ['painted_wooden_bench', 10.1, .085, 5.9, 0],
    ['vintage_suitcase', 20.2, .085, 15.6, Math.PI / 2 + .1],
    ['vintage_suitcase', 11.6, .085, 6.0, .2]
  ])
}
