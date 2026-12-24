// Quick match on cape: THE RED EIGHT. A great ship with blood-red sails and a white 8 (eight hours)
// on her main course is getting under way past the town: she slides north abreast of the sea wall
// through the first ninety seconds of a match and lies there.
// Owner: quickmaps. PLACES.md section 8.
// She stands in for cape's berthed barque, which is hidden while this night is on, as are the night
// boat (it lies in front) and the dawn mist. Hull and rigging, canvas, foam, her reflection in the
// water and a clear sky: five draws. All of her is west of the sea wall.
import * as THREE from 'three'
import { MAPS } from '../light-table.js'
import { seaLevel } from '../scenery-coast.js'
import { scanMaps } from '../materials.js'
import { Bag, noise, stream, weatherRow } from './quick-kit.js'
import { KIND, dice, groundSpots, litter, lowSolids } from './quick-street.js'
import { perches } from '../nights.js'
import { dayLife } from './quick-life.js'

export const row = {
  fog: [0xb3c9de, 60, 480], sky: [0x3a68a8, 0xc6d9ea], key: [0xfff0d8, 3.2], rain: 0
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const { sin, cos, PI, max, min, abs } = Math
const tar = 0x1c1a17, iron = 0x26282a, spar = 0xa8834f, black = 0x15171a, white = 0xd8d2c0, teak = 0x7c5c3a, rope = 0x8f7d5c

// Where she lies (centre at the waterline) and her heading from +z: bow to the north, a touch
// west. She starts `run` metres south of it.
export const berth = { x: -55.5, z: -1, heading: Math.PI + .08, run: 28 }
// The builder below draws her in its own metres; she stands this much bigger (masthead near 50 m).
const SCALE = v3(1.5, 1.45, 1.5)
// She rides high, light in the water: the whole of her stands this far (in the world) above where
// her drawing has its waterline, and the drawing runs on down below it.
const LIFT = 3.4
const WATERLINE = -LIFT / 1.45
function v3(x, y, z) { return new THREE.Vector3(x, y, z) }
// The yards are braced to a wind over the starboard quarter. This is the way the canvas bellies,
// in the ship's own frame (x athwartships, +z forward): the town sees her starboard side.
const lee = v(-.79, 0, .61).normalize()
const yardAxis = v(lee.z, 0, -lee.x)
const downwind = v(-.73, 0, .68).normalize()

// Half breadth and deck height along her length; forecastle and poop are raised.
const sections = [
  [-20, 2.3, 5.9], [-18.5, 3.3, 5.8], [-15, 4.0, 5.7], [-12.05, 4.25, 5.6], [-12, 4.25, 4.4],
  [-6, 4.4, 4.2], [2, 4.4, 4.15], [9, 4.05, 4.3], [11, 3.6, 4.4], [11.05, 3.6, 5.45],
  [14, 2.6, 5.65], [16.5, 1.45, 5.9], [18.6, .12, 6.2]
]
export function beamAt(z) {
  for (let i = 1; i < sections.length; i++) {
    const [z1, b1, d1] = sections[i]
    if (z > z1) continue
    const [z0, b0, d0] = sections[i - 1], t = max(0, min(1, (z - z0) / (z1 - z0)))
    return { half: b0 + (b1 - b0) * t, deck: d0 + (d1 - d0) * t }
  }
  return { half: .1, deck: 5 }
}

// Cross-section from under the water to the rail: [share of half breadth, height, or height
// measured down from the deck when negative]. Black topsides, the bulwark a white band 1.1 m deep.
const strakes = [[.45, -4.8], [.85, -3.8], [.94, -2.7], [.955, -2.2], [.96, -1.9], [.99, 1.5], [1.02, -2.2], [1.02, -1.1], [1.0, -.08], [1.015, -.02], [1.0, .05], [.985, .8], [.99, .86], [1.01, 1.12]]
const ABSOLUTE = 6
const paint = [0x2a1a14, 0x3d1c15, 0x6a2c22, 0x6a2c22, black, black, black, black, black, black, white, white, black, teak]

function hull(bag, random) {
  const zs = []
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1][0], b = sections[i][0], steps = max(1, Math.ceil((b - a) / 1.1))
    for (let k = 0; k < steps; k++) zs.push(a + (b - a) * k / steps)
  }
  zs.push(sections.at(-1)[0])
  for (const side of [-1, 1]) {
    const rings = zs.map(z => {
      const { half, deck } = beamAt(z)
      return strakes.map(([share, at], j) => {
        const y = j < ABSOLUTE ? at : deck + at
        // Raked stem and overhanging counter.
        const fore = max(0, z - 9) / 9.6, aft = max(0, -15 - z) / 5
        const dz = fore * fore * (y - 3) * .72 + aft * aft * max(0, 3.4 - y) * .95
        return v(side * half * share, y, z + dz)
      })
    })
    bag.as(1, () => bag.loft(rings, (i, j) => paint[j], { flip: side > 0 }))
    // Scuppers under the band and the rust that weeps from them, anchor chain streaks.
    for (let z = -17; z < 14.6; z += 1.75) {
      const { half, deck } = beamAt(z)
      if (abs(z + 12) < .8 || abs(z - 11) < .8) continue
      bag.box(side * half * 1.012, deck - .03, z, .05, .09, .34, 0x0c0d0e)
      if (random() < .7) {
        const long = .7 + random() * 2.2
        bag.box(side * beamAt(z + .4).half * 1.022, deck - .1 - long / 2, z + (random() - .5) * .3, .012, long, .04 + random() * .08, random() < .5 ? 0x4a2a18 : 0x35261c)
      }
    }
    for (let i = 1; i < zs.length; i++) {
      const a = beamAt(zs[i - 1]), b = beamAt(zs[i])
      if (abs(a.deck - b.deck) > .6) continue
      for (const y of [1.5, a.deck - 1.15]) bag.span(v(side * a.half * 1.015, y, zs[i - 1]), v(side * b.half * 1.015, y, zs[i]), .085, iron, 5)
      bag.span(v(side * a.half * 1.02, a.deck + 1.13, zs[i - 1]), v(side * b.half * 1.02, b.deck + 1.13, zs[i]), .07, teak, 5)
    }
    // Portholes in the poop and forecastle.
    for (let z = -17.5; z < 15; z += 2.15) {
      const { half, deck } = beamAt(z)
      bag.box(side * half * 1.02, deck - 1.75, z, .07, .34, .34, 0xa98a4c)
      bag.box(side * (half * 1.02 + .045), deck - 1.75, z, .01, .22, .22, 0x0b1014)
    }
  }
  // Decks, the bulkheads at the breaks, and the transom.
  for (let i = 1; i < zs.length; i++) {
    const a = beamAt(zs[i - 1]), b = beamAt(zs[i])
    const p = v(-a.half, a.deck, zs[i - 1]), q = v(a.half, a.deck, zs[i - 1])
    const r = v(b.half, b.deck, zs[i]), s = v(-b.half, b.deck, zs[i])
    bag.triangle(p, r, q, 0x8d7350); bag.triangle(p, s, r, 0x8d7350)
  }
  const stern = beamAt(-20)
  for (const [y0, y1, hue] of [[-2.7, stern.deck, black], [stern.deck, stern.deck + .8, white], [stern.deck + .8, stern.deck + 1.12, black]]) {
    const z = y => -20 + max(0, 3.4 - y) * .95
    const p = v(-stern.half * 1.01, y0, z(y0)), q = v(stern.half * 1.01, y0, z(y0))
    const r = v(stern.half * 1.0, y1, z(y1)), s = v(-stern.half, y1, z(y1))
    bag.triangle(p, q, r, hue); bag.triangle(p, r, s, hue)
  }
  for (let x = -1.5; x <= 1.5; x += .75) bag.box(x, 4.5, -20.03, .42, .5, .04, 0x10161c)
  bag.box(0, 0, -20.9, .18, 5.4, .9, black)   // rudder

  // Deckhouses, boats on their skids, hatches, the wheel, anchor at the cathead.
  for (const [z, long, wide] of [[3.6, 4.4, 4], [-7, 3.4, 3.6]]) {
    const deck = beamAt(z).deck
    bag.box(0, deck + 1.05, z, wide, 2.1, long, 0x3c2c22)
    bag.box(0, deck + 2.16, z, wide + .3, .12, long + .3, 0x241d18)
    for (let k = -long / 2 + .7; k < long / 2 - .4; k += 1.1) for (const s of [-1, 1]) bag.box(s * wide / 2, deck + 1.3, z + k, .04, .48, .5, 0x1a2228)
    boat(bag, 0, deck + 2.75, z, 4.6)
  }
  for (const side of [-1, 1]) {
    boat(bag, side * 3.3, 6.65, -14.5, 5)
    for (const dz of [-1.6, 1.6]) {
      bag.span(v(side * 4.1, 5.8, -14.5 + dz), v(side * 4.25, 7.6, -14.5 + dz), .08, white, 6)
      bag.span(v(side * 4.25, 7.6, -14.5 + dz), v(side * 3.4, 7.75, -14.5 + dz), .08, white, 6)
    }
    // Anchor hove up to the cathead.
    bag.span(v(side * 1.9, 6.4, 14.8), v(side * 3.6, 6.7, 15.8), .16, teak, 6)
    bag.span(v(side * 3.45, 6.4, 15.7), v(side * 2.75, 3.4, 15.4), .1, iron, 6)
    bag.span(v(side * 2.3, 3.8, 15.3), v(side * 3.1, 3.2, 15.45), .12, iron, 6)
    bag.span(v(side * 3.1, 3.2, 15.45), v(side * 3.45, 4.0, 15.6), .08, iron, 5)
  }
  bag.box(0, 6.55, -17, .12, .9, .12, teak)
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4
    bag.span(v(0, 7.05, -17), v(cos(a) * .7, 7.05 + sin(a) * .7, -17), .035, teak, 4)
  }
  // Rails on the raised ends, pin rails with belayed coils, casks lashed in the waist.
  for (const [z0, z1] of [[-19.6, -12.2], [11.2, 16.4]]) {
    for (let z = z0; z <= z1; z += .9) for (const side of [-1, 1]) {
      const { half, deck } = beamAt(z)
      bag.span(v(side * half * .97, deck + 1.1, z), v(side * half * .97, deck + 1.55, z), .03, white, 4)
    }
  }
  for (let i = 0; i < 46; i++) {
    const z = -11 + random() * 20, side = random() < .5 ? -1 : 1
    const { half, deck } = beamAt(z)
    const x = side * (half - .35 - random() * .9)
    if (random() < .45) bag.post(x, deck, z, .34, .85, 0x6a4a2c, .3, 10)
    else bag.box(x, deck + .3, z, .5 + random() * .8, .55 + random() * .4, .5 + random() * .7, [0x6b5638, 0x55452f, 0x8b8066][i % 3], random())
    if (i % 3 === 0) bag.stone(side * (half - .12), deck + .85, z + .5, .12, .24, .2, rope)
  }
}

