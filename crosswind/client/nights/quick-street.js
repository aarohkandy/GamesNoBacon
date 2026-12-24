// The one thing a quick-match night repeats so that it reaches every street: small flat pieces
// strewn over the ground, crate tops and wall faces, all from one atlas, one draw, no collision.
//   cape:   a painted 8, red canvas offcuts, coils of fresh rope
//   ridge:  letters, splinters
// Owner: quickmaps. Nothing here is solid, nothing stands higher than a hand, and none of it is
// built after the match starts.
import * as THREE from 'three'
import { FLAT_WALLS } from './flat-walls.js'

export const KIND = { eight: 0, offcut: 1, rope: 2, letter: 3, splinter: 4, net: 5 }
const CELL = 256, COLS = 4, ROWS = 2

const fract = x => x - Math.floor(x)
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = fract(x), fy = fract(y)
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1) * .3 + noise(x * 4.3, y * 4.3) * .15

// Each returns [r, g, b, alpha] in 0..1 for u, v in 0..1 (v up).
const paint = [
  // A painted 8, a wide brush's width, bristle streaks along the stroke, runs below it, cracked where
  // the sheet was folded. The edge is anti-aliased: no steps.
  (u, v) => {
    const ring = (cx, cy, rx, ry) => Math.abs(Math.hypot((u - cx) / rx, (v - cy) / ry) - 1) * Math.min(rx, ry)
    const wob = (fbm(u * 6, v * 6) - .5) * .03 + (fbm(u * 30, v * 30) - .5) * .008
    const d = Math.min(ring(.5, .73, .2, .17), ring(.5, .32, .26, .22)) + wob
    const across = fbm(d * 70, Math.atan2(v - .5, u - .5) * 2.3)
    let a = 1 - smooth(.06, .078, d)
    a *= .74 + .26 * smooth(.25, .7, across)
    // Runs: the paint that was too wet, down from the foot of the lower turn.
    const col = Math.floor(u * 52), cx = (fract(u * 52) - .5)
    const run = hash(col, 7) > .86 && Math.abs(u - .5) < .24 ? (1 - smooth(.11, .13, Math.abs(cx) * .5)) * (1 - smooth(.08, .1 + .16 * hash(col, 3), .1 - v + .01)) * smooth(.12, .1, v) : 0
    a = Math.max(a, run * .85)
    const crack = Math.abs(v - .52 - .01 * Math.sin(u * 30)) < .004 || Math.abs(u - .5 + .02 * Math.sin(v * 22)) < .003 ? 1 : 0
    a *= 1 - crack * .85 * smooth(.35, .6, fbm(u * 20, v * 20))
    const tone = .74 + .2 * fbm(u * 9, v * 9)
    return [.86 * tone, .8 * tone, .62 * tone, Math.max(0, Math.min(1, a))]
  },
  // Offcut of red canvas: a torn, crumpled scrap, folds and dirt, no straight edge to read as a mark.
  (u, v) => {
    const x = u - .5, y = v - .5, ang = Math.atan2(y, x)
    const torn = .36 + .09 * Math.sin(ang * 3 + 1.1) + .06 * Math.sin(ang * 5 + 4.2) + (fbm(Math.cos(ang) * 3 + 5, Math.sin(ang) * 3) - .5) * .12
    const r = Math.hypot(x * 1.05, y)
    const fold = Math.sin((u * 5.2 + v * 3.1) * 3.14 + fbm(u * 4, v * 4) * 4)
    const dirt = .55 + .6 * fbm(u * 6 + 2, v * 6)
    const light = (.62 + .26 * fold) * dirt
    const fray = smooth(torn - .05, torn, r)
    return [(.4 + .12 * fray) * light, (.085 + .1 * fray) * light, (.055 + .07 * fray) * light, r < torn ? 1 : 0]
  },
  // A coil of fresh manila: turns of rope with a gap between each.
  (u, v) => {
    const x = u - .5, y = v - .5, r = Math.hypot(x, y) + (fbm(u * 7, v * 7) - .5) * .018
    const turn = fract((r - .08) / .07)
    const strand = .72 + .28 * Math.sin(Math.atan2(y, x) * 26 + r * 90)
    const inside = r > .08 && r < .45 && turn > .12 && turn < .9 ? 1 : 0
    return [.7 * strand, .58 * strand, .36 * strand, inside]
  },
  // A letter, folded corner, three lines of address and a stamp.
  (u, v) => {
    const inside = u > .08 && u < .92 && v > .16 && v < .84 && u + (1 - v) > .3 ? 1 : 0
    const line = [.62, .5, .38].some(l => Math.abs(v - l) < .014) && u > .2 && u < .6 ? 1 : 0
    const stamp = u > .66 && u < .86 && v > .6 && v < .78 ? 1 : 0
    const base = .86 + .08 * fbm(u * 6, v * 6) - (u + (1 - v) < .38 ? .16 : 0)
    return [Math.min(1, base * (1 - .75 * line) * (stamp ? .6 : 1)), base * (1 - .75 * line) * (stamp ? .13 : 1), (base - .08) * (1 - .6 * line) * (stamp ? .1 : 1), inside]
  },
  // A splinter of board: thin, pale where it broke.
  (u, v) => {
    const half = .09 * (1 - .75 * u) + .012 + (fbm(u * 11, v * 3) - .5) * .02
    const inside = Math.abs(v - .5) < half && u > .04 && u < .96 - .05 * Math.sin(v * 40) ? 1 : 0
    const end = smooth(.8, .96, u) + smooth(.2, .05, u) * .6
    const grain = .8 + .2 * Math.sin(v * 160 + fbm(u * 3, v * 40) * 6)
    // Snow lying over it in patches, and the broken end jagged.
    const snow = smooth(.38, .6, fbm(u * 7 + 4, v * 9))
    const jag = u > .8 && Math.abs(v - .5) < half * (.5 + .5 * Math.abs(Math.sin(v * 70))) ? 1 : 0
    const k = snow * .8
    return [((.5 + .35 * end) * grain) * (1 - k) + .85 * k, ((.34 + .34 * end) * grain) * (1 - k) + .88 * k, ((.2 + .26 * end) * grain) * (1 - k) + .95 * k, inside && (u < .8 || jag) ? 1 : 0]
  },
  // A fishing net, hung: tarred diamonds, knots, torn at the foot.
  (u, v) => {
    const torn = .06 + .05 * Math.sin(u * 17) + (fbm(u * 8, 2) - .5) * .1
    const inside = v > torn && u > .05 && u < .95 && v < .97 ? 1 : 0
    const a = (u + v) * 9, b = (u - v) * 9
    const line = Math.min(Math.abs(fract(a) - .5), Math.abs(fract(b) - .5))
    const strand = 1 - smooth(.04, .09, line)
    const knot = (1 - smooth(.06, .14, Math.hypot(fract(a) - .5, fract(b) - .5) * .7))
    const alpha = Math.max(strand * .95, knot) * inside
    const tone = .55 + .3 * fbm(u * 5, v * 5)
    return [.52 * tone, .42 * tone, .28 * tone, alpha]
  }
]

