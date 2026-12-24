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

// A warehouse lit from inside, as seen through its door: lime-washed back wall under a hanging lamp,
// sacks and casks low down at the sides, the middle clear. u across, v up, both 0 to 1.
function interior() {
  const size = 128, data = new Uint8Array(size * size * 4)
  const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size, v = (y + .5) / size
    let light = .6 + .4 * Math.exp(-(((u - .5) / .42) ** 2) - (((v - .72) / .5) ** 2))
    // boards of the back wall, each a little its own tone
    const board = Math.floor(u * 11)
    light *= (u * 11 - board < .07 ? .72 : .93 + .14 * hash(board, 1)) * (.95 + .1 * hash(x >> 1, y >> 1))
    if (v < .1) light *= .55 + .35 * (Math.floor(u * 9) % 2)                         // plank floor
    // casks on the left, sacks on the right
    for (const [cu, cv, ru, rv] of [[.09, .17, .09, .14], [.23, .14, .07, .11], [.15, .36, .07, .11], [.9, .14, .12, .09], [.86, .28, .09, .08]]) {
      const d = Math.hypot((u - cu) / ru, (v - cv) / rv)
      if (d < 1) light *= .28 + .25 * d * d + (Math.abs(v - cv) > rv * .45 && cu < .5 ? 0 : .08)
    }
    if (Math.abs(v - .56) < .012 && (u < .3 || u > .7)) light *= .35              // shelf
    if (v > .56 && v < .68 && (u < .28 || u > .74) && hash(Math.floor(u * 22), 2) > .3) light *= .5
    const at = (y * size + x) * 4
    data.set([Math.min(255, 255 * light), Math.min(255, 205 * light ** 1.15), Math.min(255, 148 * light ** 1.35), 255], at)
  }
  // one white-hot texel block in the top left corner for the lamp glasses
  for (let y = size - 4; y < size; y++) for (let x = 0; x < 4; x++) data.set([255, 250, 232, 255], (y * size + x) * 4)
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
  const whole = [[0, 0], [1, 0], [1, 1], [0, 1]], hot = Array(4).fill([1 / 128, 127 / 128])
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
  for (const d of doors) {
    const face = faceOf(d), { p, box } = face, half = d.w / 2
    quad(open, [p(-half, .03, .13), p(half, .03, .13), p(half, d.h, .13), p(-half, d.h, .13)], whole)
    // jambs, lintel, sill, the door's rail, and the lamp's flex and shade inside
    for (const side of [-1, 1]) box(side * (half + .09), (d.h + .1) / 2, .12, .18, d.h + .1, .16, timber)
    box(0, d.h + .12, .13, d.w + .42, .2, .2, timber)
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
  const inside = new THREE.MeshBasicMaterial({ map: texture(interior(), 128), side: THREE.DoubleSide })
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
    inside.color.setScalar(.06 + value * 1.05)
    floor.color.setRGB(value * .82, value * .54, value * .28)
    stone.color.setRGB(value * .84, value * .62, value * .4)
  }
  level(0)
  group.userData = { level }
  return group
}
