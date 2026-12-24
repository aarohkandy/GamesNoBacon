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

// What each face shows, west box to east: [south face, north face].
const layouts = {
  south: [['doors', 'crates'], ['bench', 'cart'], ['cart', 'doors']],
  north: [['cart', 'bench'], ['doors', 'crates'], ['bench', 'doors']]
}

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
  const paint = dressMaterial('painted_plaster_wall', { gain: 1.3, roughness: .68 })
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

// Behind the big pieces: a different heap in every stretch, never a hole.
function fill(b, k, w, h) {
  const { rand, pick } = b
  // The bottom courses lap a finger past the corners, so no slit opens there.
  for (let course = 0; course < 3; course++) k.sacks(-w / 2 - .03, w / 2 + .03, course * .27, .07, .3, .38, course % 2 ? .55 : .7)
  const n = Math.max(1, Math.round(w / .85))
  const first = Math.floor(rand() * 4)
  for (let i = 0; i < n; i++) {
    const span = w / n, u = -w / 2 + (i + .5) * span, kind = (first + i) % 4, base = .76
    if (kind === 0) {
      for (let x = u - span / 2; x < u + span / 2 - .05; x += .175) {
        const tall = h - base - .02 - rand() * .08
        k.board('wood', x + .085, base + tall / 2, .13 + rand() * .06, tall, .165, .035, PI / 2 + (rand() - .5) * .05, pick(timber))
      }
      k.board('wood', u, base + (h - base) * (.3 + rand() * .4), .08, span, .13, .035, (rand() - .5) * .22, pick(timber))
    } else if (kind === 1) {
      let y = base
      while (y < h - .12) {
        let tall = Math.min(.42 + rand() * .3, h - y)
        if (h - y - tall < .3) tall = h - y
        const wide = span * (.82 + rand() * .17)
        // The outermost cases stand flush with the corner of the box.
        const slide = i === 0 ? -.5 : i === n - 1 ? .5 : rand() - .5
        k.crate(u + slide * (span - wide), y, .08 + rand() * .07, [wide, tall - .012, .42])
        y += tall
      }
    } else if (kind === 2) {
      k.corrugated(u, (base + h) / 2 - .01, .1, span + .04, h - base - .02, (rand() - .5) * .03, pick([0x8c9088, 0xb08a68, 0x76807a]))
      k.board('wood', u + (rand() - .5) * .3, (base + h) / 2, .045, h - base + .05, .11, .03, PI / 2 + (rand() - .5) * .5, pick(timber))
    } else {
      for (let y = base; y < h - .1;) {
        const tall = h - y < .55 ? h - y : .27
        k.sacks(u - span / 2 - .03, u + span / 2 + .03, y, .1, tall, .34, .55)
        y += tall
      }
    }
  }
}

