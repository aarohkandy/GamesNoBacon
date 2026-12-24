// The first-person sleeve. The person's own is a smooth tube of a few hundred points, and it fills
// the bottom of every frame: so the licensed hand is kept and the sleeve is cut anew over the same
// bones. Folds that gather at the elbow and bunch above the cuff are in its shape, the cuff is
// turned back with a button and a worn edge, the cloth is a two-tone herringbone big enough to read
// at arm's length, and the team armband is a strip of cloth knotted tight enough to pinch it.
// Everything is measured from the wrist, back along the arm: `q`, in metres.
import * as THREE from 'three'
import { weaponMaterials, dye } from './weapon-surfaces.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const smooth = THREE.MathUtils.smoothstep
const AROUND = 56, BAND = 0.165, TILE = 0.08
// How far the cuff's own measurements are moved down, so that its hem lies at the wrist.
const DOWN = 0.03
// the cloth's dye: a striker's brown tweed, the watch's navy
const DYE = { striker: 0x7d654a, company: 0x3b4761 }

// Two yarns woven in ribs that turn: 8 cm of cloth to a tile.
let weave
function herringbone() {
  if (weave) return weave
  const N = 256, height = new Float32Array(N * N), colour = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4)
  let seed = 19
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const rib = Math.floor(x / 64), turn = rib & 1 ? -1 : 1
    const line = ((((x * turn + y) % 16) + 16) % 16) / 16
    const light = smooth(Math.abs(line - 0.5) * 2, 0.3, 0.7)
    const seam = x % 64 < 3 ? 1 : 0
    height[y * N + x] = light * (1 - seam) + random() * 0.35
    const shade = 148 + 92 * light - 38 * seam + (random() - 0.5) * 56 + (random() > 0.985 ? 60 : 0)
    colour.set([shade, shade, shade, 255], (y * N + x) * 4)
  }
  // a plain white corner, for the button
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) colour.set([255, 255, 255, 255], (y * N + x) * 4)
  const at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    normal.set([128 - (at(x + 1, y) - at(x - 1, y)) * 55, 128 - (at(x, y + 1) - at(x, y - 1)) * 55, 255, 255], (y * N + x) * 4)
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, N, N)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 8
    map.needsUpdate = true
    return map
  }
  const map = texture(colour)
  map.colorSpace = THREE.SRGBColorSpace
  return weave = { map, normalMap: texture(normal) }
}

// Soft, repeatable unevenness from -1 to 1.
const ruffle = (q, a) => Math.sin(q * 310 + 2 * Math.sin(a * 3 + q * 60)) * Math.sin(a * 5 - q * 170 + 1.7)

const ridge = (q, c, w) => Math.exp(-(((q - c) / w) ** 2))
// [q, height, width, how far it slants round the arm, where the slant starts, the side it is deepest]
const FOLDS = [
  // gathering above the cuff
  [0.078, 0.0058, 0.006, 0.006, 2.2, 1.2], [0.104, 0.0064, 0.0062, 0.008, 1.1, 0.6], [0.13, 0.0052, 0.0065, 0.012, 3.6, 2.8], [0.206, 0.0055, 0.008, 0.015, 5.2, 4.4],
  // the elbow's creases
  [0.238, 0.008, 0.008, 0.017, 0.7, 1.9], [0.268, 0.0105, 0.009, 0.019, 2.4, 3.4], [0.3, 0.0095, 0.009, 0.018, 4.1, 1.3],
  [0.334, 0.0075, 0.011, 0.022, 1.3, 4.0], [0.4, 0.0055, 0.014, 0.03, 3.0, 2.2], [0.46, 0.0045, 0.015, 0.03, 0.2, 5.0],
]
function folds(q, a) {
  let d = 0
  for (const [c, high, wide, slant, start, deep] of FOLDS) {
    const at = c + slant * Math.sin(a + start) + 0.004 * Math.sin(3 * a + start * 2)
    d += high * (0.3 + 0.7 * Math.max(0, Math.cos(a - deep))) * (ridge(q, at, wide) - 0.7 * ridge(q, at + wide * 1.8, wide))
  }
  const loose = smooth(q, 0.07, 0.11)
  d += loose * (0.0022 * Math.sin(2 * a + q * 42 + 1.3) + 0.0012 * Math.sin(3 * a - q * 27 + 4) + 0.0005 * ruffle(q, a))
  // the band pinches it, and it swells either side
  d += -0.007 * ridge(q, BAND, 0.017) + 0.0042 * ridge(q, BAND + 0.03, 0.009) + 0.0034 * ridge(q, BAND - 0.029, 0.008)
  return d
}

