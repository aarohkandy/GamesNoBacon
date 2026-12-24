// The two tram-strike barricades: whatever the street had, thrown across it.
// Every face of every collision box is filled within a hand of its surface, so a
// round stops where the eye says it will. Sacks and crates are the scans in
// dress-cover.js; the rest is built here.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial, scanMaps } from './materials.js'
import { dressMaterial } from './dress-kit.js'

const PI = Math.PI
const burlap = [0x9ea092, 0x7a7e70, 0xb0b0a2, 0x6c705f, 0x8a887a]
const timber = [0xffffff, 0xe0d6c4, 0xb9ad9a, 0x968b7c, 0xf0ddb8]
const paints = { green: 0x58705f, oxblood: 0x7c3d30, ochre: 0xa98a4c, blue: 0x55687c, cream: 0xc6b996, black: 0x2e2c29 }

// The flag's: a plain red with no sacking photograph over it, which turned it brown. It stirs slowly in the
// vertex shader, the pole edge still.
function flagCloth() {
  const material = new THREE.MeshStandardMaterial({ name: 'Dress / flag', vertexColors: true, roughness: .93, side: THREE.DoubleSide })
  material.envMapIntensity = .5
  material.defines = { STANDARD: '', USE_UV: '' }
  material.onBeforeCompile = shader => {
    shader.uniforms.wind = { get value() { return performance.now() / 1000 } }
    shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed += objectNormal * sin(wind * 1.6 - uv.x * 8.) * .03 * uv.x * uv.x;')
  }
  return material
}

let shared
/** The trades' materials, shared with the harbour dressing on Cape Solis. */
export function materials(atlas) {
  if (shared) return shared
  const wood = scannedMaterial('timber', { vertexColors: true, roughness: .95 })
  wood.color.setRGB(2.1, 2.7, 3.3)
  const paint = dressMaterial('painted_plaster_wall', { gain: 1.05, roughness: .9 })
  paint.normalMap = scanMaps('timber').normalMap
  const iron = scannedMaterial('rust', { vertexColors: true, roughness: .7 })
  iron.side = THREE.DoubleSide
  iron.color.setRGB(1.1, 1.15, 1.25)
  shared = {
    wood, paint, iron,
    canvas: dressMaterial('hessian_230', { gain: 1.1, roughness: .96, side: THREE.DoubleSide }),
    cloth: flagCloth(),
    bill: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas.texture, roughness: .85, alphaTest: .45 })
  }
  return shared
}

const METRES = { wood: 1.8, paint: 1.6, iron: 1.2, canvas: .9, stone: 2.5, water: 1 }

// Collects parts per material. Positions arrive in the space of one face:
// u along it, y up, z out of it (negative is into the box).
export function builder() {
  const parts = {}, items = {}
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), normal = new THREE.Vector3()
  const colour = new THREE.Color()
  let seed = 1947
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const pick = list => list[Math.floor(rand() * list.length)]
  const at = (x, y, z, rx = 0, ry = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), one)

  // world: the face. local: the part within it. Deeper and lower is darker.
  function add(mat, geometry, world, local, tint, { uv = true, flat = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const position = g.getAttribute('position'), normals = g.getAttribute('normal')
    if (uv) {
      // Metres along the part, grain down its length, a different cut every time.
      const k = 1 / METRES[mat], du = rand(), dv = rand(), map = new Float32Array(position.count * 2)
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i)
        normal.fromBufferAttribute(normals, i)
        const ax = Math.abs(normal.x), ay = Math.abs(normal.y), az = Math.abs(normal.z)
        map[2 * i] = (ax > ay && ax > az ? v.z : v.x) * k + du
        map[2 * i + 1] = (ay > ax && ay > az ? v.z : v.y) * k + dv
      }
      g.setAttribute('uv', new THREE.BufferAttribute(map, 2))
    }
    g.applyMatrix4(local)
    const shade = new Float32Array(position.count * 3)
    colour.set(tint)
    for (let i = 0; i < position.count; i++) {
      const depth = Math.max(0, -position.getZ(i) - .06), foot = Math.min(1, Math.max(0, position.getY(i)) / .42)
      const k = (1 - Math.min(.6, depth * 2.1)) * (flat ? 1 : .62 + .38 * foot)
      shade[3 * i] = colour.r * k
      shade[3 * i + 1] = colour.g * k
      shade[3 * i + 2] = colour.b * k
    }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3))
    g.applyMatrix4(world)
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    ;(parts[mat] ??= []).push(g)
  }

  // A scanned sack or case: base centre at (u, y), its front `depth` inside the face.
  function scan(kind, world, u, y, depth, size, tint, roll = 0, yaw = 0) {
    v.set(u, y, -depth - size[2] / 2).applyMatrix4(world)
    turn.setFromRotationMatrix(matrix.extractRotation(world))
    euler.setFromQuaternion(turn, 'YXZ')
    ;(items[kind] ??= []).push({ at: v.toArray(), yaw: euler.y + yaw, roll, size, tint })
  }

  return { add, scan, at, rand, pick, parts, items }
}

