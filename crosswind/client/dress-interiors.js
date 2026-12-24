// The bar and the gallery as furnished rooms on the night of the tram strike.
// Geometry goes into the city's material batches; scanned models are instanced.
// Nothing here blocks movement: loose furniture stays against walls.
import * as THREE from 'three'
import { turned, clockFace } from './city-fittings.js'
import { ticketWindow } from './dress-station.js'
import { placeProps } from './dress-kit.js'

const brass = 0x8a7040, iron = 0x2b2a29, glassGreen = 0x2f5238, paleGlass = 0x93a89c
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

const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

// A ragged blot: fan of quads around a centre, radius jittered per spoke.
function blot(f, u, y, v, rx, ry, tint, mat, rand, spokes = 11) {
  const ring = []
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * Math.PI * 2, r = .55 + rand() * .65
    ring.push([u + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r])
  }
  for (let i = 0; i < spokes; i++) {
    const a = ring[i], b = ring[(i + 1) % spokes]
    f.quad(mat, tint, f.pt(u, y, v), f.pt(a[0], a[1], v), f.pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, v), f.pt(b[0], b[1], v))
  }
}

// What a night of trouble leaves on a gallery wall: fallen plaster showing
// brick, a settling crack, a spray of pocks and a bill half torn away.
export function scars(f, art, w) {
  if (w < 1) return
  const rand = seeded(Math.round(f.x * 41 + f.z * 13 + f.nx * 7))
  const side = rand() < .5 ? -1 : 1
  if (w > 1.5) {
    const u = side * (w / 2 - .44), y = 2.75 + rand() * .55
    blot(f, u, y, .017, .27, .22, 0x9d937c, 'limewash', rand, 17)
    blot(f, u - side * .02, y - .02, .019, .19, .15, 0x6c4a3b, 'masonry', rand, 17)
    let at = [u - side * .12, y + .1]
    for (let i = 0; i < 6; i++) {
      const next = [at[0] - side * (.05 + rand() * .11), Math.min(3.74, at[1] + (rand() - .25) * .2)]
      f.beam([at[0], at[1], .018], [next[0], next[1], .018], .007 - i * .0008, 0x26221c, 'iron', 4)
      at = next
    }
  }
  const pu = -side * (w / 2 - .34), py = 1.25 + rand() * .7
  for (let i = 0; i < 7; i++) {
    const u = pu + (rand() - .5) * .42, y = py + (rand() - .5) * .34
    blot(f, u, y, .019, .028, .026, 0x968c74, 'limewash', rand, 6)
    blot(f, u, y, .021, .015, .014, 0x17140f, 'iron', rand, 6)
  }
  if (w > 2.2) tornBill(f, art, side * (w / 2 - .4), 1.55, Math.floor(rand() * 6), rand)
}

// A handbill ripped from the bottom up: narrow strips of unequal length.
function tornBill(f, art, u, y, tile, rand, width = .42) {
  const [l, b, r, , , t] = art.dress.tiles[tile]
  const h = width * 1.5, strips = 7
  let cut = .2 + rand() * .3
  for (let i = 0; i < strips; i++) {
    const next = Math.min(.8, Math.max(.05, cut + (rand() - .5) * .4))
    const x0 = u - width / 2 + width * i / strips, x1 = x0 + width / strips
    const u0 = l + (r - l) * i / strips, u1 = l + (r - l) * (i + 1) / strips
    const top = y + h / 2
    f.quad('bill', 0xc9c2b4, f.pt(x0, y - h / 2 + h * cut, .022), f.pt(x1, y - h / 2 + h * next, .022),
      f.pt(x1, top, .022), f.pt(x0, top, .022), [u0, b + (t - b) * cut, u1, b + (t - b) * next, u1, t, u0, t])
    cut = next
  }
}

// A carton on a lath, leaning where its owner dropped it.
function placard(f, art, u, tile) {
  const [l, b, r, , , t] = art.dress.tiles[tile]
  const floor = .09, lean = y => .3 - (y - floor) * .19
  f.beam([u - .02, floor, lean(floor)], [u, 1.3, lean(1.3)], .017, 0xbb9a74, 'walnut', 5)
  const at = (du, y) => f.pt(u + du, y + du * .12, lean(y) + .024)
  f.quad('bill', 0xd8d0c0, at(-.29, .86), at(.29, .86), at(.29, 1.3), at(-.29, 1.3),
    [l, b + (t - b) * .2, r, b + (t - b) * .2, r, b + (t - b) * .8, l, b + (t - b) * .8])
}