const compose = {
  doors(b, k, w, h, bill) {
    const tall = Math.min(2.02, h - .14)
    k.corrugated(.1, .55 + (h - .6) / 2, .075, 1.05, h - .6, -.03, 0x9a7a60)
    k.door(-w * .26, tall / 2 + .06, .02, .9, tall, .085, paints.green)
    k.door(w * .2, tall * .47 + .09, -.02, .84, tall * .93, -.17, paints.oxblood)
    k.sleeper(.14, h * .52, -.045, Math.min(w - .5, 2.5), .43)
    k.sacks(-w * .5 + .03, -w * .06, 0, -.035, .3)
    k.sacks(w * .06, w * .5 - .03, 0, -.03, .31)
    k.sacks(-w * .42, -w * .16, .27, -.015, .27)
    k.board('wood', w / 2 - .17, h - .34, .02, .9, .15, .04, PI / 2 - .14, 0xd9c8a8)
    k.placard(w * .42, 1.3, -.035, -.12, bill[0])
    k.rope([[-w / 2 + .05, h - .3, .03], [-w * .2, h - .52, -.03], [w * .1, h - .36, -.045], [w / 2 - .06, h - .55, .03]])
  },
  cart(b, k, w, h, bill) {
    const len = Math.min(2.35, w - .72)
    k.cart(-w / 2 + len / 2 + .12, .62, len, .06, paints.blue)
    const right = -w / 2 + len + .2
    k.crate((right + w / 2) / 2, 0, -.03, [w / 2 - right - .04, .66, .5])
    k.crate((right + w / 2) / 2 - .03, .66, .01, [w / 2 - right - .14, .52, .46], 0xe4d6bc, .05)
    for (const [y, depth] of [[1.14, .02], [1.39, .04]]) k.sacks(-w / 2 + .05, w * .02, y, depth, .28)
    k.tarp(w * .17, h, w * .44, h - 1.12, 0x767c62)
    k.rod('wood', [-w * .1, .9, .0], [w / 2 - .12, h - .1, -.01], .036, 0xd0b48a)
    k.rod('wood', [-w * .22, .98, .01], [w / 2 - .42, h - .02, .0], .036, 0xc4a67e)
    k.board('wood', -w * .28, h - .26, -.02, 1.3, .17, .04, -.11, 0xcbb694)
    k.placard(-w * .32, h - .5, -.045, .09, bill[1])
  },
  bench(b, k, w, h, bill) {
    k.sacks(-w / 2 + .03, w / 2 - .66, 0, -.03, .32)
    k.sacks(-w / 2 + .2, w / 2 - .8, .28, -.02, .29)
    k.bench(-w * .1, 1.04, -.015, Math.min(2.2, w - .8), -.085, paints.green)
    // Sleepers driven upright at one end, wired together.
    for (const [x, tall, lean] of [[w / 2 - .17, h - .06, .02], [w / 2 - .44, h - .3, -.07]]) k.sleeper(x, tall / 2, -.02, tall, PI / 2 + lean)
    k.crate(-w * .29, 1.52, .01, [.82, Math.min(.68, h - 1.53), .5], 0xf0ddb8, .03)
    k.tarp(w * .06, h, w * .3, h - 1.42, 0x545c58)
    k.board('paint', -w * .05, h - .2, -.015, w * .55, .14, .035, .07, paints.cream)
    k.rope([[w / 2 - .05, 1.55, -.05], [w / 2 - .5, 1.38, -.06], [w * .1, 1.7, -.02], [-w * .45, 1.5, .04]])
    k.rope([[w / 2 - .06, 1.63, -.05], [w / 2 - .46, 1.48, -.06], [w * .16, 1.9, -.01]])
    k.placard(-w * .4, 1.28, -.04, .14, bill[2])
  },
  crates(b, k, w, h, bill) {
    k.crate(-w / 2 + .54, 0, -.02, [1.02, .7, .5])
    k.crate(-w / 2 + .46, .7, .01, [.74, .62, .48], 0xd2c4aa, -.035)
    k.crate(-w / 2 + 1.34, 0, .0, [.56, .5, .46], 0xb9ad9a)
    k.wheel(w * .04, .74, -.02, .72, b.rand(), paints.ochre)
    k.sacks(w * .12, w / 2 - .03, 0, -.03, .32)
    k.sacks(w * .2, w / 2 - .08, .28, -.015, .28)
    k.door(w * .32, 1.36, .015, .8, Math.min(1.7, h - .5), -1.36, paints.cream)
    k.sleeper(-w * .14, h - .2, -.03, Math.min(2.2, w - .7), -.06)
    k.tarp(-w * .27, h, w * .36, h - 1.25, 0x6a6e58)
    k.board('wood', w * .34, h - .28, -.02, 1.15, .16, .04, .2, 0xe0cca6)
    k.rope([[-w * .46, h - .42, -.045], [-w * .2, h - .66, -.06], [w * .02, h - .4, -.04], [w * .3, h - .12, .02]])
    k.placard(w * .42, 1.12, -.045, -.08, bill[3])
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
  ;[...boxes].sort((a, c) => a.x - c.x).forEach((box, i) => {
    const h = box.h
    const centre = at(box.x, 0, box.z)
    // Dark mass behind it all, well back from every face.
    add('wood', new THREE.BoxGeometry(box.w - .02, h - .015, box.d - .6), centre, at(0, (h - .015) / 2, 0), 0x3b342c, { flat: 1 })
    for (const [turn, w, out, name] of /** @type {[number, number, number, number][]} */ ([
      [0, box.w, box.d / 2, 0], [PI, box.w, box.d / 2, 1], [PI / 2, box.d, box.w / 2, -1], [-PI / 2, box.d, box.w / 2, -1]
    ])) {
      const world = new THREE.Matrix4().makeRotationY(turn).setPosition(box.x, 0, box.z)
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, out))
      const k = kit(b, world)
      fill(b, k, w, h)
      if (name >= 0) {
        compose[layouts[gate][i][name]](b, k, w, h, bill)
        // East box: out of the title camera's view, well to the right of the clock from the south start.
        if (i === 2 && name === 0) k.flag(w * .15, h)
      }
    }
    // Planks and sacking over the top, for whoever looks down on it.
    const world = new THREE.Matrix4().makeTranslation(box.x, 0, box.z)
    for (let x = -box.w / 2 + .12; x < box.w / 2 - .05; x += .23) {
      add('wood', new THREE.BoxGeometry(.2, .035, box.d - .12 - rand() * .2), world,
        at(x, h - .04 - rand() * .015, 0, 0, (rand() - .5) * .14), new THREE.Color(pick(timber)).multiplyScalar(.42), { flat: 1 })
    }
    const top = kit(b, world.clone())
    top.sacks(-box.w / 2 + .3 + rand() * .5, -box.w / 2 + 1.5 + rand() * .6, h - .2, -.18, .22, .36)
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
  return { group, scans: b.items, name: gate }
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
