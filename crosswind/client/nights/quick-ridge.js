// Quick match on ridge: THE MAIL PLANE. A silver twin has come down on the north-east shoulder,
// nose in the snow and left wing dug in, its red tail standing against the pink peaks.
// Owner: quickmaps. PLACES.md section 10. No airline marks: "R.M. 7" and one red tail.
// The row is read by ridge.js. All of it stands outside the walls.
import * as THREE from 'three'
import { ground } from '../alpine-terrain.js'
import { ridgeSun } from '../alpine-weather.js'
import { Bag, noise, stream } from './quick-kit.js'

export const row = {
  fog: [0xa8b0d0, 70, 560], sky: [0x2c58a0, 0xf0b8a8], key: [0xffa890, 3.0]
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const { sin, cos, PI, max, min, abs, exp, sign, hypot, sqrt } = Math
const alloy = 0xc8ccd0, tail = 0x8c1c14, dark = 0x121315, iron = 0x3a3d40, paintBlack = 0x17181a, ivory = 0xe6e0d0
// What a vertex is, for the one material that paints the whole wreck.
const METAL = 0, PAINT = 1, GLASS = 2, MATTE = 3, CLOTH = 4

const smooth = (a, b, t) => { const x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }

// ---- how she lies ----
const centre = v(30, 23.4, -50)
const heading = v(-.7, 0, .7).normalize()          // toward the south-west, the way she was going
const across = v(.7, 0, .7).normalize()            // her left, toward the south-east
const PITCH = .45, BANK = .42                      // nose down 26 degrees, left wing down 24
function attitude() {
  const forward = heading.clone().multiplyScalar(cos(PITCH)).add(v(0, -sin(PITCH), 0))
  const level = across.clone()
  const up = v(0, 0, 0).crossVectors(forward, level).normalize()
  const left = level.clone().multiplyScalar(cos(BANK)).addScaledVector(up, -sin(BANK))
  const top = up.clone().multiplyScalar(cos(BANK)).addScaledVector(level, sin(BANK))
  // Local x is her left, y her top, z her nose.
  return new THREE.Matrix4().makeBasis(left, top, forward).setPosition(centre)
}
const pose = attitude()
const world = (x, y, z) => v(x, y, z).applyMatrix4(pose)

// The snow she lies on: a shoulder built out from the slope behind the station wall, falling away
// under the low wing, ploughed up round the nose and furrowed back the way she came.
export function shoulder(x, z) {
  const base = ground(x, z)
  const dx = x - centre.x, dz = z - centre.z
  const s = dx * heading.x + dz * heading.z, c = dx * across.x + dz * across.z
  const reach = hypot(x - 33, z + 54)
  const blend = smooth(30, 13, reach + 2.2 * sin(x * .41) * cos(z * .37)) * smooth(36.6, 43.5, -z + 1.4 * sin(x * .6))
  // A snowed-up crag under the left wing tip, which came to rest on it.
  const perch = 18.1 - .35 * hypot(x - 40.6, z + 43) - .16 * ((x - 40.6) ** 2 + (z + 43) ** 2) + .5 * sin(x * 1.3 + z) * cos(z * 1.1)
  const crag = base + (perch - base) * smooth(36.6, 39.5, -z)
  if (blend <= 0) return max(base - .45, crag)
  let top = 20.5 - .09 * s - .34 * max(c, 0) + .06 * max(-c, 0) + .45 * sin(x * .53 + z * .21) * sin(z * .47 - x * .13) + .14 * sin(x * 1.7) * sin(z * 1.4)
  // The furrow: a trench with its spoil thrown to both sides, wandering a little.
  const run = smooth(-3, -8, s), wander = c - .8 * sin(s * .22)
  top += run * (-1.7 * exp(-((wander / 2.1) ** 2)) + .75 * exp(-(((abs(wander) - 3.6) / 1.3) ** 2)))
  // Under each engine, another score.
  for (const e of [-4.6, 4.6]) top -= run * .55 * exp(-(((c - e) / .8) ** 2)) * smooth(-24, -12, s)
  // Snow shoved up ahead of the nose.
  top += 2.1 * exp(-(((s - 9.4) / 2.2) ** 2) - ((c / 3.4) ** 2)) + .9 * exp(-(((s - 7.4) / 1.6) ** 2) - (((abs(c) - 2.6) / 1.2) ** 2))
  return max(base - .45, base + (top - base) * blend, crag)
}

function snowShoulder(material) {
  const x0 = 6, x1 = 66, z0 = -86, z1 = -36.2, nx = 75, nz = 66
  const position = [], layer = [], index = []
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz
    position.push(x, shoulder(x, z), z)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const normal = geometry.getAttribute('normal')
  // Where it is too steep to hold snow, the rock shows (the station's own shader).
  for (let i = 0; i < normal.count; i++) layer.push(normal.getY(i) < .6 ? 0 : -1)
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 1))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Quick / shoulder'
  return mesh
}

// ---- the aeroplane, in its own frame ----
// z along her (nose +), half width, half height, height of the section's centre.
const hullForm = [
  [-9.9, .06, .09, .72], [-9.2, .28, .42, .66], [-8, .52, .72, .52], [-6, .86, 1.02, .34], [-3.6, 1.22, 1.34, .14],
  [-1, 1.4, 1.5, .02], [2, 1.43, 1.52, 0], [4.8, 1.4, 1.48, 0], [6.6, 1.27, 1.34, -.04], [7.9, 1.02, 1.04, -.14],
  [8.9, .72, .7, -.24], [9.55, .42, .4, -.3], [9.85, .05, .05, -.32]
]
function section(z) {
  for (let i = 1; i < hullForm.length; i++) {
    const b = hullForm[i]
    if (z > b[0] && i < hullForm.length - 1) continue
    const a = hullForm[i - 1], t = min(1, max(0, (z - a[0]) / (b[0] - a[0])))
    return { w: a[1] + (b[1] - a[1]) * t, h: a[2] + (b[2] - a[2]) * t, y: a[3] + (b[3] - a[3]) * t }
  }
}
/** A point on her skin: angle from her left side (0) up over the top (PI / 2), proud of it by `out`. */
function skin(z, angle, out = 0) {
  const { w, h, y } = section(z), c = cos(angle), s = sin(angle)
  return v(sign(c) * abs(c) ** .9 * (w + out), y + sign(s) * abs(s) ** .9 * (h + out), z)
}
/** A panel painted or glazed onto the skin. */
function patch(bag, z0, z1, a0, a1, hue, out = .018, nz = 3, na = 4) {
  const rings = Array.from({ length: nz + 1 }, (_, i) =>
    Array.from({ length: na + 1 }, (_, j) => skin(z0 + (z1 - z0) * i / nz, a0 + (a1 - a0) * j / na, out)))
  bag.loft(rings, () => hue)
}

