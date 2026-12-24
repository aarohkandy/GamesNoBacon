// The one thing you know each place by, from its own story. Nothing here collides or stands on a walked
// route. The Rain District's pieces go into blackout.js's merged batches, so they cost no draw calls; the
// ship's are a few meshes of their own (buildDeckPlaces, called by night.js).
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { textured } from './blackout-textures.js'
import { driftingSteam } from './blackout-rain.js'
import { MOODS } from './blackout-moods.js'

let seed = 40503
const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

// Painted and marquee letters on a 5 by 5 grid.
const GLYPHS = {
  D: '11110 10001 10001 10001 11110', I: '11111 00100 00100 00100 11111', M: '10001 11011 10101 10001 10001',
  N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000',
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111',
  E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000', H: '10001 10001 11111 10001 10001',
  L: '10000 10000 10000 10000 11111', R: '11110 10001 11110 10010 10001', S: '01111 10000 01110 00001 11110',
  T: '11111 00100 00100 00100 00100', U: '10001 10001 10001 10001 01110', Y: '10001 01010 00100 00100 00100',
}
function letters(text, pixel, dot) {
  const wide = text.length*6 - 1
  for (const [n, letter] of [...text].entries()) GLYPHS[letter].split(' ').forEach((row, j) => {
    for (let i = 0; i < 5; i++) if (row[i] === '1') dot((n*6 + i - wide/2 + .5)*pixel, (2 - j)*pixel, n)
  })
}

/** kit = { add, box, rod, glow, washing, dress } from blackout.js. glow(geometry, place, asleep, lit) is a
 * piece of its lamp batch: a colour while the place waits and another once its lamp is lit. */
