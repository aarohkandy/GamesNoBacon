// The buildings of Cape Solis: brick bonded warehouses with their hoist doors, the harled houses
// between them, and four that can be named from across the street. Every opening is cut into the wall, with its reveal, head, sill and joinery set back
// from the face. All of it is above or inside the collision boxes the server has, so nothing here is cover.
import { boxes } from '../shared/arena.js'

const PI = Math.PI
const iron = 0x3b4848, black = 0x2a2e30, rust = 0x5e4132, brass = 0xc18d52, rope = 0x8a7a58
const stoneLight = 0xd9cfba, stoneMid = 0xc2b59e, stoneDark = 0xa89c88
// The brick scan is a pale grey (public/materials/brick_pale), so these carry the colour: red-brown and
// yellow stock. They are written strong because northern() takes half the colour out again.
const red = 0xcc6230, deepRed = 0xaa5832, bared = 0xb4603a, yellow = 0xe8b707, greyYellow = 0xcfb475
const brickTones = [red, greyYellow, deepRed, yellow]
// Houses that are not left to their tone: what the wall is, and how large its bricks are drawn
// (1 is true size, under 1 larger).
// lintels: a house laid in brick that keeps the dressed stone heads over its windows.
/** @type {[number, number, {color: number, skin: string, style?: string, size?: number, lintels?: boolean}][]} */
const variants = [
  [9, 19.25, { color: 0xfaf6ea, skin: 'plaster', style: 'limewash' }],
  [-6, -10.9, { color: 0xc9a472, skin: 'plaster', style: 'cracked' }],
  [-11.5, 1.35, { color: 0x5f4438, skin: 'brick', style: 'sooty', size: 1.14, lintels: true }],
  [7.55, -12.5, { color: 0xd5c5a2, skin: 'plaster', style: 'ashlar' }],
  [-8, 19.5, { color: red, skin: 'brick', size: .86 }],
  // The bonded store and its twin, and the houses with dark lettering panels, are yellow stock.
  [-24.7, 1.375, { color: greyYellow, skin: 'brick', lintels: true }], [-20, 1.375, { color: greyYellow, skin: 'brick', lintels: true }],
  [34, 9, { color: yellow, skin: 'brick', size: .86 }], [21.4, -22.8, { color: yellow, skin: 'brick' }],
  [-22.35, -21.2, { color: deepRed, skin: 'brick', size: .86 }]
]
const harl = [0xc9a87a, 0xbcae9c, 0xc4a478, 0x96a09c, 0xb8a48a]
const joinery = [0x2f4a42, 0x6a342c, 0x2b3a50, 0xbdb6a4, 0x4a3a2c]
const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]]
const EAVE = .24

export const warehouse = b => b.h >= 6
// Which fronts carry a painted name: the middle of the house, the way the front faces. None behind the
// arches, which would cut the words.
/** @type {[number, number, number, number, string][]} */
const names = [[7.55, -12.5, 0, 1, 'bonded'], [-22.35, -21.2, 0, 1, 'dock'], [-8, 19.5, 0, 1, 'dock'], [21.4, -22.8, 0, 1, 'bonded']]
// Hoist fronts that also carry an enamel board (arena.js): no fall, flap or chain in front of the letters.
const boards = [[-22.35, -21.2, 0, 1], [21.4, -22.8, 0, 1], [23.1, 10.1, 0, 1]]
// The bonded store and the floor over its passage are one flat-topped block behind a parapet.
const flat = b => b.kind !== 'house' || (b.x > -27 && b.x < -18 && b.z > -3 && b.z < 6)
const riseOf = b => Math.min(2.1, Math.min(b.w, b.d) * .3)

/** Height of the slates above the eaves at a point, so chimneys and masts stand on them. */
export function roofHeight(b, x, z) {
  if (flat(b)) return 0
  const hw = b.w / 2 + EAVE, hd = b.d / 2 + EAVE
  const over = Math.min(hw - Math.abs(x - b.x), hd - Math.abs(z - b.z))
  return Math.max(0, Math.min(1, over / Math.min(hw, hd))) * riseOf(b)
}

