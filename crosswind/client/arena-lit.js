// The lit places of Cape Solis: where the Company fights from (bot matches, Friday, 200 seeds), a lamp
// stands behind him, never on him. Open warehouse doors with a lamp inside, lamps over the quay wall,
// and the light they throw on the walls and the wet setts. That light is painted on the stone itself
// (it multiplies what is there), so it can never reach the man in front. No new lamp, shadow or shader
// in play. Out on a night row; by day the doors are only dark openings.
import * as THREE from 'three'
import { District } from './scenery-mesh.js'

// Open doors: middle of the sill on the wall's face, the way out of the wall, width, height, and how
// far the light runs out over the setts. The first four close the north lane (three quarters of the
// fighting and nearly every first sight), seen past whoever stands at the plaza's middle or under the
// arch; the last is what a man by the east store is seen against from the plaza.
export const doors = [
  { x: -3.3, z: -21, nx: 0, nz: 1, w: 4.2, h: 2.75, reach: 22 },
  { x: -3.6, z: -8, nx: 1, nz: 0, w: 2.1, h: 2.6, reach: 6 },
  { x: -3.6, z: -10.8, nx: 1, nz: 0, w: 2.1, h: 2.6, reach: 6 },
  { x: -3.6, z: -13.6, nx: 1, nz: 0, w: 2.1, h: 2.6, reach: 6 },
  { x: 30, z: -20.8, nx: -1, nz: 0, w: 3.2, h: 2.8, reach: 7 }
]
// Lamp-washed wall: the foot of its middle on the face, the way out, width and height. The quay wall
// is what the first look from the south start meets; the others carry on round the doors.
export const walls = [
  { x: -1.35, z: 8, nx: 0, nz: 1, w: 5.7, h: 2.72, lamps: [-.9, 1.1], times: 1 },
  { x: -2.35, z: 9.2, nx: 0, nz: 1, w: 3.7, h: .68, times: 1 },
  { x: -.6, z: -21, nx: 0, nz: 1, w: 10, h: 2.95 },
  { x: -3.6, z: -10.9, nx: 1, nz: 0, w: 10.4, h: 3.6 }
]

// A warehouse lit from inside, as seen through its door: a room in one-point perspective under a
// hanging lamp, its light falling off into the corners, casks and sacks low down at the sides and the
// middle clear. u across, v up, both 0 to 1.
const SIZE = 256
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b)
function room(u, v) {
  const x = u - .5, y = v - .5, q = Math.max(Math.abs(x), Math.abs(y)) / .33
  const lamp = .48 + .74 * Math.exp(-((x / .4) ** 2) - (((v - .58) / .46) ** 2))
  let light
  if (q <= 1) {
    // the back wall: limewashed boards, a tie beam, racking with cases at each side
    const board = Math.floor(u * 17)
    light = lamp * (u * 17 - board < .09 ? .7 : .9 + .16 * hash(board, 1)) * (1 - .3 * smooth(.82, 1, q))
    if (Math.abs(v - .73) < .016) light *= .42
    const side = Math.abs(x) > .175
    if (side && (Math.abs(Math.abs(x) - .19) < .007 && v < .73)) light *= .35
    if (side) for (const [sv, n] of [[.45, 0], [.6, 1]]) {
      if (Math.abs(v - sv) < .009) light *= .3
      const k = Math.floor(u * 19), tall = .045 + .065 * hash(k, 3 + n), in_ = u * 19 - k
      if (v > sv && v < sv + tall && hash(k, 5 + n) > .25) light *= v > sv + tall - .012 ? .78 : in_ < .25 ? .28 : .42 + .12 * hash(k, 9)
    }
  } else if (Math.abs(x) > Math.abs(y)) {
    // side walls, going into shadow towards the door, with their posts
    const near = (Math.abs(x) - .33) / .17
    light = lamp * (1.04 - .24 * near)
    if (Math.abs(near - .12) < .05 || Math.abs(near - .62) < .07) light *= .45
  } else if (y < 0) {
    // plank floor running away from the door
    const run = x / -y * 5.5, plank = Math.floor(run)
    light = lamp * (run - plank < .08 ? .55 : .86 + .16 * hash(plank, 4))
  } else {
    const near = (y - .33) / .17
    light = lamp * (.48 - .22 * near)
    if ((near * 3.2) % 1 < .3) light *= .45
  }
  // casks on the left, round in the lamp's light, and the shadow each throws away from it
  for (const [cu, cv, ru, rv] of [[.2, .42, .055, .082], [.15, .22, .085, .115], [.31, .23, .062, .092]]) {
    const nx = (u - cu) / ru, ny = (v - cv) / rv, half = 1 - .24 * ny * ny
    if (Math.hypot((u - cu + .04) / (ru * 1.15), (v - cv - .015) / (rv * 1.1)) < 1) light *= .62
    if (Math.abs(ny) < 1 && Math.abs(nx) < half) {
      const n = nx / half, round = Math.max(0, .62 * n + .78 * Math.sqrt(1 - n * n))
      light = .07 + .46 * round ** 2 * (.85 + .15 * Math.sin(n * 17))
      if (Math.abs(Math.abs(ny) - .46) < .075 || Math.abs(ny) > .9) light *= .38
      if (ny > .78 && ny < .9) light = .5 + .2 * round
    }
    if (Math.hypot((u - cu) / (ru * 1.25), (v - cv + rv) / .022) < 1) light *= .55
  }
  // sacks slumped on the right
  for (const [cu, cv, ru, rv] of [[.86, .2, .11, .1], [.7, .18, .08, .075], [.82, .34, .085, .08]]) {
    const nx = (u - cu) / ru, ny = (v - cv) / (rv * (u < cu ? 1 : .92)), r = Math.abs(nx) ** 2.6 + Math.abs(ny) ** 2.6
    if (r < 1) {
      const nz = Math.sqrt(1 - r), round = Math.max(0, -.6 * nx + .55 * ny + .6 * nz)
      light = .08 + .42 * round * (.93 + .07 * Math.sin(u * 190) * Math.sin(v * 170)) * (Math.abs(ny + .1 * Math.sin(nx * 5)) < .06 ? .6 : 1)
    } else if (r < 1.35) light *= .6
  }
  // the lamp itself: flex, enamel shade, and the haze round its glass
  light += .55 * Math.exp(-((x / .06) ** 2) - (((v - .805) / .045) ** 2))
  if (v > .84 && Math.abs(x) < .004) light = .1
  if (v > .832 && v < .862 && Math.abs(x) < .018 + (.862 - v) * 1.1) light = .12
  // the reveal of the doorway
  return light * (.64 + .36 * smooth(0, .05, Math.min(u, 1 - u, (1 - v) * .8))) * (.96 + .08 * hash(Math.floor(u * SIZE), Math.floor(v * SIZE)))
}
function interior() {
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const light = Math.min(1, room((x + .5) / SIZE, (y + .5) / SIZE))
    data.set([255 * light, 208 * light ** 1.2, 152 * light ** 1.5, 255], (y * SIZE + x) * 4)
  }
  // one white-hot block in the top left corner for the lamp glasses
  for (let y = SIZE - 8; y < SIZE; y++) for (let x = 0; x < 8; x++) data.set([255, 250, 232, 255], (y * SIZE + x) * 4)
  return data
}