// The cloth's own radius before any fold, shoulder to the turned cuff.
const GIRTH = [[0.067, 0.0385], [0.09, 0.048], [0.17, 0.0495], [0.22, 0.052], [0.27, 0.058], [0.36, 0.06], [0.46, 0.065], [0.62, 0.072]]
function girth(q) {
  if (q < GIRTH[0][0]) return GIRTH[0][1]
  for (let i = 1; i < GIRTH.length; i++) {
    const [a, ra] = GIRTH[i - 1], [b, rb] = GIRTH[i]
    if (q <= b) return THREE.MathUtils.lerp(ra, rb, (q - a) / (b - a))
  }
  return GIRTH.at(-1)[1]
}

// The line of the arm: where its middle is at `q`, and which way is out at angle `a` round it.
function spine(arm) {
  const S = arm.at(arm.upper), E = arm.at(arm.fore), W = arm.at(arm.hand)
  const up = E.clone().sub(S).normalize(), on = W.clone().sub(E).normalize()
  const fore = E.distanceTo(W), whole = fore + S.distanceTo(E), turn = 0.05
  const centre = q => {
    if (q < fore - turn) return W.clone().addScaledVector(on, -q)
    if (q > fore + turn) return E.clone().addScaledVector(up, fore - q)
    const t = (fore + turn - q) / (2 * turn)
    const a = E.clone().addScaledVector(up, -turn), b = E.clone().addScaledVector(on, turn)
    return a.multiplyScalar((1 - t) ** 2).addScaledVector(E, 2 * t * (1 - t)).addScaledVector(b, t * t)
  }
  const back = arm.palm.clone().negate()
  const ring = q => {
    const along = centre(q - 0.002).sub(centre(q + 0.002)).normalize()
    const n = back.clone().addScaledVector(along, -back.dot(along)).normalize()
    return { c: centre(q), along, n, m: along.clone().cross(n) }
  }
  const out = (at, a) => at.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(at.m, Math.sin(a))
  // the angle whose way out is nearest `direction`
  const angle = (q, direction) => { const at = ring(q); return Math.atan2(direction.dot(at.m), direction.dot(at.n)) }
  return { ring, out, angle, fore, whole }
}

// Points, their weights on the upper arm and forearm, and faces, gathered into one skinned mesh.
function gather() {
  const position = [], uv = [], colour = [], weight = [], index = []
  return {
    index,
    point(p, u, v, shade, upper = 0) {
      position.push(p.x, p.y, p.z)
      uv.push(u, v)
      colour.push(...shade)
      weight.push(upper, 1 - upper)
      return position.length / 3 - 1
    },
    count: () => position.length / 3,
    geometry() {
      const g = new THREE.BufferGeometry(), n = position.length / 3
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [0, 1, 0, 0]).flat(), 4))
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [weight[2 * i], weight[2 * i + 1], 0, 0]).flat(), 4))
      g.setIndex(index)
      g.computeVertexNormals()
      return g
    }
  }
}