let atlas
export function atlasTexture() {
  if (atlas) return atlas
  const w = COLS * CELL, h = ROWS * CELL, data = new Uint8Array(w * h * 4)
  paint.forEach((fn, k) => {
    const ox = (k % COLS) * CELL, oy = Math.floor(k / COLS) * CELL
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      // Rows run bottom to top in texture space.
      const [r, g, b, a] = fn((i + .5) / CELL, 1 - (j + .5) / CELL)
      const at = ((oy + CELL - 1 - j) * w + ox + i) * 4
      data[at] = Math.min(255, r * 255); data[at + 1] = Math.min(255, g * 255); data[at + 2] = Math.min(255, b * 255); data[at + 3] = a * 255
    }
  })
  atlas = new THREE.DataTexture(data, w, h)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.magFilter = THREE.LinearFilter
  atlas.minFilter = THREE.LinearMipmapLinearFilter
  atlas.generateMipmaps = true
  atlas.anisotropy = 4
  atlas.needsUpdate = true
  return atlas
}

const dice = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const solidAt = (boxes, x, z, pad = .5, ceiling = 3) => boxes.some(b => b.y < ceiling && b.y + b.h > .2 && Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad)

/**
 * Points on the open ground: { x, y, z }, clear of every solid by `pad` metres.
 * @param {{ boxes?: any[], ground?: (x: number, z: number) => number, count: number, seed?: number, reach?: number, west?: number, pad?: number }} options
 */
export function groundSpots({ boxes = [], ground = () => 0, count, seed = 5, reach = 34.5, west = -reach, pad = .5 }) {
  const random = dice(seed), out = []
  for (let tries = 0; out.length < count && tries < count * 20; tries++) {
    const x = west + random() * (reach - west), z = (random() * 2 - 1) * reach
    if (!solidAt(boxes, x, z, pad)) out.push({ x, y: ground(x, z), z })
  }
  return out
}

/** Tops and faces of crates and low solids: where a thing can lie, or be painted at hand height. */
export function lowSolids(boxes, { reach = 35.5, west = -35.5 } = {}) {
  return boxes.filter(b => b.h >= .5 && b.y + b.h <= 2.8 && b.w <= 5 && b.d <= 5 && b.x > west && Math.abs(b.x) < reach && Math.abs(b.z) < reach)
}