export function ridgePlaces({ add, box, rod, glow, washing, dress }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)

  // ---- South Quay: washing on two lines, and the ferry road ----
  dress('south-quay', () => {
    // Pale linen: it is what the eye finds first here.
    const linen = [0xaaa393, 0x6f8894, 0x8f7248, 0x8c867a]
    washing(add, rod, [-7.4, 3.12, 11.5], [-2.5, 3.02, 11.5], linen, 1.25)
    washing(add, rod, [-2.5, 3.02, 11.5], [1.5, 3.16, 11.5], linen, 1.25)
    for (const [x, y, foot] of [[-7.4, 3.12, 0], [-2.5, 3.02, 0], [1.5, 3.16, 2.35]]) rod('planks', [x + .04, foot, 11.47], [x, y + .12, 11.5], .045, 0x6a5540, 6)
    for (const x of [-10.35, -8.05]) rod('planks', [x, 0, 10.86], [x, 3.2, 10.9], .06, 0x5a4a3a, 6)
    box('planks', -9.2, 2.74, 10.9, 2.55, .78, .07, 0x1f2e3a, .01)
    letters('FERRY', .062, (u, v) => box('leaf', -9.38 + u, 2.78 + v*1.15, 10.945, .06, .07, .012, 0xd8d0ba))
    for (const [u, v, w] of [[-8.2, 2.76, .26], [-8.12, 2.86, .09], [-8.12, 2.66, .09], [-8.05, 2.81, .09], [-8.05, 2.71, .09]]) box('leaf', u, v, 10.945, w, .06, .012, 0xd8d0ba)
    rod('trim', [-9.2, 3.12, 10.9], [-9.2, 3.55, 11.22], .018, 0x8a8a86, 4)
    add('trim', new T.ConeGeometry(.14, .11, 8).translate(-9.2, 3.55, 11.25), 0x666055)
    glow(ball(.055, -9.2, 3.47, 11.25), 'south-quay', [2.4, 1.6, .85], [3, 2, 1.05])
    // A third line between the walk and the crew, high enough to pass under: the lamp behind shines through it.
    washing(add, rod, [-6.9, 3.6, 15.3], [1.9, 3.45, 14.7], linen, 1.25)
    for (const [x, y, z] of [[-6.9, 3.6, 15.3], [1.9, 3.45, 14.7]]) rod('planks', [x, 0, z], [x, y + .1, z], .045, 0x6a5540, 6)
    // Mooring bollards and a coil of rope at the top of the ferry road.
    for (const x of [-7.9, -6.2]) {
      add('iron', new T.CylinderGeometry(.11, .15, .5, 10).translate(x, .25, 10.55), 0x3a3734)
      add('iron', new T.CylinderGeometry(.19, .15, .12, 10).translate(x, .55, 10.55), 0x4a4540)
    }
    for (let i = 0; i < 4; i++) add('leaf', new T.TorusGeometry(.26 - i*.025, .03, 4, 14).rotateX(Math.PI/2).translate(-7.05 + i*.015, .03 + i*.045, 10.5), 0x6a5a3c)
  })

  // ---- Orchid Row: Mrs Han's glasshouse, beyond the parapet ----
  {
    const near = -37.15, far = -40.35, mid = (near + far)/2, z0 = 17.3, z1 = 25.4, sill = 1.15, eave = 3.15, ridge = 4.3
    const paint = 0xaebdb0
    for (const x of [near, far]) box('brick', x, sill/2, (z0 + z1)/2, .16, sill, z1 - z0, 0x8a6a60)
    for (const z of [z0, z1]) box('brick', mid, sill/2, z, near - far, sill, .16, 0x8a6a60)
    for (const x of [near, far]) {
      for (let z = z0; z <= z1 + .01; z += (z1 - z0)/5) box('planks', x, (sill + eave)/2, z, .1, eave - sill, .1, paint, .015)
      for (const y of [sill + .03, 2.45, eave]) box('planks', x, y, (z0 + z1)/2, .08, .07, z1 - z0, paint)
    }
    for (let z = z0; z <= z1 + .01; z += (z1 - z0)/15) {
      rod('planks', [near, sill, z], [near, eave, z], .016, paint, 4)
      rod('planks', [near, eave, z], [mid, ridge, z], .022, paint, 4)
      rod('planks', [far, eave, z], [mid, ridge, z], .022, paint, 4)
    }
    box('planks', mid, ridge + .03, (z0 + z1)/2, .1, .1, z1 - z0 + .1, paint)
    for (const z of [z0, z1]) {
      for (let x = far; x <= near + .01; x += (near - far)/5) rod('planks', [x, sill, z], [x, eave + (ridge - eave)*(1 - Math.abs(x - mid)/(near - mid)), z], .018, paint, 4)
      rod('planks', [near, eave, z], [mid, ridge, z], .04, paint, 4)
      rod('planks', [far, eave, z], [mid, ridge, z], .04, paint, 4)
      box('planks', mid, eave, z, near - far, .07, .07, paint)
    }
    // Paper lanterns over the walk: dark until the Row's lamp is lit.
    for (const z of [17.6, 27]) rod('planks', [-34.4, 0, z], [-34.4, 3.8, z], .04, 0x4a3a2c, 6)
    const string = t => [-34.4, 3.75 - .5*4*t*(1 - t), 17.6 + 9.4*t]
    for (let i = 0; i < 12; i++) rod('trim', string(i/12), string((i + 1)/12), .007, 0x777060, 4)
    for (let i = 1; i < 10; i++) {
      const [x, y, z] = string(i/10)
      for (const h of [-.02, -.3]) add('trim', new T.CylinderGeometry(.06, .06, .03, 8).translate(x, y + h, z), 0x2a221c)
      glow(new T.SphereGeometry(.12, 10, 8).scale(1, 1.15, 1).translate(x, y - .16, z), 'orchid-row',
        [.04, .028, .02], i % 3 ? [2.3, 1.35, .62] : [2.2, 1.2, .9])
    }
    for (const [x, y] of [[-37.7, 1.42], [-39.2, 2.05]]) box('planks', x, y, (z0 + z1)/2, .62, .06, z1 - z0 - .5, 0x7a6450, .01)
    // Orchids: an arching stem over each pot, the flowers in a row along it, turned to the street.
    const petals = [0xf4ecd8, 0xd8789c, 0xf0e4d0, 0x9c6cb4, 0xe2c25a]
    for (const [shelf, x, y] of [[0, -37.7, 1.9], [1, -39.2, 2.53]]) for (let n = 0; n < (shelf ? 9 : 8); n++) {
      const z = z0 + .55 + n*(shelf ? .87 : .98) + (rand() - .5)*.2
      const tint = petals[(n*2 + shelf*3) % petals.length], lean = (rand() < .5 ? -1 : 1)*(.28 + rand()*.25), tall = .55 + rand()*.4
      const at = t => [x + .1*t, y + tall*Math.sin(t*2.1), z + lean*t*t]
      for (let i = 0; i < 6; i++) rod('leaf', at(i/6), at((i + 1)/6), .008, 0x4a6a34, 3)
      for (let i = 0; i < 6; i++) {
        const [px, py, pz] = at(.45 + i*.11), r = .075 - i*.005
        for (let k = 0; k < 5; k++) {
          const a = k*Math.PI*.4 + .3
          add('leaf', new T.CircleGeometry(r*.62, 6).scale(1, .75, 1).rotateX(a).rotateY(Math.PI/2)
            .translate(px + .02 + k*.002, py - Math.sin(a)*r*.55, pz + Math.cos(a)*r*.55), tint)
        }
        add('leaf', ball(r*.2, px + .05, py, pz), 0xc0902c)
      }
      for (let i = 0; i < 4; i++) add('leaf', new T.SphereGeometry(1, 6, 3).scale(.045, .015, .2).translate(0, 0, .17).rotateY(i*1.6 + n).rotateX(.25)
        .translate(x, y - .02 + i*.012, z), 0x2e5232)
    }
    // Two lamps hung from the ridge, and the bracket lamp on the street side.
    for (const z of [19.2, 23.6]) {
      rod('trim', [-37.9, 3.05 + .7, z], [-37.9, 2.82, z], .008, 0x777060, 3)
      add('trim', new T.ConeGeometry(.19, .13, 10).translate(-37.9, 2.82, z), 0x666055)
      glow(ball(.075, -37.9, 2.7, z, 1), 'orchid-row', [3.1, 2.2, 1.25], [3.6, 2.6, 1.5])
    }
    rod('trim', [near, 3.12, 21.4], [-36.55, 3.12, 21.4], .02, 0x8a8a86, 4)
    add('trim', new T.ConeGeometry(.2, .14, 10).translate(-36.5, 3.02, 21.4), 0x666055)
    glow(ball(.07, -36.5, 2.91, 21.4, 1), 'orchid-row', [3, 2.1, 1.2], [3.4, 2.4, 1.4])
  }

  // ---- Needle Lane: the foundry mouth, cold but for one dying bed of embers ----
  // It is built facing -z at the origin and turned onto the west face of the works, where you meet it head on.
  {
    const x = 0, face = 0
    const turn = g => g.rotateY(Math.PI/2).translate(12, 0, 12.2)
    const at = ([u, v, w]) => [12 + w, v, 12.2 - u]
    const put = (key, g, tint) => add(key, turn(g), tint)
    const slab = (key, u, v, w, wide, high, deep, tint, bevel) => box(key, 12 + w, v, 12.2 - u, deep, high, wide, tint, bevel)
    const bar = (key, a, b, r, tint, sides) => rod(key, at(a), at(b), r, tint, sides)
    const ember = (g, asleep, lit) => glow(turn(g), 'needle-lane', asleep, lit)
    slab('leaf', x, 1.75, face - .04, 2.9, 3.5, .05, 0x030201)
    for (const s of [-1, 1]) {
      for (let y = .16, i = 0; y < 2.2; y += .29, i++) slab('brick', x + s*(1.68 + (i%2)*.03), y, face - .3, .6, .27, .55, [0xa87a68, 0x8a6258, 0x74605a][i%3], .025)
      // The iron doors, swung back and left open.
      const door = new T.BoxGeometry(1.15, 2.3, .07).translate(s*.57, 0, 0).rotateY(s*-.55).translate(x + s*1.98, 1.4, face - .55)
      put('iron', door, 0x5a4c44)
      for (const y of [.55, 1.4, 2.25]) put('trim', new T.BoxGeometry(1.1, .09, .03).translate(s*.57, 0, -.05).rotateY(s*-.55).translate(x + s*1.98, y, face - .55), 0x8a7a6a)
    }
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI*i/14
      put('brick', new T.BoxGeometry(.56, .33, .56).rotateZ(a).translate(x + Math.cos(a)*1.66, 2.2 + Math.sin(a)*1.66, face - .3), i%2 ? 0xb08472 : 0x80605a)
    }
    slab('iron', x, 4.3, face - .42, 4.5, .2, .85, 0x3a3430, .04)
    slab('concrete', x, .24, face - .42, 2.8, .48, .8, 0x6a625a, .04)
    for (let i = 0; i < 150; i++) {
      const u = (rand() - .5)*2.3, v = (rand() - .5)*.56, high = .5 + .1*(1 - (u/1.2)**2) + rand()*.09
      const g = ball(.045 + rand()*.06, x + u, high, face - .42 + v)
      // One corner still alive; the rest is clinker and grey ash.
      const hot = Math.hypot(u + .25, v*2)
      if (hot < .72 && rand() < .7) ember(g, [2.2*(1 - hot), .5*(1 - hot), .09*(1 - hot)], [4.2, 1.5, .3])
      else if (rand() < .3) ember(g, [.14, .025, .006], [2.6, .75, .12])
      else put('leaf', g, rand() < .5 ? 0x4a4440 : 0x1c1816)
    }
    // The chimney above, without its smoke.
    for (let i = 0; i < 9; i++) slab('brick', x, 5 + i*.66, face + 1.1, 1.5 - i*.05, .65, 1.5 - i*.05, i%2 ? 0x8a6a62 : 0x7a5c56, .03)
    for (const y of [5.9, 8.5, 10.6]) slab('iron', x, y, face + 1.1, 1.62 - (y - 5)*.075, .1, 1.62 - (y - 5)*.075, 0x2e2a28)
    slab('concrete', x, 11, face + 1.1, 1.3, .16, 1.3, 0x5a5650, .03)
    // A ladle on its chain, and the long irons left leaning.
    bar('iron', [2.3, 4.3, face - .1], [2.5, 3.5, face - .75], .05, 0x4a4440, 6)
    for (let y = 3.5; y > 2.1; y -= .13) put('trim', new T.TorusGeometry(.055, .012, 4, 8).rotateY((y*23) % 3).translate(2.5, y, face - .75), 0x6a625a)
    put('iron', new T.CylinderGeometry(.44, .3, .62, 12, 1, true).rotateZ(.22).translate(2.5, 1.75, face - .75), 0x6a4a3a)
    for (const s of [0, 1, 2]) bar('iron', [-2.25 + s*.13, 0, face - .55 - s*.06], [-2.1 + s*.19, 2.5 + s*.2, face - .06], .022, 0x6a6258, 5)
  }

  // ---- North Quay: the bathhouse door with its steam, and the bell buoy out on the water ----
  {
    const x = -7.5, face = -20.75, out = face - .08
    glow(new T.PlaneGeometry(1.9, 2.5).rotateY(Math.PI).translate(x, 1.3, face - .02), 'north-quay', [.62, .34, .15], [1.2, .76, .39])
    for (const s of [-1, 1]) {
      box('concrete', x + s*1.12, 1.4, face - .14, .36, 2.8, .3, 0xb0a898, .04)
      // One door stands open; you come from the side the other would hide the light from.
      if (s > 0) add('planks', new T.BoxGeometry(.92, 2.3, .07).translate(-.46, 0, 0).rotateY(-.9).translate(x + .94, 1.18, out), 0x3a5048)
      rod('planks', [x + s*.32, .1, out], [x + s*.32, 2.55, out], .025, 0x3a3024, 4)
    }
    for (const y of [1.9, 2.55]) box('planks', x, y, out, 1.9, .07, .05, 0x3a3024)
    box('concrete', x, 2.92, face - .16, 2.7, .3, .34, 0xb6ae9e, .05)
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI*i/10
      add('brick', new T.BoxGeometry(.34, .24, .24).rotateZ(a).translate(x + Math.cos(a)*1.02, 3.07 + Math.sin(a)*.52, face - .1), 0xa87464)
    }
    box('planks', x, 3.95, face - .09, 2.15, .52, .08, 0x1c3238, .01)
    letters('BATHS', .058, (u, v) => box('leaf', x - u, 3.95 + v*1.2, face - .14, .056, .066, .012, 0xe0d8c4))
    box('concrete', x, .07, face - .42, 2.6, .14, .6, 0x9a948a, .03)

    // The water past the parapet, and the buoy leaning on its mooring.
    box('glass', 4, -.32, -54, 68, .2, 33.6, 0x35505c)
    const bx = 9, bz = -39.6
    const lean = g => g.translate(-bx, 0, -bz).scale(1.55, 1.55, 1.55).rotateZ(.13).rotateX(-.07).translate(bx, .55, bz)
    add('iron', lean(new T.CylinderGeometry(1.25, .95, .85, 18).translate(bx, .42, bz)), 0xe0584a)
    add('iron', lean(new T.CylinderGeometry(1.3, 1.3, .2, 18).translate(bx, .88, bz)), 0xd8d0c0)
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2 + .5, strut = new T.CylinderGeometry(.06, .06, 2.5, 6).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-Math.cos(a)*.72, 2.3, -Math.sin(a)*.72).normalize()))
      add('iron', lean(strut.translate(bx + Math.cos(a)*.64, 2.1, bz + Math.sin(a)*.64)), 0x9a4434)
    }
    const bell = [[0, .66], [.14, .64], [.24, .52], [.28, .2], [.38, .04], [.46, 0]].map(([r, y]) => new T.Vector2(r, y))
    add('iron', lean(new T.LatheGeometry(bell, 16).translate(bx, 1.55, bz)), 0xc09a50)
    add('trim', lean(new T.TorusGeometry(.34, .04, 6, 16).rotateX(Math.PI/2).translate(bx, 3.3, bz)), 0x6a625a)
    glow(lean(ball(.17, bx, 3.56, bz, 1)), 'north-quay', [2.8, 2.6, 2], [6, 5.4, 4])
  }

  // ---- Concourse: the clock, the list of names and the candles under it ----
  {
    const face = 19.3, z = -25.3
    box('concrete', face + 1.03, 6.15, z, 2, 3.6, 2.5, 0x8a847a, .05)
    for (const y of [4.45, 7.98]) box('concrete', face + 1.03, y, z, 2.26, .2, 2.76, 0xa29c90, .04)
    add('iron', new T.ConeGeometry(1.85, 1.3, 4).rotateY(Math.PI/4).translate(face + 1.03, 8.72, z), 0x4a5458)
    rod('trim', [face + 1.03, 9.3, z], [face + 1.03, 10.1, z], .03, 0x8a8a86)
    add('trim', new T.TorusGeometry(1.08, .09, 8, 40).rotateY(Math.PI/2).translate(face - .04, 6.3, z), 0x8a7a50)
    glow(new T.CircleGeometry(1.06, 40).rotateY(-Math.PI/2).translate(face - .03, 6.3, z), 'concourse', [.46, .4, .29], [1.15, .96, .64])
    // Stopped at fourteen minutes past nine.
    const hand = (turns, long, wide, out) => add('leaf', new T.BoxGeometry(.02, long, wide).translate(0, long/2, 0).rotateX(turns*Math.PI*2).translate(face - out, 6.3, z), 0x161210)
    for (let i = 0; i < 12; i++) add('leaf', new T.BoxGeometry(.02, i % 3 ? .11 : .2, i % 3 ? .03 : .06).translate(0, .88, 0).rotateX(i*Math.PI/6).translate(face - .05, 6.3, z), 0x161210)
    hand((9 + 14/60)/12, .56, .085, .07)
    hand(14/60, .84, .05, .09)
    add('trim', new T.SphereGeometry(.07, 10, 8).translate(face - .09, 6.3, z), 0x8a7a50)
    // A hood lamp over the face.
    rod('trim', [face, 7.75, z], [face - .7, 7.72, z], .025, 0x8a8a86, 4)
    add('trim', new T.ConeGeometry(.22, .15, 8).translate(face - .75, 7.66, z), 0x666055)
    glow(ball(.07, face - .75, 7.56, z), 'concourse', [3, 2.3, 1.4], [3.6, 2.7, 1.6])
    box('planks', face - .02, 2.45, z, .07, 1.62, 4.5, 0x3a2c22, .01)
    for (let i = 0; i < 21; i++) {
      const col = i % 7, row = Math.floor(i/7)
      if (row === 2 && col === 5) continue
      const pz = z - 1.86 + col*.62 + (rand() - .5)*.26, py = 2.95 - row*.5 + (rand() - .5)*.18, tilt = (rand() - .5)*.34
      const high = .3 + rand()*.24, broad = .3 + rand()*.26, out = face - .068 - i*.0007
      const on = (g, dy, dz) => g.translate(0, dy, dz).rotateX(tilt).translate(out, py, pz)
      add('leaf', on(new T.BoxGeometry(.008, high, broad), 0, 0), [0xd8ceb6, 0xbcae92, 0xe2dccb, 0xa8a492][i%4])
      for (let k = 0; k < high*14 - 1; k++) add('leaf', on(new T.BoxGeometry(.004, .014, broad*(.3 + rand()*.55)), high*.38 - k*.058, (rand() - .5)*broad*.15).translate(-.006, 0, 0), 0x3a342c)
    }
    for (let i = 0; i < 34; i++) {
      const cx = face - .14 - rand()*rand()*.75, cz = z + (rand() - .5)*4.3, h = .07 + rand()*.16
      add('leaf', new T.CylinderGeometry(.045, .05, h, 8).translate(cx, h/2, cz), [0xd8ceb8, 0xb8463a, 0xcfc4a8][i%3])
      const flame = new T.SphereGeometry(.022, 6, 5).scale(1, 2.1, 1).translate(cx, h + .045, cz)
      // Some have gone out in the rain.
      if (i % 7 === 3) add('leaf', flame, 0x0a0806)
      else glow(flame, 'concourse', [3.4, 1.7, .55], [4.2, 2.2, .75])
    }
    for (let i = 0; i < 46; i++) {
      const g = new T.CircleGeometry(.04 + rand()*.04, 5).rotateX(-Math.PI/2 + (rand() - .5)*.7).rotateY(rand()*6)
      add('leaf', g.translate(face - .1 - rand()*.8, .02 + rand()*.05, z + (rand() - .5)*4.4), [0xd8d0c4, 0xa83c4a, 0x3a5a34, 0x3a5a34][i%4])
    }
  }

  // The crates in front of the list have become where people leave things: a cloth, faces, candles.
  {
    const front = 12.97, top = 1.44
    const cloth = new T.PlaneGeometry(1.86, 1.16, 30, 10), p = cloth.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, .03*Math.sin(p.getX(i)*13) * (.6 - p.getY(i)) + .012*Math.sin(p.getX(i)*31 + p.getY(i)*7))
    cloth.computeVertexNormals()
    add('tarp', cloth.rotateY(-Math.PI/2).translate(front - .03, top - .58, -26.25), 0xd8d0c0)
    add('tarp', new T.PlaneGeometry(.9, 1.9).rotateX(-Math.PI/2).translate(front + .45, top + .012, -26.25), 0xd0c8b8)
    for (let i = 0; i < 11; i++) {
      const y = (i < 6 ? 1.13 : .74) + (rand() - .5)*.2, pz = -27 + (i < 6 ? i*.3 : (i - 6)*.34 + .12) + (rand() - .5)*.14, lean = (rand() - .5)*.55
      const tall = .14 + rand()*.16, wide = tall*(rand() < .7 ? .74 : 1.35), out = front - .072 - i*.0012
      const on = (g, dy, dz) => g.translate(0, dy, dz).rotateX(lean).translate(out, y, pz)
      add('leaf', on(new T.BoxGeometry(.008, tall, wide), 0, 0), [0xd8d0bc, 0xbfb29a, 0xcfc8b8][i % 3])
      add('leaf', on(new T.BoxGeometry(.004, tall*.82, wide*.84), tall*.03, 0), [0x6a5a46, 0x4c5560, 0x7a6650, 0x38332c][i % 4])
      add('leaf', on(new T.CircleGeometry(tall*.13, 9).rotateY(-Math.PI/2), tall*.12, (rand() - .5)*wide*.2).translate(-.005, 0, 0), 0x9a7258)
      add('leaf', on(new T.CircleGeometry(tall*.24, 8, 0, Math.PI).rotateY(-Math.PI/2), -tall*.27, 0).translate(-.005, 0, 0), [0x23262c, 0x4a2a24, 0x2c3428][i % 3])
    }
    for (let i = 0; i < 16; i++) {
      const cx = front + .06 + rand()*.55, cz = -27.05 + i*.108 + (rand() - .5)*.06, h = .05 + rand()*.15
      add('leaf', new T.CylinderGeometry(.035, .04, h, 8).translate(cx, top + h/2, cz), [0xd8ceb8, 0xb8463a, 0xcfc4a8][i % 3])
      glow(new T.SphereGeometry(.018, 6, 5).scale(1, 2.2, 1).translate(cx, top + h + .035, cz), 'concourse', [3.6, 1.8, .6], [4.4, 2.3, .8])
    }
  }

  // ---- Relay Club: the night market's strung lamps and the club's own sign ----
  {
    for (const [z, y, x0, x1, sag] of [[7.7, 3.22, 16.8, 23.45, .28], [13.3, 3.45, 16.8, 23.45, .34]]) {
      const at = t => [x0 + (x1 - x0)*t, y - sag*4*t*(1 - t), z + .25*Math.sin(t*Math.PI)]
      for (let i = 0; i < 12; i++) rod('trim', at(i/12), at((i + 1)/12), .008, 0x777060, 4)
      for (let i = 1; i < 13; i++) {
        const [px, py, pz] = at(i/13)
        add('trim', new T.CylinderGeometry(.022, .03, .06, 6).translate(px, py - .04, pz), 0x3a3a34)
        const on = (i*5 + Math.round(z)) % 4 === 0
        glow(ball(.052, px, py - .11, pz, 1), 'relay-club', on ? [2.4, 1.55, .8] : [.3, .19, .09], [3.2, 2.1, 1.1])
      }
    }
    // A sign of bulbs beside the passage: half of them still going.
    const z = 4.86
    box('planks', 21.45, 2.86, z - .06, 2.95, .72, .07, 0x241a16, .01)
    letters('CLUB', .11, (u, v) => glow(ball(.047, 21.45 + u, 2.86 + v, z), 'relay-club',
      rand() < .72 ? [2.3, 1.35, .62] : [.55, .33, .15], [3, 1.9, .9]))
    // A stall left standing: striped awning, a trestle and what was on it.
    for (const s of [-1, 1]) rod('planks', [17.55, 0, 9.4 + s*.95], [17.55, 2.05, 9.4 + s*.95], .035, 0x6a5540, 6)
    for (let i = 0; i < 8; i++) add('tarp', new T.BoxGeometry(.9, .035, .25).rotateZ(-.28).translate(17.25, 2.2, 8.53 + i*.25), i%2 ? 0xc8b890 : 0x8a3c30)
    box('planks', 17.1, .82, 9.4, .7, .07, 1.7, 0x8a6e4e, .012)
    for (const s of [-1, 1]) box('planks', 17.1, .4, 9.4 + s*.66, .55, .8, .08, 0x6a5238)
    for (let i = 0; i < 7; i++) add('iron', new T.CylinderGeometry(.07, .06, .1 + rand()*.14, 10).translate(17.05 + rand()*.2, .95, 8.75 + i*.2), [0x8a8a80, 0x9a6a4a, 0x5a7a6a][i%3])
    // The lantern over the passage.
    rod('trim', [20.2, 3.75, 2.9], [20.2, 2.78, 2.9], .01, 0x777060, 3)
    add('trim', new T.ConeGeometry(.2, .16, 8).translate(20.2, 2.72, 2.9), 0x666055)
    glow(ball(.1, 20.2, 2.56, 2.9, 1), 'relay-club', [3.2, 2.1, 1.1], [3.8, 2.6, 1.35])
  }
}

