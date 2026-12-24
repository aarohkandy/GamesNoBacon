// Quick match on ridge: THE MAIL PLANE IN THE ROOF. A silver twin has come down into the station's
// clock hall and is still stuck in it: nose through the roof behind the clock, red tail higher than
// everything, one wing over the north square and one down over the players at the south, her mail
// blowing across the snow. Owner: quickmaps. PLACES.md section 10. No airline marks: "R.M. 7".
// Every solid part is above 5.5 m, so nothing collides. The row is read by ridge.js.
import * as THREE from 'three'
import { ridgeSun } from '../alpine-weather.js'
import { Bag, noise, stream } from './quick-kit.js'
import { KIND, dice, flatWalls, groundSpots, litter, lowSolids } from './quick-street.js'
import { perches } from '../nights.js'

export const row = {
  fog: [0xa8b0d0, 60, 500], sky: [0x2c58a0, 0xf0b8a8], key: [0xffa890, 3.2, [-44, 20, 28]]
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const { sin, cos, PI, max, min, abs, exp, sign, hypot, sqrt } = Math
const alloy = 0xc8ccd0, tail = 0x8c1c14, dark = 0x121315, iron = 0x3a3d40, paintBlack = 0x17181a, ivory = 0xe6e0d0
// What a vertex is, for the one material that paints the whole wreck, and which part of her.
const METAL = 0, PAINT = 1, GLASS = 2, MATTE = 3, CLOTH = 4
const BODY = 0, NORTH = 1, SOUTH = 3, LOOSE = 4

const smooth = (a, b, t) => { const x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }

// ---- how she lies ----
// Nose through the hall roof, tail up to the east of the clock tower; wing tips as PLACES.md has them.
export const nose = v(-5, 7.7, 6.4)
export const tailEnd = v(10.5, 17, 5)
export const southTip = v(6, 6.7, 20)
export const northTip = v(-2, 22, -6)
const centre = nose.clone().add(tailEnd).multiplyScalar(.5)
const forward = nose.clone().sub(tailEnd).normalize()
const wingRoot = nose.clone().lerp(tailEnd, .38)
const ENGINE = 4.8
function bodyFrame() {
  const up = v(0, 1, 0).addScaledVector(forward, -forward.y).normalize()
  const left = v(0, 0, 0).crossVectors(up, forward)
  const roll = .3   // her back tipped toward the south, where most of the eyes are
  const top = up.clone().multiplyScalar(cos(roll)).addScaledVector(left, sin(roll))
  const side = left.clone().multiplyScalar(cos(roll)).addScaledVector(up, -sin(roll))
  const half = nose.distanceTo(tailEnd) / 2
  // Local x is her left, y her top, z her nose.
  return new THREE.Matrix4().makeBasis(side, top, forward.clone().multiplyScalar(half / 9.87)).setPosition(centre)
}
// A wing's own frame: x out along the span from the root, y its upper side, z toward the nose.
function wingFrame(tip, twist) {
  const span = tip.clone().sub(wingRoot).normalize()
  const chord = forward.clone().addScaledVector(span, -forward.dot(span)).normalize()
  const up = v(0, 0, 0).crossVectors(chord, span)
  if (up.y < 0) up.negate()
  up.applyAxisAngle(span, twist)
  chord.crossVectors(span, up)
  if (chord.dot(forward) < 0) chord.negate()
  return new THREE.Matrix4().makeBasis(span, up, chord).setPosition(wingRoot)
}

// ---- the aeroplane, in its own frame ----
// z along her (nose +), half width, half height, height of the section's centre.
const hullForm = [
  [-9.9, .2, .3, .66], [-9.2, .55, .65, .56], [-8, .86, .98, .42], [-6, 1.12, 1.24, .28], [-3.6, 1.36, 1.44, .12],
  [-1, 1.53, 1.6, .02], [2, 1.6, 1.66, 0], [4.8, 1.58, 1.63, 0], [6.6, 1.43, 1.47, -.04], [7.9, 1.15, 1.16, -.14],
  [8.9, .8, .78, -.24], [9.55, .46, .44, -.3], [9.85, .05, .05, -.32]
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

// Chord from 3.9 m at the root to 2 m, the tip rounded off.
const wingAt = (x, long) => {
  const out = max(0, x - 3)
  let le = 2.1 - .15 * out, te = -1.9 + .025 * out
  if (x > long - 1.1) { const k = smooth(long - 1.1, long, x); le -= k * .55; te += k * .55 }
  return { le, te, y: 0, thick: .15 - .005 * x }
}

function patchQuad(bag, a, b, c, d, hue) { bag.triangle(a, b, c, hue); bag.triangle(a, c, d, hue) }

const hole = (x, t) => x > 7.6 && x < 10.1 && t > .32 && t < .74 && sin(x * 7.3) * .09 + .5 > abs(t - .53) * 2.1

/** One wing out to `long` metres: the outer quarter red. `torn` is the one with a panel gone. */
function wing(bag, long, torn, random) {
  const stations = []
  for (let x = .6; x < long - .08; x += .34) stations.push(x)
  stations.push(long)
  const red = stations.findIndex(x => x > long * .73)
  const rings = stations.map(x => {
    const w = wingAt(x, long)
    return ring(w.le, w.te, w.thick, (z, y) => v(x, y, z))
  })
  const skip = from => torn ? (i, j) => j < chordwise.length - 1 && hole(stations[i + from] + .17, (chordwise[j] + chordwise[j + 1]) / 2) : null
  bag.loft(rings.slice(0, red + 1), () => alloy, { skip: skip(0) })
  bag.as(PAINT, () => bag.loft(rings.slice(red), () => tail, { skip: skip(red) }))
  const tip = rings.at(-1), mid = tip.reduce((a, p) => a.add(p), v(0, 0, 0)).divideScalar(tip.length)
  bag.as(PAINT, () => { for (let j = 0; j < tip.length - 1; j++) bag.triangle(tip[j], tip[j + 1], mid, tail) })
  // Aileron and flap: the gaps stand open, the flap hanging.
  const at = (x, t, side = 1, lift = 0) => {
    const w = wingAt(x, long)
    return v(x, side * foil(t) * w.thick * (w.le - w.te) + lift, w.le - (w.le - w.te) * t)
  }
  for (const side of [-1, 1]) for (let x = 2; x < long - 1.6; x += .5) bag.as(MATTE, () => bag.span(at(x, .74, side, side * .012), at(x + .5, .74, side, side * .012), .03, dark, 3))
  for (const x of [7, long - 1.5]) for (const side of [-1, 1]) bag.as(MATTE, () => bag.span(at(x, .74, side, side * .012), at(x, .99, side, side * .012), .028, dark, 3))
  patchQuad(bag, v(2.2, -.1, -1.5), v(6.8, .02, -1.35), v(6.8, -.42, -2.15), v(2.2, -.55, -2.35), alloy)
  if (!torn) return
  // Inside the hole: ribs, stringers and the spar in shadow, the skin peeled back round it.
  bag.as(MATTE, () => {
    for (let x = 7.5; x < 10.2; x += .5) {
      for (let k = 0; k < 6; k++) {
        const t0 = .3 + k * .075, t1 = t0 + .075
        bag.span(at(x, t0, .82), at(x, t1, .82), .032, 0x6d726c, 4)
        bag.span(at(x, t0, -.3), at(x, t1, -.3), .025, 0x4c514c, 3)
        if (k % 2 === 0) bag.span(at(x, t0, -.3), at(x, t1, .8), .018, 0x565b56, 3)
      }
    }
    for (const t of [.34, .53, .72]) bag.span(at(7.4, t, .5), at(10.2, t, .5), t === .53 ? .09 : .035, 0x32352f, 5)
    for (let x = 7.6; x < 10.1; x += .25) patchQuad(bag, at(x, .3, -.4), at(x + .25, .3, -.4), at(x + .25, .76, -.4), at(x, .76, -.4), 0x0b0c0c)
  })
  for (let i = 0; i < 10; i++) {
    const x = 7.6 + random() * 2.4, t = random() < .5 ? .33 : .72, a = at(x, t), b = at(x + .25 + random() * .4, t)
    const peel = a.clone().lerp(b, random()).add(v(random() * .3, .25 + random() * .55, (t < .5 ? 1 : -1) * random() * .5))
    bag.triangle(a, b, peel, alloy)
  }
}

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

function engine(bag, long) {
  const x = ENGINE, w = wingAt(x, long), y = -.22, lip = w.le + 1.9
  const hoop = (z, r, dy = 0) => Array.from({ length: 29 }, (_, i) => {
    const a = i / 28 * PI * 2
    return v(x + cos(a) * r, y + dy + sin(a) * r, z)
  })
  // Cowling, nacelle fairing back under the wing.
  bag.loft([[w.te - 1.6, .05, .34], [w.te - .5, .36, .22], [w.te + .9, .66, .08], [w.le - .6, .84, 0], [w.le + .25, .92, 0], [w.le + .45, .99, 0], [lip - .4, 1.04, 0], [lip - .08, .99, 0], [lip, .86, 0]].map(([z, r, dy]) => hoop(z, r, dy)), () => alloy)
  // A red ring round each cowling.
  bag.as(PAINT, () => bag.loft([hoop(lip - .42, 1.05), hoop(lip - .09, 1.005)], () => tail))
  bag.as(MATTE, () => {
    bag.loft([[lip, .86], [lip - .12, .76], [w.le + .35, .8]].map(([z, r]) => hoop(z, r)), (i) => i ? dark : 0x232528)
    const back = hoop(w.le + .36, .8), eye = v(x, y, w.le + .36)
    for (let i = 0; i < 28; i++) bag.triangle(eye, back[i], back[i + 1], 0x0d0e0f)
    // Nine cylinders, finned, round the crankcase.
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * PI * 2 + .2, at = r => v(x + cos(a) * r, y + sin(a) * r, lip - .36)
      bag.span(at(.17), at(.72), .1, 0x55585c, 8)
      for (let r = .26; r < .7; r += .11) bag.span(at(r), at(r + .03), .155, 0x6a6e72, 6)
      bag.span(at(.72), at(.79), .07, iron, 6)
      bag.span(v(x + cos(a + .2) * .24, y + sin(a + .2) * .24, lip - .2), at(.67).add(v(0, 0, .13)), .017, 0x86765a, 3)
    }
    bag.span(v(x, y, w.le + .4), v(x, y, lip - .02), .27, iron, 12)
    bag.span(v(x, y, lip - .02), v(x, y, lip + .26), .12, 0x8a8f94, 10)
    bag.span(v(x + .66, y - .66, w.le + .5), v(x + .86, y - .74, w.le - .5), .13, 0x3a2418, 8)
    // Cowl gills.
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * PI * 2
      bag.span(v(x + cos(a) * .99, y + sin(a) * .99, w.le + .46), v(x + cos(a) * 1.08, y + sin(a) * 1.08, w.le + .22), .024, 0x74797d, 3)
    }
  })
  return v(x, y, lip + .2)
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

// The fin: eight metres of red, rounded and swept. height -> leading and trailing edge.
const finForm = [[.7, -4.1, -9.9], [1.8, -5.5, -10.1], [3, -6.3, -10.3], [4.8, -7.2, -10.55], [6.4, -8, -10.6], [7.6, -8.7, -10.5], [8.4, -9.3, -10.25], [8.8, -9.9, -10.05]]
const finEdge = y => {
  let i = 1
  while (i < finForm.length - 1 && y > finForm[i][0]) i++
  const a = finForm[i - 1], b = finForm[i], t = min(1, max(0, (y - a[0]) / (b[0] - a[0])))
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
const finX = (y, z) => {
  const [le, te] = finEdge(y), t = min(1, max(0, (le - z) / (le - te)))
  return foil(t) * .072 * (le - te) * .85
}

function tailUnit(bag) {
  bag.as(PAINT, () => {
    bag.loft(finForm.map(([y, le, te]) => ring(le, te, .072 * .85, (z, x) => v(x, y, z))), () => tail)
    const top = finForm.at(-1)
    bag.span(v(0, top[0], top[1]), v(0, top[0], top[2]), .05, tail, 5)
    for (const side of [-1, 1]) {
      const rings = [0, 1.1, 2.5, 4, 5.1, 5.8, 6.2].map((x, i) => ring(-6.2 - x * .3 - (i > 4 ? (x - 5.1) * .6 : 0), -9.65 + x * .02 + (i > 4 ? (x - 5.1) * .4 : 0), .09, (z, y) => v(side * (x + .15), .66 + y + x * .03, z)))
      bag.loft(rings, () => tail)
    }
  })
  // Rudder hinge.
  for (let y = 1.4; y < 8; y += .5) {
    const hinge = k => finEdge(k)[1] + 1.4 - .1 * max(0, k - 4)
    for (const s of [-1, 1]) bag.as(MATTE, () => bag.span(v(s * (finX(y, hinge(y)) + .008), y, hinge(y)), v(s * (finX(y + .5, hinge(y + .5)) + .008), y + .5, hinge(y + .5)), .03, dark, 3))
  }
  // "R.M. 7" across the fin in white, a metre tall.
  bag.as(PAINT, () => {
    for (const s of [-1, 1]) {
      const z0 = s > 0 ? -7.35 : -10.0
      lettering(bag, 'R.M. 7', 1.05, (u, up) => { const z = z0 - s * u * .78, y = 3.5 + up; return v(s * (finX(y, z) + .02), y, z) }, ivory)
    }
  })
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
    // Belly and nose crumpled where they struck.
    const hit = max(0, -sin(a)) * smooth(3, 9, z)
    p.y += hit * (.3 + .12 * sin(z * 6 + a * 9))
    p.x *= 1 + hit * .09 * sin(z * 9 + a * 5)
    return p
  }))
  const inDoor = (z, a) => z > -4.8 && z < -2.6 && a > -.55 && a < .55
  const inRent = (z, a) => hypot((z - 4.2) / 1.0, (a - 4.3) / .6) + .22 * sin(z * 8 + a * 11) < 1
  bag.loft(rings, () => alloy, {
    closed: true, skip: (i, j) => {
      const z = zs[i] + .21, a = (j + .5) / angles * PI * 2
      return inDoor(z, a > PI ? a - PI * 2 : a) || inRent(z, a)
    }
  })
  // What shows through the holes: dark, frames and stringers.
  bag.as(MATTE, () => {
    const inner = zs.map(z => Array.from({ length: angles }, (_, j) => { const s = section(z); const a = j / angles * PI * 2; return v(cos(a) * s.w * .86, s.y + sin(a) * s.h * .86, z) }))
    bag.loft(inner.slice(8, 38), () => 0x0c0d0e, { closed: true })
    for (let z = -4.6; z <= 5; z += .55) {
      for (let k = 0; k < 24; k++) {
        const a = k / 24 * PI * 2, b = (k + 1) / 24 * PI * 2, mid = (a + b) / 2
        if (inRent(z, mid) || inDoor(z, mid > PI ? mid - PI * 2 : mid)) bag.span(skin(z, a, -.09), skin(z, b, -.09), .035, 0x747a70, 4)
      }
    }
  })
  for (let i = 0; i < 14; i++) {
    // Torn skin curled out from the edge of the rent.
    const t = i / 14 * PI * 2 + random() * .3, edge = k => [4.2 + cos(k), 4.3 + .6 * sin(k)]
    const [z0, a0] = edge(t - .18), [z1, a1] = edge(t + .18), [z2, a2] = edge(t)
    bag.triangle(skin(z0, a0, .01), skin(z1, a1, .01), skin(z2 + (random() - .5) * .7, a2 + (random() - .5) * .5, .15 + random() * .55), alloy)
  }
  bag.as(PAINT, () => {
    patch(bag, 7.95, 9.25, .95, PI - .95, paintBlack, .024, 4, 6)          // anti-dazzle panel
    patch(bag, 4.7, 5.75, 0, PI * 2, tail, .022, 3, 40)                    // the red band behind the nose
    // "R.M. 7" along her flank below the windows, both sides.
    lettering(bag, 'R.M. 7', .95, (u, up) => skin(2.6 - u, -.55 + (up - .2) * .52, .03), paintBlack)
    lettering(bag, 'R.M. 7', .95, (u, up) => skin(-1.6 + u, PI + .55 - (up - .2) * .52, .03), paintBlack)
  })
  // Flight deck glazing and the cabin's row of windows, each in its frame.
  const pane = (z0, z1, a0, a1) => {
    bag.as(MATTE, () => patch(bag, z0 - .08, z1 + .08, a0 - .045, a1 + .045, 0x46494c, .014))
    bag.as(GLASS, () => patch(bag, z0, z1, a0, a1, 0x10181f, .034))
  }
  for (const [a, b] of [[1.0, 1.5], [1.64, 2.14]]) pane(7.3, 7.95, a, b)
  for (const [a, b] of [[.36, .9], [2.24, 2.78]]) { pane(6.55, 7.3, a, b); pane(5.9, 6.4, a, b) }
  for (const z of [-2.1, -1.05, 0, 1.05, 2.1, 3.15, 3.9]) for (const s of [0, 1]) pane(z, z + .55, s ? PI - .5 : .16, s ? PI - .16 : .5)
  // Aerials: mast and wire to the fin, pitot.
  bag.as(MATTE, () => {
    const m = skin(5.4, PI / 2), head = m.clone().add(v(0, 1.1, -.2))
    bag.span(m, head, .04, iron, 5)
    bag.span(head, v(0, 8.6, -9.7), .01, dark, 3)
  })
  tailUnit(bag)
}