export function kit(b, world) {
  const { add, scan, at, rand, pick } = b
  const chain = (...m) => m.reduce((a, n) => a.multiply(n), new THREE.Matrix4())

  // A board whose front lies `depth` inside the face.
  function board(mat, u, y, depth, len, wid, thick, roll, tint, round = 0) {
    const g = round ? new RoundedBoxGeometry(len, wid, thick, 1, round) : new THREE.BoxGeometry(len, wid, thick)
    add(mat, g, world, at(u, y, -depth - thick / 2, 0, 0, roll), tint)
  }

  // A round bar between two points of the face.
  function rod(mat, a, c, radius, tint, sides = 6) {
    const from = new THREE.Vector3(a[0], a[1], -a[2]), to = new THREE.Vector3(c[0], c[1], -c[2])
    const axis = to.clone().sub(from), length = axis.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
    add(mat, new THREE.CylinderGeometry(radius, radius, length, sides), world,
      new THREE.Matrix4().compose(from.add(to).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1)), tint)
  }

  function rope(points, tint = 0x9a8660) {
    const curve = new THREE.CatmullRomCurve3(points.map(([u, y, depth]) => new THREE.Vector3(u, y, -depth)))
    add('canvas', new THREE.TubeGeometry(curve, points.length * 8, .016, 5), world, new THREE.Matrix4(), tint)
  }

  // A cart or dray wheel, lying in the plane of the face.
  function wheel(u, y, depth, r, spin, tint) {
    const z = -depth - .05
    add('iron', new THREE.TorusGeometry(r - .022, .022, 6, 36), world, at(u, y, z), 0x8d8a84)
    add('paint', new THREE.TorusGeometry(r - .075, .036, 6, 36), world, at(u, y, z), tint)
    add('paint', new THREE.CylinderGeometry(.085, .1, .13, 12), world, at(u, y, z + .01, PI / 2), tint)
    add('iron', new THREE.CylinderGeometry(.035, .035, .17, 8), world, at(u, y, z + .02, PI / 2), 0x77736c)
    for (let n = 0; n < 12; n++) {
      const angle = spin + n * PI / 6, mid = (r - .05) / 2
      add('paint', new THREE.BoxGeometry(r - .09, .042, .034), world,
        at(u + Math.cos(angle) * mid, y + Math.sin(angle) * mid, z, 0, 0, angle), tint)
    }
  }

  // An overturned handcart: its bed stood on edge, both wheels outward, shafts up.
  function cart(u, y, len, roll, tint) {
    const frame = chain(at(u, y, 0, 0, 0, roll))
    const plank = (x, yy, depth, w, h, t, angle, colour, mat = 'paint') =>
      add(mat, new THREE.BoxGeometry(w, h, t), world, chain(frame.clone(), at(x, yy, -depth - t / 2, 0, 0, angle)), colour)
    for (let k = 0; k < 5; k++) plank((rand() - .5) * .04, -.34 + k * .2, .07 + rand() * .012, len, .185, .045, (rand() - .5) * .012, tint)
    for (const x of [-len / 2 + .09, -len * .16, len * .17, len / 2 - .09]) plank(x, .06, .035, .085, 1.06, .036, 0, 0xd8cdb8, 'wood')
    for (const x of [-len / 2 + .09, len / 2 - .09]) for (const yy of [-.32, .06, .44]) plank(x, yy, .022, .035, .035, .016, PI / 4, 0x55504a, 'iron')
    wheel(u - len * .33, y - .02, -.035, .5, .2 + rand(), tint)
    wheel(u + len * .34, y + .09, -.03, .48, rand(), tint)
  }

  // A house door off its hinges. (u, y) is its middle.
  function door(u, y, depth, w, h, roll, tint) {
    const frame = at(u, y, -depth - .045, 0, 0, roll)
    const piece = (mat, x, yy, z, sx, sy, sz, colour, round = .006) =>
      add(mat, new RoundedBoxGeometry(sx, sy, sz, 1, round), world, chain(frame.clone(), at(x, yy, z)), colour)
    piece('paint', 0, 0, -.018, w - .1, h - .1, .012, new THREE.Color(tint).multiplyScalar(.72), .004)
    for (const x of [-w / 2 + .065, w / 2 - .065]) piece('paint', x, 0, .012, .13, h, .05, tint)
    for (const [yy, tall] of [[h / 2 - .07, .14], [-h / 2 + .12, .24], [-h * .07, .17], [h * .24, .1]]) piece('paint', 0, yy, .01, w - .25, tall, .046, tint)
    piece('paint', 0, -h * .07 - .085 - (h * .43 - .2) / 2, .01, .09, h * .43 - .2, .046, tint)
    for (const [x, yy, sx, sy] of [[-w * .185, -h * .27, w * .24, h * .22], [w * .185, -h * .27, w * .24, h * .22], [0, h * .09, w * .6, h * .17], [0, h * .35, w * .6, h * .11]]) {
      piece('paint', x, yy, -.004, sx, sy, .022, tint, .01)
    }
    add('iron', new THREE.SphereGeometry(.032, 10, 8), world, chain(frame.clone(), at(w / 2 - .09, -h * .07, .065)), 0xc9a860)
    piece('iron', w / 2 - .09, -h * .07, .04, .05, .16, .01, 0x8c7646, .003)
    for (const yy of [-h * .33, h * .31]) piece('iron', -w / 2 + .17, yy, .042, .34, .04, .012, 0x4c4843, .003)
  }

  // A depot bench heaved up on its side: slats on two cast-iron ends.
  function bench(u, y, depth, len, roll, tint) {
    const frame = at(u, y, -depth - .06, 0, 0, roll)
    const piece = (mat, g, x, yy, z, colour, rz = 0) => add(mat, g, world, chain(frame.clone(), at(x, yy, z, 0, 0, rz)), colour)
    for (let k = 0; k < 7; k++) {
      const yy = -.3 + k * .1 + (k > 3 ? .05 : 0)
      piece('paint', new RoundedBoxGeometry(len, .072, .032, 1, .012), 0, yy, k > 3 ? .01 : .035, tint)
    }
    for (const x of [-len / 2 + .07, 0, len / 2 - .07]) {
      piece('iron', new THREE.BoxGeometry(.05, .78, .05), x, .03, -.012, 0x3f3c38)
      piece('iron', new THREE.TorusGeometry(.13, .022, 6, 16, PI * 1.5), x, .4, .01, 0x3f3c38, -PI / 4)
      for (const side of [-1, 1]) piece('iron', new THREE.BoxGeometry(.04, .3, .04), x + side * .07, -.42, .02, 0x3f3c38, side * .45)
    }
  }

  // A tram-track sleeper with its chair plates still spiked on.
  function sleeper(u, y, depth, len, roll) {
    const frame = at(u, y, -depth - .075, 0, 0, roll)
    add('wood', new RoundedBoxGeometry(len, .23, .15, 1, .018), world, frame, pick([0x5b4c3e, 0x4a3f36, 0x6b5a48]))
    for (const end of [-1, 1]) {
      add('wood', new THREE.BoxGeometry(.012, .19, .11), world, chain(frame.clone(), at(end * (len / 2 + .004), 0, 0)), 0xc0a076)
      add('iron', new THREE.BoxGeometry(.17, .19, .022), world, chain(frame.clone(), at(end * len * .27, 0, .08)), 0x7a6a5c)
      for (const s of [-1, 1]) add('iron', new THREE.CylinderGeometry(.017, .017, .03, 6), world, chain(frame.clone(), at(end * len * .27 + s * .05, s * .06, .095, PI / 2)), 0x5a514a)
    }
  }

  // A sheet of corrugated roofing, rusting through its paint.
  function corrugated(u, y, depth, w, h, roll, tint) {
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / .025), 3)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      p.setZ(i, Math.sin(x * 2 * PI / .1) * .016 - (p.getY(i) > h * .3 ? Math.max(0, x / w) * .03 : 0))
    }
    g.computeVertexNormals()
    add('iron', g, world, at(u, y, -depth - .02, 0, 0, roll), tint)
  }

  // A lorry sheet thrown over the top and left to hang in folds.
  function tarp(u, top, width, drop, tint, over = .34) {
    const cols = 22, rows = 12
    const g = new THREE.PlaneGeometry(1, 1, cols, rows + 3)
    const p = g.getAttribute('position'), phase = rand() * 6
    for (let i = 0; i < p.count; i++) {
      const s = p.getX(i) + .5, row = Math.round((.5 - p.getY(i)) * (rows + 3))
      // The first rows lie back along the top; the rest fall down the face.
      const t = Math.max(0, row - 3) / rows
      const hem = drop * (.72 + .2 * Math.sin(s * 5.3 + phase) + .08 * Math.sin(s * 14 + phase * 2))
      const fold = Math.sin(s * width * 8.5 + phase + t * 1.6)
      const x = u + (s - .5) * width * (1 + .08 * t * Math.sin(phase)) + .03 * fold * t
      const y = row < 3 ? top + .012 + (row === 0 ? .01 : 0) : top + .012 - t * hem
      const z = row < 3 ? -over * (3 - row) / 3 : .018 + fold * .038 * Math.min(1, t * 3) - .03 * t * t
      p.setXYZ(i, x, y, z)
    }
    g.computeVertexNormals()
    add('canvas', g, world, new THREE.Matrix4(), tint)
  }

  function placard(u, y, depth, roll, tile) {
    const frame = at(u, y, -depth, 0, 0, roll)
    add('wood', new THREE.BoxGeometry(.045, 1.1, .03), world, chain(frame.clone(), at(0, -.55, -.02)), 0xb8a282)
    add('wood', new THREE.BoxGeometry(.5, .68, .02), world, chain(frame.clone(), at(0, .1, -.012)), 0xb39f80)
    const g = new THREE.PlaneGeometry(.47, .65), uv = g.getAttribute('uv')
    const [l, bottom, r, , , t] = tile
    uv.setXY(0, l, t); uv.setXY(1, r, t); uv.setXY(2, l, bottom); uv.setXY(3, r, bottom)
    add('bill', g, world, chain(frame.clone(), at(0, .1, .001)), 0xd2c9b8, { uv: false })
  }

  // The strikers' red on a broom handle, above the works: plain cloth, heavy with rain, three soft folds and
  // an even hem, its free end sagging.
  function flag(u, h) {
    rod('wood', [u - .02, h - .7, .1], [u + .012, h + .66, .12], .017, 0xbfa880)
    const wide = .56, g = new THREE.PlaneGeometry(wide, .38, 36, 10), p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const s = p.getX(i) / wide + .5, y = p.getY(i)
      const fold = Math.sin(s * 19 + y * 4) * .026 * Math.min(1, s * 3)
      p.setXYZ(i, s * wide * (.94 - .14 * s), y - s * s * .27, fold)
    }
    g.computeVertexNormals()
    // Its own uv, nought at the pole and one at the fly, is what the wind goes by.
    add('cloth', g, world, at(u + .02, h + .41, -.12), 0xb4100c, { uv: false, flat: 1 })
  }

  function crate(u, y, depth, size, tint = pick(timber), roll = 0) {
    const kind = size[0] > .95 ? rand() < .25 ? 'ammo' : 'long' : rand() < .3 ? 'case' : 'chest'
    scan(kind, world, u, y, depth, size, tint, roll, (rand() - .5) * .1 + (rand() < .5 ? PI : 0))
  }

  // A row of filled sacks between two points along the face, ends lapping.
  function sacks(from, to, y, depth, tall = .3, deep = .38, each = .7) {
    const n = Math.max(1, Math.round((to - from) / each))
    let u = from
    const widths = Array.from({ length: n }, () => .75 + rand() * .5)
    const total = widths.reduce((a, w) => a + w, 0)
    for (const share of widths) {
      const w = share / total * (to - from)
      scan('bag', world, u + w / 2, y - .015, depth + rand() * .03, [w * 1.04, tall * (1.08 + rand() * .14), deep], pick(burlap),
        (rand() - .5) * .09, (rand() - .5) * .12)
      u += w
    }
  }

  return { board, rod, rope, wheel, cart, door, bench, sleeper, corrugated, tarp, placard, flag, crate, sacks }
}