// ---- Aphelion ----
// Height of a body on its side from the neck (-.62) to the feet (.82): shoulder, waist, hip, knees, ankles.
const BODY = [[-.72, .06], [-.56, .3], [-.42, .34], [-.18, .25], [.04, .3], [.24, .22], [.4, .23], [.62, .12], [.76, .13], [.9, .02]]
function lie(u) {
  if (u <= BODY[0][0] || u >= BODY[BODY.length-1][0]) return 0
  const i = BODY.findIndex(([at]) => at > u), [a, low] = BODY[i-1], [b, high] = BODY[i], t = (u - a)/(b - a)
  return low + (high - low)*t*t*(3 - 2*t)
}
function sleeper(add, x, z, yaw, tint, bend) {
  const place = g => g.rotateY(yaw).translate(x, 0, z)
  const g = new T.PlaneGeometry(1.7, 1, 34, 18).rotateX(-Math.PI/2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .1, v = p.getZ(i)
    // Knees drawn up a little to one side; the blanket falls round the body and lies flat past it.
    const spine = bend*.16*Math.exp(-(((u - .38)/.24)**2)), across = Math.min(1, Math.abs(v - spine)/.34)
    const fold = .006*Math.sin(u*13 + v*11)*Math.sin(v*17 - u*4)
    p.setY(i, .025 + lie(u)*Math.sqrt(1 - across*across)*(1 - .25*across) + fold)
    p.setX(i, u)
  }
  g.computeVertexNormals()
  add('wool', place(g), tint)
  // Pillow, then the head: a face turned to the lamp and hair over the crown.
  add('wool', place(new T.SphereGeometry(1, 12, 8).scale(.2, .075, .27).translate(-.74, .05, 0)), 0xc4bcaa)
  add('skin', place(new T.SphereGeometry(.12, 14, 10).scale(1.08, .96, .94).translate(-.69, .19, .03)), 0xb07a5c)
  add('skin', place(new T.SphereGeometry(.128, 14, 10, 0, Math.PI*2, 0, Math.PI*.6).rotateX(-.6).rotateZ(.95).translate(-.705, .198, .02)), [0x1c120c, 0x3a2416, 0x6a6258][Math.floor(rand()*3)])
  // The blanket turned back at the shoulders, and an arm left out on top of it: a person, not a heap.
  const turn = new T.PlaneGeometry(.17, .72, 4, 16).rotateX(-Math.PI/2), q = turn.attributes.position
  for (let i = 0; i < q.count; i++) {
    const u = q.getX(i) - .43, across = Math.min(1, Math.abs(q.getZ(i))/.34)
    q.setXYZ(i, u, .04 + lie(u)*Math.sqrt(1 - across*across)*(1 - .25*across) + .01*Math.sin(q.getZ(i)*31), q.getZ(i))
  }
  turn.computeVertexNormals()
  add('wool', place(turn), 0xc4bcaa)
  add('wool', place(new T.CapsuleGeometry(.05, .34, 4, 8).rotateZ(Math.PI/2 - .12).translate(-.22, lie(-.22) + .035, -.13)), tint)
  add('skin', place(new T.SphereGeometry(.045, 8, 6).scale(1.5, .7, 1).translate(.04, lie(.04) + .045, -.13)), 0xb07a5c)
  // Boots, set down beside the blanket, one leaning on the other.
  const shaft = [[0, .02], [.055, .02], [.06, .1], [.078, .3], [.066, .3], [.052, .12]].map(([r, y]) => new T.Vector2(r, y))
  for (const side of [0, 1]) {
    const boot = new T.LatheGeometry(shaft, 10).rotateZ(side ? .22 : 0).translate(.5 + side*.17, 0, .62)
    add('skin', place(boot), 0x3a2a1c)
    add('skin', place(new T.SphereGeometry(.066, 10, 8).scale(1, .7, 2).translate(.5 + side*.15, .042, .71)), 0x3a2a1c)
  }
}