/** A tube through `rows` of [q, radius(angle), shade(angle)], closed round the arm. */
function tube(mesh, line, rows) {
  const first = mesh.count()
  for (const [q, radius, shade] of rows) {
    const at = line.ring(q), upper = smooth(q, line.fore - 0.06, line.fore + 0.06)
    for (let i = 0; i <= AROUND; i++) {
      const a = (i % AROUND) / AROUND * Math.PI * 2
      mesh.point(at.c.clone().addScaledVector(line.out(at, a), radius(a)), i / AROUND * 4, q / TILE, shade(a), upper)
    }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < AROUND; i++) {
    const a = first + j * (AROUND + 1) + i, b = a + AROUND + 1
    mesh.index.push(a, a + 1, b, a + 1, b + 1, b)
  }
}
// The two edges of a closed tube share a place: give them one normal, or a seam runs down the arm.
function seamless(geometry, rows, first = 0) {
  const n = geometry.getAttribute('normal'), a = V(), b = V()
  for (let j = 0; j < rows; j++) {
    const i = first + j * (AROUND + 1), k = i + AROUND
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, k)).normalize()
    n.setXYZ(i, a.x, a.y, a.z)
    n.setXYZ(k, a.x, a.y, a.z)
  }
}

const tone = (shade, warm = 0) => [shade * (1 + warm), shade, shade * (1 - warm)]
const surfaceOf = q => a => girth(q) + folds(q, a)

function cloth(line, kind) {
  const mesh = gather(), rows = []
  const far = line.whole + 0.02
  // closed at the shoulder, so no open end can ever come into the frame
  rows.push([far + 0.03, () => 0.001, () => tone(0.5)], [far + 0.015, () => 0.045, () => tone(0.6)])
  for (let q = far; q > 0.0975 - DOWN; q -= q > 0.36 ? 0.012 : 0.0035) {
    rows.push([q, surfaceOf(q), a => {
      // dark in the creases, and grimed and rain-dark toward the hand
      const hollow = THREE.MathUtils.clamp(folds(q, a) / 0.008, -1, 1)
      const wet = smooth(-q, -0.14, -0.07) * (0.7 + 0.3 * ruffle(q * 2, a))
      return tone((1 + 0.34 * hollow) * (1 - 0.2 * wet) * (0.95 + 0.07 * ruffle(q * 0.6, a * 2)), 0.05 * wet)
    }])
  }
  // The cuff, turned back: its own edge stands proud of the sleeve, stitched near each edge,
  // the fold and the hem worn pale.
  const flat = shade => a => tone(shade * (0.92 + 0.1 * ruffle(0.3, a * 3)), 0.03)
  const worn = a => tone(1.25 + 0.5 * Math.max(0, ruffle(0.11, a * 4)), 0.06)
  const round = r => a => r + 0.0006 * ruffle(0.05, a)
  rows.push(
    [0.0970 - DOWN, round(0.0380), flat(0.3)], [0.0945 - DOWN, round(0.0427), flat(0.55)], [0.0935 - DOWN, round(0.0460), worn],
    [0.0905 - DOWN, round(0.0464), worn], [0.0885 - DOWN, round(0.0454), flat(0.9)], [0.0845 - DOWN, round(0.0444), flat(0.9)],
    [0.0832 - DOWN, round(0.0434), flat(0.34)], [0.0815 - DOWN, round(0.0444), flat(0.88)], [0.0720 - DOWN, round(0.0437), flat(0.86)],
    [0.0620 - DOWN, round(0.0432), flat(0.9)], [0.0515 - DOWN, round(0.0432), flat(0.84)], [0.0500 - DOWN, round(0.0424), flat(0.34)],
    [0.0485 - DOWN, round(0.0434), flat(0.85)], [0.0425 - DOWN, round(0.0438), flat(0.9)], [0.0385 - DOWN, round(0.0444), worn],
    [0.0350 - DOWN, round(0.0434), worn], [0.0335 - DOWN, round(0.0400), flat(0.8)], [0.0360 - DOWN, round(0.0354), flat(0.35)],
    [0.0580 - DOWN, round(0.0332), flat(0.16)])
  tube(mesh, line, rows)
  const tubeRows = rows.length
  // A horn button on the cuff, with its two holes.
  const material = new THREE.Color(DYE[kind])
  const paint = hex => new THREE.Color(hex).toArray().map((v, i) => v / Math.max(0.02, material.toArray()[i]))
  const at = line.ring(0.066 - DOWN), a = line.button
  const outward = line.out(at, a), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), outward)
  const stud = (geometry, offset, colour, lift) => {
    const g = geometry.applyQuaternion(turn)
    const centre = at.c.clone().addScaledVector(outward, 0.0437 + lift).add(offset)
    const p = g.getAttribute('position'), first = mesh.count()
    for (let i = 0; i < p.count; i++) mesh.point(V().fromBufferAttribute(p, i).add(centre), 0.005, 0.005, colour)
    for (let i = 0; i < g.index.count; i++) mesh.index.push(first + g.index.getX(i))
  }
  stud(new THREE.CylinderGeometry(0.0095, 0.0105, 0.0045, 18), V(), paint(0x9c8260), 0.0015)
  stud(new THREE.TorusGeometry(0.0078, 0.0016, 6, 18).rotateX(Math.PI / 2), V(), paint(0xb89c74), 0.0038)
  for (const side of [-1, 1]) stud(new THREE.CylinderGeometry(0.0017, 0.0017, 0.001, 8), at.along.clone().multiplyScalar(side * 0.0028), paint(0x1c140d), 0.004)
  const geometry = mesh.geometry()
  seamless(geometry, tubeRows)
  return geometry
}