const damp = new THREE.Color(.9, .97, 1.1)
// Filled sacks, wet at the foot and darker the further they sit back in the heap.
function bagTint(rand, y, depth) {
  const k = (.66 + .34 * Math.min(1, y / .8)) * (1 - .9 * Math.max(0, depth - .04)) * (.82 + .3 * rand())
  return new THREE.Color(burlap[Math.floor(rand() * burlap.length)]).multiplyScalar(k).multiply(damp).getHex()
}

// A plank, pole or sleeper between two points of a face: [u, y, depth into it].
function strut(b, world, mat, from, to, wide, thick, tint) {
  const a = new THREE.Vector3(from[0], from[1], -from[2]), c = new THREE.Vector3(to[0], to[1], -to[2])
  const along = c.clone().sub(a), length = along.length()
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), along.normalize())
  b.add(mat, new RoundedBoxGeometry(length, wide, thick, 1, Math.min(.012, thick / 3)), world,
    new THREE.Matrix4().compose(a.add(c).multiplyScalar(.5), turn, new THREE.Vector3(1, 1, 1)), tint)
}

// A cask of bulged staves and three rusted hoops, its own frame: standing on y = 0.
function cask(b, world, matrix) {
  const profile = [[.235, 0], [.29, .18], [.31, .4], [.29, .62], [.235, .8]].map(([r, y]) => new THREE.Vector2(r, y - .4))
  for (let i = 0; i < 17; i++) {
    b.add('wood', new THREE.LatheGeometry(profile, 1, i * Math.PI * 2 / 17, Math.PI * 2 / 17 - .025), world, matrix,
      new THREE.Color(b.pick(timber)).multiplyScalar(.55 + .35 * b.rand()), { flat: 1 })
  }
  for (const [y, r] of [[-.34, .256], [-.14, .305], [.14, .305], [.34, .256]]) {
    b.add('iron', new THREE.TorusGeometry(r, .011, 4, 34), world, matrix.clone().multiply(b.at(0, y, 0, Math.PI / 2)), 0x6e665c, { flat: 1 })
  }
  for (const y of [-.375, .375]) b.add('wood', new THREE.CircleGeometry(.235, 17), world, matrix.clone().multiply(b.at(0, y, 0, y < 0 ? Math.PI / 2 : -Math.PI / 2)), 0x6a5a48, { flat: 1 })
}