function boat(bag, x, y, z, long) {
  const rings = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, w = .78 * sin(t * PI) ** .65 + .02, lift = .2 * (2 * t - 1) ** 2
    const zz = z + (t - .5) * long
    rings.push([v(x, y - .42 + lift, zz), v(x + w * .8, y - .25 + lift, zz), v(x + w, y + .18 + lift, zz), v(x + w * .55, y + .34 + lift, zz),
      v(x, y + .46 + lift, zz), v(x - w * .55, y + .34 + lift, zz), v(x - w, y + .18 + lift, zz), v(x - w * .8, y - .25 + lift, zz)])
  }
  bag.loft(rings, (i, j) => j > 2 && j < 6 ? 0x9a9078 : j === 2 || j === 6 ? teak : white, { closed: true, flip: true })
}

// Three masts, ship rigged. Heights above the water, in builder's metres (x1.45 in the world).
const masts = [{ z: 9, lower: 20, topmast: 29, truck: 36, spread: 1 }, { z: -2.2, lower: 20.5, topmast: 30, truck: 37.5, spread: 1 }, { z: -13.5, lower: 18.5, topmast: 26.5, truck: 34, spread: .72 }]
// Yard height, head width, foot width, drop: in the world 18, 15.5, 12.5 and 8.5 m wide, the
// course's foot nine metres up.
const courses = [
  { y: 19.2, head: 11.9, foot: 12.1, drop: 8.6, reefs: 1 }, { y: 25.9, head: 9.4, foot: 11.5, drop: 6.3, reefs: 1 },
  { y: 31, head: 7.4, foot: 9.1, drop: 4.8, reefs: 0 }, { y: 35, head: 5, foot: 6.6, drop: 3.7, reefs: 0 }
]
// The mizzen's lighter yards sit a little lower.
const yardsOf = m => courses.map(c => ({ ...c, y: c.y * (m.spread < 1 ? .94 : 1), head: c.head * m.spread, foot: c.foot * m.spread, drop: c.drop * (m.spread < 1 ? .9 : 1) }))
// Each yard is trimmed a little differently: no crew braces four yards to one line.
const trim = [0, .05, .1, .16]
const axisAt = turn => yardAxis.clone().applyAxisAngle(v(0, 1, 0), turn)