function armband(line) {
  const mesh = gather(), rows = []
  // [how far along the strip from its middle, lift off the sleeve, shade]
  const across = [[-1, 0.0002, 0.45], [-0.82, 0.003, 0.95], [-0.5, 0.0034, 1.05], [-0.14, 0.0024, 0.72], [0.12, 0.0036, 1.1],
    [0.46, 0.0022, 0.8], [0.8, 0.0034, 0.98], [1, 0.0002, 0.45]]
  for (const [t, lift, shade] of across) {
    // the strip is not cut true: it narrows and wanders
    const q = a => BAND - t * (0.0175 + 0.0018 * Math.sin(3 * a + 1)) + 0.0016 * Math.sin(2 * a + 4)
    rows.push([BAND - t * 0.0175, a => girth(q(a)) + folds(q(a), a) + lift + 0.0006 * ruffle(t * 0.02, a * 2),
      a => tone(shade * (0.9 + 0.16 * ruffle(t * 0.01, a)))])
  }
  tube(mesh, line, rows)
  const tubeRows = rows.length
  const at = line.ring(BAND), a = line.knot, outward = line.out(at, a)
  const root = at.c.clone().addScaledVector(outward, surfaceOf(BAND)(a) + 0.0075)
  const lie = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), outward)
  const lump = (geometry, shade) => {
    const p = geometry.getAttribute('position'), first = mesh.count()
    for (let i = 0; i < p.count; i++) mesh.point(V().fromBufferAttribute(p, i).applyQuaternion(lie).add(root), i % 7 / 9, i % 5 / 7, tone(shade))
    for (let i = 0; i < geometry.index.count; i++) mesh.index.push(first + geometry.index.getX(i))
  }
  lump(new THREE.SphereGeometry(0.0095, 12, 10).scale(1.15, 0.9, 0.75), 0.85)
  lump(new THREE.TorusGeometry(0.0085, 0.0042, 8, 16).rotateY(0.5).scale(0.8, 1.2, 1), 1.05)
  // two tails, frayed and unequal, lying down the sleeve towards the hand and on round it
  for (const [drift, length, shade] of [[0.55, 0.062, 1], [-0.3, 0.046, 0.85]]) {
    const first = mesh.count(), steps = 7
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, q = BAND - 0.004 - k * length, angle = a + drift * k
      const ring = line.ring(q), side = line.out(ring, angle + Math.PI / 2)
      const middle = ring.c.clone().addScaledVector(line.out(ring, angle), Math.max(surfaceOf(q)(angle), 0.046) + 0.0035 + 0.005 * Math.sin(k * Math.PI))
      const half = (0.0085 - 0.002 * k) * (i === steps ? 0.55 : 1)
      for (const s of [-1, 1]) mesh.point(middle.clone().addScaledVector(side, s * half), s / 8, k * length / TILE, tone(shade * (i === steps ? 0.6 : 0.9 + 0.18 * Math.sin(k * 9))))
      if (i) mesh.index.push(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i - 1, first + 2 * i + 1, first + 2 * i)
    }
  }
  const geometry = mesh.geometry()
  seamless(geometry, tubeRows)
  return geometry
}