// NACA four-digit thickness, as points round the section from trailing edge over the top and back.
const chordwise = [1, .9, .76, .6, .44, .3, .18, .09, .03, 0]
const foil = t => 5 * (.2969 * sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1015 * t ** 4)
function ring(le, te, thick, at) {
  const chord = le - te
  return [...chordwise.map(t => at(le - t * chord, foil(t) * thick * chord)), ...chordwise.slice(0, -1).reverse().map(t => at(le - t * chord, -foil(t) * thick * chord * .7))]
}

const wingAt = x => {
  const out = max(0, abs(x) - 4.6)
  let le = 3.3 - .27 * out, te = -1.5 + .055 * out
  if (abs(x) > 13.4) { const k = smooth(13.4, 14.5, abs(x)); le -= k * .5; te += k * .5 }
  return { le, te, y: -.72 + .085 * (abs(x) - .9), thick: .15 - .006 * abs(x) }
}

const hole = (x, t) => x > 7.4 && x < 9.9 && t > .32 && t < .74 && sin(x * 7.3) * .09 + .5 > abs(t - .53) * 2.1

function wing(bag, side, random) {
  const stations = []
  for (let x = .9; x < 14.45; x += .34) stations.push(x)
  stations.push(14.5)
  // The left tip met the slope first: bent up, its trailing edge torn to rags.
  const bend = x => side > 0 && x > 10.8 ? (x - 10.8) ** 2 * .17 : 0
  const rag = stations.map(x => side > 0 && x > 9.8 ? random() * .9 : 0)
  const rings = stations.map((x, i) => {
    const w = wingAt(x)
    return ring(w.le - (side > 0 && x > 12.6 ? rag[i] * .35 : 0), w.te + rag[i], w.thick, (z, y) => v(side * x, w.y + y + bend(x) + (side > 0 && x > 11 ? sin(z * 4 + x * 3) * .08 : 0), z))
  })
  bag.loft(rings, () => alloy, {
    // On the high wing a panel is gone from the top.
    skip: side < 0 ? (i, j) => j < chordwise.length - 1 && hole(stations[i] + .17, (chordwise[j] + chordwise[j + 1]) / 2) : null
  })
  const tip = rings.at(-1), mid = tip.reduce((a, p) => a.add(p), v(0, 0, 0)).divideScalar(tip.length)
  for (let j = 0; j < tip.length - 1; j++) bag.triangle(tip[j], tip[j + 1], mid, alloy)
  // Aileron and flap: the gap stands open.
  for (const [a, b, drop] of [[2.2, 7.8, side > 0 ? .0 : .18], [8, 13, 0]]) {
    for (let x = a; x < b - .01; x += .5) {
      const p = wingAt(x), q = wingAt(x + .5)
      const hinge = (w, at) => v(side * at, w.y + foil(.74) * w.thick * (w.le - w.te) + .012 + bend(at), w.le - (w.le - w.te) * .74)
      bag.as(MATTE, () => bag.span(hinge(p, x), hinge(q, x + .5), .022, dark, 3))
    }
    if (drop) {
      const w = wingAt(5)
      patchQuad(bag, v(side * a, w.y - .1, w.te + .35), v(side * b, w.y + .42, w.te + .35), v(side * b, w.y + .1, w.te - .55), v(side * a, w.y - .45, w.te - .55), alloy)
    }
  }
  if (side > 0) return
  // Inside the hole: ribs, stringers and the spar in shadow, the skin peeled back round it.
  const at = (x, t, lift = 0) => { const w = wingAt(x); return v(-x, w.y + foil(t) * w.thick * (w.le - w.te) * lift, w.le - (w.le - w.te) * t) }
  bag.as(MATTE, () => {
    for (let x = 7.3; x < 10; x += .5) {
      for (let k = 0; k < 6; k++) {
        const t0 = .3 + k * .075, t1 = t0 + .075
        bag.span(at(x, t0, .82), at(x, t1, .82), .032, 0x6d726c, 4)
        bag.span(at(x, t0, -.3), at(x, t1, -.3), .025, 0x4c514c, 3)
        if (k % 2 === 0) bag.span(at(x, t0, -.3), at(x, t1, .8), .018, 0x565b56, 3)
      }
    }
    for (const t of [.34, .53, .72]) bag.span(at(7.2, t, .5), at(10, t, .5), t === .53 ? .09 : .035, 0x32352f, 5)
    for (let x = 7.4; x < 9.9; x += .25) patchQuad(bag, at(x, .3, -.4), at(x + .25, .3, -.4), at(x + .25, .76, -.4), at(x, .76, -.4), 0x0b0c0c)
  })
  for (let i = 0; i < 9; i++) {
    const x = 7.4 + random() * 2.4, t = random() < .5 ? .33 : .72, a = at(x, t, 1), b = at(x + .25 + random() * .4, t, 1)
    const peel = a.clone().lerp(b, random()).add(v(random() * .3, .25 + random() * .55, (t < .5 ? 1 : -1) * random() * .5))
    bag.triangle(a, b, peel, alloy)
  }
}
function patchQuad(bag, a, b, c, d, hue) { bag.triangle(a, b, c, hue); bag.triangle(a, c, d, hue) }