// Splinters of pane glass flat on the floor, a few standing on edge.
function smashed(world, x, z, spread, n, rand) {
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.3, d = Math.sqrt(rand()) * spread, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d
    const s = .02 + rand() * rand() * .12, turn = rand() * 6.3, lift = i % 9 === 0 ? s * .8 : .004
    const p = (k, r, y) => [cx + Math.cos(turn + k) * s * r, y, cz + Math.sin(turn + k) * s * r]
    world.quad(i % 3 ? 'glass' : 'tile', i % 3 ? 0x8fa89c : 0x9fb4ac, p(0, 1, .091), p(1.5, .5, .093), p(2.6, .9, .091 + lift), p(4.4, .35, .092))
  }
}

// Painted pots, one to a plinth, so no two corners of the room look alike.
function vessel(f, kind, y, rand) {
  const pot = (rings, tint) => turned(f, 0, y, 0, rings, tint, 'tile', 16)
  if (kind === 0) {
    pot([[0, .001], [0, .075], [.04, .095], [.17, .135], [.27, .115], [.32, .06], [.36, .072], [.36, .001]], 0x8d948f)
    pot([[.09, .113], [.135, .128]], 0x223556)
    pot([[.225, .128], [.262, .119]], 0x223556)
    pot([[.355, .074], [.38, .05], [.42, .001]], 0x223556)
  } else if (kind === 1) {
    pot([[0, .001], [0, .09], [.24, .11], [.3, .085]], 0x4e3220)
    pot([[.3, .085], [.36, .035], [.46, .032], [.48, .045], [.48, .001]], 0x74603e)
    f.beam([.03, y + .44, 0], [.12, y + .3, 0], .013, 0x57422c, 'tile', 6)
  } else if (kind === 2) {
    pot([[0, .001], [0, .08], [.02, .03], [.09, .03], [.14, .12], [.2, .16], [.21, .15], [.17, .11]], 0x4a6252)
    pot([[.185, .149], [.2, .162]], 0x8a7444)
  } else {
    // Knocked over in the night: a jagged stump and its pieces on the floor.
    pot([[0, .001], [0, .07], [.05, .1], [.13, .128]], 0x7a4028)
    for (let i = 0; i < 16; i++) {
      const x = (rand() - .5) * .75, v = .16 + rand() * .42, a = rand() * 6.3, s = .025 + rand() * .06
      const p = (k, r, h) => f.pt(x + Math.cos(a + k) * s * r, h, v + Math.sin(a + k) * s * r)
      f.quad('tile', i % 3 ? 0x7a4028 : 0x1c1511, p(0, 1, .097), p(1.3, 1, .103), p(2.6, 1, .112), p(4, .7, .099))
    }
  }
}

