// The floor of the port: setts between flagged footways with granite kerbs, gutters that hold the night's
// rain (weathering.js), crane and wagon rails let into the stones, and what a morning's work drops. All of it is flush.
import { boxes, sites } from '../shared/arena.js'

const PI = Math.PI
const setts = [0xd0beaa, 0xe1cbb0, 0xdccbb3, 0xe5d7be, 0xddc9b2]
const flag = [0xcfc6b2, 0xbdb5a4, 0xd8cdb6, 0xb2ac9e], granite = [0xb4ada0, 0xa29c92, 0xc0b8a8]

export function layStreets(frame, atlas, grime, low) {
  const world = frame(0, 0)
  let seed = 7741
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const pick = list => list[Math.floor(rnd() * list.length)]
  const taken = (x, z, skip, margin = 0) => Math.abs(x) > 36 || Math.abs(z) > 36 ||
    boxes.some(b => b !== skip && !b.y && Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin)

  function pad(x0, z0, x1, z1, tone) {
    world.top((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, z1 - z0, setts[tone], 'paving')
  }
  pad(-37, -37, -27, 37, 0)
  pad(-27, -37, -14, 37, 2)
  pad(-14, -37, 14, -21, 1)
  pad(-14, -21, 14, 15, 2)
  pad(-14, 15, 14, 37, 3)
  pad(14, -37, 37, -6, 1)
  pad(14, -6, 37, 37, 4)

  // Something lying flat on the stones, turned any way.
  function lay(tile, x, z, w, d, turn = rnd() * PI * 2, y = .012) {
    const [l, b, r, , , t] = grime[tile]
    const c = Math.cos(turn), s = Math.sin(turn)
    const p = (u, v) => [x + u * c + v * s, y + rnd() * .0006, z - u * s + v * c]
    world.quad('grime', 0xffffff, p(-w / 2, d / 2), p(w / 2, d / 2), p(w / 2, -d / 2), p(-w / 2, -d / 2), [l, b, r, b, r, t, l, t])
  }

  // Footway, kerb and gutter along every house front.
  for (const [n, b] of boxes.entries()) {
    if (b.kind !== 'house' || b.y) continue
    for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const x = b.x + nx * b.w / 2, z = b.z + nz * b.d / 2
      const f = frame(x, z, nx, nz)
      // North and south fronts run on round the corners.
      const span = nx ? b.d : b.w + 1.9
      // Where two footways meet at a corner, one laps over the other.
      const lift = n * .00011 + (nx ? .0055 : 0)
      for (let u = -span / 2; u < span / 2 - .05;) {
        let w = .55 + rnd() * .55
        if (span / 2 - u - w < .4) w = span / 2 - u
        const um = u + w / 2
        u += w
        const [cx, , cz] = f.p(um, 0, .5)
        if (taken(cx, cz, b) || sites.some(s => Math.hypot(cx - s.x, cz - s.z) < s.r + .1)) continue
        const top = .025 + lift + rnd() * .004
        f.top(um, top, .41, w - .018, .8 - rnd() * .02, pick(flag), 'flags')
        f.top(um, .034 + lift, .875, w - .012, .14, pick(granite), 'stone')
        f.face(um, .018 + lift / 2, .945, w - .012, .033 + lift, 0x7a756c, 'stone')
        // Gutter setts laid lengthwise, dark with water.
        const [a, c] = [f.p(um - w / 2, .004 + lift, 1.23), f.p(um + w / 2, .004 + lift, 1.23)]
        const along = (um - w / 2) / 2, on = (um + w / 2) / 2
        f.quad('gutter', 0x8a847a, a, c, f.p(um + w / 2, .004 + lift, .945), f.p(um - w / 2, .004 + lift, .945), [0, along, 0, on, .15, on, .15, along])
      }
    }
  }

  // Rails in the setts: the quay crane's road, the wagon line into the bonded store, and their turntable.
  function rail(x0, z0, x1, z1) {
    const length = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(length / .9)
    const dx = (x1 - x0) / length, dz = (z1 - z0) / length
    for (let i = 0; i < n; i++) {
      const t0 = i / n * length, t1 = (i + 1) / n * length - .004
      const mx = x0 + dx * (t0 + t1) / 2, mz = z0 + dz * (t0 + t1) / 2
      if (taken(mx, mz, null, .02)) continue
      const q = (from, to, y, color, kind) => {
        const p = (t, o) => [x0 + dx * t - dz * o, y, z0 + dz * t + dx * o]
        world.quad(kind, color, p(t0, to), p(t1, to), p(t1, from), p(t0, from))
      }
      q(-.034, .034, .019, 0xb8b4ac, 'rail')
      q(.034, .085, .0135, 0x3a3430, 'flat')
      q(-.075, -.034, .0145, 0x6a4a34, 'metal')
    }
  }
  const gauge = (x, z0, z1) => { rail(x - .72, z0, x - .72, z1); rail(x + .72, z0, x + .72, z1) }
  gauge(-33.4, -8, 30)
  gauge(-22.2, 5, 26.4)
  rail(-31, 27.3, -23.8, 27.3)
  rail(-31, 28.74, -23.8, 28.74)
  rail(-20.6, 27.3, 3, 27.3)
  rail(-20.6, 28.74, 3, 28.74)
  {
    const x = -22.2, z = 28.02, r = 1.55
    const p = (a, rr, y) => [x + Math.cos(a) * rr, y, z - Math.sin(a) * rr]
    for (let i = 0; i < 28; i++) {
      const a = i * PI / 14, b = (i + 1) * PI / 14
      world.quad('metal', i % 2 ? 0x6a6258 : 0x585048, p(a, 0, .011), p(a, r - .1, .011), p(b, r - .1, .011), p(b, 0, .011))
      world.quad('rail', 0x8a867e, p(a, r - .1, .015), p(a, r, .015), p(b, r, .015), p(b, r - .1, .015))
    }
    for (const o of [-.72, .72]) {
      for (const [ax, az] of [[1, 0], [0, 1]]) {
        const q = (t, s, y) => [x + ax * t + az * s, y, z + az * t + ax * s]
        world.quad('rail', 0xb8b4ac, q(-1.3, o + .034, .019), q(1.3, o + .034, .019), q(1.3, o - .034, .019), q(-1.3, o - .034, .019))
      }
    }
  }

  function drain(x, z, horizontal) {
    const f = frame(x, z, horizontal ? 0 : 1, horizontal ? 1 : 0)
    f.top(0, .012, 0, 1.02, .5, 0x8a8478, 'stone')
    f.top(0, .0135, 0, .86, .34, 0x1c1c1c, 'flat')
    for (let i = -5; i <= 5; i++) f.top(i * .076, .0155, 0, .03, .34, 0x6a5e50, 'metal')
  }
  for (const [x, z, h] of [
    [-8, 26, 0], [11, 26, 0], [-32, 6, 1], [-8, -28, 0], [-9, -7, 1], [6, -4, 1],
    [26.75, 6, 0], [9, 14, 1], [12, 3, 0], [29, -17, 1], [-19.6, -15, 0], [-24, 21, 1], [21, 20, 0]
  ]) drain(x, z, h)
  for (const [x, z] of [[-6, 26], [7.45, -25], [7.3, 10.15], [-11.45, -11.2], [-28.44, -16.2], [28.4, -3.1]]) {
    world.top(x, .018, z, .76, .76, 0xb3aba0, 'graphics', atlas.hatch)
  }

  // Straw off the carts, what the horses left, torn bills.
  for (const [x, z] of [[-9.5, 23.4], [12, 25], [-19, 27.5], [9.6, -5.6], [-12.4, -15], [27.5, 8], [-30, 12], [3, 29.6], [-23, 8.5], [16, -29.6]]) {
    if (!taken(x, z)) lay('straw', x, z, 1.7 + rnd(), 1 + rnd() * .6)
  }
  for (const [x, z] of [[-1.2, 25.8], [-22.6, 22], [1.8, -2.6], [24.8, 22.5], [-29, -5.5]]) if (!taken(x, z)) lay('dung', x, z, .62, .4)
  for (let i = 0; i < (low ? 40 : 130); i++) {
    const x = rnd() * 70 - 35, z = rnd() * 70 - 35
    if (taken(x, z, null, .1)) continue
    const kind = rnd()
    if (kind < .5) lay('straw', x, z, .6 + rnd() * .6, .4 + rnd() * .4)
    else lay('paper', x, z, .7, .45)
  }

  // The survey crew painted paired chevrons over the pavers at each fork.
  // Keeping the same stone coordinates carries the grout through the paint.
  // Limewash bright: in a darker tint they read as stray bars of shadow on the setts.
  function chevrons(x, z, nx, nz, color) {
    const mark = frame(x, z, nx, nz)
    for (const offset of [-.22, .22]) {
      const p = (u, v) => mark.p(u, .011, offset + v)
      mark.quad('paving', color, p(-.54, -.08), p(0, .23), p(0, .057), p(-.54, -.253))
      mark.quad('paving', color, p(0, .23), p(.54, -.08), p(.54, -.253), p(0, .057))
    }
  }
  const jetty = 0xf2b48a, atrium = 0x9fd6da
  for (const z of [25.64, -25.84]) {
    chevrons(-2.65, z, -1, 0, jetty)
    chevrons(2.65, z, 1, 0, atrium)
  }
  chevrons(-23.26, 23.36, 0, -1, jetty)
  chevrons(18.27, 10.25, 0, -1, atrium)
}
