// A morning's work left where it was on Cape Solis. The server knows none of it, so the rule is strict
// and tests/arena-life.test.js holds it: below head height nothing stands more than a shin's depth out
// of something solid, or a man walks through it. Goods that bulk hang overhead in slings.
// What stands where is the `places` table below: a redress changes rows, not code.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from './materials.js'
import { builder, kit, materials } from './dress-barricade.js'
import { scans } from './dress-cover.js'
import { makeDressAtlas } from './dress-posters.js'

const PI = Math.PI
const teal = 0x4f6f6a, red = 0x86392d, ochre = 0xa98a4c, blue = 0x55687c
// The cape's day sun, for the cloth that lets it through (light-table.js, MAPS.cape.day.sun).
const SUN = new THREE.Vector3(22, 20, 26).normalize()

/** What hangs or lies where: [kind, ...arguments]; on walls the arguments start x, z and the way the wall faces. */
export const places = [
  // Start and the quay.
  ['wheel', -10.1, 22, 0, 1], ['bills', -6.3, 22, 0, 1, [[0, 1.62, 1, .02], [.64, 1.58, 5, -.03], [.3, 1.02, 2, .06]]],
  ['hank', 11.3, 23.5, 0, 1], ['net', 13, 23.5, 0, 1, 1.5], ['hank', -16.9, 25, 0, 1], ['net', -19.3, 25, 0, 1, 2.1], ['coil', -17.9, 26.1],
  // Moorings.
  ['net', -28.4, 21, 0, 1, 2.6], ['wheel', -26.4, 21, 0, 1, red], ['spread', -32.9, 14.8, 3.4, 2.4, .2], ['coil', -31.2, 11.4, .42], ['coil', -24.6, 28.6],
  // Plaza, arcade and the exchange.
  ['wheel', 8.8, -7, 0, 1, ochre], ['bills', 6.2, -7, 0, 1, [[0, 1.66, 5, -.02], [.62, 1.7, 1, .03], [.34, 1.04, 4, .05]]],
  ['painting', -3.6, -8.8, 1, 0, 0xc8b88c], ['bills', -3.6, -6.6, 1, 0, [[0, 1.7, 2, .02], [.6, 1.64, 0, -.04]]],
  ['hank', -13.8, -11.6, 1, 0], ['wheel', -13.8, -16.1, 1, 0, red], ['painting', -20.2, -18.5, 0, 1, 0x8ea6a0], ['hank', -15.4, -32, 0, 1],
  ['wheel', 15.2, -31, 0, 1, blue], ['bills', 17.4, -31, 0, 1, [[0, 1.6, 0, .03], [.6, 1.66, 2, -.02]]],
  // Atrium, market and nursery.
  ['hank', 31, -13, -1, 0], ['wheel', 26, 7.1, 1, 0], ['net', 32, 12.2, -1, 0, 1.4], ['net', 26, 14.4, 1, 0, 1.7],
  ['bills', 32, 5.6, -1, 0, [[0, 1.66, 4, .02], [.58, 1.6, 1, -.05]]],
  // Slings the night shift left hanging.
  ['sling', -10.6, 22, 0, 1], ['sling', 7.1, 23.5, 0, 1, 'sacks'], ['sling', -23, 31.4, 1, 0], ['sling', -3.6, -13.4, 1, 0, 'sacks'],
  ['sling', 3.1, -9.2, -1, 0], ['sling', -20.6, -18.5, 0, 1, 'sacks'], ['sling', 14.5, -2, -1, 0], ['sling', 28, 29.5, -1, 0], ['sling', -8, 8.9, 1, 0, 'sacks'],
  // Cellar flaps in the footway, chain off a lighter, washing overhead.
  ...[[-8.4, 22, 0, 1], [9, 23.5, 0, 1], [-15, 25, 0, 1], [-15, 6, 1, 0], [6, -7, 0, 1], [-8.5, -10, -1, 0], [-18, -15, -1, 0], [22, -20, 0, 1], [32, 10, -1, 0]].map(row => ['hatch', ...row]),
  ['chain', -31.6, 22.6], ['chain', -25.3, 27.9, 18], ['chain', -30.6, -2.4], ['coil', -33.4, -6.2, .4],
  ['washing', -20, -32, -20, -23.9], ['washing', -13.8, -12.6, -8.5, -12.6], ['washing', -3.6, -8.8, 3.1, -8.8, 3.75],
  ['washing', 26, 12.9, 32, 12.9], ['washing', -15.2, 25, -15.2, 33.5], ['washing', -19, 3.2, -15, 3.2]
]