/**
 * Behind the big pieces: a heap, not a wall. Sacks mound high in one place and slump low in the next,
 * each course sitting a little back from the one under it; over them cases, sheet iron and boards as
 * they were thrown; a ragged course of sacks along the crown. Returns nothing: it only fills.
 */
function heap(b, k, world, w, h, gaps = []) {
  // How far the heap stands back to leave a named thing its place.
  const back = (u, y) => gaps.some(([from, to, top]) => u > from && u < to && y < top) ? .15 : 0
  const { rand, pick, scan } = b
  const phase = rand() * 6.3, mound = u => .62 + .36 * Math.sin(u * 2.1 + phase) + .2 * Math.sin(u * 4.7 + phase * 2)
  for (let course = 0, y = 0; course < 5; course++, y += .24) {
    for (let u = -w / 2 + .04; u < w / 2 - .12;) {
      const len = Math.min(.55 + rand() * .45, w / 2 - .04 - u)
      const mid = u + len / 2
      u += len * (.9 + rand() * .08)
      if (course > 1 && y > mound(mid)) continue
      // Nothing stands out past the face by more than a few fingers.
      const depth = Math.max(0, .015 + course * .045 + (rand() - .5) * .13) + back(mid, y)
      scan('bag', world, mid, Math.max(0, y - .02 + (course ? (rand() - .5) * .07 : 0)), depth, [len, .21 + rand() * .11, .34 + rand() * .1],
        bagTint(rand, y, depth), (rand() - .5) * (course ? .16 : .05), (rand() - .5) * .22)
    }
  }
  // Freight and iron on the mound, none square to the street or to its neighbour.
  for (let u = -w / 2; u < w / 2 - .2;) {
    const span = Math.min(.55 + rand() * .55, w / 2 - u), mid = u + span / 2
    u += span
    let y = Math.max(.5, mound(mid) - .06)
    while (y < h - .42) {
      const tall = Math.min(.34 + rand() * .42, h - .2 - y), yaw = (rand() - .5) * .3, roll = (rand() - .5) * .42
      // A case turned askew sits further in, so its near corner does not stand out of the heap.
      const depth = .07 + Math.abs(yaw) * span * .5 + rand() * .14 + back(mid, y)
      if (rand() < .72) {
        const kind = span > .85 ? 'long' : 'chest'
        // Kept inside the box's own width: the neighbour's face may sit further back.
        const wide = span * (.76 + rand() * .2), room = Math.max(0, w / 2 - wide / 2 - Math.abs(roll) * tall * .7)
        scan(kind, world, Math.max(-room, Math.min(room, mid + (rand() - .5) * .16)), y, depth, [wide, tall, .38],
          new THREE.Color(pick(timber)).multiplyScalar(.5 + rand() * .42).getHex(), roll, yaw)
      } else if (rand() < .55) {
        k.corrugated(Math.max(-w / 2 + span / 2 + .1, Math.min(w / 2 - span / 2 - .1, mid)), y + tall / 2, depth, span * .94, tall * 1.1, roll * .6, pick([0x777b74, 0x96704f, 0x5f6a64]))
      } else {
        for (let n = 0; n < 4; n++) {
          const yy = y + n * tall / 4 + .05
          k.board('wood', Math.max(-w / 2 + span / 2 + .1, Math.min(w / 2 - span / 2 - .1, mid)), yy, depth + rand() * .1, span * (.8 + rand() * .15), .09 + rand() * .06, .03, roll + (rand() - .5) * .2,
            new THREE.Color(pick(timber)).multiplyScalar(.45 + rand() * .4))
        }
      }
      y += tall * (.82 + rand() * .14)
    }
  }
  // The crown.
  for (let u = -w / 2 + .05; u < w / 2 - .12;) {
    const len = Math.min(.4 + rand() * .5, w / 2 - .05 - u)
    const tall = .19 + rand() * .09, depth = .05 + rand() * .2, y = h - .27 - rand() * .14 + (rand() < .3 ? .09 : 0)
    scan('bag', world, u + len / 2, y, depth, [len * 1.02, tall, .36], bagTint(rand, 1, depth), (rand() - .5) * .22, (rand() - .5) * .3)
    u += len * .94
  }
  // Timber driven in from the street and left where it stuck, feet on the setts.
  for (let n = 0; n < Math.round(w / 1.1); n++) {
    const u = -w / 2 + .35 + rand() * (w - .7), lean = (rand() - .5) * 1.1
    strut(b, world, 'wood', [u, .02, -.035], [Math.max(-w / 2 + .1, Math.min(w / 2 - .1, u + lean)), .9 + rand() * (h - 1), .08],
      .07 + rand() * .06, .035, new THREE.Color(pick(timber)).multiplyScalar(.55 + rand() * .35))
  }
  // And a couple of ends standing proud of the crown: thin, so a round still goes where it looks to.
  for (let n = 0; n < 2; n++) {
    const u = -w / 2 + .3 + rand() * (w - .6)
    strut(b, world, 'wood', [u, h - .55, .2], [u + (rand() - .5) * .7, h + .24 + rand() * .42, .14], .05 + rand() * .05, .03,
      new THREE.Color(pick(timber)).multiplyScalar(.4 + rand() * .3))
  }
  // Loose on the setts under it all: broken laths and a few stones' worth of rubbish.
  for (let n = 0; n < Math.round(w * 2.5); n++) {
    const u = -w / 2 + rand() * w, z = -(.06 + rand() * .42), turn = rand() * 3.2
    b.add('wood', new THREE.BoxGeometry(.1 + rand() * .42, .014, .025 + rand() * .06), world, b.at(u, .014 + rand() * .02, -z, 0, turn, (rand() - .5) * .06),
      new THREE.Color(pick(timber)).multiplyScalar(.25 + rand() * .3), { flat: 1 })
  }
}