/** The ship's three pieces, there only while the campaign is at a place (never in a match). */
export function buildDeckPlaces(scene) {
  const root = new T.Group()
  root.name = 'Aphelion places'
  scene.add(root)
  const batches = new Map(), color = new T.Color()
  function add(key, geometry, tint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    color.set(tint)
    const c = new Float32Array(g.attributes.position.count*3)
    for (let i = 0; i < c.length; i += 3) color.toArray(c, i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(g)
  }
  const rod = (key, a, b, r, tint, sides = 6) => {
    const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from)
    add(key, new T.CylinderGeometry(r, r, d.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
      .translate(a[0] + d.x/2, a[1] + d.y/2, a[2] + d.z/2), tint)
  }

  // Flight deck: people asleep along the deckhouse, a storm lantern left among them.
  const blankets = [0x6a6e74, 0x7a4a34, 0x5a5e3c, 0x4a5a70, 0x8a7a5a, 0x6a3a38]
  ;[[4.3, -6.35, 3.16, .5], [6.9, -6.4, .08, -.7], [8.1, -3.5, 1.5, .6], [6.6, -2.2, -2.75, -.5], [7.6, -.3, 3.0, .8], [-.2, -6.55, .05, -.4]]
    .forEach(([x, z, yaw, bend], i) => sleeper(add, x, z, yaw, blankets[i], bend))

  // Port Meridian: the great lamp's tower, up on the deckhouse, dark until the boat needs it.
  {
    const x = 32, z = -22, base = 8.9, gallery = 18.4
    const at = (y, a, r) => [x + Math.cos(a)*r, y, z + Math.sin(a)*r]
    const radius = y => 2.4 - (y - base)/(gallery - base)*1.1
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2 + Math.PI/4, b = a + Math.PI/2
      rod('steel', at(base, a, radius(base)), at(gallery, a, radius(gallery)), .14, 0x8a8478, 8)
      for (let y = base, n = 0; n < 4; y += (gallery - base)/4, n++) {
        const up = y + (gallery - base)/4
        rod('steel', at(y, a, radius(y)), at(up, b, radius(up)), .055, 0x6a645c, 5)
        rod('steel', at(y, b, radius(y)), at(up, a, radius(up)), .055, 0x6a645c, 5)
        rod('steel', at(up, a, radius(up)), at(up, b, radius(up)), .07, 0x7a746a, 5)
      }
    }
    // The lantern room is big enough to read from the quay.
    const room = new T.Matrix4().makeTranslation(x, gallery, z).scale(new T.Vector3(1.4, 1.4, 1.4)).multiply(new T.Matrix4().makeTranslation(-x, -gallery, -z))
    const from = new Map([...batches].map(([key, list]) => [key, list.length]))
    add('steel', new T.CylinderGeometry(2.1, 1.9, .3, 16).translate(x, gallery + .15, z), 0x6a645c)
    for (let i = 0; i < 16; i++) {
      const a = i*Math.PI/8
      rod('steel', at(gallery + .3, a, 2), at(gallery + 1.15, a, 2), .035, 0x8a8478, 4)
      rod('steel', at(gallery + 1.15, a, 2), at(gallery + 1.15, a + Math.PI/8, 2), .045, 0x9a9488, 4)
    }
    for (let i = 0; i < 10; i++) rod('steel', at(gallery + .3, i*Math.PI/5, 1.35), at(gallery + 3.1, i*Math.PI/5, 1.35), .05, 0x8a8478, 5)
    add('steel', new T.ConeGeometry(1.75, 1.1, 16).translate(x, gallery + 3.6, z), 0x5a6a64)
    add('steel', new T.SphereGeometry(.22, 10, 8).translate(x, gallery + 4.35, z), 0x9a8a60)
    for (let i = 0; i < 9; i++) add('lens', new T.TorusGeometry(.72 - Math.abs(i - 4)*.075, .06, 6, 28).rotateX(Math.PI/2).translate(x, gallery + .65 + i*.26, z), 0xffffff)
    for (const [key, list] of batches) for (const g of list.slice(from.get(key) || 0)) g.applyMatrix4(room)
  }

  // Flight deck: the landing ring and its H, worn but still there, and the windsock over the sleepers.
  {
    const x = 2.6, z = -1.3
    const worn = hex => new T.Color(hex).multiplyScalar(.3 + .6*rand()*(.4 + rand()))
    for (let i = 0; i < 44; i++) if (i % 11 !== 6) for (let k = 0; k < 12; k++) if (rand() > .22) add('paint', new T.RingGeometry(3.05 + .118*(k % 3), 3.05 + .118*(k % 3) + .1 + rand()*.02, 2, 1,
      (i + .24*Math.floor(k/3))*Math.PI/22, Math.PI/22*(.18 + .08*rand())).rotateX(-Math.PI/2).translate(x, .012, z), worn(0xc49a30))
    for (const [dx, w, d] of [[-.85, .34, 2.5], [.85, .34, 2.5], [0, 1.36, .34]]) {
      const nx = Math.round(w/.11), nz = Math.round(d/.11)
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (rand() > .18) add('paint', new T.PlaneGeometry(w/nx*(.8 + rand()*.35), d/nz*(.8 + rand()*.35))
        .rotateX(-Math.PI/2).translate(x + dx - w/2 + w/nx*(i + .5), .013, z - d/2 + d/nz*(j + .5)), worn(0xb8b4a4))
    }
    const foot = [7.6, 0, -6.9], head = [7.6, 4.5, -6.9]
    rod('steel', foot, head, .06, 0xd8d4c4, 8)
    // The turbine walk's lamp hangs from something: a mast at the ship's side and its arm.
    rod('steel', [-35.7, 0, -3], [-35.7, 4.8, -3], .075, 0x77756e, 8)
    rod('steel', [-35.7, 4.78, -3], [-33.3, 4.78, -3], .045, 0x77756e, 8)
    rod('steel', [-35.7, 4.1, -3], [-35, 4.78, -3], .03, 0x77756e, 6)
    // And the next one along: a stanchion on the deckhouse roof reaches out to it.
    rod('steel', [-30.35, 4.4, 10.1], [-30.35, 5.1, 10.1], .05, 0x77756e, 8)
    rod('steel', [-30.35, 5.05, 10.1], [-30.6, 5.05, 7.4], .035, 0x77756e, 8)
    // Five bands, filled by a light wind and drooping.
    for (let i = 0; i < 5; i++) {
      const r = .34 - i*.045, len = .34
      add('paint', new T.CylinderGeometry(r - .045, r, len, 12, 1, true).rotateZ(Math.PI/2 + .14 + i*.07).translate(7.6 - .26 - i*.32, 4.44 - i*i*.022, -6.9), i % 2 ? 0xe8e2d4 : 0xe0641e)
    }
  }
  // Port Meridian: the harbour's own name on the wall you come to, a hawser coiled under it.
  {
    const x = 18.3, face = -.04
    add('paint', new T.BoxGeometry(2.9, .98, .08).translate(x, 2.95, face), 0x14222e)
    for (const y of [2.44, 3.46]) add('paint', new T.BoxGeometry(2.98, .05, .11).translate(x, y, face), 0x8a7a50)
    const name = (text, y, pixel) => letters(text, pixel, (u, v) =>
      add('paint', new T.BoxGeometry(pixel*.94, pixel*1.08, .02).translate(x + u, y + v*1.12, face + .05), 0xa8a08c))
    name('PORT', 3.2, .05)
    name('MERIDIAN', 2.78, .052)
    for (let i = 0; i < 5; i++) add('wool', new T.TorusGeometry(.42 - i*.035, .055, 6, 22).rotateX(Math.PI/2).translate(15.7 + i*.02, .06 + i*.085, .25), 0x9a825a)
  }

  // The turbine: a lit bulkhead behind her blades, so she stands against it.
  for (let i = 0; i < 7; i++) add('louvre', new T.RingGeometry(.55 + i*.26, .73 + i*.26, 48).translate(-22.35, 10.78, -20.755), new T.Color().setScalar(1 - i*.11).getHex())

  const canvas = textured('hessian')
  const materials = {
    wool: new T.MeshStandardMaterial({ vertexColors: true, map: canvas.map, normalMap: canvas.normalMap, roughness: .97, side: T.DoubleSide }),
    skin: new T.MeshStandardMaterial({ vertexColors: true, roughness: .72 }),
    steel: new T.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .45 }),
    lens: new T.MeshBasicMaterial({ vertexColors: true }),
    louvre: new T.MeshBasicMaterial({ vertexColors: true }),
    paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: T.DoubleSide }),
  }
  for (const [key, list] of batches) {
    const mesh = new T.Mesh(mergeGeometries(list.map(g => { if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count*2), 2)); return g })), materials[key])
    for (const g of list) g.dispose()
    mesh.name = 'Aphelion places / ' + key
    mesh.receiveShadow = true
    mesh.castShadow = key === 'skin'
    root.add(mesh)
  }
  // The lantern's flame, and the scanned lantern around it.
  const flame = new T.Mesh(new T.SphereGeometry(.035, 8, 6).scale(1, 1.6, 1), new T.MeshBasicMaterial({ color: new T.Color(4.5, 2.4, .8) }))
  flame.position.set(6.85, .2, -5.7)
  root.add(flame)
  if (typeof document !== 'undefined' && document.createElementNS) new GLTFLoader().load('/props/wooden_lantern_01.glb', gltf => {
    const lantern = gltf.scene
    lantern.position.set(6.85, 0, -5.7)
    lantern.rotation.y = -.6
    lantern.traverse(node => {
      const mesh = /** @type {any} */ (node)
      if (mesh.isMesh) mesh.visible = !/glass/.test(mesh.material.name)
    })
    root.add(lantern)
  }, undefined, error => console.warn('The lantern did not load', error))
  flame.position.y = .2
  // Steam off the plant and the deck vents.
  const ids = Object.keys(MOODS)
  const steam = driftingSteam(ids.filter(id => MOODS[id].map === 'cape').flatMap(id => MOODS[id].steam.map(([x, y, z, rise, spread, size, alpha, warm]) =>
    ({ at: [x, y, z], rise, spread, size, alpha: alpha*.45, warm, only: ids.indexOf(id) }))), 12)
  root.add(steam.mesh)
  // Lifebuoys either side of the name.
  if (typeof document !== 'undefined' && document.createElementNS) new GLTFLoader().load('/props/lifebuoy.glb', gltf => {
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse(node => {
      const source = /** @type {any} */ (node)
      if (!source.isMesh) return
      const mesh = new T.InstancedMesh(source.geometry.clone().applyMatrix4(source.matrixWorld), source.material, 2), at = new T.Matrix4()
      for (const [i, x] of [16.3, 20.55].entries()) mesh.setMatrixAt(i, at.makeTranslation(x, 1.6, -.04))
      root.add(mesh)
    })
  }, undefined, error => console.warn('The lifebuoys did not load', error))
  root.visible = false

  function show(place, lit) {
    root.visible = !!place
    steam.show(ids.indexOf(place))
    const louvre = /** @type {T.MeshBasicMaterial} */ (materials.louvre), lens = /** @type {T.MeshBasicMaterial} */ (materials.lens)
    // Once she turns, she keeps turning for the rest of the night.
    const turning = place === 'turbine' ? lit : place === 'flight-deck' || place === 'port-meridian'
    if (turning) louvre.color.setRGB(1.1, .58, .22)
    else louvre.color.setRGB(.09, .14, .21)
    lens.color.setRGB(.62, .47, .28).multiplyScalar(lit ? 2.6 : 1)
  }
  return { show, time: steam.time }
}