function mast(bag, spec, index) {
  const { z, lower, topmast, truck } = spec, courses = yardsOf(spec)
  const deck = beamAt(z).deck, rake = y => v(0, y, z - (y - 3) * .025)
  bag.span(rake(deck), rake(lower + 1.2), .42, spar, 12)
  bag.span(rake(lower - 1), rake(topmast + .8), .27, spar, 10)
  bag.span(rake(topmast - .7), rake(truck - 1), .16, spar, 8)
  bag.span(rake(truck - 1.2), rake(truck + .4), .09, spar, 6)
  // Iron bands, white doublings, the tops.
  for (let y = deck + 2; y < lower - 1; y += 1.9) bag.post(0, y, rake(y).z, .45, .12, iron, .45, 12)
  for (const [y, wide] of [[lower, 2.6], [topmast, 1.5]]) {
    bag.span(rake(y - 1), rake(y + 1.2), y === lower ? .45 : .29, white, 10)
    for (const dz of [-.55, .55]) bag.box(0, y, rake(y).z + dz, wide, .12, .16, black)
    for (const x of [-wide / 2, 0, wide / 2]) bag.box(x, y - .02, rake(y).z, .14, .1, 1.3, black)
  }
  const foot = deck + .25
  for (const side of [-1, 1]) {
    // Lower shrouds from the channels, ratlines across them, deadeyes; topmast and topgallant rigging above.
    const chain = k => v(side * (beamAt(z - .55 * k).half * 1.06), foot + .5, z - .62 * k - .1)
    const cap = k => v(side * .28, lower - .1, rake(lower).z - k * .09)
    const n = index === 2 ? 4 : 6
    for (let k = 0; k < n; k++) {
      bag.span(chain(k), cap(k), .037, tar, 3)
      bag.span(chain(k).add(v(0, -.7, 0)), chain(k), .02, iron, 3)
      for (const h of [0, .55]) bag.box(chain(k).x, chain(k).y + h, chain(k).z, .14, .2, .14, tar)
    }
    for (let t = .06; t < .96; t += .3 / (lower - foot)) bag.span(chain(0).lerp(cap(0), t), chain(n - 1).lerp(cap(n - 1), t), .014, tar, 3)
    bag.box(side * beamAt(z - 1.4).half * 1.05, foot + .42, z - 1.4, .5, .1, 3.2, teak)
    const edge = k => v(side * 1.28, lower, rake(lower).z - .15 - k * .42)
    for (let k = 0; k < 3; k++) bag.span(edge(k), v(side * .18, topmast - .1, rake(topmast).z - k * .08), .026, tar, 3)
    for (let t = .07; t < .94; t += .32 / (topmast - lower)) {
      bag.span(edge(0).lerp(v(side * .18, topmast - .1, rake(topmast).z), t), edge(2).lerp(v(side * .18, topmast - .1, rake(topmast).z - .16), t), .011, tar, 3)
    }
    for (let k = 0; k < 2; k++) bag.span(v(side * .72, topmast, rake(topmast).z - k * .5), rake(truck - 1.2), .02, tar, 3)
    // Backstays to the rail.
    bag.span(rake(topmast), v(side * beamAt(z - 3.6).half * 1.03, foot + .9, z - 3.6), .03, tar, 3)
    bag.span(rake(truck - 1.2), v(side * beamAt(z - 4.4).half * 1.03, foot + .9, z - 4.4), .024, tar, 3)
  }
  for (const [i, c] of courses.entries()) {
    const axis = axisAt(trim[i]), mid = rake(c.y).addScaledVector(lee, .55)
    const half = c.head / 2 + .45
    const end = side => mid.clone().addScaledVector(axis, side * half)
    bag.span(end(-1), mid, .1, spar, 8)
    bag.span(mid, end(1), .1, spar, 8)
    bag.span(mid.clone().addScaledVector(axis, -.7), mid.clone().addScaledVector(axis, .7), .24 - i * .03, black, 8)
    bag.span(rake(c.y), mid, .11, iron, 6)
    for (const side of [-1, 1]) {
      const tip = end(side)
      bag.box(tip.x, tip.y, tip.z, .16, .16, .16, black)
      // Lift to the mast above, brace down and aft, footrope slung below the yard.
      bag.span(tip, rake(min(truck, c.y + c.drop * .62)), .018, tar, 3)
      bag.span(tip, v(side * beamAt(z - 8).half * .9, beamAt(z - 8).deck + 1.2, z - 8 - i), .014, rope, 3)
      const sag = t => mid.clone().lerp(tip, t).add(v(0, -.75 - .25 * sin(t * 3 * PI) ** 2, 0)).addScaledVector(lee, -.12)
      for (let k = 0; k < 6; k++) bag.span(sag(k / 6), sag((k + 1) / 6), .016, rope, 3)
    }
    // Sheets from the clews of the sail above to this yard's arms.
    if (i < 3) {
      const above = courses[i + 1]
      for (const side of [-1, 1]) {
        const clew = rake(above.y - above.drop).addScaledVector(axisAt(trim[i + 1]), side * above.foot / 2).addScaledVector(lee, .8)
        bag.span(clew, end(side), .024, iron, 3)
      }
    }
  }
}

// A man laid out on a yard, or standing: dark against the canvas.
function sailor(bag, p, turn, random) {
  const shirt = [0x2a333e, 0x6b6456, 0x3c2a22, 0x55606a][Math.floor(random() * 4)]
  // A man of 1.75 m in a ship that is drawn and then scaled up.
  const at = (x, y, z) => v(p.x + x / SCALE.x, p.y + y / SCALE.y, p.z + z / SCALE.z)
  for (const s of [-.13, .13]) bag.span(at(s, -.78, 0), at(s * .7, -.05, 0), .065, 0x1d1c1e, 6)
  bag.span(at(0, -.08, 0), at(sin(turn) * .28, .55, cos(turn) * .28), .14, shirt, 8)
  const head = at(sin(turn) * .34, .78, cos(turn) * .34)
  bag.stone(head.x, head.y, head.z, .09, .1, .09, 0x8a6650, 0, 1)
  bag.stone(head.x, head.y + .07, head.z, .11, .05, .11, 0x23262a, 0, 1)
}