// One blade from the hub, twisted, its tip painted; `fold` bends it back where it struck.
function blade(bag, hub, angle, fold) {
  const out = v(cos(angle), sin(angle), 0), round = v(-sin(angle), cos(angle), 0)
  const n = 9, rings = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = .22 + t * 1.6, wide = .06 + .17 * sin(min(1, t * 1.15) * PI * .86) ** .8, pitch = .95 - .7 * t
    const bent = max(0, t - .45)
    const p = hub.clone().addScaledVector(out, r - fold * bent * bent * 1.2).add(v(0, 0, -fold * bent * 1.7))
    const along = round.clone().multiplyScalar(cos(pitch)).add(v(0, 0, sin(pitch)))
    const face = v(0, 0, 0).crossVectors(out, along).normalize().multiplyScalar(.022)
    rings.push([p.clone().addScaledVector(along, -wide), p.clone().add(face), p.clone().addScaledVector(along, wide), p.clone().sub(face)])
  }
  bag.loft(rings, i => i >= n - 1 ? 0xc8992c : 0x6d7276, { closed: true })
}

function engine(bag, side) {
  const x = side * 4.6, w = wingAt(x), y = w.y - .12, lip = w.le + 1.75
  const hoop = (z, r, dy = 0) => Array.from({ length: 29 }, (_, i) => {
    const a = i / 28 * PI * 2
    return v(x + cos(a) * r, y + dy + sin(a) * r, z)
  })
  // Cowling, nacelle fairing back under the wing.
  bag.loft([[w.te - 1.5, .04, .28], [w.te - .5, .3, .18], [w.te + .9, .55, .05], [w.le - .6, .7, 0], [w.le + .25, .78, 0], [w.le + .45, .83, 0], [lip - .35, .86, 0], [lip - .08, .82, 0], [lip, .72, 0]].map(([z, r, dy]) => hoop(z, r, dy)), () => alloy)
  bag.as(MATTE, () => {
    bag.loft([[lip, .72], [lip - .12, .64], [w.le + .35, .66]].map(([z, r]) => hoop(z, r)), (i) => i ? dark : 0x232528)
    const back = hoop(w.le + .36, .66), eye = v(x, y, w.le + .36)
    for (let i = 0; i < 28; i++) bag.triangle(eye, back[i], back[i + 1], 0x0d0e0f)
    // Nine cylinders, finned, round the crankcase.
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * PI * 2 + .2, at = r => v(x + cos(a) * r, y + sin(a) * r, lip - .34)
      bag.span(at(.14), at(.6), .085, 0x55585c, 8)
      for (let r = .22; r < .58; r += .065) bag.span(at(r), at(r + .022), .13, 0x6a6e72, 8)
      bag.span(at(.6), at(.66), .06, iron, 6)
      bag.span(v(x + cos(a + .2) * .2, y + sin(a + .2) * .2, lip - .2), at(.56).add(v(0, 0, .12)), .014, 0x86765a, 3)
    }
    bag.span(v(x, y, w.le + .4), v(x, y, lip - .02), .22, iron, 12)
    bag.span(v(x, y, lip - .02), v(x, y, lip + .22), .1, 0x8a8f94, 10)
    // Exhaust stub and what it has blown along the nacelle.
    bag.span(v(x + side * .55, y - .55, w.le + .5), v(x + side * .72, y - .62, w.le - .5), .11, 0x3a2418, 8)
    // Cowl gills.
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * PI * 2
      bag.span(v(x + cos(a) * .83, y + sin(a) * .83, w.le + .46), v(x + cos(a) * .9, y + sin(a) * .9, w.le + .25), .02, 0x74797d, 3)
    }
  })
  return v(x, y, lip + .16)
}

// Letters as strokes on a unit 1 x 1.6 box.
const glyphs = {
  R: [[0, 0, 0, 1.6], [0, 1.6, .7, 1.6], [.7, 1.6, 1, 1.35], [1, 1.35, 1, 1.05], [1, 1.05, .7, .8], [.7, .8, 0, .8], [.45, .8, 1, 0]],
  M: [[0, 0, 0, 1.6], [0, 1.6, .5, .75], [.5, .75, 1, 1.6], [1, 1.6, 1, 0]],
  7: [[0, 1.6, 1, 1.6], [1, 1.6, .32, 0]],
  '.': [[.1, 0, .1, .22]]
}
/** Text on a surface: place(u, up) gives the point; u runs the way it is read. */
function lettering(bag, text, height, place, hue) {
  const unit = height / 1.6
  let at = 0
  for (const ch of text) {
    if (ch === ' ') { at += unit * .8; continue }
    for (const [x0, y0, x1, y1] of glyphs[ch]) {
      const a = [at + x0 * unit, y0 * unit], b = [at + x1 * unit, y1 * unit]
      const dx = b[0] - a[0], dy = b[1] - a[1], long = hypot(dx, dy), t = unit * .13
      const nx = -dy / long * t, ny = dx / long * t, ex = dx / long * t * .7, ey = dy / long * t * .7
      const steps = max(1, Math.ceil(long / .18))
      for (let k = 0; k < steps; k++) {
        const p = k / steps, q = (k + 1) / steps
        const s = [a[0] - ex + (dx + 2 * ex) * p, a[1] - ey + (dy + 2 * ey) * p], e = [a[0] - ex + (dx + 2 * ex) * q, a[1] - ey + (dy + 2 * ey) * q]
        patchQuad(bag, place(s[0] + nx, s[1] + ny), place(s[0] - nx, s[1] - ny), place(e[0] - nx, e[1] - ny), place(e[0] + nx, e[1] + ny), hue)
      }
    }
    at += unit * (ch === '.' ? .5 : 1.35)
  }
}