// The open end of a gate: sacks laid header and stretcher, slumping back as they rise, and two boards propped.
function flank(b, world, w, h) {
  const { rand, scan, pick } = b
  for (let y = 0, course = 0; y < h - .08; y += .2 + rand() * .045, course++) {
    for (let u = -w / 2 + .05 + (course % 2) * .1; u < w / 2 - .25;) {
      const len = Math.min(.34 + rand() * .36, w / 2 - .05 - u), depth = .02 + course * .014 + rand() * .1
      scan('bag', world, u + len / 2, y, depth, [len * 1.04, .2 + rand() * .1, .34], bagTint(rand, y, depth), (rand() - .5) * .14, (rand() - .5) * .2)
      u += len * .97
    }
  }
  for (const side of [-1, 1]) {
    strut(b, world, 'wood', [side * w * (.15 + rand() * .2), .02, -.05], [side * w * (rand() * .25), h * (.7 + rand() * .35), .02], .09 + rand() * .05, .035,
      new THREE.Color(pick(timber)).multiplyScalar(.55))
  }
}

// The named things, three to a face: [south face, north face] of each box, west to east.
const layouts = {
  south: [['door', 'cart'], ['bench', 'cask'], ['cart', 'door']],
  north: [['cask', 'door'], ['cart', 'bench'], ['door', 'cart']]
}
const stains = [paints.green, paints.oxblood, paints.blue]