// ---- canvas ----
// One vertex list for every sail and flag. billow is where the wind pushes a vertex from where it
// would hang slack; the shader breathes it and runs ripples through the loose edges.
function canvas() {
  const position = [], billow = [], cloth = [], edge = [], size = [], sort = [], index = []
  /** corners: head a, head b, foot b, foot a. push: belly vector at its deepest. */
  function patch([a, b, c, d], push, { kind = 0, cols = 20, rows = 16, roach = 0, profile = null, reefs = 0, eight = false } = {}) {
    const base = position.length / 3
    const width = max(a.distanceTo(b), d.distanceTo(c)), drop = (a.distanceTo(d) + b.distanceTo(c)) / 2
    const head = new THREE.Vector3(), foot = new THREE.Vector3(), p = new THREE.Vector3()
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        head.lerpVectors(a, b, u)
        foot.lerpVectors(d, c, u)
        p.lerpVectors(head, foot, t)
        // The foot is cut with an arch, and the leeches curve in between their ends.
        p.y += roach * sin(u * PI) * t * t * t
        const depth = profile ? profile(u, t) : max(0, sin(u * PI)) ** .62 * sin(PI * (.06 + .76 * t)) ** .8 * min(1, t * 7)
        position.push(p.x, p.y, p.z)
        billow.push(push.x * depth, push.y * depth, push.z * depth)
        const across = head.distanceTo(a) * (1 - t) + foot.distanceTo(d) * t
        const wide = a.distanceTo(b) * (1 - t) + d.distanceTo(c) * t
        cloth.push((across - wide / 2) * SCALE.z, t * drop * SCALE.y)
        edge.push(u, t)
        size.push(wide * SCALE.z, drop * SCALE.y)
        sort.push(kind + (reefs ? .25 : 0) + (eight ? .5 : 0))
        if (i < cols && j < rows) {
          const q = base + j * (cols + 1) + i
          index.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2)
        }
      }
    }
    return width
  }
  function geometry() {
    const geometry = new THREE.BufferGeometry()
    const set = (name, data, n) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, n))
    set('position', position, 3)
    set('billow', billow, 3)
    set('cloth', cloth, 2)
    set('uv', cloth.map(x => x / .54), 2)
    set('edge', edge, 2)
    set('size', size, 2)
    set('sort', sort, 1)
    geometry.setIndex(index)
    // Normals of the sail as it stands full, which is how it is seen.
    const full = position.map((x, i) => x + billow[i])
    const shaped = new THREE.BufferGeometry()
    shaped.setAttribute('position', new THREE.Float32BufferAttribute(full, 3))
    shaped.setIndex(index)
    shaped.computeVertexNormals()
    geometry.setAttribute('normal', shaped.getAttribute('normal'))
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius += 2
    return geometry
  }
  return { patch, geometry }
}

function setSails(sails, bag, random) {
  for (const [index, m] of masts.entries()) {
    const rake = y => v(0, y, m.z - (y - 3) * .025)
    for (const [i, c] of yardsOf(m).entries()) {
      const axis = axisAt(trim[i]), top = rake(c.y - .14).addScaledVector(lee, .66)
      // The clews are hauled to the yard below, a little forward of the head.
      const low = rake(c.y - c.drop).addScaledVector(lee, i ? .9 : .7)
      const at = (p, w, s) => p.clone().addScaledVector(axisAt(i ? trim[i - 1] : .04).lerp(axis, p === top ? 1 : 0).normalize(), s * w / 2)
      sails.patch([at(top, c.head, -1), at(top, c.head, 1), at(low, c.foot, 1), at(low, c.foot, -1)],
        lee.clone().multiplyScalar(c.head * (.19 - i * .006) + index * .05).add(v(0, .35, 0)),
        { roach: c.drop * .1, reefs: c.reefs, eight: index === 1 && i === 0 })
      if (!i) for (const side of [-1, 1]) {
        // Tack and sheet of the course, led to the rail.
        const clew = at(low, c.foot, side)
        bag.span(clew, v(side * beamAt(m.z - 5).half, beamAt(m.z - 5).deck + 1.1, m.z - 5), .026, rope, 3)
        bag.span(clew, v(side * beamAt(m.z + 4).half * .95, beamAt(m.z + 4).deck + 1.1, m.z + 4), .02, rope, 3)
      }
    }
  }
  // Fore-and-aft canvas is sheeted to leeward (-x). Three corners, the head doubled.
  const triangle = (head, tack, clew, depth, kind = 1) => {
    const out = v(-1, 0, .12).normalize().multiplyScalar(depth)
    sails.patch([head, head.clone().add(v(0, -.02, 0)), clew, tack], out,
      { kind, cols: 14, rows: 16, profile: (u, t) => sin(u * PI) ** .8 * sin(PI * min(.98, t * .92)) ** .7 })
    bag.span(tack, head.clone().add(head.clone().sub(tack).multiplyScalar(.05)), .03, tar, 3)
    bag.span(clew, v(-2.6, max(clew.y - 2.6, beamAt(clew.z - 3).deck + .6), clew.z - 3), .018, rope, 3)
  }
  // Staysails forward, on their stays to bowsprit and jib boom.
  triangle(v(0, 19.6, 9.2), v(0, 6.6, 18.6), v(-2.3, 7.6, 11.8), 1.0)
  triangle(v(0, 26, 9), v(0, 7.6, 22.2), v(-2.7, 8.8, 13.2), 1.2)
  triangle(v(0, 30.4, 8.9), v(0, 8.7, 25.8), v(-2.8, 10.6, 16.4), 1.3)
  triangle(v(0, 34.5, 8.7), v(0, 9.7, 29.2), v(-2.5, 14, 20.4), 1.1)
  // The spanker on boom and gaff.
  const tackAt = v(0, 7.6, -13.9), throat = v(0, 17.6, -14), peak = v(-2.6, 22.6, -21.6), clew = v(-3.2, 8.3, -23.2)
  sails.patch([throat, peak, clew, tackAt], v(-1.5, 0, .1), { kind: 1, cols: 16, rows: 16, profile: (u, t) => sin(u * PI * .92) ** .8 * sin(PI * (.12 + .76 * t)) })
  bag.span(throat, peak.clone().add(peak.clone().sub(throat).multiplyScalar(.06)), .15, spar, 8)
  bag.span(tackAt.clone().add(v(0, -.15, 0)), clew.clone().add(clew.clone().sub(tackAt).multiplyScalar(.05)), .17, spar, 8)
  bag.span(peak, v(0, 30, -14.4), .022, tar, 3)
  // Pennants at the trucks, and a plain red flag at the gaff.
  const flag = (hoist, long, wide, kind) => {
    const fly = hoist.clone().addScaledVector(downwind, long).add(v(0, -long * .12, 0))
    const fine = kind === 2 ? .12 : 1
    sails.patch([hoist, fly.clone(), fly.clone().add(v(0, -wide * fine, 0)), hoist.clone().add(v(0, -wide, 0))], v(0, 0, 0),
      { kind: 2, cols: 16, rows: 2 })
  }
  for (const m of masts) flag(v(0, m.truck + .4, m.z - (m.truck - 3) * .025), 4.2, .36, 2)
  flag(peak.clone().add(v(0, -.1, 0)), 2.6, 1.6, 3)
  // Hands aloft on the upper topsail yards, and on deck.
  // Which mast, which yard, and how far out along it each man stands.
  const aloft = [{ n: 0, i: 2, offsets: [-2.4, -.9, 1.7] }, { n: 1, i: 2, offsets: [-1.6, 2.6] }, { n: 1, i: 3, offsets: [1.2] }, { n: 2, i: 1, offsets: [-1.8, 1.4] }]
  for (const { n, i, offsets } of aloft) {
    const c = yardsOf(masts[n])[i], z = masts[n].z
    for (const o of offsets) {
      const p = v(0, c.y - .05, z - (c.y - 3) * .025).addScaledVector(lee, -.1).addScaledVector(axisAt(trim[i]), o)
      sailor(bag, p, Math.atan2(lee.x, lee.z), random)
    }
  }
  for (const [x, z] of [[2.6, 6], [3, -10], [-.4, -16.2], [1.8, -15], [2.2, 13.4], [1, 15], [3.4, -1], [-2, 0]]) {
    sailor(bag, v(x, beamAt(z).deck + .54, z), random() * 6, random)
  }
}