// ---- what she shed ----
function sack(bag, at, turn, long, hue, random) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - .5) * .4, turn, (random() - .5) * .4))
  const rings = [[-.5, .05], [-.46, .24], [-.3, .31], [0, .33], [.24, .28], [.38, .16], [.44, .06], [.52, .1], [.56, .02]].map(([t, r]) =>
    Array.from({ length: 9 }, (_, j) => {
      const a = j / 9 * PI * 2, lump = 1 + .16 * sin(a * 3 + t * 11) * sin(t * 7 + j)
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

// The hall roof she came through: snow caps lie at 7.1 m over x +-8.7, z -4.7..7.7.
const ROOF = 7.1
function breakage(bag, random) {
  const timber = [0x8a6648, 0x74543a, 0x9c7a56, 0xb08e66]
  const beam = (a, b, w) => {
    bag.span(a, b, w, timber[Math.floor(random() * 4)], 4)
    // Splintered ends, pale where the wood is newly broken.
    for (const [end, from] of [[a, b], [b, a]]) {
      if (random() < .4) continue
      const out = end.clone().sub(from).normalize()
      for (let k = 0; k < 3; k++) {
        const side = v(random() - .5, random() - .5, random() - .5).multiplyScalar(w * 1.6)
        bag.triangle(end.clone().add(side), end.clone().sub(side), end.clone().addScaledVector(out, .2 + random() * .45), 0xd0b48a)
      }
    }
  }
  const hole = v(nose.x + .5, ROOF + .03, nose.z - .2)
  // The hole itself: black, ragged, where the rafters were.
  bag.as(MATTE, () => {
    const rim = Array.from({ length: 18 }, (_, i) => {
      const a = i / 18 * PI * 2, r = 2 + random() * 1.1
      return v(hole.x + cos(a) * r * 1.15, ROOF + .04 + random() * .03, min(7.65, hole.z + sin(a) * r * .9))
    })
    for (let i = 0; i < 18; i++) bag.triangle(hole, rim[i], rim[(i + 1) % 18], 0x0a0807)
  })
  bag.as(CLOTH, () => {
    // Rafters and boards heaved up round the hole.
    for (let i = 0; i < 30; i++) {
      const a = random() * PI * 2, r = 1.6 + random() * 1.3
      const foot = v(hole.x + cos(a) * r, ROOF + .05, min(7.5, hole.z + sin(a) * r * .85))
      const rise = .5 + random() * random() * 2.6
      const head = foot.clone().add(v(cos(a) * (.4 + random() * 1.1), rise, min(.5, sin(a) * (.4 + random() * .8))))
      beam(foot, head, .07 + random() * .09)
    }
    // And flung over the rest of the roof.
    for (let i = 0; i < 30; i++) {
      const x = -8.3 + random() * 12, z = -3.8 + random() * 11, turn = random() * PI, long = .7 + random() * 2.2
      const a = v(x, ROOF + .1 + random() * .15, z)
      beam(a, a.clone().add(v(cos(turn) * long, (random() - .3) * .5, sin(turn) * long * .5)), .045 + random() * .07)
    }
    for (let i = 0; i < 90; i++) {
      const x = -8.4 + random() * 13, z = -4 + random() * 11.4, a = random() * PI, w = .16 + random() * .14, tip = (random() - .5) * .5
      const corner = (u, t) => v(x + cos(a) * u * w - sin(a) * t * w * 1.5, ROOF + .08 + u * tip * w, z + sin(a) * u * w + cos(a) * t * w * 1.5)
      patchQuad(bag, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), [0x3a4048, 0x2c3138, 0x4a4f56][i % 3])
    }
    // The clock tower, where she went through its side: boards burst outward from both walls.
    for (const side of [-1, 1]) for (let i = 0; i < 16; i++) {
      const foot = v(side * 2, 8.6 + random() * 1.4, 4.4 + random() * 3)
      beam(foot, foot.clone().add(v(side * (.3 + random() * 1.5), (random() - .35) * 1.3, (random() - .5) * 1.2)), .05 + random() * .06)
    }
  })
  // Mail sacks thrown over the roof.
  bag.as(CLOTH, () => {
    for (let i = 0; i < 40; i++) {
      const near = i < 24
      const x = near ? -8 + random() * 7 : -7.8 + random() * 15.6
      const z = near ? 2 + random() * 5.6 : -3.8 + random() * 11.4
      if (abs(x) < 2.6 && z > 3.6) continue
      sack(bag, v(x, ROOF + .2, z), random() * 6, .85 + random() * .45, [0x8d8064, 0x6f6650, 0x4f5660, 0x9a8c6a][i % 4], random)
    }
    for (let i = 0; i < 9; i++) crate(bag, v(-7.5 + random() * 5, ROOF + .3, -1 + random() * 8), v(.7 + random() * .5, .5 + random() * .3, .55 + random() * .4), random() * 6, (random() - .5) * .8, i % 2 === 0, random)
  })
}

// Letters and postcards: some lie in the snow, the rest tumble from the cargo door across the square.
function mail(random, time, door) {
  const flying = 150, lying = 110
  const position = [], corner = [], seed = [], index = []
  for (let i = 0; i < flying + lying; i++) {
    const still = i >= flying
    const at = still
      // The square south of the hall, and its own roof.
      ? i % 4 ? v(-8 + random() * 18, .045 + random() * .01, 9 + random() * 20) : v(-8 + random() * 16, ROOF + .12, -3 + random() * 10)
      : door
    const s = [random(), random(), random(), still ? 2 + random() : random()]
    for (const [u, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      position.push(at.x, at.y, at.z)
      corner.push(u, t)
      seed.push(...s)
    }
    const q = i * 4
    index.push(q, q + 1, q + 2, q, q + 2, q + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2))
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { qTime: time }, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec2 corner;
      attribute vec4 seed;
      uniform float qTime;
      varying vec2 vCorner;
      varying float vShade, vKind;
      void main() {
        vCorner = corner;
        vKind = fract(seed.x * 7.);
        vec2 size = vec2(.17, .115) * (.8 + .5 * seed.z);
        vec3 p = position, ex = vec3(1, 0, 0), ey = vec3(0, 0, 1);
        if (seed.w >= 2.) {
          float a = seed.w * 37.;
          ex = vec3(cos(a), 0., sin(a)); ey = vec3(-sin(a), 0., cos(a));
          vShade = .8;
        } else {
          float life = fract(qTime * (.038 + .03 * seed.x) + seed.y);
          float swing = sin(qTime * (1.3 + seed.z * 2.) + seed.w * 30.);
          p.x += (seed.z - .55) * 19. * life + swing * .9 * life;
          p.z += (4. + seed.x * 24.) * life + cos(qTime * 1.7 + seed.y * 20.) * .5;
          // Carried up off the roof, then down to the snow.
          p.y = max(.05, mix(position.y + (seed.w - .5) * 2., .05, pow(life, 1.35 + seed.x)) + 2.6 * sin(life * 3.14) * seed.w + swing * .25);
          float spin = qTime * (2. + 3.5 * seed.y) + seed.z * 9., tilt = qTime * (1.3 + 2. * seed.z) + seed.x * 7.;
          if (p.y < .09) { spin = seed.z * 9.; tilt = 0.; }
          ex = vec3(cos(spin), 0., sin(spin));
          ey = vec3(-sin(spin) * cos(tilt), sin(tilt), cos(spin) * cos(tilt));
          vShade = .7 + .45 * abs(cos(tilt));
        }
        p += ex * corner.x * size.x + ey * corner.y * size.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 vCorner;
      varying float vShade, vKind;
      void main() {
        vec3 paper = vKind < .55 ? vec3(.72, .66, .55) : vKind < .8 ? vec3(.8, .8, .77) : vec3(.55, .39, .22);
        // Three lines of an address and a red stamp.
        float line = step(abs(fract(vCorner.y * 2.4 + .5) - .5), .09) * step(abs(vCorner.x + .1), .55) * step(vCorner.y, .35) * step(-.7, vCorner.y);
        float stamp = step(.5, vCorner.x) * step(vCorner.x, .85) * step(.3, vCorner.y) * step(vCorner.y, .8);
        paper = mix(paper, vec3(.08, .09, .14), line * .75);
        paper = mix(paper, vec3(.5, .05, .04), stamp);
        gl_FragColor = vec4(paper * vShade * vec3(.9, .82, .84), 1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = 'Quick / letters'
  mesh.frustumCulled = false
  return mesh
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

function wreckMaterial() {
  const material = new THREE.MeshStandardMaterial({
    name: 'Quick / wreck', vertexColors: true, roughness: .32, metalness: .85, side: THREE.DoubleSide,
    envMap: surroundings(), envMapIntensity: 1
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float kind;
        attribute vec4 own;
        varying float qKind;
        varying vec4 qOwn;
        varying vec3 qWorld, qUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        qKind = kind; qOwn = own;
        qWorld = (modelMatrix * vec4(position, 1.)).xyz;
        qUp = normalize(mat3(modelMatrix) * objectNormal);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float qKind;
        varying vec4 qOwn;
        varying vec3 qWorld, qUp;
        float qRough, qMetal, qSnow, qDent;
        ${noise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float kind = floor(qKind + .5), part = floor(qOwn.w + .5);
          vec3 p = qOwn.xyz;
          bool wing = part == 1. || part == 3.;
          // Sheets about 1.15 m by .62 m: a wing by span and chord, a body by length and girth.
          vec2 m = wing ? p.xz : abs(p.x) < .45 && p.y > 1.7 ? p.zy : vec2(p.z, atan(p.y, p.x) * 1.55);
          vec2 sheet = vec2(1.15, .62);
          vec2 id = floor(m / sheet), in_ = fract(m / sheet);
          qRough = .3; qMetal = .85; qDent = .5;
          if (kind < 1.5 && part < 3.5) {
            float ex = min(in_.x, 1. - in_.x) * sheet.x, ey = min(in_.y, 1. - in_.y) * sheet.y;
            float joint = qLine(min(ex, ey), .008);
            // A row of rivets beside every joint, 7 cm apart.
            float rx = abs(fract(m.x / .07) - .5) * .07, ry = abs(fract(m.y / .07) - .5) * .07;
            float rivet = max(qLine(length(vec2(rx, ey - .045)), .014), qLine(length(vec2(ry, ex - .045)), .014));
            float tone = qHash(id + 4.);
            if (kind < .5) diffuseColor.rgb *= .8 + .34 * tone;
            else diffuseColor.rgb *= .92 + .14 * tone;
            diffuseColor.rgb *= 1. - .48 * joint - .4 * rivet;
            qRough += (qHash(id + 9.) - .5) * .18 + rivet * .2;
            qDent = tone;
            float scratch = smoothstep(.74, .9, qNoise(vec2(p.z * 1.4, m.y * 70.)));
            float bloom = smoothstep(.5, .85, qFbm(m * 1.6 + 2.));
            diffuseColor.rgb *= 1. - .14 * bloom; qRough += bloom * .22 - scratch * .1;
            if (wing) {
              // Oil from the engines, drawn back over the wing by the slipstream; exhaust soot on one.
              float side = abs(p.x - ${ENGINE.toFixed(2)});
              float oil = (1. - smoothstep(.4, 1.5, side + .5 * qNoise(vec2(p.x * 5., p.z * .7)))) * smoothstep(2.6, .6, p.z) * smoothstep(-3.4, -.5, p.z);
              oil *= smoothstep(.25, .75, qFbm(vec2(p.x * 9., p.z * .9)));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .008, .005), oil * .85);
              qRough = mix(qRough, .16, oil); qMetal *= 1. - oil * .7;
              float soot = step(2.5, part) * smoothstep(2.6, .2, length(vec2(p.x - ${ENGINE.toFixed(2)}, (p.z + .5) * .5))) * smoothstep(.3, .7, qFbm(p.xz * 2.2));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008), soot); qMetal *= 1. - soot; qRough = mix(qRough, .85, soot);
            } else if (part < .5) {
              // Grime under the belly, scraped and dented toward the nose.
              float belly = smoothstep(-.3, -1.3, p.y);
              diffuseColor.rgb *= 1. - .35 * belly * qFbm(p.zx * vec2(.8, 3.));
              float scrape = belly * smoothstep(.45, .8, qNoise(vec2(p.x * 22., p.z * 1.2))) * smoothstep(1., 7., p.z);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .075, .06), scrape * .8); qRough += scrape * .3;
            }
            if (kind > .5) { qMetal = .08; qRough = .36 + .3 * bloom; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .34, .32), smoothstep(.74, .86, qFbm(m * 4.3)) * .65); }
          } else if (kind < 2.5 && part < 3.5) {
            qRough = .06; qMetal = .55;
          } else if (kind < 3.5) {
            qRough = .55; qMetal = part > 3.5 ? .1 : .45;
            diffuseColor.rgb *= .75 + .5 * qFbm(qWorld.xz * 7.);
          } else {
            qRough = .9; qMetal = 0.;
            diffuseColor.rgb *= .7 + .55 * qFbm(vec2(qWorld.x + qWorld.y, qWorld.z) * 5.);
          }
          // Snow: a little lies on her where she faces up, more on what she broke.
          float drift = qFbm(qWorld.xz * .75) + .22 * qNoise(qWorld.xz * 6.) - .1;
          float thick = part > 3.5 ? .46 : .68;
          qSnow = smoothstep(.72, .9, abs(qUp.y)) * smoothstep(thick, thick + .08, drift) * step(kind, 4.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .76, .84), qSnow);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(qRough, .86, qSnow), .05, 1.);')
      // The sky fills her where the sun does not reach: red paint keeps its red in shade.
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (floor(qKind + .5) == 1. ? .32 : .07) * (1. - qSnow) * (floor(qOwn.w + .5) < 3.5 ? 1. : .4);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = qMetal * (1. - qSnow);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // No two sheets lie quite flat: each catches the sky at its own angle.
        normal = normalize(normal + (vec3(qDent, fract(qDent * 7.), fract(qDent * 13.)) - .5) * .08 * (1. - qSnow));`)
  }
  material.customProgramCacheKey = () => 'quick-wreck'
  return material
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

/** Set a part built in its own frame into the world, remembering where each vertex was on it. */
function place(bag, own, from, matrix, part) {
  bag.mark()
  const to = bag.positions.length / 3
  const p = new THREE.Vector3(), n = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(matrix)
  for (let i = from; i < to; i++) {
    p.fromArray(bag.positions, i * 3)
    own.push(p.x, p.y, p.z, part)
    p.applyMatrix4(matrix).toArray(bag.positions, i * 3)
    n.fromArray(bag.normals, i * 3).applyMatrix3(turn).normalize().toArray(bag.normals, i * 3)
  }
  // A mirrored frame turns every face inside out.
  if (matrix.determinant() < 0) {
    for (let k = 0; k < bag.indices.length; k += 3) {
      if (bag.indices[k] < from || bag.indices[k] >= to) continue
      const swap = bag.indices[k + 1]
      bag.indices[k + 1] = bag.indices[k + 2]
      bag.indices[k + 2] = swap
    }
  }
}
function finish(bag, own, material, name) {
  const geometry = bag.geometry()
  geometry.setAttribute('own', new THREE.Float32BufferAttribute(own, 4))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function streets(scene, boxes, ground) {
  const random = dice(1947), items = []
  const pick = (a, b) => a + random() * (b - a)
  for (const p of flatWalls(scene, perches(boxes, { height: [.9, 2.3], every: 4.5, chance: .75, seed: 5 }), { limit: 30, key: 'ridge', wide: .3, tall: .25 })) items.push({ kind: KIND.letter, ...p, size: pick(.3, .45), aspect: 1.3 })
  for (const c of lowSolids(boxes).slice(0, 70)) {
    items.push({ kind: KIND.letter, x: c.x + pick(-.3, .3) * c.w, y: c.y + c.h + .02, z: c.z + pick(-.3, .3) * c.d, size: pick(.3, .4), turn: random() * 6.28, aspect: 1.3 })
    items.push({ kind: KIND.splinter, x: c.x + pick(-.4, .4) * c.w, y: c.y + c.h + .02, z: c.z + pick(-.4, .4) * c.d, size: pick(.12, .2), turn: random() * 6.28, aspect: 2.4 })
  }
  for (const [i, p] of groundSpots({ boxes, ground, count: 240, seed: 31, west: -35 }).entries()) {
    items.push(i % 6 ? { kind: KIND.letter, ...p, y: p.y + .03, size: pick(.28, .42), turn: random() * 6.28, aspect: 1.3 } : { kind: KIND.splinter, ...p, y: p.y + .03, size: pick(.12, .2), turn: random() * 6.28, aspect: 2.4 })
  }
  return items
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
/** @param {{ scene?: any, b?: { ground?: (x: number, z: number) => number }, boxes?: any[] }} [ctx] */
export function build({ scene, b, boxes = [] } = {}) {
  const group = new THREE.Group()
  const time = { value: 0 }
  const random = stream(19470207)
  const material = wreckMaterial()

  // ---- the aeroplane ----
  const bag = new Bag(), own = []
  const body = bodyFrame()
  airframe(bag, random)
  place(bag, own, 0, body, BODY)
  const wings = [{ tip: northTip, frame: wingFrame(northTip, .42), part: NORTH }, { tip: southTip, frame: wingFrame(southTip, -.55), part: SOUTH }].map(({ tip, frame, part }) => {
    const long = tip.distanceTo(wingRoot), from = bag.positions.length / 3
    wing(bag, long, part === NORTH, random)
    bag.as(PAINT, () => lettering(bag, 'R.M. 7', 1.5, (u, up) => {
      const x = long * .7 - u, w = wingAt(x, long), z = -.85 + up, t = (w.le - z) / (w.le - w.te)
      return v(x, foil(t) * w.thick * (w.le - w.te) + .025, z)
    }, paintBlack))
    const hub = engine(bag, long)
    // The southern propeller folded back by the landing.
    if (part === SOUTH) bag.as(METAL, () => { for (let k = 0; k < 3; k++) blade(bag, hub, k * PI * 2 / 3 + .5, k ? .95 : .2) })
    place(bag, own, from, frame, part)
    return { frame, hub }
  })
  // She hangs from her nose: the whole of her nods half a degree on what is left of the roof.
  const plane = new THREE.Group(), hung = new THREE.Group()
  plane.name = 'Quick / mail plane, nodding'
  plane.position.copy(nose)
  hung.position.copy(nose).negate()
  plane.add(hung)
  hung.add(finish(bag, own, material, 'Quick / mail plane'))
  group.add(plane)

  // The free propeller on the high wing, one blade bent back; the wind ticks it round.
  const screw = new Bag(), screwOwn = []
  for (let k = 0; k < 3; k++) blade(screw, v(0, 0, 0), k * PI * 2 / 3, k ? 0 : .85)
  screw.span(v(0, 0, -.14), v(0, 0, .14), .25, 0x8a8f94, 12)
  screw.span(v(0, 0, .14), v(0, 0, .42), .14, 0x8a8f94, 10)
  screw.mark()
  for (let i = 0; i < screw.positions.length; i += 3) screwOwn.push(screw.positions[i], screw.positions[i + 1], screw.positions[i + 2], NORTH)
  const propeller = finish(screw, screwOwn, material, 'Quick / propeller')
  const mount = new THREE.Group()
  mount.matrixAutoUpdate = false
  const north = wings[0]
  mount.matrix.copy(north.frame).multiply(new THREE.Matrix4().makeTranslation(north.hub.x, north.hub.y, north.hub.z))
  mount.add(propeller)
  hung.add(mount)

  // ---- what she broke and shed ----
  const loose = new Bag(), looseOwn = []
  breakage(loose, random)
  loose.mark()
  for (let i = 0; i < loose.positions.length; i += 3) looseOwn.push(loose.positions[i], loose.positions[i + 1], loose.positions[i + 2], LOOSE)
  group.add(finish(loose, looseOwn, material, 'Quick / wreckage'))

  // What of her reaches every street: letters pinned against the walls and lying in the snow,
  // splinters of the hall, a few mail sacks half buried. Low, flat, no collision.
  group.add(litter(streets(scene, boxes, b?.ground), 'Quick / litter'))
  const spill = new Bag(), spillOwn = [], spot = random
  spill.as(CLOTH, () => {
    for (const [i, p] of groundSpots({ boxes, ground: b?.ground, count: 9, seed: 29, pad: 1.6 }).entries()) {
      sack(spill, v(p.x, p.y - .02, p.z), spot() * 6, .36 + spot() * .14, [0x6a6048, 0x5a5242, 0x434a52, 0x6e6450][i % 4], spot)
    }
  })
  spill.mark()
  for (let i = 0; i < spill.positions.length; i += 3) spillOwn.push(spill.positions[i], spill.positions[i + 1], spill.positions[i + 2], LOOSE)
  group.add(finish(spill, spillOwn, material, 'Quick / litter sacks'))
  group.add(mail(random, time, v(1.7, 0, -3.7).applyMatrix4(body)))

  // Black smoke out of the roof and off the southern engine; spindrift off the roof's edge.
  const burnt = v(ENGINE, .7, -.4).applyMatrix4(wings[1].frame)
  const roof = v(nose.x - .6, ROOF + .4, nose.z - 1)
  group.add(ribbons([
    [roof, roof.clone().add(v(-3, 17, -1)), 1, 4.6, 1.3, 0],
    [roof.clone().add(v(.9, 0, -.5)), roof.clone().add(v(1, 13, -3)), .7, 3, 4.1, 0],
    [burnt, burnt.clone().add(v(-2, 11, 0)), .4, 2.4, 7.7, 0]
  ], { colour: 0x14141a, opacity: .78, speed: 1.5, name: 'Quick / smoke', time }))
  const drift = []
  for (let i = 0; i < 8; i++) {
    const a = v(-7 + i * 2.1 + random(), ROOF + .25, -3.5 + random() * 2)
    drift.push([a, a.clone().add(v(-5 - random() * 6, .8 + random() * 1.6, 3 + random() * 3)), .3, 1.1 + random() * 1.4, random() * 20, .5])
  }
  group.add(ribbons(drift, { colour: 0xf6e4e6, opacity: .3, speed: 3.4, name: 'Quick / spindrift', time }))

  const nodAxis = v(1, 0, 0).applyMatrix4(body).sub(centre).normalize()
  return {
    group,
    update(t) {
      time.value = t
      plane.quaternion.setFromAxisAngle(nodAxis, .0087 * sin(t * .9) * (.6 + .4 * sin(t * .23)))
      // Catches, swings a third of a turn or less, catches again.
      const beat = t * .55, step = Math.floor(beat), into = beat - step
      propeller.rotation.z = (step + smooth(0, .22, into)) * .46 + .025 * sin(t * 7) * exp(-into * 6)
    }
  }
}