// Where each leaves the heap open for itself: [from, to, up to] along the face.
const gaps = {
  door: w => [[-w / 2 + .3, w / 2 - .5, 1.6]],
  cart: (w, h, i) => [[i === 0 ? -w / 2 : -w * .4, i === 0 ? w * .4 : w / 2, 1.05]],
  cask: (w, h, i) => i === 1 ? [[-w * .1, w * .34, 1.2]] : [[-w * .34, w * .1, 1.2]]
}

// A scanned chair, table or bench (public/dress), where the heap has it: [id, u, y, depth, yaw, scale, tilt].
function thrown(props, world, id, u, y, depth, yaw = 0, tilt = 0, scale = 1) {
  const at = new THREE.Vector3(u, y, -depth).applyMatrix4(world)
  const turn = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().extractRotation(world), 'YXZ')
  props.push([id, at.x, at.y, at.z, turn.y + yaw, scale, tilt])
}

const compose = {
  // A house door off its hinges, foot out on the setts, head fallen back into the sacks.
  door({ b, k, world, w, h, bill, foot, i }) {
    const u = (b.rand() - .5) * (w - 2) - .15, tall = Math.min(1.92, h - .2), roll = (b.rand() < .5 ? -1 : 1) * (.11 + b.rand() * .12)
    const lean = new THREE.Matrix4().makeTranslation(u, 0, -.02).multiply(new THREE.Matrix4().makeRotationX(-.085))
    const leant = kit(b, world.clone().multiply(lean))
    leant.door(0, tall / 2 + .06, -.035, .86, tall, roll, new THREE.Color(stains[i % 3]).multiplyScalar(1.25).getHex())
    // Kicked and handled: bare wood shows along the bottom rail and round the knob.
    for (let n = 0; n < 16; n++) {
      const x = n < 10 ? (b.rand() - .5) * .76 : .2 + b.rand() * .17, y = n < 10 ? .1 + b.rand() * .22 : tall * .42 + (b.rand() - .5) * .3
      leant.board('wood', x - roll * (y - tall / 2), y, -.06, .02 + b.rand() * .07, .008 + b.rand() * .022, .004, (b.rand() - .5) * .5, 0x8a745a)
    }
    foot(u, -.02, 1, .3)
    k.placard(Math.min(w / 2 - .3, u + .95), 1.34, -.01, .1 - b.rand() * .3, bill[0])
  },
  // A handcart on its side: bed boards, one wheel still on the axle, the other come off and propped.
  cart({ b, k, world, w, h, bill, foot, i }) {
    const side = i === 0 ? 1 : -1, u = side * (w * .12), len = Math.min(1.9, w - 1.2), roll = side * (.13 + b.rand() * .07)
    const tint = new THREE.Color(stains[(i + 2) % 3]).multiplyScalar(.8).getHex()
    const bed = kit(b, world.clone().multiply(new THREE.Matrix4().makeTranslation(u, .72, -.02).multiply(new THREE.Matrix4().makeRotationZ(roll))))
    for (let n = 0; n < 5; n++) {
      if (n === 3) continue
      bed.board('paint', (b.rand() - .5) * .09, -.32 + n * .165, .02 + b.rand() * .04, len * (.9 + b.rand() * .12), .15, .04, (b.rand() - .5) * .035, tint)
    }
    for (const x of [-len * .42, -len * .02, len * .4]) bed.board('wood', x, -.01, .0, .07, .86, .034, (b.rand() - .5) * .06, 0xa8977e)
    // The wheel on the axle stands up over the bed; its twin leans on the heap with its rim in the dirt.
    bed.wheel(-side * len * .28, .2, -.03, .44, b.rand(), 0x7a5a3a)
    const lean = new THREE.Matrix4().makeTranslation(u + side * (len * .36), 0, -.015)
      .multiply(new THREE.Matrix4().makeRotationY(side * .1)).multiply(new THREE.Matrix4().makeRotationX(-.22))
    kit(b, world.clone().multiply(lean)).wheel(0, .49, -.05, .49, b.rand(), 0x6c4c32)
    foot(u + side * (len * .36), 0, .9, .22)
    for (const [from, to] of [[-.55, -.1], [.1, .5]]) {
      strut(b, world, 'wood', [Math.max(-w / 2 + .1, Math.min(w / 2 - .1, u + from * len * side)), .62, .02], [Math.max(-w / 2 + .1, Math.min(w / 2 - .1, u + to * len * side * 1.4)), h + .12 + b.rand() * .2, .08], .075, .06, 0xa8896a)
    }
    k.placard(-side * (w / 2 - .42), h - .5, -.015, side * .13, bill[1])
  },
  // A depot bench heaved up crooked, and sleepers with their chair plates stood against it.
  bench({ b, k, world, w, h, bill, props, foot }) {
    thrown(props, world, 'painted_wooden_bench', -.22, .86, .14, .14, -.42, 1.25)
    for (const [u, tall, lean] of [[w / 2 - .42, h - .08, .2], [-w / 2 + .5, h * .62, -.34]]) {
      const frame = new THREE.Matrix4().makeTranslation(u, 0, -.03).multiply(new THREE.Matrix4().makeRotationX(-.06))
      kit(b, world.clone().multiply(frame)).sleeper(0, tall / 2 - .02, -.02, tall, Math.PI / 2 + lean)
      foot(u, -.03, .5, .25)
    }
    thrown(props, world, 'wooden_table_02', .72, h + .3, .38, .35, Math.PI - .28)
    k.rope([[-w / 2 + .1, h - .4, .0], [-w * .15, h - .72, -.04], [w * .2, h - .46, -.02], [w / 2 - .1, h - .66, .03]])
    k.placard(w * .2, 1.24, -.02, -.15, bill[2])
  },
  // Casks: one stood up and one on its side at the foot, a tarpaulin dragged over the crown.
  cask({ b, k, world, w, h, bill, foot, i }) {
    const side = i === 1 ? 1 : -1, u = side * w * .22
    cask(b, world, b.at(u, .39, -.3, .03, b.rand() * 3, -.06))
    cask(b, world, b.at(u - side * .72, .28, -.34, 0, side * .1, Math.PI / 2 + .09))
    cask(b, world, b.at(u - side * .22, .99, -.36, .05, b.rand() * .3 - .15, Math.PI / 2 - .5))
    foot(u, 0, .75, .32)
    foot(u - side * .72, 0, .95, .32)
    k.tarp(-u * .9, h + .06, w * .3, h * .5, 0x4f564c, .3)
    k.placard(-u - side * .15, 1.4, -.02, side * .18, bill[3])
  }
}