// The fin: rounded, swept, red; thickness across x. height -> leading and trailing edge.
const finForm = [[.7, -4.6, -9.9], [1.4, -5.9, -10], [2.2, -6.6, -10.15], [3.2, -7.2, -10.2], [4.2, -7.75, -10.15], [5, -8.3, -10], [5.6, -8.9, -9.75], [5.9, -9.4, -9.55]]
const finEdge = y => {
  let i = 1
  while (i < finForm.length - 1 && y > finForm[i][0]) i++
  const a = finForm[i - 1], b = finForm[i], t = min(1, max(0, (y - a[0]) / (b[0] - a[0])))
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
const finX = (y, z) => {
  const [le, te] = finEdge(y), t = min(1, max(0, (le - z) / (le - te)))
  return foil(t) * .085 * (le - te) * .85
}

function tailUnit(bag) {
  bag.as(PAINT, () => {
    bag.loft(finForm.map(([y, le, te]) => ring(le, te, .085 * .85, (z, x) => v(x, y, z))), () => tail)
    const top = finForm.at(-1)
    bag.span(v(0, top[0], top[1]), v(0, top[0], top[2]), .05, tail, 5)
  })
  // Rudder hinge, the rudder's lower half kicked over.
  for (let y = 1.2; y < 5.4; y += .4) {
    const hinge = k => { const [, te] = finEdge(k); return te + 1.35 - .12 * max(0, k - 3.5) }
    for (const s of [-1, 1]) bag.as(MATTE, () => bag.span(v(s * (finX(y, hinge(y)) + .006), y, hinge(y)), v(s * (finX(y + .4, hinge(y + .4)) + .006), y + .4, hinge(y + .4)), .02, dark, 3))
  }
  bag.as(PAINT, () => {
    for (const s of [-1, 1]) {
      // Read from the left: it runs toward the tail; from the right, toward the nose.
      const z0 = s > 0 ? -7.55 : -9.75
      lettering(bag, 'R.M. 7', .84, (u, up) => { const z = z0 - s * u, y = 2.55 + up; return v(s * (finX(y, z) + .014), y, z) }, ivory)
    }
  })
  for (const side of [-1, 1]) {
    const rings = [0, .9, 2, 3.2, 4.1, 4.7, 5].map((x, i) => ring(-6.6 - x * .28 - (i > 4 ? (x - 4.1) * .5 : 0), -9.55 + x * .02 + (i > 4 ? (x - 4.1) * .35 : 0), .09, (z, y) => v(side * (x + .15), .72 + y + x * .03, z)))
    bag.loft(rings, () => alloy)
  }
}

function airframe(bag, random) {
  // Fuselage, smooth, with the cargo door gone and a rent opened behind the flight deck.
  const zs = []
  for (let z = -9.9; z < 9.8; z += .42) zs.push(z)
  zs.push(9.85)
  const angles = 40
  const rings = zs.map(z => Array.from({ length: angles }, (_, j) => {
    const a = j / angles * PI * 2
    const p = skin(z, a)
    // Belly and nose crushed where they struck.
    const hit = max(0, -sin(a)) * smooth(2, 9, z)
    p.y += hit * (.34 + .1 * sin(z * 6 + a * 9))
    p.x *= 1 + hit * .08 * sin(z * 9 + a * 5)
    return p
  }))
  const inDoor = (z, a) => z > -4.6 && z < -2.7 && a > -.5 && a < .52
  const inRent = (z, a) => hypot((z - 4.9) / 1.15, (a - 2.0) / .62) + .22 * sin(z * 8 + a * 11) < 1
  bag.loft(rings, () => alloy, {
    closed: true, skip: (i, j) => {
      const z = zs[i] + .21, a = (j + .5) / angles * PI * 2
      return inDoor(z, a > PI ? a - PI * 2 : a) || inRent(z, a)
    }
  })
  // What shows through the holes: dark, frames and stringers, a sack still in the doorway.
  bag.as(MATTE, () => {
    const inner = zs.map(z => Array.from({ length: angles }, (_, j) => { const s = section(z); const a = j / angles * PI * 2; return v(cos(a) * s.w * .86, s.y + sin(a) * s.h * .86, z) }))
    bag.loft(inner.slice(8, 40), () => 0x0c0d0e, { closed: true })
    for (let z = -4.4; z <= 6; z += .62) {
      for (let k = 0; k < 24; k++) {
        const a = k / 24 * PI * 2, b = (k + 1) / 24 * PI * 2, mid = (a + b) / 2
        if (inRent(z, mid) || inDoor(z, mid > PI ? mid - PI * 2 : mid)) bag.span(skin(z, a, -.09), skin(z, b, -.09), .032, 0x747a70, 4)
      }
    }
    for (const a of [1.7, 2.25]) bag.span(skin(3.7, a, -.07), skin(6.1, a, -.07), .02, 0x666c63, 3)
  })
  for (let i = 0; i < 14; i++) {
    // Torn skin curled out from the edge of the rent.
    const t = i / 14 * PI * 2 + random() * .3, edge = k => [4.9 + 1.15 * cos(k), 2 + .62 * sin(k)]
    const [z0, a0] = edge(t - .18), [z1, a1] = edge(t + .18), [z2, a2] = edge(t)
    bag.triangle(skin(z0, a0, .01), skin(z1, a1, .01), skin(z2 + (random() - .5) * .7, a2 + (random() - .5) * .5, .15 + random() * .5), alloy)
  }
  bag.as(PAINT, () => {
    patch(bag, 7.75, 9.2, .95, PI - .95, paintBlack, .022, 4, 6)   // anti-dazzle panel
    for (const s of [0, 1]) {
      const flip = a => s ? PI - a : a
      patch(bag, -4.55, 6.6, flip(.0), flip(-.07), tail, .016, 24, 1)
    }
    // "R.M. 7" along her flank below the windows.
    lettering(bag, 'R.M. 7', .7, (u, up) => skin(1.9 - u, -.52 + (up - .2) * .7, .024), paintBlack)
  })
  // Flight deck glazing and the cabin's few windows, each in its frame.
  const pane = (z0, z1, a0, a1) => {
    bag.as(MATTE, () => patch(bag, z0 - .07, z1 + .07, a0 - .045, a1 + .045, 0x46494c, .012))
    bag.as(GLASS, () => patch(bag, z0, z1, a0, a1, 0x10181f, .03))
  }
  for (const [a, b] of [[1.0, 1.5], [1.64, 2.14]]) pane(7.35, 7.95, a, b)
  for (const [a, b] of [[.38, .9], [2.24, 2.76]]) { pane(6.75, 7.45, a, b); pane(5.95, 6.6, a, b) }
  for (const z of [-2, -.7, .6, 2.2, 3.4]) for (const s of [0, 1]) pane(z, z + .42, s ? PI - .52 : .22, s ? PI - .22 : .52)
  // Aerials: mast, wire to the fin, pitot.
  bag.as(MATTE, () => {
    const m = skin(5.4, PI / 2), head = m.clone().add(v(0, .85, -.18))
    bag.span(m, head, .035, iron, 5)
    bag.span(head, v(0, 5.7, -9.1), .007, dark, 3)
    bag.span(skin(8.3, -1.1, 0), skin(8.3, -1.1, .34).add(v(0, 0, .25)), .022, iron, 4)
  })
  for (const side of [-1, 1]) wing(bag, side, random)
  tailUnit(bag)
  // Registration on the upper side of the high wing.
  bag.as(PAINT, () => lettering(bag, 'R.M. 7', 1.5, (u, up) => {
    const x = 12.4 - u, w = wingAt(x), z = -.75 + up, t = (w.le - z) / (w.le - w.te)
    return v(-x, w.y + foil(t) * w.thick * (w.le - w.te) + .02, z)
  }, paintBlack))
  const hubs = [-1, 1].map(side => engine(bag, side))
  // Left propeller folded back under by the landing: she is standing on two of its blades.
  bag.as(METAL, () => { for (let k = 0; k < 3; k++) blade(bag, hubs[1], k * PI * 2 / 3 + .5, k ? .95 : .55) })
  return hubs[0]
}

// ---- what she shed ----
function sack(bag, at, turn, long, hue, random) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - .5) * .4, turn, (random() - .5) * .4))
  const rings = [[-.5, .05], [-.46, .24], [-.3, .31], [0, .33], [.24, .28], [.38, .16], [.44, .06], [.52, .1], [.56, .02]].map(([t, r]) =>
    Array.from({ length: 12 }, (_, j) => {
      const a = j / 12 * PI * 2, lump = 1 + .16 * sin(a * 3 + t * 11) * sin(t * 7 + j)
      return v(cos(a) * r * long * lump, max(-.12, sin(a) * r * long * .72 * lump), t * long).applyQuaternion(q).add(at)
    }))
  bag.loft(rings, i => i > 5 ? 0x3a342a : hue, { closed: true })
}