// Light on the wet stones out of a door: strongest at the sill, then a long broken reflection.
function spill() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size * 2 - 1, v = (y + .5) / size
    const half = .62 + .34 * v
    const broken = .84 + .16 * Math.sin(u * 13 + v * 5) * Math.sin(v * 61 + u * 3)
    const a = Math.max(0, 1 - (u / half) ** 4) * (1 - v) ** .55 * broken
    data.set([255 * a, 255 * a, 255 * a, 255], (y * size + x) * 4)
  }
  return data
}

// A lamp's pool on a wall: full down the middle, gone at the sides, a little stronger near the top.
function wash() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size * 2 - 1, v = (y + .5) / size
    const a = Math.max(0, 1 - u ** 4) * (.62 + .38 * v) * Math.min(1, (1 - v) * 9)
    data.set([255 * a, 255 * a, 255 * a, 255], (y * size + x) * 4)
  }
  return data
}

function texture(data, size) {
  const map = new THREE.DataTexture(data, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function litPlaces() {
  const group = new THREE.Group()
  group.name = 'Cape Solis / lit places'
  const open = { at: [], uv: [] }, ground = { at: [], uv: [] }, lit = { at: [], uv: [] }
  // times 2: blended over itself in the one draw, so that dark stone comes up threefold, not twofold
  const quad = (to, corners, uvs, times = 1) => {
    for (let k = 0; k < times; k++) for (const i of [0, 1, 2, 0, 2, 3]) { to.at.push(...corners[i]); to.uv.push(...uvs[i]) }
  }
  const whole = [[0, 0], [1, 0], [1, 1], [0, 1]], mirrored = [[1, 0], [0, 0], [0, 1], [1, 1]], hot = Array(4).fill([4 / SIZE, 1 - 4 / SIZE])
  const iron = new District()
  const timber = 0x2b2119, black = 0x15181a, enamel = 0x22372e
  // u along a face, y up, out from it
  const faceOf = d => {
    const p = (u, y, out) => [d.x + d.nz * u + d.nx * out, y, d.z - d.nx * u + d.nz * out]
    return { p, box: (u, y, out, w, h, deep, tint) => iron.box(...p(u, y, out), d.nz ? w : deep, h, d.nz ? deep : w, tint) }
  }
  // a gooseneck with an enamel shade and its hot glass
  const gooseneck = ({ p, box }, u, y) => {
    box(u, y + .25, .28, .04, .04, .48, black)
    box(u, y + .15, .5, .34, .12, .34, enamel)
    quad(open, [p(u - .09, y, .57), p(u + .09, y, .57), p(u + .09, y + .1, .57), p(u - .09, y + .1, .57)], hot)
  }
  // a flat piece of a door leaf between two points of its width, each with its own distance from the wall
  const board = (p, u0, out0, u1, out1, y0, y1, tint) => {
    const c = [[u0, y0, out0], [u1, y0, out1], [u1, y1, out1], [u0, y1, out0]].map(at => new THREE.Vector3(...p(...at)))
    iron.triangle(c[0], c[1], c[2], tint)
    iron.triangle(c[0], c[2], c[3], tint)
  }
  for (const [n, d] of doors.entries()) {
    const face = faceOf(d), { p, box } = face, half = d.w / 2
    quad(open, [p(-half, .03, .13), p(half, .03, .13), p(half, d.h, .13), p(-half, d.h, .13)], n % 2 ? mirrored : whole)
    // the two leaves standing part open, plank by plank with their iron straps
    const leaf = Math.min(.42, d.w * .11), top = d.h - .02
    for (const side of [-1, 1]) {
      const u = t => side * (half - leaf * t), out = t => .15 + .05 * t
      for (let k = 0; k < 4; k++) board(p, u(k / 4), out(k / 4), u((k + .92) / 4), out((k + .92) / 4), .05, top, k % 2 ? 0x3a2a1c : 0x2a1e14)
      board(p, u(.96), out(.96), u(1.04), out(1.04), .05, top, 0x7a5a36)
      for (const y of [.35, top * .52, top - .3]) board(p, u(0), out(0) + .012, u(.8), out(.8) + .012, y, y + .09, black)
    }
    // a deep timber frame in a stone surround, lintel, sill, the door's rail, the lamp's flex and shade
    for (const side of [-1, 1]) {
      box(side * (half + .08), (d.h + .1) / 2, .12, .16, d.h + .1, .16, timber)
      box(side * (half + .23), (d.h + .2) / 2, .1, .14, d.h + .2, .08, 0x34302d)
    }
    box(0, d.h + .11, .15, d.w + .36, .2, .22, timber)
    box(0, .03, .2, d.w + .1, .06, .2, 0x55524c)
    box(0, d.h + .29, .2, d.w + .5, .05, .06, black)
    box(0, d.h - .2, .15, .025, .4, .02, black)
    box(0, d.h - .43, .15, .34, .09, .02, black)
    quad(open, [p(-.07, d.h - .57, .17), p(.07, d.h - .57, .17), p(.07, d.h - .47, .17), p(-.07, d.h - .47, .17)], hot)
    gooseneck(face, 0, d.h + .37)
    quad(ground, [p(-half * 1.3, .034, .14), p(half * 1.3, .034, .14), p(half * 1.3, .034, d.reach), p(-half * 1.3, .034, d.reach)], whole, 2)
  }
  for (const d of walls) {
    const face = faceOf(d), { p } = face, half = d.w / 2
    quad(lit, [p(-half, .02, .09), p(half, .02, .09), p(half, d.h, .09), p(-half, d.h, .09)], whole, d.times ?? 2)
    for (const u of d.lamps ?? []) gooseneck(face, u, 2.42)
    if (d.lamps) quad(ground, [p(-half, .033, .05), p(half, .033, .05), p(half, .033, 3.4), p(-half, .033, 3.4)], whole, 2)
  }
  const mesh = (from, material, name) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(from.at, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(from.uv, 2))
    geometry.computeBoundingSphere()
    const made = new THREE.Mesh(geometry, material)
    made.name = 'Cape Solis / ' + name
    group.add(made)
    return made
  }
  const inside = new THREE.MeshBasicMaterial({ map: texture(interior(), SIZE), side: THREE.DoubleSide })
  // what is already there, made brighter: stone keeps its grain and its wet glints
  const boost = data => new THREE.MeshBasicMaterial({ map: texture(data, 64), color: 0x000000, transparent: true, depthWrite: false,
    toneMapped: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor,
    blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const floor = boost(spill()), stone = boost(wash())
  mesh(open, inside, 'open doors')
  mesh(ground, floor, 'door light').renderOrder = 1
  mesh(lit, stone, 'wall light').renderOrder = 1
  iron.finish(group, 'Cape Solis / door joinery', false)
  // level: 0 by day, 1 in a night row. Colours only, so nothing is compiled.
  const level = value => {
    inside.color.setScalar(.06 + value * .12)   // dim: behind a guard it is dark
    floor.color.setRGB(value * .25, value * .16, value * .08)
    stone.color.setRGB(value * .84, value * .62, value * .4)
  }
  level(0)
  group.userData = { level }
  return group
}