/**
 * One gate. `boxes` are its three strike boxes, `bill` four poster tiles.
 * Returns the merged meshes and the scanned pieces to instance.
 */
export function buildBarricade(boxes, atlas) {
  const b = builder(), { add, at, rand, pick } = b
  const gate = boxes[0].z > 0 ? 'south' : 'north'
  const bill = [0, 1, 5, 2].map(i => atlas.tiles[i])
  const props = [], feet = []
  ;[...boxes].sort((a, c) => a.x - c.x).forEach((box, i) => {
    const h = box.h
    const centre = at(box.x, 0, box.z)
    // Dark mass behind it all, well back from every face, in uneven lengths so no edge of it rules a line.
    for (let x = -box.w / 2 + (i === 0 ? .5 : .01); x < box.w / 2 - (i === 2 ? .5 : .02);) {
      const wide = Math.min(.25 + rand() * .3, box.w / 2 - (i === 2 ? .49 : .01) - x), tall = h - .45 - rand() * .2
      add('wood', new THREE.BoxGeometry(wide + .004, tall, box.d - .95), centre, at(x + wide / 2, tall / 2, 0), 0x241f1a, { flat: 1 })
      x += wide
    }
    // Over it, boards stood on end and nailed where they met: no two tops level.
    for (let x = -box.w / 2 + .01; x < box.w / 2 - .02;) {
      const wide = Math.min(.09 + rand() * .11, box.w / 2 - .01 - x)
      for (const side of [-1, 1]) {
        const tall = h - .012 + rand() * rand() * .17
        // Laid out flat and then stood up, so the grain runs with the board.
        add('wood', new THREE.BoxGeometry(tall, wide + .006, .035), centre, at(x + wide / 2, tall / 2, side * (box.d / 2 - .405 - rand() * .006), 0, 0, PI / 2),
          new THREE.Color(pick(timber)).multiplyScalar(.2 + rand() * .5), { flat: 1 })
      }
      x += wide
    }
    for (const [turn, w, out, name] of /** @type {[number, number, number, number][]} */ ([
      [0, box.w, box.d / 2, 0], [PI, box.w, box.d / 2, 1], [PI / 2, box.d, box.w / 2, -1], [-PI / 2, box.d, box.w / 2, -1]
    ])) {
      // The two sides of a box that stand against its neighbour are never seen.
      const world = new THREE.Matrix4().makeRotationY(turn).setPosition(box.x, 0, box.z)
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, out))
      const end = name < 0 && (turn > 0 ? i === 2 : i === 0)
      if (name < 0 && !end) continue
      const deed = name >= 0 ? layouts[gate][i][name] : ''
      if (end) flank(b, world, w, h)
      else heap(b, kit(b, world), world, w, h, gaps[deed]?.(w, h, i) || [])
      const foot = (u, depth, wide, deep) => {
        const p = new THREE.Vector3(u, 0, -depth).applyMatrix4(world)
        const along = Math.abs(Math.sin(turn)) > .5
        feet.push({ x: p.x, z: p.z, w: along ? deep : wide, d: along ? wide : deep })
      }
      // The long line where the heap meets the street, in short lengths of uneven reach.
      for (let u = -w / 2; u < w / 2 - .05;) {
        const wide = Math.min(.45 + rand() * .5, w / 2 - u)
        foot(u + wide / 2, -.02 + rand() * .06, wide + .1, .22 + rand() * .2)
        u += wide
      }
      if (deed) compose[deed]({ b, k: kit(b, world), world, w, h, bill, props, foot, i })
      // Where the lantern is (debris.js crateLanterns): a post for it, not thin air.
      if (name >= 0 && i === 1 && name === (gate === 'south' ? 0 : 1)) {
        strut(b, world, 'wood', [.04, 0, .02], [-.02, 1.98, .02], .07, .07, 0x8a7760)
        strut(b, world, 'wood', [-.02, 1.93, .02], [0, 1.93, -.15], .045, .045, 0x8a7760)
      }
    }
    // Sacking and broken board over the top, for whoever looks down on it.
    const world = new THREE.Matrix4().makeTranslation(box.x, 0, box.z)
    for (let x = -box.w / 2 + .12; x < box.w / 2 - .12; x += .2 + rand() * .2) {
      add('wood', new THREE.BoxGeometry(.11 + rand() * .12, .035, box.d * (.45 + rand() * .4)), world,
        at(x, h - .12 - rand() * .08, (rand() - .5) * .2, 0, (rand() - .5) * .7, (rand() - .5) * .2), new THREE.Color(pick(timber)).multiplyScalar(.36), { flat: 1 })
    }
  })
  const group = new THREE.Group()
  group.name = 'Blackwater / barricade ' + gate
  const made = materials(atlas)
  for (const [name, list] of Object.entries(b.parts)) {
    const mesh = new THREE.Mesh(mergeGeometries(list), made[name])
    mesh.geometry.computeBoundingSphere()
    mesh.name = `Blackwater / barricade cover / ${gate} ${name}`
    // Thin cloth shading itself shows as a black hole in the flag.
    mesh.castShadow = mesh.receiveShadow = name !== 'cloth'
    group.add(mesh)
  }
  return { group, scans: b.items, props, feet, name: gate }
}