// below this height on the arm's colour picture there is nothing but skin
const SKIN = 0.87
/**
 * The person's own hand, and a new wrist grown from it into the sleeve. The model's colour picture
 * stops being skin a finger's breadth short of the wrist joint: everything past that is its own
 * cuff, which is thrown away. From the open edge of the skin a smooth wrist runs up inside our cuff,
 * with the skin's own weights and the picture mirrored back over it.
 */
export function trimArm(mesh, arm) {
  const E = arm.at(arm.fore), W = arm.at(arm.hand), on = W.clone().sub(E).normalize()
  const flat = arm.palm.clone().addScaledVector(on, -arm.palm.dot(on)).normalize(), wide = on.clone().cross(flat)
  const source = mesh.geometry, old = source.attributes, index = source.index
  const bind = mesh.bindMatrix, unbind = bind.clone().invert()
  const spin = new THREE.Quaternion().setFromRotationMatrix(bind), unspin = spin.clone().invert()
  const fore = mesh.skeleton.bones.findIndex(bone => bone.name === arm.fore.name)
  const names = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'], sizes = [3, 3, 2, 4, 4]
  const data = names.map((name, i) => Array.from({ length: old[name].count * sizes[i] },
    (_, k) => old[name].getComponent(Math.floor(k / sizes[i]), k % sizes[i])))
  const at = Array.from({ length: old.position.count }, (_, i) => V().fromBufferAttribute(old.position, i).applyMatrix4(bind))
  const behind = i => W.clone().sub(at[i]).dot(on)

  // Skin: below the wrist, and on the part of the picture that is painted as skin.
  const kept = [], key = i => at[i].toArray().map(v => Math.round(v * 1e5)).join()
  const edges = new Map()
  for (let i = 0; i < index.count; i += 3) {
    const face = [0, 1, 2].map(k => index.getX(i + k))
    const mean = face.reduce((sum, c) => sum + behind(c), 0) / 3, painted = face.reduce((sum, c) => sum + old.uv.getY(c), 0) / 3
    if (mean > -0.011 || painted < 0.855) continue
    kept.push(...face)
    face.forEach((a, k) => {
      const b = face[(k + 1) % 3], one = key(a), two = key(b), name = one < two ? one + two : two + one
      edges.set(name, edges.has(name) ? null : [a, b])
    })
  }

  // the painted cloth dips into the wrist on a curve: no skin is read from that far up
  for (const i of kept) data[2][i * 2 + 1] = Math.max(data[2][i * 2 + 1], SKIN)

  // Up from every open edge at the wrist, rounding into a wrist's own oval.
  const add = (from, t) => {
    const q0 = behind(from), q = THREE.MathUtils.lerp(q0, 0.045, t)
    const out = at[from].clone().sub(W).addScaledVector(on, q0), r0 = out.length()
    out.divideScalar(r0 || 1)
    const oval = 1 / Math.hypot(out.dot(wide) / 0.031, out.dot(flat) / 0.022)
    const round = smooth(t, 0, 0.55)
    const place = W.clone().addScaledVector(on, -q).addScaledVector(out, THREE.MathUtils.lerp(r0, Math.min(r0, oval), round)).applyMatrix4(unbind)
    const lean = V().fromBufferAttribute(old.normal, from).applyQuaternion(spin).lerp(out, round).normalize().applyQuaternion(unspin)
    // the weights pass from the hand's to the forearm's on the way up
    const pass = smooth(t, 0.1, 0.8), share = new Map([[fore, pass]])
    for (let k = 0; k < 4; k++) {
      const bone = old.skinIndex.getComponent(from, k)
      share.set(bone, (share.get(bone) ?? 0) + old.skinWeight.getComponent(from, k) * (1 - pass))
    }
    const most = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4), total = most.reduce((sum, [, w]) => sum + w, 0) || 1
    data[0].push(place.x, place.y, place.z)
    data[1].push(lean.x, lean.y, lean.z)
    // to and fro over the strip of wrist skin beside the edge, clear of the fingers' painting
    data[2].push(old.uv.getX(from), Math.max(old.uv.getY(from), SKIN) + Math.abs((0.77 * (q - q0) + 0.014) % 0.028 - 0.014))
    for (let k = 0; k < 4; k++) data[3].push(most[k]?.[0] ?? 0), data[4].push((most[k]?.[1] ?? 0) / total)
    return data[0].length / 3 - 1
  }
  const columns = new Map(), column = from => {
    if (!columns.has(from)) columns.set(from, [from, ...[0.25, 0.5, 0.75, 1].map(t => add(from, t))])
    return columns.get(from)
  }
  for (const edge of edges.values()) {
    if (!edge || edge.some(i => behind(i) < -0.05)) continue
    const [a, b] = edge.map(column)
    for (let k = 0; k < 4; k++) kept.push(b[k], a[k], a[k + 1], b[k], a[k + 1], b[k + 1])
  }
  const geometry = new THREE.BufferGeometry()
  names.forEach((name, i) => geometry.setAttribute(name, name === 'skinIndex'
    ? new THREE.Uint16BufferAttribute(data[i], sizes[i]) : new THREE.Float32BufferAttribute(data[i], sizes[i])))
  geometry.setIndex(kept)
  return geometry
}