function crate(bag, at, size, turn, tip, broken, random) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, turn, tip * .6))
  const p = (x, y, z) => v(x * size.x / 2, y * size.y / 2, z * size.z / 2).applyQuaternion(q).add(at)
  const board = [0x9a744c, 0x83613f, 0xab8a60]
  // Slats on every face; a broken one has lost some and spilled.
  for (const axis of [0, 1, 2]) for (const s of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      if (broken && random() < .42) continue
      const face = (a, b) => axis === 0 ? p(s, a, b) : axis === 1 ? p(a, s, b) : p(a, b, s)
      const lo = k * .66 - .3, hi = k * .66 + .3, hue = board[(k + 1 + axis) % 3]
      patchQuad(bag, face(-1, lo), face(1, lo), face(1, hi), face(-1, hi), hue)
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) bag.span(p(x, -1.02, z), p(x, 1.02, z), .04, 0x5c432c, 4)
}

function spill(bag, random) {
  const onSnow = (x, z, lift = 0) => v(x, shoulder(x, z) + lift, z)
  const place = (s, c) => [centre.x + heading.x * s + across.x * c, centre.z + heading.z * s + across.z * c]
  // Out of the cargo door and down the slope, and strewn back along the furrow.
  const sites = []
  for (let i = 0; i < 40; i++) {
    let s, c
    if (i < 24) { const t = random() ** .7; s = -4 + (random() - .5) * (3 + t * 8) + t * 2; c = 2.6 + t * 10 + (random() - .5) * 2 }
    else if (i < 34) { s = -9 - random() * 17; c = (random() - .5) * 11 }
    else { s = 3 + random() * 8; c = 5 + random() * 7 }
    const [x, z] = place(s, c)
    if (z > -37.2) continue
    sites.push([x, z, i])
  }
  for (const [x, z, i] of sites) {
    if (i % 3 === 0) {
      const size = v(.7 + random() * .6, .5 + random() * .35, .6 + random() * .4)
      bag.as(CLOTH, () => crate(bag, onSnow(x, z, size.y * .26), size, random() * 6, (random() - .5) * .7, i % 2 === 0, random))
    } else {
      const long = .85 + random() * .45
      bag.as(CLOTH, () => sack(bag, onSnow(x, z, .16), random() * 6, long, [0x8d8064, 0x6f6650, 0x4f5660, 0x9a8c6a][i % 4], random))
    }
    // Some have split: letters and parcels scattered round them.
    if (i % 4 === 1) for (let k = 0; k < 26; k++) {
      const lx = x + (random() - .5) * 2.6 + random() * .9, lz = z + (random() - .5) * 2.4
      const a = random() * 6, w = .16 + random() * .12
      const corner = (u, o) => onSnow(lx + cos(a) * u * w - sin(a) * o * w * .6, lz + sin(a) * u * w + cos(a) * o * w * .6, .05 + k * .001)
      bag.as(CLOTH, () => patchQuad(bag, corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1), [ivory, 0xc9b890, 0xd8cfbc, 0xa88a62][k % 4]))
    }
  }
  // The door itself, the torn wing panel, clods of snow and earth along the furrow.
  const [dx, dz] = place(-1.5, 9)
  bag.as(METAL, () => {
    const p = onSnow(dx, dz, .2)
    patchQuad(bag, p.clone().add(v(-.9, -.1, -.5)), p.clone().add(v(.8, .25, -.75)), p.clone().add(v(1.0, .1, .55)), p.clone().add(v(-.7, -.2, .8)), alloy)
    const [wx, wz] = place(-12, -5), w = onSnow(wx, wz, .15)
    patchQuad(bag, w, w.clone().add(v(2.1, .5, .3)), w.clone().add(v(1.8, .1, 1.4)), w.clone().add(v(-.2, .3, .9)), alloy)
    for (let i = 0; i < 26; i++) {
      const [x, z] = place(-4 - random() * 18, (random() - .5) * 8)
      if (z > -37.2) continue
      const q = onSnow(x, z, .06), size = .12 + random() * .35
      bag.triangle(q, q.clone().add(v(size, random() * size, size * .3)), q.clone().add(v(size * .2, random() * size * .5, size)), alloy)
    }
  })
  bag.as(CLOTH, () => {
    for (let i = 0; i < 150; i++) {
      const [x, z] = place(-3 - random() * 22, (random() < .5 ? -1 : 1) * (1.6 + random() * 3))
      if (z > -37.2) continue
      const r = .08 + random() ** 3 * .42, earth = random() < .3
      bag.stone(x, shoulder(x, z) + r * .25, z, r, r * .6, r, earth ? 0x3a3028 : 0xcfd6e2, random() - .5, 0)
    }
  })
}