// A hurricane lamp: brass font, smoked chimney, wire guard, tin cap and bail.
export function hurricaneLantern(x, y, z) {
  const out = -Math.sign(z)
  const tin = new THREE.MeshStandardMaterial({ color: 0x3c423c, roughness: .46, metalness: .8 })
  const brass = new THREE.MeshStandardMaterial({ color: 0x8a6a34, roughness: .38, metalness: .9 })
  const glass = new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: .08, transparent: true, opacity: .42,
    emissive: 0xff8a2a, emissiveIntensity: .32, depthWrite: false })
  const flame = new THREE.MeshBasicMaterial({ color: 0xffa648 })
  const group = new THREE.Group()
  group.name = 'Blackwater / barricade cover / lantern'
  const put = (geometry, material, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(px, py, pz)
    mesh.rotation.set(rx, ry, rz)
    mesh.name = group.name
    group.add(mesh)
    return mesh
  }
  const lathe = points => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 16)
  put(lathe([[0, -.15], [.072, -.15], [.078, -.135], [.064, -.12], [.074, -.1], [.07, -.075], [.036, -.062], [0, -.062]]), brass, 0, 0, 0)
  put(new THREE.CylinderGeometry(.038, .044, .028, 14), tin, 0, -.052, 0)
  put(lathe([[.034, -.04], [.06, -.005], [.062, .025], [.045, .062], [.031, .09]]), glass, 0, 0, 0)
  put(new THREE.SphereGeometry(.012, 8, 8), flame, 0, -.004, 0).scale.set(1, 2.3, 1)
  put(lathe([[.034, .09], [.052, .098], [.056, .116], [.03, .128], [.034, .14], [.016, .158], [0, .158]]), tin, 0, 0, 0)
  for (const height of [-.012, .05]) put(new THREE.TorusGeometry(height > 0 ? .058 : .068, .0032, 4, 20), tin, 0, height, 0, Math.PI / 2)
  for (const angle of [0, 1, 2, 3]) {
    const a = angle * Math.PI / 2 + Math.PI / 4
    const curve = new THREE.CatmullRomCurve3([[.044, -.05], [.072, -.01], [.062, .05], [.046, .095]]
      .map(([r, h]) => new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)))
    put(new THREE.TubeGeometry(curve, 10, .0032, 4), tin, 0, 0, 0)
  }
  // The side tubes that feed the burner, and the carrying bail over them.
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[.05, -.075], [.092, -.045], [.094, .08], [.05, .128]]
      .map(([r, h]) => new THREE.Vector3(side * r, h, 0)))
    put(new THREE.TubeGeometry(curve, 14, .007, 6), tin, 0, 0, 0)
  }
  put(new THREE.TorusGeometry(.082, .0036, 4, 20, Math.PI), tin, 0, .122, 0)
  // Hung from a strap nailed to the works behind it.
  put(new THREE.TorusGeometry(.012, .0035, 4, 10), tin, 0, .214, 0, 0, Math.PI / 2)
  put(new THREE.BoxGeometry(.022, .008, .24), tin, 0, .229, out * .11)
  put(new THREE.BoxGeometry(.03, .11, .008), tin, 0, .19, out * .226)
  group.position.set(x, y, z)
  return { group, flame }
}