/** The dressing as merged parts and scanned pieces, before any material is made. */
export function capeLife(atlas, rows = places) {
  const b = builder(), { add, at, rand, pick } = b

  // A frame on a wall: u runs rightward as you face it, +z comes out of it.
  function wall(x, z, nx, nz, out = 0) {
    const world = new THREE.Matrix4().makeRotationY(Math.atan2(nx, nz)).setPosition(x + nx * out, 0, z + nz * out)
    return { world, k: kit(b, world) }
  }
  const ground = wall(0, 0, 0, 1)

  function handcart(x, z, nx, nz, tint) {
    const { k } = wall(x, z, nx, nz, .17)
    k.cart(0, .56, 1.65, .09 * (rand() < .5 ? -1 : 1), tint)
    for (const v of [-.14, .06]) k.rod('wood', [.45, .5 + v, -.03], [1.3, .03, -.1 + v * .3], .028, 0xc4a67e)
  }

  // Slatted boxes off the morning boat, the top one still with its catch.
  function fishBoxes(x, z, nx, nz, stacks) {
    const { world } = wall(x, z, nx, nz, .03)
    const piece = (mat, sx, sy, sz, px, py, pz, tint, turn) =>
      add(mat, new THREE.BoxGeometry(sx, sy, sz), world, at(px, py, pz, 0, turn, 0), tint)
    stacks.forEach((count, s) => {
      const u = s * .78 - (stacks.length - 1) * .39
      for (let i = 0; i < count; i++) {
        const turn = (rand() - .5) * .07, x0 = u + (rand() - .5) * .05, y = i * .19, tint = pick([0xd8c4a0, 0xb8a484, 0xc8b090])
        piece('wood', .68, .02, .38, x0, y + .012, .23, tint, turn)
        for (const dz of [-.19, .19]) for (const dy of [.055, .13]) piece('wood', .7, .055, .016, x0, y + dy, .23 + dz, tint, turn)
        for (const dx of [-.345, .345]) piece('wood', .024, .185, .39, x0 + dx, y + .095, .23, tint, turn)
        if (i === count - 1) {
          for (let n = 0; n < 11; n++) {
            const fish = new THREE.SphereGeometry(.1, 10, 6).scale(1, .22, .34)
            add('paint', fish, world, at(x0 + (rand() - .5) * .46, y + .06 + (n % 3) * .022, .13 + rand() * .2, 0, rand() * 1.2 - .6, 0), pick([0x9fb0b8, 0x7d919c, 0xb8c4c4]), { flat: 1 })
          }
        }
      }
    })
  }

  // A stone trough, its water standing dark, with a hand pump behind.
  function trough(x, z, nx, nz) {
    const { world, k } = wall(x, z, nx, nz)
    const block = (sx, sy, sz, px, py, pz) => add('stone', new THREE.BoxGeometry(sx, sy, sz), world, at(px, py, pz), 0xc8c2b4)
    block(1.5, .12, .42, 0, .14, .25)
    for (const dz of [.07, .43]) block(1.5, .34, .08, 0, .37, dz)
    for (const dx of [-.71, .71]) block(.08, .34, .3, dx, .37, .25)
    for (const dx of [-.5, .5]) block(.2, .14, .4, dx, .05, .25)
    add('water', new THREE.PlaneGeometry(1.36, .3), world, at(0, .48, .25, -PI / 2), 0xffffff, { flat: 1 })
    k.rod('iron', [-.55, .1, -.06], [-.55, 1.12, -.06], .045, 0x4a5450, 10)
    k.rod('iron', [-.55, .96, -.06], [-.55, .84, -.24], .022, 0x4a5450)
    k.rod('iron', [-.55, 1.1, -.06], [-.2, 1.32, -.1], .016, 0x4a5450)
  }

  // Twine knotted in squares, hanging from pegs, its foot gathered on the stones.
  function net(x, z, nx, nz, width, top = 2.35) {
    const { world, k } = wall(x, z, nx, nz)
    const cols = Math.round(width / .13), rows = 18, phase = rand() * 6
    const point = (i, j) => {
      const s = i / cols, t = j / rows
      const sag = .11 * Math.sin(s * PI * 3) * (1 - t)
      return [(s - .5) * width * (1 - .12 * Math.sin(t * PI)) + .03 * Math.sin(t * 9 + i),
        Math.max(.03 + .02 * Math.sin(i * 2.1), top - t * (top + .25) - Math.abs(sag)),
        -(.05 + .025 * Math.sin(s * 11 + phase) * t + .045 * t * t)]
    }
    for (let i = 0; i <= cols; i++) for (let j = 0; j < rows; j++) k.rod('canvas', point(i, j), point(i, j + 1), .006, 0x6a5a44, 3)
    for (let j = 1; j <= rows; j += 1) for (let i = 0; i < cols; i++) k.rod('canvas', point(i, j), point(i + 1, j), .006, 0x6a5a44, 3)
    k.board('wood', 0, top + .03, -.09, width + .24, .07, .07, 0, 0x8a6a48)
    for (let i = 1; i < cols; i += 2) {
      const [u, y, depth] = point(i, 1)
      add('wood', new THREE.CylinderGeometry(.045, .045, .09, 8), world, at(u, y, -depth + .02, 0, 0, PI / 2), 0xc08048)
    }
    // The netting needle and the twine, where the mending stopped.
    k.board('wood', width * .5 + .02, 1.02, -.11, .26, .045, .02, 1.1, 0xe0c08c)
    k.rope([[width * .5, 1.05, -.11], [width * .3, .6, -.12], [width * .42, .08, -.13], [width * .62, .03, -.11]], 0xb09a6c)
  }

  function bills(x, z, nx, nz, list) {
    const { world } = wall(x, z, nx, nz)
    list.forEach(([u, y, tile, roll], i) => {
      const g = new THREE.PlaneGeometry(.56, .82), uv = g.getAttribute('uv')
      const [l, bottom, r, , , t] = atlas.tiles[tile]
      uv.setXY(0, l, t); uv.setXY(1, r, t); uv.setXY(2, l, bottom); uv.setXY(3, r, bottom)
      add('bill', g, world, at(u, y, .022 + i * .002, 0, 0, roll), 0xded6c6, { uv: false, flat: 1 })
    })
  }

  // A front half painted: the new coat stops mid-stroke, ladder, pail and brush still there.
  function painting(x, z, nx, nz, tint) {
    const { world, k } = wall(x, z, nx, nz)
    const coat = new THREE.Shape()
    coat.moveTo(-.95, .68)
    coat.lineTo(.6, .68)
    for (let i = 0; i <= 9; i++) coat.lineTo(.6 - i * .172, 2.05 + .42 * Math.sin(i * .5) * (i < 6 ? 1 : 0) + (rand() - .5) * .16 - (i > 6 ? .5 : 0))
    add('paint', new THREE.ShapeGeometry(coat), world, at(0, 0, .016), tint, { flat: 1 })
    for (const dx of [-.22, .22]) k.rod('wood', [.5 + dx, 0, -.11], [.5 + dx * .72, 2.75, -.04], .03, 0xc8aa7c)
    for (let i = 1; i < 10; i++) {
      const t = i / 10.3, half = .22 * (1 - .28 * t), depth = .11 - .07 * t
      k.rod('wood', [.5 - half, 2.75 * t, -depth], [.5 + half, 2.75 * t, -depth], .016, 0xb89a6e)
    }
    add('iron', new THREE.CylinderGeometry(.065, .055, .14, 12, 1, true), world, at(.28, 1.3, .08), 0x9aa0a0)
    add('paint', new THREE.CircleGeometry(.062, 12), world, at(.28, 1.36, .08, -PI / 2), tint, { flat: 1 })
    add('paint', new THREE.CircleGeometry(.09, 10), world, at(-.12, .012, .11, -PI / 2), tint, { flat: 1 })
  }

  function coil(x, z, r = .34) {
    for (let turn = 0; turn < 4; turn++) {
      add('canvas', new THREE.TorusGeometry(r - turn * .045, .028, 6, 28), ground.world, at(x + turn * .012, .03 + turn * .03, z, PI / 2), 0x9a8660, { flat: 1 })
    }
  }

  // A seine spread out to dry, flat on the stones.
  function spread(x, z, w, d, turn) {
    const world = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z)
    const k = kit(b, world)
    const point = (i, j) => [(i / 16 - .5) * w + .08 * Math.sin(j * 1.3 + i * .4), .014 + .012 * Math.abs(Math.sin(i * 1.7 + j)),
      -((j / 12 - .5) * d + .08 * Math.sin(i * 1.1 + j * .5))]
    for (let i = 0; i <= 16; i++) for (let j = 0; j < 12; j++) k.rod('canvas', point(i, j), point(i, j + 1), .006, 0x5c5040, 3)
    for (let j = 0; j <= 12; j++) for (let i = 0; i < 16; i++) k.rod('canvas', point(i, j), point(i + 1, j), .006, 0x5c5040, 3)
    for (let i = 0; i <= 16; i += 2) {
      const [u, , depth] = point(i, 0)
      add('wood', new THREE.CylinderGeometry(.04, .04, .1, 8), world, at(u, .045, -depth, 0, 0, PI / 2), 0xc08048)
    }
  }

  // Washing between two fronts. Nothing hangs lower than a man's reach.
  function washing(ax, az, bx, bz, y = 3.55) {
    const length = Math.hypot(bx - ax, bz - az)
    const world = new THREE.Matrix4().makeRotationY(Math.atan2(-(bz - az), bx - ax)).setPosition((ax + bx) / 2, 0, (az + bz) / 2)
    const k = kit(b, world)
    const sag = u => y - .2 * (1 - (2 * u / length) ** 2)
    k.rope(Array.from({ length: 9 }, (_, i) => {
      const u = (i / 8 - .5) * length
      return [u, sag(u), 0]
    }), 0xb8a880)
    for (const end of [-1, 1]) k.rod('iron', [end * length / 2, y, 0], [end * (length / 2 - .12), y, 0], .025, 0x4a4d4c)
    // The canvas photograph is brown hessian, so a dyed cloth has to be lifted over it: these are the
    // colours to multiply it by, not the colours seen.
    const linen = () => pick([[2.3, 2.8, 4], [2, 2.45, 3.5], [1.75, 2.25, 3.5]])
    const blue = [.5, 1.05, 2.9], scarlet = [1.3, .27, .32]
    // Thin cloth: both faces answer to the sun's side of the line, so against it the light comes through.
    const across = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(world))
    if (across.dot(SUN) < 0) across.negate()
    function cloth(g, local, rgb) {
      for (const behind of [false, true]) {
        const copy = g.index ? g.toNonIndexed() : g.clone()
        if (behind) {
          for (const name of ['position', 'normal']) {
            const data = copy.getAttribute(name)
            for (let i = 0; i < data.count; i += 3) {
              for (let c = 0; c < 3; c++) {
                const first = data.getComponent(i + 1, c)
                data.setComponent(i + 1, c, data.getComponent(i + 2, c))
                data.setComponent(i + 2, c, first)
              }
            }
          }
        }
        add('canvas', copy, world, local, new THREE.Color(...rgb), { flat: 1 })
        const made = b.parts.canvas.at(-1), position = made.getAttribute('position'), normal = made.getAttribute('normal')
        const out = new THREE.Vector3(), n = new THREE.Vector3()
        // Which side of the line this copy is on: its own face, before the light is turned to the sun.
        out.fromBufferAttribute(normal, 0)
        const side = Math.sign(out.dot(across)) * (behind ? -1 : 1) || 1
        for (let i = 0; i < position.count; i++) {
          n.fromBufferAttribute(normal, i)
          if (n.dot(across) < 0) n.negate()
          n.multiplyScalar(.45).addScaledVector(across, .55)
          n.y += .55
          n.normalize()
          normal.setXYZ(i, n.x, n.y, n.z)
          position.setXYZ(i, position.getX(i) + across.x * side * .004, position.getY(i), position.getZ(i) + across.z * side * .004)
        }
      }
    }
    // The second or third thing pegged out, the first on a short line.
    let item = 0
    const blanket = length < 4 ? 0 : 1 + Math.floor(rand() * 2)
    for (let u = -length / 2 + .45; u < length / 2 - .7; item++) {
      // One red blanket to a line; the rest is linen, ticking and what people wear.
      const red = item === blanket
      const kind = red ? 0 : Math.floor(rand() * 4)
      const w = [1.05, .56, .46, .34][kind], tall = [.86, .66, .8, .5][kind]
      const ticking = !red && (kind === 3 || (kind === 0 && rand() < .5))
      const mid = u + w / 2
      const slope = (sag(mid + .05) - sag(mid - .05)) * 10
      const local = at(mid, sag(mid) - .01, 0, (rand() - .5) * .22, (rand() - .5) * .18, Math.atan(slope))
      if (kind === 1 || kind === 2) {
        const s = new THREE.Shape()
        const outline = kind === 1
          // A shirt, hung by its tail; trousers by the waist.
          ? [[-.28, 0], [.28, 0], [.28, -.42], [.44, -.34], [.5, -.5], [.26, -.66], [-.26, -.66], [-.5, -.5], [-.44, -.34], [-.28, -.42]]
          : [[-.23, 0], [.23, 0], [.22, -.8], [.07, -.8], [0, -.26], [-.07, -.8], [-.22, -.8]]
        outline.forEach(([px, py], i) => i ? s.lineTo(px, py) : s.moveTo(px, py))
        cloth(new THREE.ShapeGeometry(s), local, kind === 2 ? pick([blue, [1.1, 1.5, 2.6]]) : linen())
      } else {
        const phase = rand() * 6, ground = linen()
        // Ticking is linen with narrow blue stripes: sewn here from upright strips that share the folds.
        const strips = ticking ? 11 : 1
        for (let strip = 0; strip < strips; strip++) {
          const wide = w / strips
          const g = new THREE.PlaneGeometry(wide, tall, ticking ? 1 : 10, 6).translate(-w / 2 + wide * (strip + .5), -tall / 2, 0)
          const p = g.getAttribute('position')
          for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 11 + phase) * .05 * -p.getY(i) / tall)
          g.computeVertexNormals()
          cloth(g, local, red ? scarlet : strip % 2 ? blue : ground)
        }
      }
      for (const side of [-.38, .38]) add('wood', new THREE.BoxGeometry(.022, .07, .03), world, at(mid + side * w, sag(mid + side * w), 0), 0xd0b080, { flat: 1 })
      u += w + .14 + rand() * .3
    }
  }

  // One kilderkin on its side, its front `v` out of the face.
  function cask(world, u, y, v) {
    const profile = [[0, -.33], [.19, -.33], [.21, -.3], [.228, -.16], [.235, 0], [.228, .16], [.21, .3], [.19, .33], [0, .33]]
      .map(([r, h]) => new THREE.Vector2(r, h))
    add('wood', new THREE.LatheGeometry(profile, 14).rotateY(rand() * 6), world, at(u, y, v, 0, 0, PI / 2), pick([0x9a7450, 0x846044, 0xa88460]))
    for (const [off, r] of [[-.29, .216], [-.17, .231], [.17, .231], [.29, .216]]) {
      add('iron', new THREE.CylinderGeometry(r, r, .034, 14, 1, true), world, at(u + off, y, v, 0, 0, PI / 2), 0x5a524a)
    }
  }

  // Kilderkins waiting for the excise man, bellied staves and iron hoops, chocked on a pair of skids.
  function casks(x, z, nx, nz, count, upper = 0) {
    const { world, k } = wall(x, z, nx, nz, .02)
    const one = (u, y) => cask(world, u, y, .25)
    const width = count * .7
    for (const depth of [-.12, -.38]) k.board('wood', 0, .04, depth, width + .16, .08, .08, 0, 0x6a5038)
    for (let i = 0; i < count; i++) one((i + .5) * .7 - width / 2, .31)
    for (let i = 0; i < upper; i++) one((i + 1) * .7 - width / 2, .71)
    for (const end of [-1, 1]) k.board('wood', end * (width / 2 + .02), .12, -.2, .09, .1, .3, end * .7, 0x8a6a48)
  }

  // Meal sacks slumped against each other, their necks tied off.
  function sacks(x, z, nx, nz, count) {
    const { world } = wall(x, z, nx, nz, .02)
    const sack = (u, y, turn, lean) => {
      const g = new THREE.BoxGeometry(.46, .58, .3, 5, 6, 4), pos = g.getAttribute('position'), v = new THREE.Vector3()
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
        const h = v.y / .58 + .5
        // Full and heavy at the foot, gathered to a neck at the head.
        const girth = (1 - .55 * Math.max(0, h - .62) / .38) * (1 + .1 * Math.sin(h * 3))
        const round = 1 - .16 * ((v.x / .23) ** 2 * (v.z / .15) ** 2)
        v.x *= girth * round * (1 + .12 * (v.z / .15) ** 2 * (h < .5 ? 1 : 0))
        v.z *= girth * round * (1 - .3 * (v.x / .23) ** 4)
        v.y += .018 * Math.sin(v.x * 23 + u * 7) * Math.sin(v.z * 19)
        pos.setXYZ(i, v.x, v.y, v.z)
      }
      g.computeVertexNormals()
      const tint = pick([0xc8b898, 0xb4a284, 0xd4c4a0])
      add('canvas', g, world, at(u, y, .24, -.1, turn, lean), tint)
      add('canvas', new THREE.CylinderGeometry(.05, .035, .09, 7), world, at(u - lean * .33, y + .31, .21, -.2, 0, lean), tint)
    }
    for (let i = 0; i < count; i++) sack((i - (count - 1) / 2) * .46, .29, (rand() - .5) * .35, (rand() - .5) * .16)
    for (let i = 0; i < count - 2; i++) sack((i - (count - 3) / 2) * .5, .8, (rand() - .5) * .5, (rand() - .5) * .3)
  }

  // Cellar flaps and coal plates let into the footway.
  function hatch(x, z, nx, nz) {
    const { k, world } = wall(x, z, nx, nz)
    for (const u of [-.24, .24]) {
      add('iron', new THREE.BoxGeometry(.46, .012, .62), world, at(u, .038, .44), 0x6a625a)
      for (let i = -2; i <= 2; i++) add('iron', new THREE.BoxGeometry(.36, .008, .03), world, at(u, .047, .44 + i * .11), 0x8a8076)
    }
    add('iron', new THREE.TorusGeometry(.05, .01, 5, 12), world, at(-.06, .05, .44, PI / 2), 0x9a9088)
    k.board('wood', .62, .05, -.44, .1, .03, .62, 0, 0x5a4634)
  }

  // Chain run off a lighter and left in a heap.
  function chain(x, z, turns = 26) {
    for (let i = 0; i < turns; i++) {
      const a = i * 1.9, r = .08 + .26 * Math.abs(Math.sin(i * .61))
      add('iron', new THREE.TorusGeometry(.055, .013, 5, 10), ground.world,
        at(x + Math.cos(a) * r, .03 + .025 * (i % 3), z + Math.sin(a) * r, PI / 2 + (i % 2 ? .9 : .1), 0, a), 0x66564a)
    }
  }

  // A spare cart wheel on its nail.
  function wheel(x, z, nx, nz, tint = teal, y = 1.45) {
    wall(x, z, nx, nz).k.wheel(0, y, -.1, .45, rand(), tint)
  }

  // Rope coiled and hung on a peg at shoulder height.
  function hank(x, z, nx, nz, y = 1.55) {
    const { world, k } = wall(x, z, nx, nz)
    for (let turn = 0; turn < 4; turn++) {
      add('canvas', new THREE.TorusGeometry(.19 - turn * .012, .018, 6, 24), world, at(turn * .016 - .024, y - .2 - turn * .012, .045 + turn * .012), 0x9a8660, { flat: 1 })
    }
    k.rod('iron', [-.02, y, 0], [-.02, y, -.11], .018, 0x55504a)
    k.rope([[.16, y - .25, -.08], [.2, y - .6, -.06], [.14, y - .85, -.05]])
  }

  // A sling left hanging from its bracket, clear over a tall man's cap: casks or meal sacks.
  function sling(x, z, nx, nz, goods = 'casks') {
    const { world, k } = wall(x, z, nx, nz)
    k.rod('iron', [0, 3.75, 0], [0, 3.75, -.62], .045, 0x4a4d4c, 8)
    k.rod('iron', [0, 3.25, 0], [0, 3.75, -.45], .025, 0x4a4d4c)
    k.rod('canvas', [0, 3.75, -.55], [0, 3.22, -.42], .016, 0x8a7a5c)
    for (const [dx, dz] of [[-.36, -.2], [.36, -.2], [-.36, -.6], [.36, -.6]]) k.rod('canvas', [0, 3.22, -.42], [dx, 2.55, dz], .011, 0x8a7a5c, 4)
    if (goods === 'casks') {
      for (const u of [-.34, .34]) cask(world, u, 2.62, .4)
    } else {
      for (let i = 0; i < 3; i++) {
        const g = new THREE.BoxGeometry(.6, .2, .36, 4, 2, 3), pos = g.getAttribute('position')
        for (let n = 0; n < pos.count; n++) {
          const px = pos.getX(n) / .3, pz = pos.getZ(n) / .18
          pos.setY(n, pos.getY(n) * (1 - .45 * px * px * px * px) * (1 - .3 * pz * pz))
        }
        g.computeVertexNormals()
        add('canvas', g, world, at((rand() - .5) * .1, 2.46 + i * .18, .4, 0, (rand() - .5) * .5, (rand() - .5) * .08), pick([0xc8b898, 0xb4a284, 0xd4c4a0]))
      }
      k.board('wood', 0, 2.33, -.4, .76, .06, .4, 0, 0x6a5038)
    }
  }

  // Goods standing on the stones. Only for spots the server has as solid; none of the rows below may
  // use them until it does.
  const kinds = { handcart, fishBoxes, trough, casks, sacks, net, bills, painting, coil, spread, washing, hatch, chain, wheel, hank, sling }
  for (const [kind, ...args] of rows) /** @type {Function} */ (kinds[kind])(...args)
  return b
}

export function buildCapeLife(scene, low) {
  const atlas = makeDressAtlas(), b = capeLife(atlas)
  const made = {
    ...materials(atlas),
    stone: scannedMaterial('stone', { vertexColors: true, roughness: .9 }),
    water: new THREE.MeshStandardMaterial({ color: 0x16242a, roughness: .04, metalness: .5 })
  }
  const group = new THREE.Group()
  group.name = 'Solis / harbour life'
  for (const [name, list] of Object.entries(b.parts)) {
    const mesh = new THREE.Mesh(mergeGeometries(list), made[name])
    mesh.name = 'Solis / life ' + name
    mesh.castShadow = !low && name !== 'bill' && name !== 'water'
    mesh.receiveShadow = true
    group.add(mesh)
  }
  scans(group, b.items, 'Solis / life ')
  scene.add(group)
  return group
}