function sailMaterial(uniforms) {
  const scan = scanMaps('hessian_230')
  const material = new THREE.MeshStandardMaterial({
    name: 'Quick / canvas', color: 0x7a2616, roughness: .95, side: THREE.DoubleSide,
    normalMap: scan.normalMap, normalScale: new THREE.Vector2(.35, .35)
  })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 billow;
        attribute vec2 cloth, edge, size;
        attribute float sort;
        uniform float qTime;
        varying vec2 qCloth, qEdge, qSize;
        varying float qSort, qWave;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        qCloth = cloth; qEdge = edge; qSize = size; qSort = sort;
        float gust = .55 * sin(qTime * .83 + position.y * .09) + .45 * sin(qTime * 2.1 + position.z * .2);
        transformed += billow * (1. + .17 * gust);
        if (sort > 1.5) {
          // A flag: the wave runs out from the hoist and grows.
          float w = sin(edge.x * 9. - qTime * 9.5 + position.y);
          qWave = cos(edge.x * 9. - qTime * 9.5 + position.y) * edge.x;
          transformed += vec3(.68, .1, .73) * w * edge.x * .42 + vec3(0., sin(edge.x * 5. - qTime * 6.) * edge.x * .3, 0.);
        } else {
          // Loose leeches and foot tremble, most as the wind slackens.
          float loose = max(pow(abs(edge.x * 2. - 1.), 6.), pow(edge.y, 8.)) * sin(edge.x * 3.14159 + .25) * min(1., edge.y * 4.);
          float phase = cloth.x * 2.6 + cloth.y * 1.7 - qTime * 8.5;
          qWave = cos(phase) * loose * (1. - .5 * gust);
          transformed += objectNormal * sin(phase) * loose * .11 * (1.2 - gust);
        }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 qSun;
        varying vec2 qCloth, qEdge, qSize;
        varying float qSort, qWave;
        float qThick;
        ${noise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float kind = floor(qSort + .01), flags = floor(fract(qSort + .01) * 4.);
          float reefs = mod(flags, 2.), eight = step(1.5, flags);
          vec2 m = qCloth;
          qThick = 1.;
          if (kind > 1.5) {
            diffuseColor.rgb = vec3(.42, .02, .012) * (.8 + .35 * qNoise(m * 2.));
          } else {
            float w = qSize.x, h = qSize.y;
            // Cloths of 24 inch canvas sewn side by side, each off its own bolt.
            float bolt = floor(m.x / .61);
            diffuseColor.rgb *= (.93 + .12 * qHash(vec2(bolt, floor(h * 7.)))) * (.9 + .2 * qHash(vec2(floor(bolt / 3.), floor(w * 5.))));
            float seam = qLine(abs(fract(m.x / .61 + .5) - .5) * .61, .022);
            qThick += seam * .5;
            diffuseColor.rgb *= 1. - .42 * seam;
            // Reef bands with their points hanging, on courses and topsails.
            if (reefs > .5) for (int k = 0; k < 2; k++) {
              float at = h * (.17 + .15 * float(k));
              float band = qLine(abs(m.y - at), .1);
              qThick += band * .7;
              diffuseColor.rgb *= 1. - .16 * band;
              float cell = floor(m.x / .42), px = (fract(m.x / .42) - .5) * .42 + .05 * sin(cell * 7.) * clamp(m.y - at, 0., .6);
              float point = qLine(abs(px), .017) * step(at - .03, m.y) * step(m.y, at + .34 + .22 * qHash(vec2(cell, float(k))));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .09, .06), point * .8);
            }
            // Patches where she has blown out before.
            vec2 cell = floor(vec2(m.x / 2.3, m.y / 1.7) + 7.), inside = fract(vec2(m.x / 2.3, m.y / 1.7) + 7.);
            float pick = qHash(cell + floor(w));
            float patch_ = step(.84, pick) * step(.18, inside.x) * step(inside.x, .42 + .4 * qHash(cell + 3.)) * step(.2, inside.y) * step(inside.y, .75);
            diffuseColor.rgb *= mix(1., pick > .92 ? 1.14 : .8, patch_);
            qThick += patch_ * .6;
            // Weather: grey blotches, rust bled from hanks, salt-darkened foot, streaks run down.
            float blot = qFbm(m * .55 + floor(w) * 3.);
            diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .66, .56), smoothstep(.52, .86, blot));
            float run = smoothstep(.62, .9, qFbm(vec2(m.x * 3.4, m.y * .22 + w)));
            diffuseColor.rgb *= mix(vec3(1.), vec3(.72, .66, .55), run * .7);
            float foot = smoothstep(.62, 1., qEdge.y);
            diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .46, .42), foot * (.55 + .4 * qFbm(vec2(m.x * 2.4, m.y * .6))));
            // Old tanned cloth: the red fades toward brown where the sun has had it.
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.82, .9, .86) + vec3(.03, .02, .0), smoothstep(.4, .8, qFbm(m * .35 + 4.)) * .6);
            // Salt in streaks and tide-marks.
            float tide = smoothstep(.66, .9, qFbm(vec2(m.x * .8, m.y * 1.6))) * smoothstep(.2, .7, qEdge.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.58, .5, .42), tide * .45);
            // Hard creases fanning from the clews and from the lacing at the head.
            float creases = 0.;
            for (int s = 0; s < 2; s++) {
              vec2 r = vec2(m.x - (float(s) - .5) * w, h - m.y);
              float d = length(r);
              creases += sin(atan(r.y, abs(r.x) + .01) * 24. + qNoise(r) * 2.) * exp(-d * .55);
            }
            creases += sin(m.x * 10.5 + qNoise(m * 2.) * 3.) * exp(-m.y * 2.6) * .7;
            diffuseColor.rgb *= 1. + .1 * creases + .07 * qWave;
            // The 8 for eight hours, cream paint seven metres tall, brushed on by the strikers.
            if (eight > .5) {
              vec2 q = m - vec2(0., h * .5);
              q += (vec2(qNoise(m * 1.3), qNoise(m * 1.3 + 9.)) - .5) * .22;
              float upper = abs(length((q - vec2(0., -1.62)) / vec2(1.38, 1.52)) - 1.) * 1.42;
              float lower = abs(length((q - vec2(0., 1.55)) / vec2(1.72, 1.78)) - 1.) * 1.74;
              float dd = min(upper, lower);
              float ink = qLine(dd, .6 + .1 * qNoise(q * 3.));
              // Bristle streaks run along the stroke; the brush ran dry at the ends of the turns.
              float bristle = qFbm(vec2(dd * 26., atan(q.y, q.x) * 2.5));
              float thin = smoothstep(.4, .8, bristle) * .55 + smoothstep(.62, .9, qFbm(vec2(q.x * 6., q.y * .8))) * .35;
              // Cracked where the sail was folded: across at each fold, down each seam.
              float fold = qLine(abs(fract(m.y / 2.3 + .5) - .5) * 2.3, .05 + .04 * qNoise(m * 4.));
              float split = max(fold, qLine(abs(fract(m.x / .61 + .5) - .5) * .61, .018)) * smoothstep(.3, .6, qFbm(m * 5.));
              ink *= 1. - split * .9;
              vec3 cream = vec3(.8, .73, .57) * (1. - .2 * seam - .18 * smoothstep(.5, .85, qFbm(m * .9)));
              diffuseColor.rgb = mix(diffuseColor.rgb, cream, ink * (.96 - .45 * thin));
              qThick += ink * .9;
            }
            // Tabling and the tarred bolt rope round the edge.
            float rim = min(min(qEdge.x, 1. - qEdge.x) * w, min(qEdge.y, 1. - qEdge.y) * h);
            float tabling = 1. - smoothstep(.2, .24, rim);
            qThick += tabling * .6;
            diffuseColor.rgb *= 1. - .1 * tabling;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .14, .08), qLine(rim, .05));
            // Full in the middle and drawn hard at the leeches, so each sail reads as a belly.
            float belly = sin(qEdge.x * 3.14159) * sin(clamp(qEdge.y * .82 + .1, 0., 1.) * 3.14159);
            diffuseColor.rgb *= mix(.62, 1.16, pow(belly, .7));
            // The sun is behind her: mast and shrouds stand as soft shadows in her square canvas.
            if (kind < .5) {
              float behind = 1. - smoothstep(.3, .55, abs(m.x - .5 + m.y * .06));
              float shroud = 1. - smoothstep(.05, .16, abs(abs(m.x) - 1.1 - (h - m.y) * .3));
              diffuseColor.rgb *= 1. - .5 * behind - .24 * shroud * step(.3, qEdge.y);
            }
            // Under the yard it is in shade.
            diffuseColor.rgb *= mix(.55, 1., smoothstep(0., 1.8, m.y));
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // The sun comes through canvas: the side away from it glows, less where cloth is doubled.
          vec3 toSun = normalize((viewMatrix * vec4(qSun, 0.)).xyz);
          float through = max(0., -dot(normal, toSun));
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .86, .6) * through * .5 / (qThick * qThick);
          totalEmissiveRadiance += vec3(.012, .0016, .0006) / qThick;
        }`)
  }
  material.customProgramCacheKey = () => 'quick-canvas'
  return material
}

function timberMaterial() {
  const material = new THREE.MeshStandardMaterial({ name: 'Quick / ship', vertexColors: true, roughness: .66, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float qKind;\nvarying vec3 qAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nqKind = kind; qAt = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float qKind;\nvarying vec3 qAt;\nfloat qWet;\n${noise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wear = qFbm(vec2(qAt.z + qAt.x * .7, qAt.y * 2.3) * .9);
        diffuseColor.rgb *= .78 + .44 * wear;
        float qSalt = 0.;
        qWet = 0.;
        if (qKind > .5) {
          // Planking 25 cm wide with butts, caulked seams, salt bloom above the water, weed at it.
          float wy = qAt.y - (${WATERLINE.toFixed(3)});
          float strake = floor(qAt.y / .25);
          float seam = qLine(abs(fract(qAt.y / .25 + .5) - .5) * .25, .009);
          float butt = qLine(abs(fract(qAt.z / 4.6 + qHash(vec2(strake, 3.))) - .5) * 4.6, .01);
          diffuseColor.rgb *= (1. - .5 * max(seam, butt)) * (.86 + .28 * qHash(vec2(strake, floor(qAt.z / 4.6))));
          qSalt = smoothstep(1.7, .2, wy) * smoothstep(.35, .75, qFbm(vec2(qAt.z * 1.3, qAt.y * 3.)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .31, .28), qSalt * .5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .028, .014), smoothstep(.38, .05, wy + .2 * qNoise(qAt.zx * 2.)));
          // Wet to a man's height above the sea: dark, glossy, tide-marked.
          qWet = smoothstep(1.3, .1, wy + .4 * qFbm(vec2(qAt.z * 2., qAt.y * 5.)));
          diffuseColor.rgb *= 1. - .45 * qWet;
          float weep = smoothstep(.62, .9, qFbm(vec2(qAt.z * 4.5, qAt.y * .5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.11, .045, .018), weep * .45);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // Wet and weathered paint never shines evenly.
        roughnessFactor = clamp(mix(.3, .8, wear) + qSalt * .3 - qWet * .22, .12, .9);`)
  }
  material.customProgramCacheKey = () => 'quick-ship'
  return material
}

