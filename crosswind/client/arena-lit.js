// The lit places of Cape Solis: where the Company fights from (bot matches, Friday, 200 seeds), a lamp
// stands behind him, never on him. Open warehouse doors with a lamp inside, the light they spill on
// the wet setts, and the lamps over them. Out on a night row; by day the doors are only dark openings.
import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { kelvin } from './light-table.js'

// Open doors: middle of the sill on the wall's face, the way out of the wall, width and height.
// The first two close the north lane (three quarters of the fighting and nearly every first sight),
// seen past whoever stands at the plaza's middle or under the arch.
export const doors = [
  { x: -3.3, z: -21, nx: 0, nz: 1, w: 3.4, h: 2.6 },
  { x: -3.6, z: -8.2, nx: 1, nz: 0, w: 1.9, h: 2.5 },
  { x: -3.6, z: -10.9, nx: 1, nz: 0, w: 1.9, h: 2.5 },
  { x: -3.6, z: -13.6, nx: 1, nz: 0, w: 1.9, h: 2.5 }
]

// Gooseneck lamps with no door: along the quay wall that the first look from the south start meets.
export const overs = [{ x: -2.25, z: 8, nx: 0, nz: 1, y: 2.45 }, { x: -.25, z: 8, nx: 0, nz: 1, y: 2.45 }]

// Lamp-grid lamps close against what they light, so that they reach the wall and not the man.
const warm = kelvin(2200)
const lamp = (x, y, z, power, radius, dir) => ({ x, y, z, color: warm.map(c => c * power), dir, inner: .5, outer: -.3, radius, soft: .5 })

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

// Light thrown out of a door on to the wet stones: strongest at the sill, fanning and fading outward.
function spill() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size * 2 - 1, v = (y + .5) / size
    const half = .45 + .5 * v
    const a = Math.max(0, 1 - (u / half) ** 2) * (1 - v) ** 1.4 * (.82 + .18 * Math.sin(u * 17 + v * 23) * Math.sin(v * 41))
    const at = (y * size + x) * 4
    data.set([255, 255, 255, 255 * a], at)
    data[at] = data[at + 1] = data[at + 2] = 255 * a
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
  const open = { at: [], uv: [] }, ground = { at: [], uv: [] }
  const quad = (to, corners, uvs) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { to.at.push(...corners[i]); to.uv.push(...uvs[i]) }
  }
  const whole = [[0, 0], [1, 0], [1, 1], [0, 1]], hot = Array(4).fill([1 / 128, 127 / 128])
  const iron = new District(), lamps = []
  const timber = 0x2b2119, black = 0x15181a
  for (const d of doors) {
    // along the wall, and out from it
    const ax = d.nz, az = -d.nx
    const p = (u, y, out) => [d.x + ax * u + d.nx * out, y, d.z + az * u + d.nz * out]
    const box = (u, y, out, w, h, deep, tint) => iron.box(...p(u, y, out), ax ? w : deep, h, ax ? deep : w, tint)
    const half = d.w / 2
    quad(open, [p(-half, .03, .13), p(half, .03, .13), p(half, d.h, .13), p(-half, d.h, .13)], whole)
    // jambs, lintel, sill and the door rolled back on its rail
    for (const side of [-1, 1]) box(side * (half + .09), (d.h + .1) / 2, .12, .18, d.h + .1, .16, timber)
    box(0, d.h + .12, .13, d.w + .42, .2, .2, timber)
    box(0, .03, .2, d.w + .1, .06, .2, 0x55524c)
    box(0, d.h + .29, .2, d.w + .5, .05, .06, black)
    // the lamp's flex and shade inside, then the gooseneck outside with its enamel shade and glass
    box(0, d.h - .2, .15, .025, .4, .02, black)
    box(0, d.h - .43, .15, .34, .09, .02, black)
    quad(open, [p(-.07, d.h - .57, .17), p(.07, d.h - .57, .17), p(.07, d.h - .47, .17), p(-.07, d.h - .47, .17)], hot)
    box(0, d.h + .62, .3, .04, .04, .44, black)
    box(0, d.h + .52, .5, .34, .12, .34, 0x22372e)
    quad(open, [p(-.09, d.h + .37, .57), p(.09, d.h + .37, .57), p(.09, d.h + .47, .57), p(-.09, d.h + .47, .57)], hot)
    // over the door: on the lintel, the wall above, and the head of whatever stands in the doorway
    lamps.push(lamp(...p(0, d.h + .5, .5), 14, 3.6, [-d.nx * .5, -.87, -d.nz * .5]))
    const reach = d.w > 3 ? 4.6 : 3
    quad(ground, [p(-half * 1.35, .034, .14), p(half * 1.35, .034, .14), p(half * 1.35, .034, reach), p(-half * 1.35, .034, reach)], whole)
  }
  for (const d of overs) {
    const p = (u, y, out) => [d.x + d.nz * u + d.nx * out, y, d.z - d.nx * u + d.nz * out]
    const box = (u, y, out, w, h, deep, tint) => iron.box(...p(u, y, out), d.nz ? w : deep, h, d.nz ? deep : w, tint)
    box(0, d.y + .25, .2, .04, .04, .4, black)
    box(0, d.y + .15, .38, .34, .12, .34, 0x22372e)
    quad(open, [p(-.09, d.y, .45), p(.09, d.y, .45), p(.09, d.y + .1, .45), p(-.09, d.y + .1, .45)], hot)
    lamps.push(lamp(...p(0, d.y, .5), 17, 3.4, [-d.nx * .5, -.87, -d.nz * .5]))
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
  const floor = new THREE.MeshBasicMaterial({ map: texture(spill(), 64), color: 0x000000, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  mesh(open, inside, 'open doors')
  mesh(ground, floor, 'door light').renderOrder = 1
  iron.finish(group, 'Cape Solis / door joinery', false)
  // level: 0 by day, 1 in a night row. Colours only, so nothing is compiled.
  const level = value => {
    inside.color.setScalar(.06 + value * 1.25)
    floor.color.setRGB(value * .62, value * .36, value * .16)
  }
  level(0)
  group.userData = { lamps, level }
  return group
}