export function interiorWall(f, w, id) {
  const bar = id === 'bar'
  const dado = bar ? 1.36 : .92
  aged(f, w, dado, 4.02, .012, bar ? 0xc9b896 : 0x6f8272, 'limewash')
  // Boarded walnut wainscot with stiles, a moulded cap and a brass picture rail.
  f.relief(0, dado / 2, .03, w, dado, .045, 0x8d7a69, 'walnut')
  const n = Math.max(1, Math.round(w / .62))
  const rand = seeded(Math.round(f.x * 17 + f.z * 29))
  // Raised fielded panels, each cut from a different board.
  for (let i = 0; i < n; i++) {
    const u = -w / 2 + .035 + (w - .07) * (i + .5) / n
    const pw = (w - .07) / n - .19
    if (pw < .12) continue
    const tone = [0x9c8673, 0x6f5d4e, 0xae9780, 0x857060][Math.floor(rand() * 4)]
    f.relief(u, dado / 2 + .02, .058, pw, dado - .48, .02, tone, 'walnut')
    for (const s of [-1, 1]) {
      f.relief(u, dado / 2 + .02 + s * (dado - .44) / 2, .064, pw + .05, .024, .022, s > 0 ? 0xc0a68c : 0x6e5a4b, 'walnut')
      f.relief(u + s * (pw / 2 + .013), dado / 2 + .02, .064, .024, dado - .44, .022, 0x6e5a4b, 'walnut')
    }
  }
  // Pale wear: boot scuffs on the skirting, the cap rail rubbed through in runs.
  for (let i = 0; i < w * 14; i++) {
    const low = i % 3 === 1
    f.plane((rand() - .5) * (w - .2), low ? .035 + rand() * .13 : dado + .034 + rand() * .007, low ? .0935 : .129,
      .02 + rand() * rand() * .2, low ? .004 + rand() * .008 : .003 + rand() * .004, low ? 0x8d8376 : 0xb49a7c, 'limewash')
  }
  for (let i = 0; i <= n; i++) {
    const u = -w / 2 + .035 + (w - .07) * i / n
    f.relief(u, dado / 2 + .04, .056, .07, dado - .14, .03, 0xb29a84, 'walnut')
  }
  f.relief(0, .09, .07, w, .18, .045, 0x6d5c4f, 'walnut')
  f.relief(0, dado, .088, w, .075, .08, 0xb89a80, 'walnut')
  f.relief(0, dado - .12, .06, w, .09, .035, 0xa08770, 'walnut')
  f.relief(0, 2.86, .045, w, .02, .03, 0x55452a, 'iron')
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
  const pick = [6, 7, 14, 8, 9, 15, 10, 11][tile % 8]
  if (tile % 7 === 4) {
    // Taken down: clean limewash where it hung, and the nail.
    // Only a shade cleaner than the wall round it, edged by the dust the frame held.
    const w = width + .17, h = width * 1.5 + .17
    f.plane(u, y, .016, w, h, 0x7b8d7c, 'limewash')
    for (const s of [-1, 1]) {
      f.plane(u, y + s * h / 2, .0165, w, .014, 0x48564a, 'limewash')
      f.plane(u + s * w / 2, y, .0165, .01, h, 0x4f5e51, 'limewash')
    }
    blot(f, u, y + width * .75 + .14, .02, .016, .016, 0x2b261f, 'iron', seeded(tile + 3), 6)
    return
  }
  const roll = tile % 5 === 1 ? .13 : tile % 9 === 3 ? -.07 : 0
  const h = width * 1.5 * (tile % 3 === 0 ? .82 : 1)
  // f.quad takes world points, f.beam takes the wall's own (u, y, v).
  const local = (dx, dy, v) => [u + dx * Math.cos(roll) - dy * Math.sin(roll), y + dx * Math.sin(roll) + dy * Math.cos(roll), v]
  const at = (dx, dy, v) => f.pt(...local(dx, dy, v))
  const card = (mat, tint, cw, ch, v, uv = null) =>
    f.quad(mat, tint, at(-cw / 2, -ch / 2, v), at(cw / 2, -ch / 2, v), at(cw / 2, ch / 2, v), at(-cw / 2, ch / 2, v), uv)
  card('walnut', 0x4a3c30, width + .13, h + .13, .052)
  card('bill', 0xcfc6b0, width, h, .062, art.dress.tiles[pick])
  for (const s of [-1, 1]) {
    f.beam(local(s * (width / 2 + .045), -h / 2 - .065, .058), local(s * (width / 2 + .045), h / 2 + .065, .058), .024, 0x6d5c4f, 'walnut', 6)
    f.beam(local(-width / 2 - .065, s * (h / 2 + .045), .058), local(width / 2 + .065, s * (h / 2 + .045), .058), .024, 0x6d5c4f, 'walnut', 6)
  }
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

// A pale dust sheet thrown over three hooks, from u0 to u1: scalloped between them, falling in pleats.
function dustSheet(f, u0, u1) {
  const at = (t, v) => {
    const top = 1.9 - .11 * Math.abs(Math.sin(t * Math.PI * 2))
    const hem = .86 + .1 * Math.sin(t * 8 + 1) + .2 * t * t
    const pleat = Math.sin(t * 29 + 2 * Math.sin(t * 7))
    return f.pt(u0 + (u1 - u0) * (t + (t - .5) * .12 * v), top + (hem - top) * v, .17 + .05 * v * pleat + .012 * Math.sin(v * 9 + t * 4))
  }
  for (let i = 0; i < 36; i++) for (let j = 0; j < 8; j++) {
    const a = i / 36, b = (i + 1) / 36, s = .84 + .16 * Math.cos((a + b) / 2 * 29 + 2 * Math.sin(a * 7))
    f.quad('cloth', 0xd6cfbc, at(b, (j + 1) / 8), at(a, (j + 1) / 8), at(a, j / 8), at(b, j / 8), null, [s, s, s, s])
  }
}

export function coats(f, w) {
  const span = Math.min(w - .7, 3.8)
  f.relief(0, 1.9, .09, span + .3, .13, .08, 0xa58a72, 'walnut')
  const tints = [0x8a93a3, 0xa57e5c, 0x8d8a74, 0x67615c, 0x9a8c78]
  const n = Math.floor(span / .74)
  for (let i = 0; i <= n; i++) {
    const u = -span / 2 + .14 + i * (span - .28) / n
    f.beam([u, 1.88, .08], [u, 1.9, .2], .018, brass, 'iron', 6)
    // One hook is bare: somebody already left for the depot. On the gallery's south wall no coat hangs
    // behind the counter, where it passed for another man beside the guard: a dust sheet is there.
    const behindCounter = f.nz === -1 && Math.abs(f.x - 26.1) < 1
    if (behindCounter ? f.pt(u, 0, 0)[0] < 26.2 : i === 2) continue
    coat(f, u + (i % 3 - 1) * .03, tints[i % 5], [.66, .78, .58, .72, .63][i % 5], i % 3 ? undefined : 0x56504a, i % 3 === 1 ? 0xc0493a : undefined)
  }
  if (f.nz === -1 && Math.abs(f.x - 26.1) < 1) {
    const along = f.pt(1, 0, 0)[0] - f.pt(0, 0, 0)[0], u = x => (x - f.pt(0, 0, 0)[0]) / along
    dustSheet(f, Math.min(u(24.15), u(26)), Math.max(u(24.15), u(26)))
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
  const polished = 0xc39a52
  for (const s of [-1, 1]) {
    f.relief(0, y + .02, s * (b.d / 2 - .03) + .02, b.w - .02, .03, .035, polished, 'iron')
    f.relief(s * (b.w / 2 - .03), y + .02, b.d / 2 - .02, .035, .03, b.d - .04, polished, 'iron')
  }
  // A brass nosing round the top, and the foot kicked pale by thirty years of visitors.
  const scuff = seeded(Math.round(b.w * 97 + b.d * 31))
  for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const w = nx ? b.d : b.w, out = (nx ? b.w : b.d) / 2
    const face = (u, cy, v) => [u * nz + (out + v) * nx, cy, -u * nx + (out + v) * nz]
    f.beam(face(-w / 2 - .03, b.h - .05, .075), face(w / 2 + .03, b.h - .05, .075), .022, polished, 'iron', 4)
    f.detail(() => { for (let i = 0, n = Math.round(w * 1.8); i < n; i++) {
      const u = (scuff() - .5) * (w - .2), cy = .02 + scuff() * scuff() * .2, len = .05 + scuff() * .16, tall = .006 + scuff() * .014
      f.quad('walnut', scuff() < .5 ? 0xb9a288 : 0x8f7a64, f.pt(...face(u - len / 2, cy, .062)), f.pt(...face(u + len / 2, cy, .062)),
        f.pt(...face(u + len / 2, cy + tall, .062)), f.pt(...face(u - len / 2, cy + tall * .4, .062)))
    } })
  }
  if (b.h < 1.05 || b.h > 1.15) return
  // The front desk: the visitors' book lying open, the brass bell and a stand of printed sheets.
  const top = y + .012, z = b.d / 2 - .42
  f.relief(-.12, top + .012, z + .19, .66, .024, .4, 0x5a2a20, 'walnut', true)
  for (const s of [-1, 1]) {
    f.relief(-.12 + s * .155, top + .033, z + .175, .29, .02, .37, 0xd9d0b8, 'bill', true)
    for (let k = 0; k < 3; k++) f.horizontal(-.12 + s * .155, top + .0445, z + k * .1 - .09, .22 - (k * 5 % 3) * .035, .006, 0x3f3a34, 'iron')
  }
  f.beam([.04, top + .055, z + .12], [.2, top + .052, z - .1], .008, 0x221b16, 'iron', 5)
  turned(f, .52, top - .012, z + .08, [[0, .072], [.02, .07], [.064, .044], [.082, .012], [.116, .001]], polished, 'iron', 9)
  for (let k = 0; k < 3; k++) {
    const v = z - .2 + k * .07, tall = .24 - k * .035
    f.relief(-.74, top + tall / 2, v, .26, tall, .008, [0xd6ccb2, 0xc4b795, 0xbfc2b4][k], 'bill', true)
  }
  f.relief(-.74, top + .025, z - .03, .29, .05, .012, polished, 'iron', true)
}

// The bar's herringbone, dark toward the walls. rainstreet.js lays it in place of its own floor panel.
export function barFloor(room, y, size = 2.6, tint = 0x857060) {
  const nx = Math.ceil(room.w / .8), nz = Math.ceil(room.d / .8)
  const x0 = room.x - room.w / 2 + .02, z0 = room.z - room.d / 2 + .02
  const dx = (room.w - .04) / nx, dz = (room.d - .04) / nz
  // Boots have taken the colour off the boards between the four doors; old spills have darkened them elsewhere.
  const doors = [[room.x - room.w / 2, room.z - 3.25], [room.x + room.w / 2, room.z - 1.55], [room.x - 1.25, room.z - room.d / 2], [room.x + 2.4, room.z + room.d / 2]]
  const walked = (x, z) => 1 - smooth(Math.min(...doors.map(([px, pz]) => {
    const t = Math.min(1, Math.max(0, ((x - px) * (room.x - px) + (z - pz) * (room.z - pz)) / ((room.x - px) ** 2 + (room.z - pz) ** 2)))
    return Math.hypot(x - px - (room.x - px) * t, z - pz - (room.z - pz) * t)
  })), .3, 1.6)
  const shade = (x, z) => (1 - .46 * (1 - smooth(Math.min(x - x0, x0 + room.w - x, z - z0, z0 + room.d - z), .3, 1.7)))
    * (1 + .2 * blotch(x * .7, z * .7) + .1 * blotch(x * 2.3 + 7, z * 2.3)) * (.9 + .3 * walked(x, z))
  const position = [], uv = [], colour = [], index = [], base = new THREE.Color(tint)
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + i * dx, b = a + dx, c = z0 + j * dz, d = c + dz, at = position.length / 3
    for (const [x, z] of [[a, d], [b, d], [b, c], [a, c]]) {
      const k = shade(x, z)
      position.push(x, y, z)
      uv.push(x / size, -z / size)
      // Varnish gone from the walked boards leaves them greyer as well as paler.
      const grey = walked(x, z) * .35, mid = (base.r + base.g + base.b) / 3
      colour.push((base.r + (mid - base.r) * grey) * k, (base.g + (mid - base.g) * grey) * k, (base.b + (mid - base.b) * grey) * k)
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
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

// The station hall's tiling: odd tiles from later repairs, a few gone to the
// mortar, grime up from the floor, and bills pasted over it for the strike.
export function stationWall(f, art, w, clear) {
  // Glazed 15 cm tiling to 2.4 m (the colour bands are in the texture), then limewash gone brown.
  f.plane(0, .39, .018, w, .18, 0xcfc8b8, 'glazed')
  f.plane(0, 1.44, .018, w, 1.92, 0xffffff, 'glazed', null, [1, 1, .9, .9])
  aged(f, w, 2.4, 3.72, .018, 0xb3a785, 'limewash')
  f.relief(0, 1.043, .034, w, .03, .016, 0x4a2c1c, 'tile')
  f.relief(0, 2.418, .038, w, .044, .02, 0x24422f, 'tile')
  const rand = seeded(Math.round(f.x * 23 + f.z * 41 + f.nx * 5))
  // Where tiles fell they were made good with cement; damp has run down from the ceiling.
  for (let i = Math.floor(rand() * 2.6); i-- > 0;) {
    blot(f, (rand() - .5) * (w - .5), .5 + rand() * 1.5, .0205 + i * .0006, .1 + rand() * .14, .08 + rand() * .12, 0x8b8576, 'concrete', rand, 9)
  }
  for (let i = 0, n = Math.max(1, Math.round(w / 1.8)); i < n; i++) {
    const u = -w / 2 + (i + .5) * w / n
    f.plane(u, 3.02, .0215, Math.min(w / n, 1.4), 1.36, 0xffffff, 'stain', art.grime.tiles[Math.floor(rand() * 7)])
    f.plane(u, .62, .0216, w / n, .66, 0xffffff, 'stain', art.grime.tiles[8 + Math.floor(rand() * 4)])
  }
  // The booking window is let into the long stretch of the west wall.
  if (f.nx === 1 && f.z < 9.5 && w > 3) {
    ticketWindow(f)
    tornBill(f, art, -w / 2 + .5, 1.5, 2, rand, .5)
    return
  }
  if (!clear || w < 1.3) return
  const at = (rand() - .5) * Math.max(0, w - 2.8)
  billWall(f, art, Math.min(w - .4, 2.4), at, 1.62)
  // Newer sheets pasted over older ones, half torn away again.
  for (let i = 0; i < 3; i++) tornBill(f, art, at + (rand() - .5) * Math.min(1.4, w - 1), 1.3 + rand() * .6, Math.floor(rand() * 6), rand, .38 + rand() * .16)
}

// A booking counter: brass window bars at one end, the day's papers still tied.
export function bookingCounter(f, b, art) {
  const y = b.h + .034, rand = seeded(Math.round(b.x * 11 + b.z * 7))
  const along = b.w > b.d, len = along ? b.w : b.d
  const p = f.child(0, 0, along ? 0 : Math.PI / 2)
  const u0 = len / 2 - 1.12
  for (let i = 0; i <= 9; i++) {
    const u = u0 + i * .11, gap = i > 2 && i < 7
    p.beam([u, y + (gap ? .2 : 0), 0], [u, y + .54, 0], i === 0 || i === 9 ? .02 : .007, brass, 'iron', 6)
  }
  for (const h of [.2, .42, .54]) p.beam([u0, y + h, 0], [u0 + .99, y + h, 0], h > .5 ? .022 : .01, brass, 'iron', 6)
  // Bundles of the evening edition, still tied: newsprint edges, a front page uppermost.
  let top = y
  for (let i = 0; i < 3; i++) {
    const q = p.child(-len * .3 + (rand() - .5) * .07, .02 + (rand() - .5) * .05, (rand() - .5) * .3)
    for (let k = 0; k < 5; k++) q.relief((rand() - .5) * .016, top + .009 + k * .016, .15, .42, .0155, .29, [0x8b8371, 0x746d5e, 0x9a927f][(k + i) % 3], 'limewash', true)
    q.horizontal(0, top + .0815, 0, .4, .28, 0xa9a28f, 'bill', true, art.dress.tiles[(i + 3) % 6])
    for (const u of [-.09, .11]) q.beam([u, top + .085, -.146], [u, top + .085, .156], .004, 0x4a3b26, 'cloth', 4)
    top += .082
  }
  for (let i = 0; i < 5; i++) paper(p, -len * .1 + rand() * .5, y + .002 + i * .0005, (rand() - .5) * .4, art, i % 5, rand() * 6.3)
  // A japanned cash box with its lid up, and the hand ticket punch.
  p.relief(len * .02, y + .06, -.02, .34, .115, .22, 0x1f2b24, 'iron', true)
  p.relief(len * .02, y + .135, -.16, .34, .016, .2, 0x2c3a30, 'iron', true)
  turned(p, len * .16, y, .2, [[0, .001], [0, .05], [.04, .052], [.07, .025], [.16, .022], [.17, .001]], brass, 'iron', 10)
  // The date stamp on its pad.
  p.relief(len * .24, y + .008, .12, .13, .016, .09, 0x2a1a20, 'iron')
  turned(p, len * .29, y, .16, [[0, .001], [0, .034], [.022, .034], [.026, .012], [.07, .01], [.1, .026], [.118, .001]], 0x7a4f30, 'walnut', 8)
  // The till drawer left pulled out under the top, its wooden bowls still holding coppers.
  const d = p.child(-len * .08, (along ? b.d : b.w) / 2, 0)
  d.relief(0, b.h - .2, .075, .42, .025, .15, 0x8a6646, 'walnut')
  for (const u of [-.2, 0, .2]) d.relief(u, b.h - .165, .075, .02, .06, .15, 0x9b7652, 'walnut')
  d.relief(0, b.h - .175, .155, .44, .1, .022, 0xc7a07a, 'walnut')
  d.beam([-.05, b.h - .165, .176], [.05, b.h - .165, .176], .011, brass, 'iron', 6)
  for (let i = 0; i < 9; i++) d.horizontal((i % 2 ? .1 : -.1) + (rand() - .5) * .1, b.h - .186 + i * .0006, .05 + rand() * .07,
    .03, .03, i % 3 ? 0x8a5a34 : brass, 'iron')
}

// Fire buckets, the penny weighing machine, a news stand and the last tram's litter.
export function stationFurnish(world, art) {
  const at = (x, z, turn) => world.child(x, z, turn)
  const rail = at(20.45, 6.9, -Math.PI / 2)
  rail.relief(0, 1.27, .03, 1.2, .07, .03, 0x6f5138, 'walnut')
  for (const u of [-.4, 0, .4]) {
    turned(rail, u, .86, .15, [[0, .001], [0, .09], [.29, .13], [.3, .122], [.02, .085]], 0x8c2a20, 'tile', 14)
    rail.beam([u - .12, 1.14, .15], [u, 1.26, .05], .006, iron, 'iron', 4)
    rail.beam([u + .12, 1.14, .15], [u, 1.26, .05], .006, iron, 'iron', 4)
  }
  const scale = at(9.05, 15.1, Math.PI / 2)
  scale.relief(0, .06, .36, .42, .12, .34, iron, 'iron', true)
  scale.relief(0, .75, .2, .12, 1.3, .12, 0x6d2a22, 'iron', true)
  turned(scale, 0, 1.38, .14, [[0, .09], [.03, .19], [.3, .19], [.36, .13], [.39, .001]], 0x6d2a22, 'iron', 16)
  clockFace(scale.child(0, .165, 0), art, 1.55, .15, false)
  const stand = at(10.7, 16.45, Math.PI)
  for (let i = 0; i < 3; i++) {
    stand.relief(0, .34 + i * .33, .09 + (2 - i) * .07, 1.1, .03, .1, 0x8a6a4c, 'walnut', true)
    for (let k = 0; k < 4; k++) if ((i * 4 + k) % 5 !== 2) stand.plane(-.39 + k * .26, .49 + i * .33, .07 + (2 - i) * .07, .22, .29, 0xbdb5a2, 'bill', art.dress.tiles[(i + k) % 6])
  }
  for (const u of [-.56, .56]) stand.relief(u, .55, .2, .04, 1.1, .2, 0x6f5138, 'walnut', true)
  strewn(world, art, 9.2, 5.7, 20.2, 16.2, .089, 34, 113)
  const rand = seeded(19)
  // Punched tickets trodden in by the counters.
  for (const [x, z] of [[12.6, 13.2], [16.9, 9.7]]) for (let i = 0; i < 46; i++) {
    const cx = x + (rand() - .5) * 2.4, cz = z + (rand() - .5) * .8
    world.child(cx, cz, rand() * 3.2).horizontal(0, .0892 + i * .00006, 0, .06, .032, [0xd9c58a, 0xc7a9a0, 0xd8d2bc][i % 3], 'tile')
  }
  placard(at(19.4, 16.42, Math.PI), art, 0, 13)
  placard(at(9.08, 13.4, Math.PI / 2), art, .1, 12)
}

export function furnish(world, art, scene) {
  const at = (x, z, turn = 0) => world.child(x, z, turn)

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
  // A night's custom and one broken window: sawdust along the counters, glass underfoot.
  const sawdust = seeded(41)
  for (const [x0, z0, x1, z1] of [[-15.35, 19.5, -14.2, 22.2], [-18.4, 17.2, -15.6, 18.2], [-12.4, 13.6, -10.7, 14.5]]) {
    for (let i = 0; i < 260; i++) {
      const x = x0 + sawdust() * (x1 - x0), z = z0 + sawdust() * (z1 - z0), r = .008 + sawdust() * sawdust() * .03
      world.child(x, z, sawdust() * 3.2).horizontal(0, .0875 + i * .000004, 0, r * 2.4, r, [0xc9a86a, 0xb08d55, 0xd8bd86][i % 3], 'tile')
    }
  }
  smashed(world, -13.4, 17.6, 1.2, 65, sawdust)
  smashed(world, -17.6, 13.4, .9, 45, sawdust)
  smashed(world, -10.2, 16.4, .6, 30, sawdust)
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
    ['bar_chair_round_01', -20.1, .3, 18.2, .7, 1, Math.PI / 2],
    ['wooden_bucket_01', -12.7, .085, 11.9, 1]
  ])

  // Gallery: busts and vases in the corners, roped-off canvases, benches.
  const busts = [[15.9, -17.6, .75], [28.1, -17.6, -.75], [28.05, -4.45, -2.4]]
  for (const [x, z] of busts) plinth(at(x, z - .18), 1.18)
  const vases = [[19.45, -4.35], [23.7, -4.35], [15.85, -12.75], [15.85, -8.45]]
  const shard = seeded(83)
  vases.forEach(([x, z], i) => {
    plinth(at(x, z - .16), .82, .32)
    vessel(at(x, z), i, .82, shard)
  })
  // The strike came indoors: cards dropped against the walls and bills ripped down.
  placard(at(17.6, -4.05, Math.PI), art, -.1, 12)
  placard(at(18.5, -4.05, Math.PI), art, .05, 13)
  placard(at(23.1, -13.85), art, -.1, 13)
  placard(at(25.7, -11.4, -Math.PI / 2), art, 0, 12)
  tornBill(at(22.3, -13.85), art, -.1, 1.5, 1, shard, .5)
  tornBill(at(26.2, -12.9, Math.PI / 2), art, 0, 1.6, 5, shard, .52)
  // A toppled display: the pedestal on its side, its bust and the pane around it.
  world.beam([18.1, .35, -16.95], [19.2, .35, -16.54], .26, 0x7d6857, 'walnut', 4)
  world.beam([19.14, .35, -16.56], [19.32, .35, -16.49], .32, 0xa88d74, 'walnut', 4)
  // Its glass case landed beside it, frame sprung.
  const cage = [[20.0, .1, -15.9], [20.75, .1, -16.15], [20.95, .1, -15.65], [20.2, .1, -15.4],
    [20.12, .52, -16.02], [20.87, .34, -16.27], [21.1, .34, -15.8], [20.35, .52, -15.55]]
  for (let i = 0; i < 4; i++) {
    for (const [a, b] of [[i, (i + 1) % 4], [i + 4, (i + 1) % 4 + 4], [i, i + 4]]) world.beam(cage[a], cage[b], .014, 0x6b5630, 'iron', 4)
  }
  smashed(world, 19.7, -16.3, .9, 70, shard)
  smashed(world, 17.4, -7.6, .8, 55, shard)
  smashed(world, 26.6, -7.4, .7, 40, shard)
  // A stanchion down, its rope slack across the tiles.
  world.beam([17.3, .12, -15.9], [18.2, .12, -15.55], .022, brass, 'iron', 8)
  let last = [18.2, .12, -15.55]
  for (let i = 1; i <= 22; i++) {
    const next = [18.2 + i * .068, .108, -15.55 + Math.sin(i * .32) * .17 + i * .014]
    world.beam(last, next, .022, 0x4a171c, 'cloth', 7)
    last = next
  }
  // Two greatcoats left on the floor where their owners ran.
  for (const [x, z, tint] of [[24.6, -16.9, 0x55584e], [17.1, -10.9, 0x4a4038]]) {
    for (let i = 0; i < 5; i++) {
      const cx = x + (i % 3 - 1) * .24, cz = z + (i % 2) * .26 - .1, h = .1 + i * .012
      world.beam([cx - .25, h, cz], [cx + .25, h + .02, cz + (i - 2) * .09], .06 - i * .006, tint, 'cloth', 7)
    }
  }
  ropes(world, 16.25, -16.6, 16.25, -13.7)
  ropes(world, 27.75, -15.6, 27.75, -11.4)
  strewn(world, art, 16.2, -17, 27.8, -5, .093, 30, 29)
  placeProps(scene, 'gallery', [
    ...busts.map(([x, z, yaw]) => ['marble_bust_01', x, 1.18, z, yaw, 1.1]),
    ['marble_bust_01', 19.55, .3, -16.45, 1.1, 1.1, -1.45],
    // Bench thrown on its back, and the south-west corner barricaded with a table and chairs.
    ['painted_wooden_bench', 28.2, .335, -10.05, Math.PI / 2, 1, -Math.PI / 2],
    ['wooden_table_02', 16.45, .435, -4.1, Math.PI, 1, Math.PI / 2],
    ['painted_wooden_chair_01', 16.15, 1.02, -4.45, 2.4, 1, Math.PI / 2],
    ['painted_wooden_chair_01', 17.45, .32, -4.55, .7, 1, -Math.PI / 2],
    ['painted_wooden_bench', 26.7, .085, -17.55, 0],
    ['painted_wooden_bench', 26.9, .085, -4.45, Math.PI],
    ['painted_wooden_chair_01', 28.05, .085, -8.75, -1.9]
  ])

  // Station hall: passengers' benches and abandoned luggage.
  placeProps(scene, 'metro', [
    ['painted_wooden_bench', 20.1, .085, 14.3, -Math.PI / 2],
    ['painted_wooden_bench', 10.1, .085, 5.9, 0],
    ['painted_wooden_bench', 13.3, .085, 16.08, Math.PI],
    ['painted_wooden_bench', 18.1, .085, 5.9, 0],
    ['vintage_suitcase', 20.2, .085, 15.6, Math.PI / 2 + .1],
    ['vintage_suitcase', 11.6, .085, 6.0, .2]
  ])
}