// ---- the water round her and the sky over her ----
function softMap(size, fn) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    data.set([255, 255, 255, Math.round(255 * max(0, min(1, fn((x + .5) / size, (y + .5) / size))))], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Broken white along both sides, the bow wave, and the wake she has begun to leave.
function foam(random) {
  const grain = Array.from({ length: 33 * 33 }, random)
  const value = (x, y) => {
    const i = Math.floor(x) % 32, j = Math.floor(y) % 32, fx = x % 1, fy = y % 1
    const at = (a, b) => grain[b * 33 + a]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  const map = softMap(256, (u, t) => {
    const lace = value(u * 32, t * 14) * .6 + value(u * 90 % 32, t * 40 % 32) * .4
    const fade = sin(min(1, t * 1.6 + .12) * PI) ** .7 * (1 - t * .55)
    return (lace - .52 + .3 * (1 - t)) * 3.2 * fade
  })
  const position = [], uv = [], index = []
  const strip = points => {
    let along = 0
    for (const [i, [inner, outer]] of points.entries()) {
      if (i) along += inner.distanceTo(points[i - 1][0])
      position.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z)
      uv.push(along / 14, 0, along / 14, 1)
      if (i) {
        const q = position.length / 3 - 4
        index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
      }
    }
  }
  for (const side of [-1, 1]) {
    strip(Array.from({ length: 25 }, (_, i) => {
      const z = 19.5 - i * 1.65, { half } = beamAt(z)
      const out = .8 + i * .13 + (i < 3 ? .7 : 0)
      return [v(side * (z < -19 ? 2 : half * .9), .12, z), v(side * (half * .9 + out), .1, z - .9)]
    }))
    strip(Array.from({ length: 14 }, (_, i) => {
      const z = -19 - i * 3
      return [v(side * .2, .09, z), v(side * (2.6 + i * .85), .09, z - 1.5)]
    }))
  }
  // The bow wave climbing her stem and peeling aft, and water thrown along her sides.
  for (const side of [-1, 1]) {
    for (const [lift, out, from] of [[1.35, .35, 19.4], [.7, 1.1, 17.6]]) strip(Array.from({ length: 12 }, (_, i) => {
      const z = from - i * .9, { half } = beamAt(z), fall = (1 - i / 11) ** 1.5
      return [v(side * (half * .9 + .1), .05 + lift * fall * (i ? 1 : .6), z), v(side * (half * .9 + out + i * .16), .08, z - .5)]
    }))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xdfe9ee, map, transparent: true, opacity: .92, depthWrite: false, side: THREE.DoubleSide }))
  mesh.name = 'Quick / wake'
  mesh.renderOrder = 21
  return { mesh, map }
}