/**
 * items: { kind, x, y, z, nx?, nz?, size, turn?, aspect? }. With (nx, nz) the piece stands on a
 * wall face; without, it lies flat. One mesh, one draw.
 */
export function litter(items, name = 'Quick / litter') {
  const position = [], uv = [], normal = [], index = []
  for (const { kind, x, y, z, nx = 0, nz = 0, size, turn = 0, aspect = 1 } of items) {
    const wall = nx !== 0 || nz !== 0
    const w = size * aspect / 2, h = size / 2
    // Right and up of the piece, and the way it faces.
    const right = wall ? [nz, 0, -nx] : [Math.cos(turn), 0, Math.sin(turn)]
    const up = wall ? [0, 1, 0] : [-Math.sin(turn), 0, Math.cos(turn)]
    const out = wall ? [nx, 0, nz] : [0, 1, 0]
    // On the ground "up" of the piece runs along -z of its own turn; a flat piece faces +y.
    const c0 = (kind % COLS) / COLS, r0 = Math.floor(kind / COLS) / ROWS
    const base = position.length / 3
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      position.push(x + right[0] * s * w + up[0] * t * h, y + right[1] * s * w + up[1] * t * h, z + right[2] * s * w + up[2] * t * h)
      normal.push(...out)
      uv.push(c0 + (s + 1) / 2 / COLS, r0 + (t + 1) / 2 / ROWS)
    }
    // Wind the quad so it faces out.
    const cross = right[1] * up[2] - right[2] * up[1], crossY = right[2] * up[0] - right[0] * up[2], crossZ = right[0] * up[1] - right[1] * up[0]
    const flip = cross * out[0] + crossY * out[1] + crossZ * out[2] < 0
    index.push(...(flip ? [base, base + 2, base + 1, base, base + 3, base + 2] : [base, base + 1, base + 2, base, base + 2, base + 3]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    name, map: atlasTexture(), roughness: .92, alphaTest: .03, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }))
  mesh.name = name
  mesh.receiveShadow = true
  return mesh
}

export { dice }

/**
 * Wall places checked against the real geometry: from each candidate (a point on a solid's face,
 * { x, y, z, nx, nz }) rays go straight at the wall; it counts only if a grid of them meets one flat,
 * frontal surface, so that nothing hangs in front of a door, a window or a recess. Run at load.
 */
export function flatWalls(scene, candidates, { limit = 40, key = '', wide = .85, tall = .55 } = {}) {
  // The answer never changes between loads, so it is worked out once (scripts/bake-flat-walls) and stored.
  const baking = globalThis.quickBake
  if (key && !baking && FLAT_WALLS[key]) return FLAT_WALLS[key].map(([x, y, z, nx, nz]) => ({ x, y, z, nx, nz }))
  if (!scene) return []
  const started = performance.now()
  scene.updateMatrixWorld(true)
  const targets = []
  scene.traverse(o => {
    if (o.isMesh && o.visible && !/^(Night|Quick|Sky|High)|sea|water|sky/i.test(o.name)) targets.push(o)
  })
  if (!targets.length) return []
  const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), aim = new THREE.Vector3()
  const hit = (x, y, z, nx, nz) => {
    ray.set(origin.set(x + nx * .7, y, z + nz * .7), aim.set(-nx, 0, -nz))
    ray.far = 1.4
    const [first] = ray.intersectObjects(targets, false)
    if (!first?.face) return null
    const n = first.face.normal.clone().transformDirection(first.object.matrixWorld)
    return n.x * nx + n.z * nz > .96 && Math.abs(n.y) < .12 ? first : null
  }
  const out = []
  for (const p of candidates) {
    if (out.length >= limit) break
    const centre = hit(p.x, p.y, p.z, p.nx, p.nz)
    if (!centre) continue
    // A grid as large as the largest thing hung there, so a window beside the centre is seen too.
    const flat = [-1, -.65, -.33, 0, .33, .65, 1].every(u => [-1, -.5, 0, .5, 1].every(v => {
      const h = hit(p.x + p.nz * u * wide, p.y + v * tall, p.z - p.nx * u * wide, p.nx, p.nz)
      return h && Math.abs(h.distance - centre.distance) <= .03
    }))
    if (!flat) continue
    out.push({ x: centre.point.x, y: p.y, z: centre.point.z, nx: p.nx, nz: p.nz })
  }
  if (key && baking) baking[key] = { ms: performance.now() - started, places: out.map(p => [p.x, p.y, p.z, p.nx, p.nz].map(v => Math.round(v * 1000) / 1000)) }
  return out
}