export function architecture({ frame, grime, low }) {
  const panes = [], lamps = []
  let seed = 15391
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const pick = list => list[Math.floor(rnd() * list.length)]
  // Dirt, breakage and lamps draw from their own run of numbers: changing them must not move a door,
  // a window or a net (posters are placed against these walls).
  let other = 90127
  const wear = () => (other = Math.imul(other, 1664525) + 1013904223 >>> 0) / 4294967296
  const shade = (color, k) => {
    const c = [(color >> 16) & 255, (color >> 8) & 255, color & 255].map(v => Math.min(255, Math.round(v * k)))
    return c[0] << 16 | c[1] << 8 | c[2]
  }
  // What the front being built is made of.
  /** @type {{color: number, skin: string, style?: string, size?: number, lintels?: boolean}} */
  let wall = { color: red, skin: 'brick' }

  const decal = (f, tile, u, y, v, w, h, flip = rnd() < .5) => {
    const [l, b, r, , , t] = grime[tile]
    f.face(u, y, v, w, h, 0xffffff, 'grime', flip ? [r, b, l, b, l, t, r, t] : [l, b, r, b, r, t, l, t])
  }
  const bar = (f, u, y, v, w, h, depth, color, kind = 'metal') => f.solid(u, y, v, w, h, depth, color, kind)

  // lamp: the room is lit when the hour's share of lit windows passes it (arena-glass.js).
  function pane(f, u, y0, y1, w, v, kind, lamp = 9) {
    const [a, b, c, d] = [f.p(u - w / 2, y0, v), f.p(u + w / 2, y0, v), f.p(u + w / 2, y1, v), f.p(u - w / 2, y1, v)]
    panes.push({ corners: [a, b, c, d], w, h: y1 - y0, seed: rnd(), kind, lamp })
  }

  // The wall face between the openings, in upright strips, split low down so the foot darkens evenly.
  function shell(f, span, top, holes, color, skin, size = 1, side = false) {
    const cuts = [-span / 2, span / 2]
    for (const o of holes) cuts.push(o.u - o.w / 2, o.u + o.w / 2)
    cuts.sort((a, b) => a - b)
    const piece = (a, b, y0, y1) => {
      if (y1 - y0 < .001 || b - a < .001) return
      for (const [lo, hi] of y0 < .84 && y1 > .84 ? [[y0, .84], [.84, y1]] : [[y0, y1]]) {
        const q = [f.p(a, lo, 0), f.p(b, lo, 0), f.p(b, hi, 0), f.p(a, hi, 0)]
        const uv = size === 1 ? null : q.flatMap(([x, y, z]) => [(side ? -z : x) * .25 * size, y * .25 * size])
        f.quad(skin, color, ...q, uv)
      }
    }
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2
      let y = 0
      for (const o of holes.filter(o => Math.abs(mid - o.u) < o.w / 2).sort((p, q) => p.y0 - q.y0)) {
        piece(a, b, y, o.y0)
        y = Math.max(y, o.y1)
      }
      piece(a, b, y, top)
    }
  }

  // The four inner faces of an opening, shaded as the daylight would reach them.
  function reveal(f, o, d, color, skin) {
    const l = o.u - o.w / 2, r = o.u + o.w / 2
    const p = f.p
    f.quad(skin, shade(color, .78), p(l, o.y0, 0), p(l, o.y0, -d), p(l, o.y1, -d), p(l, o.y1, 0))
    f.quad(skin, shade(color, .86), p(r, o.y0, -d), p(r, o.y0, 0), p(r, o.y1, 0), p(r, o.y1, -d))
    f.quad(skin, shade(color, .6), p(l, o.y1, 0), p(l, o.y1, -d), p(r, o.y1, -d), p(r, o.y1, 0))
    f.quad('stone', stoneMid, p(l, o.y0, 0), p(r, o.y0, 0), p(r, o.y0, -d), p(l, o.y0, -d))
  }

  // A low segmental arch of headers, each brick its own shade; limewashed over where the wall is.
  function arch(f, o) {
    const n = Math.max(7, Math.round(o.w / .11))
    const at = (t, up) => {
      const s = 2 * t - 1
      return f.p(o.u + s * (o.w / 2 + .03 + up * .25), o.y1 + .075 * (1 - s * s) + up, .012)
    }
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + .9) / n
      const tone = shade(wall.color, wall.skin === 'brick' ? [1, .78, 1.12][i % 3] : [.94, .9, .97][i % 3])
      f.quad(wall.skin, tone, at(a, 0), at(b, 0), at(b, .23), at(a, .23))
    }
  }

  function sill(f, o) {
    bar(f, o.u, o.y0 - .055, .02, o.w + .18, .11, .14, pick([stoneLight, stoneMid, stoneMid, stoneDark]), 'stone')
    decal(f, 'streak', o.u, o.y0 - .55, .006, o.w + .25, .85)
  }

  function sash(f, o, d, paint, lamp, was) {
    const y = (o.y0 + o.y1) / 2, h = o.y1 - o.y0, v = -d + .04
    // Now and then the lower half is pushed up for air.
    const open = !was && rnd() < .14
    pane(f, o.u, o.y0, o.y1, o.w, -d + .006, open ? 4 : 0, open ? 9 : lamp)
    for (const s of [-1, 1]) f.face(o.u + s * (o.w / 2 - .035), y, v, .07, h, paint, 'timber')
    f.face(o.u, o.y1 - .035, v, o.w, .07, paint, 'timber')
    bar(f, o.u, o.y0 + (open ? h * .34 : .045), v, o.w, open ? .06 : .09, .05, paint, 'timber')
    bar(f, o.u, y, v + .012, o.w, .055, .045, paint, 'timber')
    f.face(o.u, y + h / 4, v + .004, .028, h / 2, paint, 'timber')
    if (!open) f.face(o.u, y - h / 4, v - .012, .028, h / 2, paint, 'timber')
    else bar(f, o.u, y - .09, v - .02, o.w, .05, .03, paint, 'timber')
  }

  function loft(f, o, d, lamp, was) {
    const y = (o.y0 + o.y1) / 2, h = o.y1 - o.y0, v = -d + .03
    const boarded = !was && rnd() < .13
    pane(f, o.u, o.y0, o.y1, o.w, -d + .006, 1, boarded ? 9 : lamp)
    for (let i = 0; i <= 3; i++) f.face(o.u - o.w / 2 + i * o.w / 3, y, v, i % 3 ? .026 : .06, h, black, 'metal')
    for (let i = 0; i <= 3; i++) f.face(o.u, o.y0 + i * h / 3, v + .001, o.w, i % 3 ? .026 : .06, black, 'metal')
    if (boarded) {
      for (let i = 0; i < 4; i++) {
        const at = o.y0 + h * (.14 + i * .24) + (rnd() - .5) * .05, tilt = (rnd() - .5) * .05
        f.quad('timber', pick([0x8a7254, 0x766044, 0x94805e]), f.p(o.u - o.w / 2, at - .09 - tilt, -d + .09),
          f.p(o.u + o.w / 2, at - .09 + tilt, -d + .09), f.p(o.u + o.w / 2, at + .09 + tilt, -d + .09), f.p(o.u - o.w / 2, at + .09 - tilt, -d + .09))
      }
    }
  }

  function bars(f, o, flip) {
    const n = Math.round(o.w / .17)
    for (let i = 1; i < n; i++) bar(f, o.u - o.w / 2 + i * o.w / n, (o.y0 + o.y1) / 2, -.045, .022, o.y1 - o.y0 + .02, .022, rust)
    for (const y of [o.y0 + .2, o.y1 - .2]) bar(f, o.u, y, -.04, o.w + .06, .03, .012, rust)
    decal(f, 'streak', o.u, o.y0 - .4, .007, o.w * .8, .6, flip)
  }

  // One leaf of a ledged plank door, set at depth v, with its strap hinges on the hinge side.
  function leaf(f, u, y0, y1, w, v, paint, hinge) {
    const h = y1 - y0, n = Math.max(3, Math.round(w / .17))
    for (let i = 0; i < n; i++) {
      bar(f, u - w / 2 + (i + .5) * w / n, y0 + h / 2, v + (i % 2) * .004, w / n - .012, h, .04, paint, 'timber')
    }
    for (const at of [.16, .52, .86]) {
      f.face(u + hinge * w * .14, y0 + h * at, v + .027, w * .68, .055, black, 'metal')
      f.face(u + hinge * (w / 2 - .03), y0 + h * at, v + .029, .05, .13, black, 'metal')
    }
  }

  // The warehouse double door, one leaf sometimes left pushed in on the dark of the floor.
  function cargoDoor(f, o, paint, ajar) {
    const d = .42, w = o.w / 2
    reveal(f, o, d, wall.color, wall.skin)
    pane(f, o.u, o.y0, o.y1, o.w, -d + .006, 1)
    leaf(f, o.u - w / 2, o.y0, o.y1, w - .02, -.2, paint, -1)
    if (ajar) {
      const p = f.p, r = o.u + o.w / 2
      const a = [r - .02, -.2], b = [r - w * .55, -.41]
      f.quad('timber', paint, p(b[0], o.y0, b[1]), p(a[0], o.y0, a[1]), p(a[0], o.y1, a[1]), p(b[0], o.y1, b[1]))
    } else leaf(f, o.u + w / 2, o.y0, o.y1, w - .02, -.2, paint, 1)
    for (const s of [-1, 1]) {
      // Iron wheel guards at the door's foot, scraped bright by a hundred barrows.
      bar(f, o.u + s * (o.w / 2 + .09), o.y0 + .28, .045, .17, .56, .12, stoneDark, 'stone')
      bar(f, o.u + s * (o.w / 2 - .02), o.y0 + .5, -.03, .05, .95, .05, rust)
    }
  }

  function houseDoor(f, o, paint, number, sign) {
    const d = .17, y1 = o.y0 + 2.18
    reveal(f, o, d, 0xd0c6b2, 'stone')
    bar(f, o.u, y1 + .03, -d + .05, o.w, .09, .1, stoneLight, 'stone')
    pane(f, o.u, y1 + .07, o.y1, o.w - .05, -d + .006, 0)
    f.face(o.u, (y1 + .07 + o.y1) / 2, -d + .03, .03, o.y1 - y1 - .07, paint, 'timber')
    bar(f, o.u, (o.y0 + y1) / 2, -d + .02, o.w - .04, y1 - o.y0, .04, paint, 'timber')
    for (const s of [-1, 1]) for (const [at, h] of [[.46, .5], [1.18, .66], [1.86, .36]]) {
      bar(f, o.u + s * .23, o.y0 + at, -d + .045, .34, h, .016, paint, 'timber')
    }
    bar(f, o.u + o.w / 2 - .17, o.y0 + 1.04, -d + .085, .06, .06, .06, brass)
    f.face(o.u, o.y0 + .92, -d + .056, .26, .05, brass, 'metal')
    // A worn stone step, hollowed in the middle.
    bar(f, o.u, .05, .09, o.w + .3, .1, .3, stoneMid, 'stone')
    sign(f, 'number' + number, o.u - o.w / 2 - .26, 1.86, .24, .15, .06)
    for (const s of [-1, 1]) bar(f, o.u + s * (o.w / 2 + .07), (o.y0 + o.y1) / 2, .012, .13, o.y1 - o.y0, .06, stoneLight, 'stone')
  }

  // Beam, pulley and fall over a column of loading doors, with a hinged flap under each.
  function hoist(f, u, top, fall) {
    bar(f, u, top, .42, .17, .2, 1.12, 0x6a5038, 'timber')
    bar(f, u, top + .12, .4, .24, .035, 1.2, black)
    f.quad('metal', black, f.p(u - .03, top - .72, .02), f.p(u - .03, top - .12, .62), f.p(u - .03, top - .06, .56), f.p(u - .03, top - .66, .02))
    f.quad('metal', black, f.p(u - .03, top - .66, .02), f.p(u - .03, top - .06, .56), f.p(u - .03, top - .12, .62), f.p(u - .03, top - .72, .02))
    const wheel = (i, r) => f.p(u + .02, top - .24 + Math.sin(i * PI / 6) * r, .86 + Math.cos(i * PI / 6) * r)
    for (let i = 0; i < 12; i++) {
      f.quad('metal', rust, wheel(i, .13), wheel(i + 1, .13), wheel(i + 1, .075), wheel(i, .075))
      f.quad('metal', rust, wheel(i, .075), wheel(i + 1, .075), wheel(i + 1, .13), wheel(i, .13))
    }
    if (!fall) return
    const foot = 3.05
    bar(f, u + .02, (top - .24 + foot) / 2, .99, .026, top - .24 - foot, .026, rope, 'timber')
    bar(f, u + .02, foot - .07, .99, .075, .14, .075, black)
    bar(f, u + .06, foot - .2, .99, .03, .13, .03, black)
    bar(f, u + .02, foot - .28, .99, .11, .03, .03, black)
    // The fall made off on a cleat by the lowest door.
    bar(f, u + .78, 3.45, .04, .04, .2, .06, black)
    f.quad('timber', rope, f.p(u + .02, top - .2, .74), f.p(u + .79, 3.5, .06), f.p(u + .79, 3.52, .06), f.p(u + .02, top - .18, .74))
  }

  function loadingDoor(f, o, paint, open, flap) {
    const d = .3, w = o.w / 2
    reveal(f, o, d, wall.color, wall.skin)
    arch(f, o)
    pane(f, o.u, o.y0, o.y1, o.w, -d + .006, 1)
    leaf(f, o.u - w / 2, o.y0, o.y1, w - .015, -.13, paint, -1)
    if (!open) leaf(f, o.u + w / 2, o.y0, o.y1, w - .015, -.13, paint, 1)
    // The guard rail across an open leaf.
    else bar(f, o.u + w / 2, o.y0 + .95, -.06, w, .05, .05, rust)
    // The flap the sling lands on, braced by two chains.
    if (flap) bar(f, o.u, o.y0 - .06, .24, o.w + .24, .09, .48, 0x6e5640, 'timber')
    if (flap) bar(f, o.u, o.y0 - .1, .485, o.w + .26, .05, .03, black)
    for (const s of flap ? [-1, 1] : []) {
      const x = o.u + s * (o.w / 2 + .09)
      f.quad('metal', black, f.p(x - .012, o.y0 - .01, .46), f.p(x + .012, o.y0 - .01, .46), f.p(x + .012, o.y0 + .62, .02), f.p(x - .012, o.y0 + .62, .02))
      bar(f, x, o.y0 - .2, .08, .08, .2, .18, black)
    }
    decal(f, 'streak', o.u, o.y0 - .65, .008, o.w + .5, 1.1)
  }

  // Tie-rod ends holding the floors to the walls.
  function plate(f, u, y, cross) {
    if (cross) {
      for (const turn of [PI / 4, -PI / 4]) {
        const c = Math.cos(turn) * .13, s = Math.sin(turn) * .13, e = -Math.sin(turn) * .022, g = Math.cos(turn) * .022
        f.quad('metal', rust, f.p(u - c - e, y - s - g, .02), f.p(u + c - e, y + s - g, .02), f.p(u + c + e, y + s + g, .02), f.p(u - c + e, y - s + g, .02))
      }
    } else {
      const ring = (i, r) => f.p(u + Math.cos(i * PI / 5) * r, y + Math.sin(i * PI / 5) * r, .018)
      for (let i = 0; i < 10; i++) f.quad('metal', rust, ring(i, .04), ring(i, .095), ring(i + 1, .095), ring(i + 1, .04))
    }
    bar(f, u, y, .035, .06, .06, .04, rust)
    decal(f, 'streak', u, y - .5, .009, .3, .9)
  }

  function downpipe(f, u, h) {
    bar(f, u, h - .34, .11, .26, .2, .2, black)
    bar(f, u, h - .2, .08, .08, .14, .1, black)
    bar(f, u, (h - .44) / 2 + .1, .085, .1, h - .64, .1, 0x46524e)
    for (let y = .5; y < h - .5; y += 1.75) bar(f, u, y, .085, .15, .06, .13, black)
    f.quad('metal', 0x46524e, f.p(u - .05, .06, .22), f.p(u + .05, .06, .22), f.p(u + .05, .24, .1), f.p(u - .05, .24, .1))
    decal(f, 'moss', u, .45, .006, .8, .9)
    decal(f, 'streak', u + .1, h * .45, .007, .5, h * .8)
  }

  function lantern(f, x, y) {
    bar(f, x, y + .13, .071, .148, .23, .145, iron, 'fitting')
    bar(f, x, y + .18, .235, .053, .053, .431, iron, 'fitting')
    f.solid(x, y - .026, .421, .17, .27, .163, 0x8a6434, 'glow')
    // Glazing bars across the pane.
    bar(f, x, y - .026, .506, .012, .27, .008, black, 'fitting')
    bar(f, x, y - .05, .506, .17, .012, .008, black, 'fitting')
    for (const s of [-1, 1]) {
      bar(f, x, y + .134 * s - .024, .421, .204, .045, .214, iron, 'fitting')
      bar(f, x + s * .091, y - .024, .512, .021, .235, .023, iron, 'fitting')
    }
    bar(f, x, y + .146, .421, .29, .051, .269, black, 'fitting')
    bar(f, x, y - .192, .421, .117, .043, .111, brass, 'fitting')
    decal(f, 'streak', x, y - .7, .01, .34, .9)
    lamps.push(f.p(x, y - .03, .42))
  }

  // Dressed blocks along the foot of the wall, no two the same, broken for the doorways.
  function plinth(f, span, doors, high) {
    let u = -span / 2 - .05
    while (u < span / 2 + .04) {
      let end = Math.min(span / 2 + .05, u + .55 + rnd() * .6)
      if (span / 2 + .05 - end < .3) end = span / 2 + .05
      const hit = doors.find(o => end > o.u - o.w / 2 && u < o.u + o.w / 2)
      const a = u, b = hit ? Math.min(end, hit.u - hit.w / 2) : end
      const rise = high + (rnd() - .5) * .05, out = .035 + rnd() * .025
      if (b - a > .08) f.solid((a + b) / 2, rise / 2, out / 2 - .01, b - a - .014, rise, out + .02, pick([stoneDark, stoneMid, stoneDark, 0x948a78]), 'stone')
      u = hit ? hit.u + hit.w / 2 : end
    }
  }

  // Moss where the splash never dries, mostly on the fronts that face north. The rest of the dirt is
  // weathering.js, on the materials themselves.
  function moss(f, span, nz, clear) {
    const n = Math.max(1, Math.round(span / 3.2)), step = span / n
    for (let i = 0; i < n; i++) {
      const u = (i + .5) * step - span / 2
      if (rnd() < (nz < 0 ? .7 : .25) && clear(f, u, 1)) decal(f, 'moss', u + (rnd() - .5), .42, .052, step * (.4 + rnd() * .5), .6 + rnd() * .5)
    }
  }

  // Where the plaster or limewash has come away: bare brick underneath, with the broken edge of the coat
  // round it. Each patch is a few ragged blobs run together: every blob's brick lies over every edge.
  function flake(f, u, y, rx, ry, holes) {
    const blobs = [[u, y, rx, ry]]
    for (let i = 0; i < 3; i++) {
      blobs.push([u + (wear() - .5) * rx * 1.9, y + (wear() - .5) * ry * 1.7, rx * (.3 + wear() * .4), ry * (.3 + wear() * .4)])
    }
    for (const [x, at, w, h] of blobs) {
      if (holes.some(o => Math.abs(x - o.u) < o.w / 2 + w * 1.2 + .08 && at + h * 1.2 > o.y0 - .2 && at - h * 1.2 < o.y1 + .28)) continue
      const n = 18, turn = wear() * 6
      const edge = Array.from({ length: n }, (_, i) => {
        const a = i * PI * 2 / n, r = .72 + .2 * Math.sin(a * 3 + turn) + (wear() - .5) * .42
        return [Math.cos(a) * w * r, Math.sin(a) * h * r]
      })
      /** @type {[string, number, number, number][]} */
      const coats = [[wall.skin, shade(wall.color, .8), 1.1, .004], ['brick', bared, 1, .009]]
      for (const [skin, color, grow, v] of coats) {
        const point = i => f.p(x + edge[i % n][0] * grow, at + edge[i % n][1] * grow, v)
        for (let i = 0; i < n; i += 2) f.quad(skin, color, f.p(x, at, v), point(i), point(i + 1), point(i + 2))
      }
    }
  }

  // A short jagged crack running down from the corner of an opening, forking once.
  function crack(f, u, y, holes, lean, forks = true) {
    for (let i = 0; i < 6 && y > .6; i++) {
      const nu = u + lean * .09 + (wear() - .5) * .26, ny = y - .07 - wear() * .15
      if (holes.some(o => Math.abs(nu - o.u) < o.w / 2 + .03 && ny > o.y0 - .1 && ny < o.y1 + .2)) return
      const w = .024 * (1 - i / 7)
      f.quad('flat', 0x6e5a46, f.p(nu - w / 2, ny, .011), f.p(nu + w / 2, ny, .011), f.p(u + w / 2, y, .011), f.p(u - w / 2, y, .011))
      u = nu
      y = ny
      if (forks && i === 2) crack(f, u, y, holes, -lean - .4, false)
    }
  }

  // The joints of dressed stone laid smooth, and the long and short quoins at the corners.
  function ashlar(f, span, h, holes) {
    const course = .44, joint = 0x6f685a
    const open = (u, y) => !holes.some(o => Math.abs(u - o.u) < o.w / 2 + .02 && y > o.y0 - .02 && y < o.y1 + .02)
    for (let k = 1, y = .52 + course; y < h - .34; k++, y += course) {
      const stops = [-span / 2, span / 2]
      for (const o of holes) if (y > o.y0 - .02 && y < o.y1 + .02) stops.push(o.u - o.w / 2, o.u + o.w / 2)
      stops.sort((a, b) => a - b)
      for (let i = 0; i + 1 < stops.length; i += 2) {
        const w = stops[i + 1] - stops[i]
        if (w > .05) f.face(stops[i] + w / 2, y, .004, w, .018, joint, 'flat')
      }
      for (let u = -span / 2 + (k % 2 ? .55 : 1.1); u < span / 2 - .3; u += 1.1) {
        if (open(u, y - course / 2)) f.face(u, y - course / 2, .004, .016, course, joint, 'flat')
      }
    }
    for (let k = 0, y = .52; y + course < h - .34; k++, y += course) {
      const w = k % 2 ? .34 : .56
      for (const s of [-1, 1]) bar(f, s * (span / 2 - w / 2), y + course / 2, .012, w, course - .03, .026, shade(wall.color, 1.14), 'plaster')
    }
  }

  // Slates laid in courses over a hipped frame, each course standing proud of the one under it.
  function roof(b) {
    const { x, z, w, d, h } = b
    const f = frame(x, z)
    const hw = w / 2 + EAVE, hd = d / 2 + EAVE, rise = riseOf(b), m = Math.min(hw, hd)
    const ridgeX = hw - m, ridgeZ = hd - m
    const tint = pick([0xc8ccd0, 0xb8bcc2, 0xd0ccc8, 0xaab0b8])
    const courses = Math.max(5, Math.round(Math.hypot(m, rise) / .34)), slope = Math.hypot(m, rise)
    // Each slope is given by its two eave corners and the ridge points above them.
    const slopes = [
      [[-hw, hd], [hw, hd], [ridgeX, ridgeZ], [-ridgeX, ridgeZ]],
      [[hw, -hd], [-hw, -hd], [-ridgeX, -ridgeZ], [ridgeX, -ridgeZ]],
      [[hw, hd], [hw, -hd], [ridgeX, -ridgeZ], [ridgeX, ridgeZ]],
      [[-hw, -hd], [-hw, hd], [-ridgeX, ridgeZ], [-ridgeX, -ridgeZ]]
    ]
    for (const [i, [a, c, up, over]] of slopes.entries()) {
      const eave = Math.hypot(c[0] - a[0], c[1] - a[1])
      const at = (side, t, lift) => {
        const [from, to] = side ? [c, up] : [a, over]
        return f.p(from[0] + (to[0] - from[0]) * t, h + rise * t + lift, from[1] + (to[1] - from[1]) * t)
      }
      const inset = t => m * t
      for (let k = 0; k < courses; k++) {
        const t0 = k / courses, t1 = Math.min(1, (k + 1.12) / courses)
        const sag = .012 * Math.sin(k * 2.3 + x + i)
        const u0 = inset(t0) / 3, u1 = (eave - inset(t0)) / 3, u2 = (eave - inset(t1)) / 3, u3 = inset(t1) / 3
        const v0 = t0 * slope / 3, v1 = t1 * slope / 3
        f.quad('slate', tint, at(0, t0, .03 + sag), at(1, t0, .03 - sag), at(1, t1, .008), at(0, t1, .008), [u0, v0, u1, v0, u2, v1, u3, v1])
      }
      // The eaves have thickness: a tarred fascia and the boarded soffit behind it.
      const [p0, p1] = [f.p(a[0], h - .07, a[1]), f.p(c[0], h - .07, c[1])]
      f.quad('timber', 0x4a3f34, p0, p1, f.p(c[0], h + .05, c[1]), f.p(a[0], h + .05, a[1]))
      const inner = (p, k) => f.p(p[0] - Math.sign(p[0]) * k, h - .07, p[1] - Math.sign(p[1]) * k)
      f.quad('timber', 0x5a4c3c, p1, p0, inner(a, EAVE), inner(c, EAVE))
    }
    // Ridge and hip tiles, each lapped over the last and not quite in line.
    const tile = (ax, az, ay, bx, bz, by) => {
      const run = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(run / .45))
      if (run < .05) return
      const sx = -(bz - az) / run * .11, sz = (bx - ax) / run * .11
      for (let i = 0; i < n; i++) {
        const tone = pick([0x8a6658, 0x7c5a4c, 0x6e6058]), lift = .045 + rnd() * .012
        const p = (t, s, drop) => f.p(ax + (bx - ax) * t + sx * s, ay + (by - ay) * t + lift - drop, az + (bz - az) * t + sz * s)
        const t0 = i / n, t1 = Math.min(1, (i + 1.06) / n)
        for (const s of [-1, 1]) {
          const q = [p(t0, 0, 0), p(t1, 0, .012), p(t1, s, .075), p(t0, s, .063)]
          f.quad('stone', tone, q[0], q[1], q[2], q[3])
          f.quad('stone', tone, q[3], q[2], q[1], q[0])
        }
      }
    }
    const top = h + rise
    if (ridgeX > ridgeZ) tile(-ridgeX, 0, top, ridgeX, 0, top)
    else tile(0, -ridgeZ, top, 0, ridgeZ, top)
    if (!low) for (const sx of [-1, 1]) for (const sz of [-1, 1]) tile(sx * hw, sz * hd, h, sx * ridgeX, sz * ridgeZ, top)
  }

  function facade(b, f, span, nx, nz, clear, sign) {
    const big = warehouse(b), h = b.h
    const paint = pick(joinery), number = Math.floor(rnd() * 6)
    const variant = variants.find(([x, z]) => Math.abs(b.x - x) < .5 && Math.abs(b.z - z) < .5)?.[2]
    wall = variant ?? (big || b.tone === 1
      ? { color: brickTones[b.tone % brickTones.length], skin: 'brick' }
      : { color: b.tone === 3 ? 0xc2c4c2 : harl[b.tone], skin: b.tone === 3 ? 'rubble' : 'plaster' })
    const { color, skin, style, size = 1 } = wall
    // The sun is low in the west: the windows lit are mostly on the faces turned from it.
    const away = nx > 0 || nz < 0
    const count = Math.max(1, Math.floor(span / (big ? 2.35 : 2.55))), bay = span / count
    const free = (u, y, w) => clear(f, u, y) && clear(f, u - w / 2 - .2, y) && clear(f, u + w / 2 + .2, y)
    const doorBay = Math.floor(rnd() * (count + (count > 1 ? 0 : 1)))
    const hoistBay = big && span >= 4.6 ? Math.floor(count / 2) : -1
    const boarded = boards.some(([x, z, ax, az]) => Math.abs(b.x - x) < .5 && Math.abs(b.z - z) < .5 && ax === nx && az === nz)
    const holes = [], fittings = [], doors = []
    const cut = (o, draw) => { holes.push(o); fittings.push(() => draw(o)); return o }
    const window = (u, y0, y1, w, kind) => {
      // Which rooms were lit when the layout was drawn: it still decides which windows stand open or boarded.
      const was = rnd() < (y0 < 2.4 ? kind === 'loft' ? .12 : .45 : kind === 'loft' ? .08 : .2)
      const lamp = wear() * (away ? .9 : 1.8) * (kind === 'loft' ? 1.4 : 1) * (y0 < 2.4 ? .85 : 1.15)
      cut({ u, w, y0, y1 }, o => {
        const d = kind === 'sash' ? .19 : .24
        reveal(f, o, d, color, skin)
        if (kind === 'sash') {
          sash(f, o, d, paint, lamp, was)
          if (skin === 'brick' && !wall.lintels) arch(f, o)
          else bar(f, o.u, o.y1 + .09, .012, o.w + .28, .18, .06, pick([stoneLight, stoneMid]), 'stone')
          if (!low && number % 3 === 1 && nz >= 0) shutters(f, o, paint)
          // The street windows of the sheltered side are barred.
          else if (o.y0 < 2 && away) bars(f, o, wear() < .5)
        } else {
          loft(f, o, d, lamp, was)
          arch(f, o)
          if (o.y0 < 2) bars(f, o)
        }
        sill(f, o)
      })
    }

    for (let i = 0; i < count; i++) {
      const u = (i + .5) * bay - span / 2
      if (i === hoistBay) {
        if (free(u, 1.4, 1.9) && bay >= 2.2) {
          const o = cut({ u, w: Math.min(1.9, bay - .45), y0: 0, y1: 2.55 }, o => { cargoDoor(f, o, paint, rnd() < .45); arch(f, o) })
          doors.push(o)
        }
        let topDoor = 0
        for (let y = 3; y + 1.95 < h - .45; y += 2.5) {
          if (!free(u, y + 1, 1.35)) continue
          cut({ u, w: 1.35, y0: y, y1: y + 1.95 }, o => loadingDoor(f, o, paint, rnd() < .28, !(boarded && o.y0 === 3)))
          topDoor = y + 1.95
        }
        if (topDoor) fittings.push(() => hoist(f, u, Math.min(h - .22, topDoor + .55), !boarded))
        continue
      }
      if (i === doorBay && free(u, 1.3, 1.15)) {
        const o = cut({ u, w: 1.12, y0: .1, y1: 2.62 }, o => houseDoor(f, o, paint, number, sign))
        doors.push(o)
        const shaded = !big && number < 2 && clear(f, u, 2.85)
        if (shaded) fittings.push(() => awning(f, u, 2.76, Math.min(2.2, bay - .2), paint))
        else if (number % 3 === 1 && !low) fittings.push(() => lantern(f, u + .86, 2.55))
      } else if (free(u, 1.8, 1.05)) {
        if (big) window(u, 1.35, 2.3, .86, 'loft')
        else if (h > 4.2 && (i + number) % 5 === 3 && !low) fittings.push(() => netting(f, u, number))
        else window(u, .92, 2.34 + (b.tone % 2) * .1, .94 + (b.tone % 3) * .06, 'sash')
      }
      // Upper floors: warehouses every 2.5 m, houses one storey under the eaves.
      for (let y = big ? 3.55 : 3.42; y + 1 < h - .45; y += big ? 2.5 : 2.6) {
        if (!free(u, y + .6, 1)) continue
        if (big) window(u, y, y + 1.15, .9, 'loft')
        else if ((i + number + Math.round(y)) % 6) window(u, y, Math.min(h - .55, y + 1.3), .92, 'sash')
      }
      // An attic light, only where the top storey's window stops well short of it.
      const under = holes.filter(o => o.u === u).reduce((top, o) => Math.max(top, o.y1), 0)
      if (big && h > 7.6 && h < 8.6 && under < h - 1.3 && free(u, h - .7, .6)) window(u, h - .95, h - .45, .55, 'loft')
    }

    shell(f, span, h, holes, color, skin, size, !!nx)
    for (const draw of fittings) draw()
    if (style === 'limewash') {
      // Rising damp has had the limewash off in a broken band along the foot, clear of what stands there.
      for (let u = -span / 2 + .7; u < span / 2 - .6; u += .85 + wear() * .6) {
        flake(f, u, .72 + wear() * .55, .42 + wear() * .3, .17 + wear() * .2, holes)
      }
    } else if (style === 'cracked') {
      // Low down where the carts throw water, under the gutter, and one great fall of it in between.
      for (let u = -span / 2 + .8; u < span / 2 - .6; u += 1.5 + wear()) flake(f, u, .85 + wear() * .4, .34 + wear() * .3, .25 + wear() * .3, holes)
      flake(f, (wear() - .5) * (span - 2), h - .85 - wear() * .3, .5 + wear() * .3, .26 + wear() * .15, holes)
      flake(f, (wear() < .5 ? -1 : 1) * (span / 2 - .9), h * .5 + wear() * .4, .42, .65, holes)
      for (const o of holes) {
        for (const side of [-1, 1]) if (wear() < .6) crack(f, o.u + side * (o.w / 2 + .1), o.y0 + .05, holes, side * .8)
      }
    } else if (style === 'ashlar') ashlar(f, span, h, holes)
    else if (style === 'sooty') {
      // Black runs from under the gutter.
      for (let u = -span / 2 + .7; u < span / 2 - .5; u += 1.3 + wear()) decal(f, 'streak', u, h - 1.3, .008, .7 + wear() * .5, 2.1, wear() < .5)
    }
    plinth(f, span, doors, big ? .52 : .4)
    moss(f, span, nz, clear)

    // The head of the wall: two courses of corbelled brick, then the cast gutter on its brackets.
    for (const [y, out, tall] of [[h - .3, .045, .085], [h - .2, .09, .085]]) {
      // The courses lap at the corners: a hair lower on the side walls, so they do not fight.
      bar(f, 0, y - (nx ? .004 : 0), out / 2, span + out * 2, tall, out, skin === 'brick' ? shade(color, .86) : stoneMid, skin === 'brick' ? 'brick' : 'stone')
    }
    if (flat(b)) {
      for (let u = -span / 2; u < span / 2 - .05;) {
        const w = Math.min(span / 2 - u, .7 + rnd() * .5)
        bar(f, u + w / 2, h + .2 + (rnd() - .5) * .03, -.06, w - .016, .13, .44, pick([stoneMid, stoneDark]), 'stone')
        u += w
      }
      bar(f, 0, h + .07, -.1, span, .16, .3, color, skin)
    } else {
      bar(f, 0, h - .055, EAVE + .035, span + EAVE * 2 + .12, .085, .1, black)
      for (let u = -span / 2 + .3; u < span / 2; u += .95) bar(f, u, h - .11, EAVE - .02, .035, .07, .18, black)
    }

    const name = names.find(([x, z, ax, az]) => Math.abs(b.x - x) < .5 && Math.abs(b.z - z) < .5 && ax === nx && az === nz)
    if (big && !low) {
      for (let y = 2.85; y < h - .8; y += 2.5) {
        for (let i = 0; i <= count; i += 2) {
          const u = Math.max(-span / 2 + .45, Math.min(span / 2 - .45, i * bay - span / 2))
          if (!clear(f, u, y)) continue
          // Iron crosses on white or dressed stone read as chalk marks, and no iron goes through a
          // painted name. A hidden tie still takes its draw.
          if (style === 'limewash' || style === 'ashlar' || name && Math.abs(y - 5.32) < .6) rnd()
          else plate(f, u, y, (b.tone + Math.round(y)) % 2 === 0)
        }
      }
    }
    if (span >= 3.6 && clear(f, span / 2 - .22, 1.2)) downpipe(f, span / 2 - .22, h)
    if (name && span >= 5) {
      const [l, bottom, r, , , t] = grime[name[4]], tall = name[4] === 'bonded' ? .375 : .3125
      // Painted either side of the hoist bay, never across its doors.
      const hoist = hoistBay < 0 ? null : (hoistBay + .5) * bay - span / 2
      // The right-hand word stops short of the downpipe.
      const sides = hoist === null ? null : [[-span / 2 + .2, hoist - .82], [hoist + .82, span / 2 - .42]]
      const wide = sides ? Math.min(2.7, ...sides.map(([a, z]) => z - a)) : Math.min(5.6, span - 1)
      if (wide > 1.3) (sides || [[-wide / 2, wide / 2]]).forEach(([a, z], i) => {
        const u0 = sides ? l + (r - l) * i / 2 : l, u1 = sides ? l + (r - l) * (i + 1) / 2 : r
        f.face((a + z) / 2, 5.32, .02, wide, Math.min(.66, wide * (sides ? tall : tall / 2)), 0xffffff, 'grime', [u0, bottom, u1, bottom, u1, t, u0, t])
      })
    }
  }

  function shutters(f, o, paint) {
    const y = (o.y0 + o.y1) / 2, h = o.y1 - o.y0 + .06, w = o.w / 2
    for (const s of [-1, 1]) {
      // Folded back on the wall, or one left swinging out on its hinge.
      const swung = rnd() < .18
      const hinge = o.u + s * (o.w / 2 + .03)
      const a = [hinge, .03], b = swung ? [hinge + s * w * .5, .03 + w * .82] : [hinge + s * w, .045]
      const [l, r] = s > 0 ? [a, b] : [b, a]
      const q = (from, to, y0, y1, color, out) => {
        f.quad('timber', color, f.p(from[0], y0, from[1] + out), f.p(to[0], y0, to[1] + out), f.p(to[0], y1, to[1] + out), f.p(from[0], y1, from[1] + out))
      }
      q(l, r, y - h / 2, y + h / 2, paint, 0)
      q(r, l, y - h / 2, y + h / 2, paint, -.001)
      for (const at of [-.36, 0, .36]) q(l, r, y + at * h - .035, y + at * h + .035, black, .006)
      for (const at of [-.36, .36]) bar(f, hinge, y + at * h, .03, .06, .05, .06, black)
    }
  }

  // Drying nets and their cork floats, hung from pegs where a wall has no window.
  function netting(f, u, pattern) {
    const top = 2.55, cord = 0x6d6550
    bar(f, u, top + .03, .07, 1.62, .06, .08, 0x4a3b30, 'timber')
    const drop = x => 1.35 + .45 * Math.abs(Math.sin(x * 2.3 + pattern))
    for (let i = -5; i <= 5; i++) {
      const x = i * .145, sag = drop(x)
      f.face(u + x, top - sag / 2, .085 + .02 * Math.cos(i * 1.7), .011, sag, cord)
    }
    for (let j = 1; j < 9; j++) {
      for (let i = -5; i < 5; i++) {
        const a = i * .145, c = a + .145, y = top - j * .19
        if (top - y > drop(a)) continue
        const sag = .025 * Math.sin((i + j) * 1.3)
        f.quad('flat', cord, f.p(u + a, y - sag, .09), f.p(u + c, y + sag, .09), f.p(u + c, y + sag + .01, .09), f.p(u + a, y - sag + .01, .09))
      }
      if (j % 3 === 0) bar(f, u + ((j * 5) % 11 - 5) * .11, top - j * .17, .12, .09, .12, .09, 0x9a6a42, 'timber')
    }
  }

  // Patched canvas on an iron frame, sagging between the ribs, its scalloped edge frayed.
  function awning(f, u, y, width, color) {
    const n = 8, step = width / n
    const sag = i => .05 * Math.sin(i / n * PI) + (i % 2) * .018
    for (let i = 0; i < n; i++) {
      const l = u - width / 2 + i * step, r = l + step, mid = (l + r) / 2
      const col = i % 2 ? 0xb4a890 : color
      const a = f.p(l, y - sag(i), .92), b = f.p(r, y - sag(i + 1), .92), c = f.p(r, y + .38, .02), d = f.p(l, y + .38, .02)
      f.quad('plaster', col, a, b, c, d)
      f.quad('plaster', col, d, c, b, a)
      const drop = .15 + rnd() * .05
      for (const [p, q] of [[a, b], [b, a]]) {
        f.quad('plaster', col, [p[0], p[1] - drop * .6, p[2]], f.p(mid, y - drop - sag(i), .925), [q[0], q[1] - drop * .6, q[2]], q)
        f.quad('plaster', col, [p[0], p[1] - drop * .6, p[2]], [q[0], q[1] - drop * .6, q[2]], q, p)
      }
    }
    bar(f, u, y - .012, .9, width + .06, .034, .034, black)
    for (const s of [-1, 1]) {
      const x = u + s * (width / 2 - .03)
      f.quad('metal', black, f.p(x - .012, y - .42, .02), f.p(x - .012, y - .03, .9), f.p(x + .012, y, .9), f.p(x + .012, y - .39, .02))
      bar(f, x, y - .012, .46, .028, .028, .9, black)
    }
  }

  return {
    panes, lamps, lantern,
    house(b, clear, sign) {
      for (const [nx, nz] of sides) {
        const span = nx ? b.d : b.w, depth = nx ? b.w : b.d
        const x = b.x + nx * depth / 2, z = b.z + nz * depth / 2
        const f = frame(x, z, nx, nz)
        if (Math.abs(x) < 36.2 && Math.abs(z) < 36.2) facade(b, f, span, nx, nz, clear, sign)
        else shell(f, span, b.h, [], warehouse(b) ? brickTones[b.tone % brickTones.length] : harl[b.tone], warehouse(b) ? 'brick' : 'plaster')
      }
      if (!flat(b)) roof(b)
      else frame(b.x, b.z).top(0, b.h + .02, 0, b.w, b.d, 0x6a6a68, 'stone')
    }
  }
}

/** Walls, low walls and the sea wall: each coping stone laid on its own. */
export function coping(frame, b, rnd) {
  const along = b.w >= b.d, len = along ? b.w : b.d, wide = along ? b.d : b.w
  const f = frame(b.x, b.z, along ? 0 : 1, along ? 1 : 0)
  for (let u = -len / 2; u < len / 2 - .02;) {
    let w = .62 + rnd() * .5
    if (len / 2 - u - w < .35) w = len / 2 - u
    const tone = [stoneMid, stoneDark, stoneMid, 0x9c9280][Math.floor(rnd() * 4)]
    f.solid(u + w / 2, b.h - .045 + (rnd() - .5) * .024, (rnd() - .5) * .016, w - .018, .13 + rnd() * .016, wide + .11, tone, 'stone')
    u += w
  }
}

/** Does anything solid stand right in front of this spot on a wall? */
export function clearance(f, u, height = 1.6, reach = .38) {
  const [x, , z] = f.p(u, height, reach)
  return !boxes.some(b => Math.abs(b.x - x) <= b.w / 2 && Math.abs(b.z - z) <= b.d / 2 && b.y <= height && b.y + b.h > height)
}