// Her picture in the water between her and the wall: each point of the sea looks up along the
// mirrored ray to the upright plane of her masts and takes what stands there, broken by the ripple.
function reflection(uniforms) {
  const y = seaLevel + .08
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform vec2 qShip;
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        world.z += qShip.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform vec2 qShip;
      uniform float qTime;
      varying vec3 world;
      ${noise}
      // A yard of canvas: half its span along her, from the foot to the head.
      float sail(float u, float h, float mast, float half_, float foot, float head) {
        return step(abs(u - mast), half_) * step(foot, h) * step(h, head);
      }
      void main() {
        vec3 view = normalize(world - cameraPosition);
        vec2 at = world.xz * vec2(.55, .9);
        vec2 ripple = vec2(qNoise(at + qTime * vec2(.5, .3)) - .5 + .5 * (qNoise(at * 2.7 - qTime * .8) - .5),
          qNoise(at.yx + 7. - qTime * .4) - .5);
        vec3 normal = normalize(vec3(ripple.x * .16, 1., ripple.y * .11));
        vec3 ray = reflect(view, normal);
        if (ray.x > -.02) discard;
        vec3 hit = world + ray * ((qShip.x - world.x) / ray.x);
        // In the builder's metres: along her (bow positive) and up.
        float u = -(hit.z - qShip.y) / ${SCALE.z.toFixed(2)}, h = (hit.y - ${seaLevel.toFixed(2)} - ${LIFT.toFixed(2)}) / ${SCALE.y.toFixed(2)};
        float deck = u < -12. ? 5.6 : u > 11. ? 5.6 : 4.25;
        float along = step(-20., u) * step(u, 18.8);
        float body = along * step(${WATERLINE.toFixed(3)}, h) * step(h, deck + 1.1);
        float band = along * step(deck, h) * step(h, deck + .8);
        float canvas_ = 0.;
        float m[3] = float[3](9., -2.2, -13.5);
        for (int i = 0; i < 3; i++) {
          float k = i == 2 ? .72 : 1.;
          canvas_ = max(canvas_, sail(u, h, m[i], 5.1 * k, 10.6, 19.));
          canvas_ = max(canvas_, sail(u, h, m[i], 4.4 * k, 19.6, 25.7));
          canvas_ = max(canvas_, sail(u, h, m[i], 3.5 * k, 26.2, 30.8));
          canvas_ = max(canvas_, sail(u, h, m[i], 2.5 * k, 31.3, 34.8));
        }
        float eight = length(vec2(u + 2.2, (h - 14.9) * 1.1));
        float mast_ = step(min(min(abs(u - 9.), abs(u + 2.2)), abs(u + 13.5)), .35) * step(deck, h) * step(h, 37.);
        vec3 colour = vec3(.006, .008, .011);
        colour = mix(colour, vec3(.3, .31, .32), band);
        colour = mix(colour, vec3(.23, .022, .01), canvas_);
        colour = mix(colour, vec3(.45, .4, .32), canvas_ * step(u + 2.2, 2.) * step(-2., u + 2.2) * step(abs(eight - 1.8), .9) * step(h, 18.6));
        float there = max(max(body, canvas_), mast_);
        float fresnel = .3 + .65 * pow(1. - max(-view.y, 0.), 3.);
        // Her own shadow lies dark along the waterline; it all thins out before the wall.
        float near_ = 1. - smoothstep(4., 12., abs(world.x - qShip.x));
        float shade = near_ * step(-21., -(world.z - qShip.y) / 1.5) * step(-(world.z - qShip.y) / 1.5, 19.) * .45;
        float alpha = max(there * fresnel, shade);
        if (alpha < .02) discard;
        gl_FragColor = vec4(mix(vec3(.004, .012, .018), colour, there), alpha);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Quick / reflection'
  // From the sea wall out to her masts, well past bow and stern.
  const west = berth.x, east = -36.9
  mesh.scale.set(east - west, 1, 96)
  mesh.position.set((east + west) / 2, y, 0)
  mesh.frustumCulled = false
  mesh.renderOrder = 19
  return mesh
}

// Clear after the storm: deep blue overhead, high mares' tails, a few fair-weather heaps low down.
function sky(uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      zenith: { value: new THREE.Color(row.sky[0]) }, horizon: { value: new THREE.Color(row.sky[1]) }
    },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      uniform vec3 qSun, zenith, horizon;
      uniform float qTime;
      varying vec3 ray;
      ${noise}
      float clouds(vec2 p) {
        float s = 0., a = .5;
        for (int i = 0; i < 5; i++) { s += a * qNoise(p); p = p * 2.13 + 7.1; a *= .52; }
        return s;
      }
      void main() {
        vec3 d = normalize(ray);
        float h = max(d.y, 0.), facing = max(dot(d, qSun), 0.);
        vec3 colour = mix(horizon, zenith, pow(clamp(h * 1.6, 0., 1.), .62));
        colour = mix(colour, zenith * .72, smoothstep(.45, 1., h));
        colour += vec3(.45, .33, .18) * pow(facing, 9.) + vec3(.7, .6, .42) * pow(facing, 120.);
        // Cirrus, drawn out along the wind.
        vec2 up = d.xz / (h + .16);
        vec2 wind = vec2(up.x * .94 + up.y * .34, up.y * .94 - up.x * .34) + vec2(qTime * .004, 0.);
        float wisp = clouds(wind * vec2(.55, 3.4) + clouds(wind * 1.4) * 1.6);
        colour = mix(colour, vec3(.86, .89, .93), smoothstep(.5, .82, wisp) * .72 * smoothstep(.02, .2, h));
        // Heaped cloud low over the water, lit from the sun's side.
        vec2 low = vec2(atan(d.z, d.x) * 3.2 + qTime * .006, d.y * 11.);
        float heap = clouds(low) - smoothstep(.02, .24, h) * .42 - (1. - smoothstep(.0, .05, h)) * .1;
        float body = smoothstep(.43, .56, heap);
        float lit = smoothstep(.44, .68, clouds(low + vec2(.0, .45)));
        vec3 cloud = mix(vec3(.93, .92, .9), vec3(.36, .45, .6), lit);
        cloud += vec3(.3, .2, .08) * pow(facing, 5.);
        colour = mix(colour, mix(cloud, horizon, .28), body * .94);
        colour = mix(horizon, colour, smoothstep(-.01, .06, d.y));
        gl_FragColor = vec4(colour, 1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  mesh.name = 'Quick / morning sky'
  mesh.frustumCulled = false
  // Over cape's dawn sky (20).
  mesh.renderOrder = 20.5
  return mesh
}

// What of her reaches every street: a painted 8 on walls and crates, offcuts of red canvas and
// coils of fresh rope on the ground, the crates and hung from the walls. Flat, low, no collision.
function streets(boxes, ground) {
  const random = dice(8808), items = []
  const pick = (a, b) => a + random() * (b - a)
  for (const p of perches(boxes, { height: [1.1, 2.4], every: 4.2, chance: .8, seed: 3 }).slice(0, 150)) {
    const r = random()
    if (r < .5) items.push({ kind: KIND.eight, ...p, size: pick(1.3, 1.9), turn: 0 })
    else if (r < .8) items.push({ kind: KIND.offcut, ...p, y: p.y + .3, size: pick(.9, 1.4), aspect: 1.2 })
    else items.push({ kind: KIND.rope, ...p, size: pick(.5, .7) })
  }
  for (const c of lowSolids(boxes).slice(0, 70)) {
    const face = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(random() * 4)]
    if (random() < .55) items.push({ kind: KIND.eight, x: c.x + face[0] * c.w / 2, y: c.y + c.h * .5, z: c.z + face[1] * c.d / 2, nx: face[0], nz: face[1], size: Math.min(1.5, c.h * .9) })
    items.push({ kind: random() < .6 ? KIND.offcut : KIND.rope, x: c.x + pick(-.3, .3) * c.w, y: c.y + c.h + .02, z: c.z + pick(-.3, .3) * c.d, size: pick(.6, 1), turn: random() * 6.28, aspect: 1.3 })
  }
  for (const [i, p] of groundSpots({ boxes, ground, count: 150, seed: 11, west: -35 }).entries()) {
    items.push(i % 3 ? { kind: KIND.offcut, ...p, y: p.y + .03, size: pick(.6, 1.1), turn: random() * 6.28, aspect: 1.4 } : { kind: KIND.rope, ...p, y: p.y + .03, size: pick(.5, .75), turn: random() * 6.28 })
  }
  return items
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build({ scene, b, boxes = [] }) {
  const group = new THREE.Group()
  const uniforms = { qTime: { value: 0 }, qSun: { value: new THREE.Vector3(...MAPS.cape.day.sun).normalize() }, qShip: { value: new THREE.Vector2(berth.x, berth.z) } }
  const random = stream(19471223)

  const ship = new THREE.Group(), roll = new THREE.Group()
  ship.name = 'Quick / barque'
  ship.position.set(berth.x, seaLevel, berth.z)
  ship.rotation.y = berth.heading
  ship.add(roll)
  const hullShape = new THREE.Group()
  hullShape.scale.copy(SCALE)
  hullShape.position.y = LIFT
  roll.add(hullShape)
  group.add(ship)

  const bag = new Bag(), sails = canvas()
  hull(bag, random)
  for (const [i, m] of masts.entries()) mast(bag, m, i)
  // Bowsprit, jib boom, martingale, and the stays down to them.
  bag.span(v(0, 6, 16), v(0, 8.6, 24.5), .28, spar, 10)
  bag.span(v(0, 8, 22.6), v(0, 10, 30), .15, spar, 8)
  bag.span(v(0, 7.6, 21.5), v(0, 4.4, 22), .07, spar, 6)
  for (const [a, b] of [[v(0, 4.4, 22), v(0, 10, 30)], [v(0, 4.4, 22), v(0, 2.2, 19.4)], [v(0, 8.6, 24.5), v(0, 3.6, 19)],
    [v(0, 10, 30), v(2.4, 5.8, 14.5)], [v(0, 10, 30), v(-2.4, 5.8, 14.5)],
    // Head to head between the masts.
    [v(0, 20, 9), v(0, 6, -1.5)], [v(0, 28.5, 8.6), v(0, 20, -2.4)], [v(0, 35.5, 8.4), v(0, 30, -2.8)], [v(0, 20.5, -2.6), v(0, 5.6, -12)],
    [v(0, 30, -2.8), v(0, 18, -13.6)]]) bag.span(a, b, .028, tar, 3)
  setSails(sails, bag, random)

  const timber = new THREE.Mesh(bag.geometry(), timberMaterial())
  timber.name = 'Quick / hull and rigging'
  const cloth = new THREE.Mesh(sails.geometry(), sailMaterial(uniforms))
  cloth.name = 'Quick / sails'
  hullShape.add(timber, cloth)
  const wake = foam(random)
  wake.mesh.scale.set(SCALE.x, 1, SCALE.z)
  ship.add(wake.mesh)
  const mirror = reflection(uniforms)
  group.add(mirror)
  group.add(litter(streets(boxes, b?.ground)))
  const life = dayLife({ boxes, ground: b?.ground })
  group.add(life.group)
  const clear = sky(uniforms)
  group.add(clear)

  const weather = weatherRow(scene, row)
  // What stands where she lies, or would dull the morning. Looked up and set from update(), after
  // every night's shown() has run; put back only if this night did it.
  const names = ['High pressure', 'Solis / barque alongside', 'Solis / steamer', ...[0, 1, 2, 3, 4, 5].map(i => 'Solis / sea mist ' + i)]
  let hidden = null
  return {
    group,
    shown(on) {
      if (on || !hidden) return
      for (const o of hidden) o.visible = true
      hidden = null
      weather.off()
    },
    update(time, game) {
      uniforms.qTime.value = time
      life.update(time)
      // Under way: up from the south over the first ninety seconds of the match, then she lies.
      const gone = min(1, (game?.time ?? 90) / 90)
      ship.position.z = berth.z + berth.run * (1 - gone * gone * (3 - 2 * gone))
      uniforms.qShip.value.set(ship.position.x, ship.position.z)
      // She heels to the westerly, rolls a degree and a half to the swell, pitches less and heaves.
      roll.rotation.z = .035 + .022 * sin(time * .8) + .006 * sin(time * 1.9)
      roll.rotation.x = .006 * sin(time * .57 + 1)
      roll.position.y = .12 * sin(time * .66)
      wake.map.offset.x = -time * .07
      hidden ??= names.map(name => scene.getObjectByName(name)).filter(o => o?.visible)
      for (const o of hidden) o.visible = false
      weather.on()
    }
  }
}