// ---- materials ----
// The light she has to reflect: pink horizon, deep blue over it, snow under it, the low sun.
function surroundings() {
  const width = 256, height = 128, data = new Uint16Array(width * height * 4)
  const half = THREE.DataUtils.toHalfFloat
  const zenith = new THREE.Color(row.sky[0]), horizon = new THREE.Color(row.sky[1]), snow = new THREE.Color(0x93a3c4), hill = new THREE.Color(0x343c52)
  const sun = ridgeSun.clone().normalize(), c = new THREE.Color()
  let i = 0
  for (let y = 0; y < height; y++) {
    const elevation = PI * ((y + .5) / height - .5), h = sin(elevation)
    for (let x = 0; x < width; x++) {
      const angle = 2 * PI * ((x + .5) / width - .5)
      const d = v(cos(elevation) * cos(angle), h, cos(elevation) * sin(angle))
      if (h < 0) c.copy(snow).multiplyScalar(.75 + .25 * min(1, -h * 4))
      else c.copy(horizon).lerp(zenith, smooth(0, .5, h))
      // Peaks round the horizon break the reflection, so the panels do not all take one tone.
      const ridge = .09 + .06 * sin(angle * 7) * sin(angle * 3 + 1)
      if (h >= -.05 && h < ridge) c.copy(hill).lerp(snow, smooth(ridge - .05, ridge, h))
      const facing = max(0, d.dot(sun))
      const glare = 9 * facing ** 500 + 1.2 * facing ** 16
      data[i++] = half(c.r + glare)
      data[i++] = half(c.g + glare * .66)
      data[i++] = half(c.b + glare * .5)
      data[i++] = half(1)
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function wreckMaterial(engines) {
  const material = new THREE.MeshStandardMaterial({
    name: 'Quick / wreck', vertexColors: true, roughness: .36, metalness: .86, side: THREE.DoubleSide,
    envMap: surroundings(), envMapIntensity: .95
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.qPose = { value: pose.clone().invert() }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float kind;
        uniform mat4 qPose;
        varying float qKind;
        varying vec3 qLocal, qWorld, qUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        qKind = kind;
        vec4 qw = modelMatrix * vec4(position, 1.);
        qWorld = qw.xyz; qLocal = (qPose * qw).xyz;
        qUp = normalize(mat3(modelMatrix) * objectNormal);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float qKind;
        varying vec3 qLocal, qWorld, qUp;
        float qRough, qMetal, qSnow, qDent;
        ${noise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float kind = floor(qKind + .5);
          vec3 p = qLocal;
          // Sheets about 1.1 m by .55 m: across a wing by span and chord, round a body by length and girth.
          bool flat_ = abs(p.x) > 1.6;
          vec2 m = flat_ ? vec2(p.x, p.z) : vec2(p.z, atan(p.y, p.x) * 1.45);
          if (p.z < -5.9 && abs(p.x) < .5 && p.y > 1.2) m = p.zy;
          vec2 sheet = vec2(1.15, .62);
          vec2 id = floor(m / sheet), in_ = fract(m / sheet);
          qRough = .34; qMetal = .86; qDent = 0.;
          if (kind < 1.5) {
            float edge = min(min(in_.x, 1. - in_.x) * sheet.x, min(in_.y, 1. - in_.y) * sheet.y);
            float joint = qLine(edge, .006);
            // Two rows of rivets beside every joint, 6 cm apart.
            float rx = abs(fract(m.x / .06) - .5) * .06, ry = abs(fract(m.y / .06) - .5) * .06;
            float rowy = step(abs(min(in_.y, 1. - in_.y) * sheet.y - .04), .011), rowx = step(abs(min(in_.x, 1. - in_.x) * sheet.x - .04), .011);
            float rivet = max(rowy * qLine(length(vec2(rx, abs(min(in_.y, 1. - in_.y) * sheet.y - .04))), .011), rowx * qLine(length(vec2(ry, abs(min(in_.x, 1. - in_.x) * sheet.x - .04))), .011));
            float tone = qHash(id + 4.);
            if (kind < .5) diffuseColor.rgb *= .8 + .34 * tone;
            else diffuseColor.rgb *= .93 + .12 * tone;
            diffuseColor.rgb *= 1. - .45 * joint - .4 * rivet;
            qRough += (qHash(id + 9.) - .5) * .2 + rivet * .2;
            qDent = tone;
            // Scratches along the flight line, dull oxide blooms.
            float scratch = smoothstep(.74, .9, qNoise(vec2(p.z * 1.4, m.y * 70.)));
            float bloom = smoothstep(.5, .85, qFbm(m * 1.6 + 2.));
            diffuseColor.rgb *= 1. - .16 * bloom; qRough += bloom * .24 - scratch * .1;
            // Oil from the engines, drawn back over the wing and nacelle by the slipstream.
            float side = min(abs(p.x - 4.6), abs(p.x + 4.6));
            float oil = (1. - smoothstep(.35, 1.3, side + .5 * qNoise(vec2(p.x * 5., p.z * .7)))) * smoothstep(3.6, 1.4, p.z) * smoothstep(-4., 0., p.z);
            oil *= smoothstep(.25, .75, qFbm(vec2(p.x * 9., p.z * .9)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .008, .005), oil * .85);
            qRough = mix(qRough, .16, oil); qMetal *= 1. - oil * .7;
            // Soot streaming from the burnt left engine; scrapes along the belly; snow packed low.
            float soot = smoothstep(2.8, .2, length(vec2(p.x - 4.6, (p.z - 1.5) * .45))) * smoothstep(.3, .7, qFbm(p.xz * 2.2));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008), soot); qMetal *= 1. - soot; qRough = mix(qRough, .85, soot);
            float scrape = smoothstep(-.4, -1.2, p.y) * step(abs(p.x), 1.6) * smoothstep(.45, .8, qNoise(vec2(p.x * 22., p.z * 1.2)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .075, .06), scrape * .8); qRough += scrape * .3;
            if (kind > .5) { qMetal = .1; qRough = .34 + .3 * bloom; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .34, .32), smoothstep(.72, .84, qFbm(m * 4.3)) * .7); }
          } else if (kind < 2.5) {
            qRough = .06; qMetal = .5;
            float crack = qLine(abs(qNoise(p.xz * 5.) - .5) * .25, .004) * step(6., p.z) * step(p.x, 0.);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5), crack);
          } else if (kind < 3.5) {
            qRough = .55; qMetal = .45;
            diffuseColor.rgb *= .75 + .5 * qFbm(qWorld.xz * 7.);
          } else {
            qRough = .93; qMetal = 0.;
            diffuseColor.rgb *= .7 + .5 * qFbm(vec2(qWorld.x + qWorld.y, qWorld.z) * 5.);
          }
          // Snow lying where it can: on whatever faces up, deeper in patches, blown thin elsewhere.
          float drift = qFbm(qWorld.xz * .75) + .22 * qNoise(qWorld.xz * 6.) - .1;
          float up = abs(qUp.y);
          qSnow = smoothstep(.7, .86, up) * smoothstep(.52, .62, drift + .12 * smoothstep(1., -1., p.z) * step(1.6, abs(p.x))) * step(kind, 4.5);
          if (kind > 1.5 && kind < 2.5) qSnow *= .6;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .76, .84), qSnow);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(qRough, .86, qSnow), .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = qMetal * (1. - qSnow);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // No two sheets lie quite flat: each catches the sky at its own angle.
        normal = normalize(normal + (vec3(qDent, fract(qDent * 7.), fract(qDent * 13.)) - .5) * .09 * (1. - qSnow));`)
  }
  material.customProgramCacheKey = () => 'quick-wreck'
  return material
}

// Where she touches the snow the sky cannot reach.
function contactShade() {
  const x0 = 12, x1 = 52, z0 = -68, z1 = -37, nx = 40, nz = 32
  const position = [], colour = [], index = []
  const inverse = pose.clone().invert(), p = new THREE.Vector3()
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz
    const y = shoulder(x, z) + .09
    position.push(x, y, z)
    // Distance from the body's axis and the wing's line, looking down her own up.
    p.set(x, y, z).applyMatrix4(inverse)
    const body = hypot(p.x, max(0, abs(p.z) - 9.5)) - 1.4, wingd = hypot(max(0, abs(p.x) - 13.5), p.z - .6) - 2
    const near = min(body, wingd), height = max(0, -p.y)
    colour.push(.035, .055, .13, .66 * smooth(3.2, -.6, near) * smooth(8, .5, height))
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  mesh.name = 'Quick / contact shade'
  mesh.renderOrder = 1
  return mesh
}

// Ribbons of smoke or blown snow: each a strip that faces the camera, its grain streaming along it.
// paths: [start, end, width at start, width at end, seed, how far it bows]
function ribbons(paths, { colour, opacity, speed, name, time }) {
  const steps = 22, position = [], tangent = [], data = [], index = []
  for (const [a, b, w0, w1, seed, bow] of paths) {
    const base = position.length / 3
    const point = t => a.clone().lerp(b, t).add(v(0, bow * sin(t * PI), 0))
      .add(v(-(t ** 2) * (b.y - a.y) * .35, 0, (t ** 2) * (b.y - a.y) * .18))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = point(t), d = point(min(1, t + .02)).sub(point(max(0, t - .02))).normalize()
      for (const side of [-1, 1]) {
        position.push(p.x, p.y, p.z)
        tangent.push(d.x, d.y, d.z)
        data.push(side, t, w0 + (w1 - w0) * t, seed)
      }
      if (i) {
        const q = base + (i - 1) * 2
        index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('tangent', new THREE.Float32BufferAttribute(tangent, 3))
  geometry.setAttribute('data', new THREE.Float32BufferAttribute(data, 4))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { qTime: time, colour: { value: new THREE.Color(colour) }, opacity: { value: opacity }, speed: { value: speed } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 tangent;
      attribute vec4 data;
      uniform float qTime;
      varying vec4 vData;
      void main() {
        vData = data;
        vec3 p = position;
        float t = data.y;
        p.x += sin(t * 9. - qTime * 1.3 + data.w) * t * .9;
        p.z += cos(t * 7. - qTime * 1.1 + data.w * 2.) * t * .7;
        vec3 side = normalize(cross(tangent, cameraPosition - p));
        p += side * data.x * data.z * .5;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float opacity, speed, qTime;
      varying vec4 vData;
      ${noise}
      void main() {
        float x = vData.x, t = vData.y;
        vec2 at = vec2(x * 1.7 + vData.w, t * 9. - qTime * speed);
        float grain = qFbm(at + qNoise(at * 1.7) * 1.4);
        float a = (1. - smoothstep(.25, 1., abs(x + (grain - .5) * 1.1))) * smoothstep(.22, .72, grain);
        a *= smoothstep(0., .06, t) * (1. - smoothstep(.45, 1., t));
        gl_FragColor = vec4(colour, a * opacity);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = name
  mesh.frustumCulled = false
  mesh.renderOrder = 22
  return mesh
}

// The snow glitters where a crystal happens to face the sun: a few hundred points that wink as you walk.
function glitter(random, time) {
  const position = [], seed = []
  while (seed.length < 700) {
    const x = 12 + random() * 46, z = -37 - random() * 34, y = shoulder(x, z)
    if (shoulder(x, z + .8) > y + .6 || y < ground(x, z) + .5) continue
    position.push(x, y + .04, z)
    seed.push(random())
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { qTime: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float seed;
      uniform float qTime;
      varying float shine;
      void main() {
        vec3 eye = cameraPosition - position;
        float wink = sin(dot(eye.xz, vec2(1.7, 2.3)) * (.6 + seed) + seed * 60. + qTime * .7);
        shine = pow(max(0., wink), 24.);
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
        gl_PointSize = 1. + 2. * shine;
      }`,
    fragmentShader: `
      varying float shine;
      void main() {
        gl_FragColor = vec4(1., .86, .78, shine);
        #include <colorspace_fragment>
      }`
  }))
  points.name = 'Quick / glitter'
  return points
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build({ scene }) {
  const group = new THREE.Group()
  const time = { value: 0 }
  const random = stream(19470207)
  // The station's own snow and rock, so the shoulder is the same stuff as the slope it grows from.
  const snow = /** @type {any} */ (scene.getObjectByName('Snow shelf'))?.material ?? new THREE.MeshStandardMaterial({ color: 0xdde6f2, roughness: .9 })
  group.add(snowShoulder(snow), contactShade())

  const bag = new Bag()
  const hub = airframe(bag, random)
  const local = bag.positions.length / 3
  // Set the airframe down; what she shed is built where it lies.
  const p = new THREE.Vector3(), n = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(pose)
  bag.mark()
  for (let i = 0; i < local; i++) {
    p.fromArray(bag.positions, i * 3).applyMatrix4(pose).toArray(bag.positions, i * 3)
    n.fromArray(bag.normals, i * 3).applyMatrix3(turn).toArray(bag.normals, i * 3)
  }
  spill(bag, random)
  const material = wreckMaterial()
  const wreck = new THREE.Mesh(bag.geometry(), material)
  wreck.name = 'Quick / mail plane'
  group.add(wreck)

  // The high propeller is still on its shaft, one blade bent back, and the wind ticks it round.
  const screw = new Bag()
  for (let k = 0; k < 3; k++) blade(screw, v(0, 0, 0), k * PI * 2 / 3, k ? 0 : .85)
  screw.span(v(0, 0, -.12), v(0, 0, .12), .2, 0x8a8f94, 12)
  screw.span(v(0, 0, .12), v(0, 0, .34), .11, 0x8a8f94, 10)
  const propeller = new THREE.Mesh(screw.geometry(), material)
  propeller.name = 'Quick / propeller'
  const mount = new THREE.Group()
  mount.matrixAutoUpdate = false
  mount.matrix.copy(pose).multiply(new THREE.Matrix4().makeTranslation(hub.x, hub.y, hub.z))
  mount.add(propeller)
  group.add(mount)

  // A thin black thread from the burnt engine; spindrift streaming off the lip of the shoulder.
  const burnt = world(4.9, -.1, 2.1)
  group.add(ribbons([
    [burnt, burnt.clone().add(v(-3, 17, 2)), .35, 2.6, 1.3, 0],
    [burnt.clone().add(v(.4, -.1, -.5)), burnt.clone().add(v(-1, 11, 0)), .25, 1.6, 4.1, 0]
  ], { colour: 0x14141a, opacity: .72, speed: 1.5, name: 'Quick / smoke', time }))
  const drift = []
  for (let i = 0; i < 9; i++) {
    const x = 14 + i * 5 + random() * 3, z = -41 - random() * 4 - (i % 3) * 7
    const a = v(x, shoulder(x, z) + .5, z)
    drift.push([a, a.clone().add(v(-9 - random() * 8, 1 + random() * 2, 4 + random() * 4)), .7, 2.6 + random() * 2, random() * 20, .8])
  }
  group.add(ribbons(drift, { colour: 0xf6e4e6, opacity: .34, speed: 3.6, name: 'Quick / spindrift', time }))
  group.add(glitter(random, time))

  return {
    group,
    update(t) {
      time.value = t
      // Catches, swings a third of a turn or less, catches again.
      const beat = t * .55, step = Math.floor(beat), into = beat - step
      propeller.rotation.z = (step + smooth(0, .22, into)) * .46 + .025 * sin(t * 7) * exp(-into * 6)
    }
  }
}