const cut = new Map()
/** The sleeve and armband for one arm read in its rest pose: two skinned meshes on its bones. */
export function dressArm(arm, kind) {
  const line = spine(arm)
  // Where the button and knot sit: turned to the side the player sees.
  const seen = arm.side === 'R' ? [0.35, 1] : [0.6, -1]
  const towards = arm.palm.clone().multiplyScalar(-seen[0]).addScaledVector(arm.across, seen[1])
  line.button = line.angle(0.066 - DOWN, towards)
  line.knot = line.angle(BAND, towards)
  const key = kind + arm.side
  let made = cut.get(key)
  if (!made) cut.set(key, made = { sleeve: cloth(line, kind), band: armband(line) })
  const wool = new THREE.MeshStandardMaterial({ color: DYE[kind], ...herringbone(), vertexColors: true, roughness: 0.93, side: THREE.DoubleSide, envMapIntensity: 1.1 })
  wool.name = 'sleeve-wool'
  // Worn and rain-dark: in the hand the band must read as cloth, not as a marker.
  const strip = dye(weaponMaterials()[kind === 'company' ? 'armB' : 'armA'].clone(), kind === 'company' ? 'company' : 'strikers', 0.5)
  strip.vertexColors = true
  strip.side = THREE.DoubleSide
  const bones = [arm.upper, arm.fore]
  const inverses = bones.map(bone => bone.matrixWorld.clone().invert())
  return [[made.sleeve, wool, 'sleeve'], [made.band, strip, 'armband']].map(([geometry, material, name]) => {
    const mesh = new THREE.SkinnedMesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4())
    return mesh
  })
}
