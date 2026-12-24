// The fourteen things the city remembers (remembers.js says which): real objects in their true size,
// built at load from the game's own scans and models. No lights and no shadows of their own: they take
// the street's light like everything round them, and each one's creases and undersides are shaded into
// its corners. What hangs is slung from a wire between the walls; what lies or stands is solid where
// it needs to be (shared/remembered.js).
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alsoWait, scanMaps } from './materials.js'
import { streetModel } from './wrecks-models.js'
import { standing } from './avatars.js'
import { dressMaterial } from './dress-kit.js'
import { LEFT } from '../shared/remembered.js'

const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
const PI = Math.PI
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---- paint ------------------------------------------------------------------------------------------
function painted(w, h, paint, { colour = true, repeat = true } = {}) {
  if (!live) return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h, dice(w * 3 + h * 7))
  const map = new THREE.CanvasTexture(canvas)
  if (colour) map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

// The threads of canvas and wool, as a normal map: thirty of each to the tile.
let threads
const weaveNormal = () => threads ??= painted(256, 256, (g, w, h, rand) => {
  const height = new Float32Array(w * h), slub = Array.from({ length: 64 }, rand)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = x >> 3, j = y >> 3, over = (i + j) & 1
    const across = Math.sin((x & 7) / 8 * PI), along = Math.sin((y & 7) / 8 * PI)
    height[y * w + x] = (over ? across * (.6 + .4 * slub[i]) : along * (.6 + .4 * slub[32 + j])) + rand() * .25
  }
  const image = g.createImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (a, b) => height[((b + h) % h) * w + (a + w) % w]
    const dx = (at(x - 1, y) - at(x + 1, y)) * .9, dy = (at(x, y + 1) - at(x, y - 1)) * .9, n = Math.hypot(dx, dy, 1)
    image.data.set([128 + 127 * dx / n, 128 + 127 * dy / n, 128 + 127 / n, 255], (y * w + x) * 4)
  }
  g.putImageData(image, 0, 0)
}, { colour: false })

// Soot, rain streaks, threads and old folds, over whatever has been painted.
function weathered(g, w, h, rand, hard = 1) {
  for (let i = 0; i < 70; i++) {
    const x = rand() * w, y = rand() * h, r = 12 + rand() * w * .12
    const stain = g.createRadialGradient(x, y, 0, x, y, r)
    stain.addColorStop(0, rand() < .7 ? `rgba(20,14,8,${.2 * hard})` : `rgba(235,220,190,${.09 * hard})`)
    stain.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = stain
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(14,10,6,${(.05 + rand() * .11) * hard})`
    g.fillRect(rand() * w, rand() * h * .6, 1 + rand() * 4, 30 + rand() * h * .5)
  }
  for (let i = 0; i < w * h / 26; i++) {
    g.fillStyle = rand() < .55 ? `rgba(0,0,0,${.16 * hard})` : `rgba(255,245,225,${.07 * hard})`
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 4, 1)
  }
  // Tide line along the foot.
  const foot = g.createLinearGradient(0, h * .72, 0, h)
  foot.addColorStop(0, 'rgba(30,22,12,0)')
  foot.addColorStop(1, `rgba(30,22,12,${.5 * hard})`)
  g.fillStyle = foot
  g.fillRect(0, h * .72, w, h * .28)
}
// Paint brushed on cloth, worn where it has folded and flaked: draw it apart, scratch it, lay it on.
function worn(g, w, h, rand, draw, alpha = .86) {
  const layer = document.createElement('canvas')
  layer.width = w
  layer.height = h
  const p = layer.getContext('2d')
  draw(p, w, h, rand)
  p.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < w * h / 90; i++) {
    p.fillStyle = `rgba(0,0,0,${.3 + rand() * .7})`
    p.fillRect(rand() * w, rand() * h, 1 + rand() * 5, 1 + rand() * 4)
  }
  for (let i = 0; i < 26; i++) {
    p.strokeStyle = `rgba(0,0,0,${.35 + rand() * .4})`
    p.lineWidth = 1 + rand() * 4
    p.beginPath()
    const x = rand() * w, y = rand() * h
    p.moveTo(x, y)
    p.quadraticCurveTo(x + (rand() - .5) * 90, y + rand() * 60, x + (rand() - .5) * 60, y + 40 + rand() * 120)
    p.stroke()
  }
  g.globalAlpha = alpha
  g.drawImage(layer, 0, 0)
  g.globalAlpha = 1
}
// A hemmed, seamed, patched sheet of dyed canvas, with what was painted on it.
const canvasCloth = (w, h, dye, draw, { panels = 6, patches = 3, hard = 1 } = {}) => painted(w, h, (g, _w, _h, rand) => {
  g.fillStyle = dye
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < panels; i++) {
    g.fillStyle = rand() < .5 ? `rgba(0,0,0,${rand() * .14})` : `rgba(255,230,200,${rand() * .07})`
    g.fillRect(i * w / panels, 0, w / panels + 1, h)
    g.fillStyle = 'rgba(0,0,0,.34)'
    g.fillRect(i * w / panels, 0, 3, h)
    g.fillStyle = 'rgba(255,235,205,.12)'
    g.fillRect(i * w / panels + 4, 0, 2, h)
  }
  for (let i = 0; i < patches; i++) {
    const x = rand() * w * .9, y = h * (.3 + rand() * .55), a = 26 + rand() * w * .07, b = 22 + rand() * h * .12
    g.fillStyle = rand() < .5 ? 'rgba(0,0,0,.22)' : 'rgba(225,200,170,.14)'
    g.fillRect(x, y, a, b)
    g.strokeStyle = 'rgba(20,12,8,.6)'
    g.setLineDash([5, 6])
    g.lineWidth = 2
    g.strokeRect(x + 3, y + 3, a - 6, b - 6)
    g.setLineDash([])
  }
  if (draw) worn(g, w, h, rand, draw)
  weathered(g, w, h, rand, hard)
  g.strokeStyle = 'rgba(0,0,0,.45)'
  g.lineWidth = 12
  g.strokeRect(6, 6, w - 12, h - 12)
  g.strokeStyle = 'rgba(240,220,190,.3)'
  g.setLineDash([7, 8])
  g.lineWidth = 2
  g.strokeRect(14, 14, w - 28, h - 28)
}, { repeat: false })

// The strikers' mark, the wire's mast sending; brushed by hand.
const mast = (g, w, h, rand) => {
  g.strokeStyle = g.fillStyle = '#e2d3ae'
  g.lineCap = 'round'
  const stroke = (a, b, c, d, wide) => {
    for (let i = 0; i < 3; i++) {
      g.lineWidth = wide * (.5 + rand() * .45)
      g.beginPath()
      g.moveTo(a + (rand() - .5) * 7, b + (rand() - .5) * 7)
      g.lineTo(c + (rand() - .5) * 7, d + (rand() - .5) * 7)
      g.stroke()
    }
  }
  const x = w / 2, foot = h * .83, top = h * .24
  stroke(x - h * .2, foot, x, top, h * .05)
  stroke(x + h * .2, foot, x, top, h * .05)
  for (const k of [.42, .7]) stroke(x - h * .2 * k, top + (foot - top) * k, x + h * .2 * k, top + (foot - top) * k, h * .04)
  g.beginPath(); g.arc(x, top, h * .05, 0, 7); g.fill()
  for (const r of [.17, .29, .41]) for (const side of [0, PI]) {
    g.lineWidth = h * .032
    g.beginPath(); g.arc(x, top, h * r, side - .55, side + .55); g.stroke()
  }
}
// The Company's mark: a white lamp that watches.
const eye = (g, w, h) => {
  g.fillStyle = '#9a9c95'
  g.beginPath(); g.arc(w / 2, h * .3, w * .3, 0, 7); g.fill()
  g.fillStyle = '#10131a'
  g.beginPath(); g.ellipse(w / 2, h * .3, w * .24, w * .11, 0, 0, 7); g.fill()
  g.fillStyle = '#9a9c95'
  g.beginPath(); g.arc(w / 2, h * .3, w * .06, 0, 7); g.fill()
  g.fillRect(w * .14, h * .53, w * .72, h * .035)
  g.fillRect(w * .14, h * .6, w * .72, h * .035)
}
const star = (g, w, h) => {
  g.fillStyle = '#a89c72'
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = i * PI / 5 - PI / 2, r = i % 2 ? w * .11 : w * .27
    g.lineTo(w / 2 + Math.cos(a) * r, h * .34 + Math.sin(a) * r)
  }
  g.fill()
  g.fillRect(w * .08, h * .56, w * .84, h * .03)
}

// ---- materials --------------------------------------------------------------------------------------
// `lift` is the little of its own colour that street things keep at night.
/** @param {{ map?: any, normal?: any, scan?: string|null, bump?: number, colour?: any, lift?: number, rough?: number, metal?: number, cut?: number, side?: any }} options */
function stuff({ map = null, normal = null, scan = null, bump = 1, colour = 0xffffff, lift = .06, rough = .9, metal = 0, cut = 0, side = THREE.FrontSide }) {
  const maps = scan ? scanMaps(scan) : null
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, map: map ?? maps?.map ?? null, normalMap: normal ?? maps?.normalMap ?? null,
    color: colour, roughness: rough, metalness: metal, alphaTest: cut, side
  })
  material.normalScale.setScalar(bump)
  material.emissive.setScalar(material.map ? lift : 0)
  material.emissiveMap = material.map
  return material
}
const shared = {}
const once = (key, make) => () => shared[key] ??= make()
const wool = once('wool', () => stuff({ normal: weaveNormal(), bump: .9, rough: .96, side: THREE.DoubleSide }))
const timber = once('timber', () => stuff({ scan: 'timber', colour: new THREE.Color(1.9, 2.2, 2.5), rough: .85 }))
const rust = once('rust', () => stuff({ scan: 'rust', colour: new THREE.Color(1.5, 1.45, 1.4), rough: .62, metal: .45 }))
const iron = once('iron', () => stuff({ scan: 'rust', bump: .5, colour: new THREE.Color(.5, .55, .6), rough: .5, metal: .55 }))
const brass = once('brass', () => stuff({ colour: 0xa8854a, rough: .36, metal: .75, lift: .04 }))
const hemp = once('hemp', () => stuff({ normal: weaveNormal(), colour: 0x6e5d40, rough: .95 }))
const flame = once('flame', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, .6), vertexColors: true }))

// ---- parts, merged by material ----------------------------------------------------------------------
/** UVs by the metre from whichever way each face looks, so a scan keeps its size on any shape. */
function boxUv(g, metres) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    uv[i * 2] = (ax > ay && ax > az ? p.getZ(i) : p.getX(i)) / metres
    uv[i * 2 + 1] = (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) / metres
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

class Parts {
  constructor(name) {
    this.group = new THREE.Group()
    this.group.name = name
    this.lists = new Map()
  }
  /** `metres`: tile the material by size; without it the geometry's own UVs are kept.
   *  Undersides are darker, and what is within a hand of the ground `ground` darker still.
   *  @param {any} material
   *  @param {any} geometry
   *  @param {{ tint?: any, metres?: number, ground?: boolean, under?: number, shade?: any }} [options] */
  add(material, geometry, { tint = 0xffffff, metres = 0, ground = false, under = .55, shade = null } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    if (metres) boxUv(g, metres)
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), own = g.getAttribute('color')
    const colour = new THREE.Color(tint), out = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      let k = 1 - (1 - under) * Math.max(0, -n.getY(i))
      if (ground) k *= .5 + .5 * smooth(0, .3, p.getY(i))
      if (shade) k *= shade(p.getX(i), p.getY(i), p.getZ(i))
      out[i * 3] = colour.r * k * (own ? own.getX(i) : 1)
      out[i * 3 + 1] = colour.g * k * (own ? own.getY(i) : 1)
      out[i * 3 + 2] = colour.b * k * (own ? own.getZ(i) : 1)
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3))
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    if (!this.lists.has(material)) this.lists.set(material, [])
    this.lists.get(material).push(g)
  }
  done() {
    for (const [material, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material)
      mesh.receiveShadow = true
      this.group.add(mesh)
    }
    this.lists.clear()
    return this.group
  }
}

const box = (w, h, d, x, y, z, turn = 0, round = .012) =>
  new RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.2, h / 2.2, d / 2.2)).rotateZ(turn).translate(x, y, z)
/** A round bar from a to b, `r` thick at a and `r2` at b. */
function rod(a, b, r = .025, sides = 6, r2 = r) {
  const from = V(...a), along = V(...b).sub(from), length = along.length()
  const geometry = new THREE.CylinderGeometry(r2, r, length, sides, 1).translate(0, length / 2, 0)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), along.normalize()))
  return geometry.translate(from.x, from.y, from.z)
}
const tube = (points, r, sides = 5, steps = 0) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map(p => V(...p)), false, 'catmullrom', .35), steps || points.length * 6, r, sides)
/** A rope slung from a to b, sagging by `sag`. */
const slung = (a, b, sag, r, sides = 5) =>
  tube([0, .25, .5, .75, 1].map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]), r, sides, 20)
const turned = (profile, sides = 16) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
/** Iron links from a to b (or along `points`), each turned a quarter on the last. */
function chain(parts, material, points, size = .075, tint = 0xffffff) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)), false, 'catmullrom', .2)
  const n = Math.max(2, Math.round(curve.getLength() / (size * 1.7)))
  const link = new THREE.TorusGeometry(size, size * .27, 5, 10).scale(1.35, .85, 1)
  const q = new THREE.Quaternion(), roll = new THREE.Quaternion()
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, at = curve.getPointAt(t), way = curve.getTangentAt(t)
    q.setFromUnitVectors(V(1, 0, 0), way).multiply(roll.setFromAxisAngle(V(1, 0, 0), i % 2 ? PI / 2 : 0))
    parts.add(material, link.clone().applyQuaternion(q).translate(at.x, at.y, at.z), { tint, metres: 1.2 })
  }
}

// ---- what hangs things up ---------------------------------------------------------------------------
/** The wire strung across the street from wall to wall, an iron plate and ring at each end.
 *  Returns the height of the wire at x, for slings. */
// Where one side has no wall at that height, the wire ends on a pole standing on the roof there:
// `post` is that roof, `back` how far behind the wire's line it stands. at.back(x) is the wire's depth.
function span(parts, { left, right, y, post, back = 0 }, { z = 0, sag = .28, wall = true } = {}) {
  const run = x => (x + left) / (left + right), far = post === undefined ? 0 : back
  const at = x => y - sag * 4 * run(x) * (1 - run(x))
  at.back = x => z + far * run(x)
  parts.add(iron(), slung([-left, y, z], [right, y, z + far], sag, .032), { metres: 1 })
  if (wall) for (const [x, s, dz] of [[-left, 1, 0], [right, -1, far]]) {
    if (s < 0 && post !== undefined) {
      if (y < post + 1) continue
      parts.add(timber(), rod([x, post - .5, z + dz], [x, y + .25, z + dz], .085, 8), { metres: 1.8 })
      for (const side of [-1, 1]) parts.add(iron(), rod([x, y - .15, z + dz], [x + side * .7, post - .1, z + dz], .018, 5), { metres: 1 })
      parts.add(iron(), new THREE.TorusGeometry(.1, .026, 6, 12).translate(x - .1, y, z + dz), { metres: 1 })
      continue
    }
    parts.add(iron(), box(.07, .42, .42, x + s * .03, y, z + dz), { metres: 1 })
    parts.add(iron(), new THREE.TorusGeometry(.1, .026, 6, 12).translate(x + s * .14, y, z + dz), { metres: 1 })
  }
  return at
}
/** A wooden spar slung by two ropes from the wire. */
function spar(parts, wire, x0, x1, y, { z = 0, r = .085, splay = .35 } = {}) {
  parts.add(timber(), rod([x0 - .22, y, z - .07], [x1 + .22, y, z - .07], r, 10, r * .85), { metres: 1.8, tint: 0xb9a188 })
  for (const [x, s] of [[x0 - .08, -1], [x1 + .08, 1]]) {
    parts.add(iron(), rod([x - .05, y, z - .07], [x + .05, y, z - .07], r * 1.18, 10), { metres: 1 })
    const up = x + s * splay
    parts.add(hemp(), slung([x, y + r * .6, z - .07], [up, wire(up), z], -.02, .03), { metres: .5 })
  }
}

/** Cloth hung from its head, `ties` scallops between its lashings: folds that deepen as they fall,
 *  creases drawn to the corners, shaded in its troughs. UVs run 0..1 over the sheet. */
function drape(width, height, top, { x = 0, z = 0, deep = .2, folds = 5, ties = 4, sag = .2, seed = 1, hem = null, nx = 56, ny = 24 } = {}) {
  const geometry = new THREE.PlaneGeometry(width, height, nx, ny), p = geometry.getAttribute('position')
  const rand = dice(seed * 97 + 5), phase = Array.from({ length: 6 }, () => rand() * 6)
  const colour = new Float32Array(p.count * 3)
  const fold = (u, v) => {
    const fall = 1 - v
    const big = Math.sin(u * folds * PI * 2 + phase[0] + Math.sin(fall * 2.6 + phase[1]) * .9)
    const small = Math.sin(u * folds * PI * 4.7 + phase[2] - fall * 3)
    // Creases drawn from the two top corners.
    const corner = [u, 1 - u].reduce((a, s, i) => a + Math.sin(Math.hypot(s * width, fall * height) * 9 + phase[3 + i]) * Math.exp(-Math.hypot(s * width, fall * height) * .9), 0)
    const gathered = Math.cos(u * ties * PI * 2)
    return deep * (big * (.35 + .85 * fall) + .28 * small * fall) + corner * .07 + gathered * .05 * v * v
  }
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width + .5, v = p.getY(i) / height + .5
    const scallop = Math.abs(Math.sin(u * ties * PI))
    let y = p.getY(i) - sag * scallop * Math.pow(v, 3) - .05 * Math.sin(u * PI) * height * (1 - v) * .5
    if (hem) y += hem(u) * Math.pow(1 - v, 1.5)
    const d = fold(u, v)
    const slope = (fold(u + .012, v) - fold(u - .012, v)) / (.024 * width)
    const k = Math.min(1.16, Math.max(.36, .88 + d * 1.5 - Math.abs(slope) * .24))
    colour.set([k, k, k], i * 3)
    p.setXYZ(i, p.getX(i) * (1 - .035 * (1 - v)) + .05 * Math.sin(fall2(v) + phase[5]) * (1 - v), y, d)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  geometry.computeVertexNormals()
  return geometry.translate(x, top - height / 2, z)
}
const fall2 = v => (1 - v) * 4
/** Rope lashings that hold a drape's head to its spar. */
function lashings(parts, width, top, ties, { x = 0, z = 0, r = .09 } = {}) {
  for (let i = 0; i <= ties; i++) {
    const at = x - width / 2 + width * i / ties + (i === 0 ? .07 : i === ties ? -.07 : 0)
    parts.add(hemp(), new THREE.TorusGeometry(r + .012, .022, 5, 12).rotateY(PI / 2).translate(at, top + .07, z - .07), { metres: .5 })
    parts.add(hemp(), rod([at, top + .07, z - .07 + r], [at + .02, top - .1, z + .06], .016), { metres: .5 })
  }
}

/** A hurricane lantern, one and a half times life so that it reads across a street. */
function lantern(parts, x, y, z, s = 1.5) {
  const put = (material, g, opts) => parts.add(material, g.scale(s, s, s).translate(x, y, z), opts)
  put(brass(), turned([[0, -.15], [.072, -.15], [.08, -.135], [.064, -.118], [.076, -.098], [.07, -.075], [.036, -.062], [0, -.062]], 12), { tint: 0x9c8a66 })
  put(flame(), turned([[.033, -.052], [.056, -.01], [.058, .025], [.042, .062], [.03, .086]], 10), { tint: 0x8a6030 })
  put(iron(), turned([[.03, .086], [.07, .09], [.052, .12], [.018, .135], [0, .14]], 10), { metres: 1 })
  for (const a of [0, PI]) put(iron(), tube([[Math.cos(a) * .07, -.07, 0], [Math.cos(a) * .082, .02, 0], [Math.cos(a) * .05, .1, 0]], .006, 3, 6), { metres: 1 })
  put(iron(), new THREE.TorusGeometry(.06, .007, 3, 10, PI).translate(0, .12, 0), { metres: 1 })
}
// A soft round glare for every flame of a thing: one draw.
function glares(group, points, size, colour) {
  const map = painted(64, 64, g => {
    const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    soft.addColorStop(0, '#ffffff'); soft.addColorStop(.25, '#808080'); soft.addColorStop(1, '#000000')
    g.fillStyle = soft
    g.fillRect(0, 0, 64, 64)
  })
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => V(...p)))
  group.add(new THREE.Points(geometry, new THREE.PointsMaterial({ map, color: colour, size, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false })))
}
/** Lanterns hung along a wire from wall to wall. */
function lampLine(parts, at, y, { z = 0, count = 8, half = 4, sag = .5, drop = .35 } = {}) {
  const wire = span(parts, at, { z, sag: 0, wall: true })
  const points = []
  parts.add(iron(), slung([-at.left, at.y, wire.back(-at.left)], [at.right, at.y, wire.back(at.right)], sag, .016, 4), { metres: 1 })
  const on = x => wire(x) - sag * 4 * ((x + at.left) / (at.left + at.right)) * (1 - (x + at.left) / (at.left + at.right))
  for (let i = 0; i < count; i++) {
    const x = ((i + .5) / count * 2 - 1) * half, top = on(x), hang = drop * (.7 + (i * 37 % 10) / 14), zz = wire.back(x)
    parts.add(hemp(), rod([x, top, zz], [x, top - hang, zz], .01, 4), { metres: .5 })
    lantern(parts, x, top - hang - .25, zz)
    points.push([x, top - hang - .23, zz + .1])
  }
  return points
}

// ---- what hangs -------------------------------------------------------------------------------------
/** A strip of bunting on spars under the wire: the body of the two red banners. */
function bannerCloth(dye, draw, opts) {
  return stuff({ map: canvasCloth(1024, 420, dye, draw, opts), normal: weaveNormal(), bump: .7, lift: .09, rough: .94, side: THREE.DoubleSide })
}

const HUNG = {
  // Monday held: the wire was heard, and the street has raised their colour, with lanterns over it.
  tue_won(at) {
    const parts = new Parts('their colour')
    const wire = span(parts, at)
    spar(parts, wire, -3.1, 3.1, 6.55)
    parts.add(bannerCloth('#8e2318', mast), drape(6.2, 2.5, 6.45, { folds: 3.5, ties: 6, deep: .19, seed: 2 }))
    lashings(parts, 6.2, 6.45, 6)
    const flames = lampLine(parts, { ...at, y: at.y + .55 }, at.y, { z: -.4, count: 7, half: 3.6, sag: .35, drop: .12 })
    const group = parts.done()
    glares(group, flames, 1, 0xc98a32)
    return group
  },
  // Monday lost: the Company's flags walked in over the court.
  tue_lost(at) {
    const parts = new Parts('Company flags')
    const wire = span(parts, at)
    const black = bannerCloth('#1a1e2a', eye, { panels: 2, patches: 1 })
    black.map = black.emissiveMap = canvasCloth(512, 860, '#1b2030', eye, { panels: 3, patches: 1 })
    for (const [i, x] of [-2.55, 0, 2.55].entries()) {
      spar(parts, wire, x - 1.02, x + 1.02, 6.95 - Math.abs(x) * .03, { r: .065, splay: .18 })
      const top = 6.87 - Math.abs(x) * .03
      parts.add(black, drape(2.05, 3.3, top, { x, folds: 2, ties: 3, deep: .13, sag: .1, seed: 11 + i, nx: 30, hem: u => (1 - Math.abs(u - .5) * 2) * .7 }))
      lashings(parts, 2.05, top, 3, { x, r: .068 })
    }
    return parts.done()
  },
  // Tuesday lost: their banner, one lashing gone, down on that side and burnt.
  wed_lost(at) {
    const rand = dice(5), tatter = Array.from({ length: 57 }, () => rand())
    const map = canvasCloth(1024, 420, '#7a1f16', mast, { patches: 1, hard: 1.3 })
    if (map) {
      const canvas = /** @type {HTMLCanvasElement} */ (map.image), g = canvas.getContext('2d'), w = canvas.width, h = canvas.height
      // Charred from the foot and the fallen end, holes through with black lips.
      for (let i = 0; i < 90; i++) {
        const x = w * (i % 3 ? .45 + rand() * .55 : rand()), y = h - rand() * rand() * h * .9, r = 14 + rand() * 80
        const char = g.createRadialGradient(x, y, 0, x, y, r)
        char.addColorStop(0, 'rgba(6,4,3,.9)'); char.addColorStop(.55, 'rgba(18,9,5,.6)'); char.addColorStop(1, 'rgba(30,12,5,0)')
        g.fillStyle = char
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
      for (let i = 0; i < 46; i++) {
        const x = w * (i % 3 ? .5 + rand() * .5 : rand()), y = h - rand() * rand() * h * .85, a = 6 + rand() * 40, b = 5 + rand() * 26, turn = rand() * 3
        g.strokeStyle = '#0a0604'
        g.lineWidth = 12
        g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.stroke()
        g.globalCompositeOperation = 'destination-out'
        g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.fill()
        g.globalCompositeOperation = 'source-over'
      }
      map.needsUpdate = true
    }
    const burnt = stuff({ map, normal: weaveNormal(), bump: .7, lift: .08, cut: .5, side: THREE.DoubleSide })
    const parts = new Parts('our banner, burnt')
    const wire = span(parts, at)
    // The spar hangs by its left rope; the right end has dropped.
    const tilt = -.27, lift = g => g.translate(3.1, 0, 0).rotateZ(tilt).translate(-3.1, 6.75, 0)
    const end = [-3.1 + Math.cos(tilt) * 6.2, 6.75 + Math.sin(tilt) * 6.2]
    parts.add(timber(), lift(rod([-3.35, 0, -.07], [3.3, 0, -.07], .085, 10, .06)), { metres: 1.8, tint: 0x3a2c22 })
    parts.add(burnt, lift(drape(5.9, 2.5, -.08, { x: .05, folds: 3.5, ties: 5, deep: .25, sag: .28, seed: 7, hem: u => tatter[Math.round(u * 56)] * .9 + u * .35 })))
    parts.add(hemp(), slung([-3.15, 6.82, -.07], [-3.6, wire(-3.6), 0], 0, .03), { metres: .5 })
    // The burnt rope's two ends.
    parts.add(hemp(), tube([[end[0], end[1], -.07], [end[0] + .18, end[1] - .5, .05], [end[0] + .12, end[1] - 1.15, .1]], .03), { metres: .5, tint: 0x4a3a2a })
    parts.add(hemp(), tube([[3.4, wire(3.4), 0], [3.55, wire(3.4) - .5, .02], [3.45, wire(3.4) - 1.05, .06]], .03), { metres: .5, tint: 0x4a3a2a })
    // Embers still in the hem.
    const points = []
    for (let i = 0; i < 16; i++) {
      const u = .45 + rand() * .55, x = -3.1 + u * 5.9, y = 6.75 + Math.sin(tilt) * u * 5.9 - 2.3 - rand() * .2 + u * .3
      parts.add(flame(), new THREE.SphereGeometry(.018 + rand() * .025, 5, 4).translate(x, y, .12 + rand() * .2), { tint: 0xd04818 })
      if (i % 3 === 0) points.push([x, y, .4])
    }
    const group = parts.done()
    glares(group, points, .7, 0x6a2408)
    return group
  },
  // Wednesday held: every lamp Abel has, lit and strung across the Cape.
  thu_won(at) {
    const parts = new Parts('every lamp')
    const flames = [
      ...lampLine(parts, { ...at, y: 7.6 }, 7.6, { z: -.7, count: 9, half: 4.8, sag: .55 }),
      ...lampLine(parts, { ...at, y: 6.5 }, 6.5, { z: 0, count: 8, half: 4.3, sag: .6 }),
      ...lampLine(parts, { ...at, y: 5.5 }, 5.5, { z: .5, count: 7, half: 3.6, sag: .5 })
    ]
    const group = parts.done()
    glares(group, flames, 1.25, 0xd9962f)
    return group
  },
  // Wednesday lost: the count of their dead, chalked on a tarred board as big as a shop front.
  thu_lost(at) {
    const W = 6.6, H = 3
    const chalked = painted(1024, 466, (g, w, h, rand) => {
      g.fillStyle = '#262c2b'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = rand() < .5 ? `rgba(0,0,0,${rand() * .3})` : `rgba(150,140,120,${rand() * .14})`
        g.fillRect(rand() * w, rand() * h, 30 + rand() * 120, 1 + rand() * 2)
      }
      // Chalk smeared where earlier counts were rubbed out.
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(210,214,205,' + rand() * .07 + ')'
        g.beginPath(); g.ellipse(rand() * w, rand() * h, 20 + rand() * 90, 8 + rand() * 30, rand(), 0, 7); g.fill()
      }
      const stroke = (x, y, x2, y2) => {
        const long = Math.hypot(x2 - x, y2 - y)
        for (let i = 0; i < long * 3; i++) {
          const t = rand(), wide = 5 + rand() * 3
          g.fillStyle = `rgba(232,232,220,${.2 + rand() * .65})`
          g.fillRect(x + (x2 - x) * t + (rand() - .5) * wide, y + (y2 - y) * t + (rand() - .5) * wide, 2.4, 2.4)
        }
      }
      for (let row = 0; row < 3; row++) for (let five = 0; five < (row === 2 ? 3 : 6); five++) {
        const x = 70 + five * 160 + rand() * 14, y = 52 + row * 138 + rand() * 10
        for (let k = 0; k < 4; k++) stroke(x + k * 27 + rand() * 5, y, x + k * 27 + 4 + rand() * 6, y + 88 + rand() * 12)
        stroke(x - 18, y + 68 + rand() * 12, x + 104, y + 14 + rand() * 12)
      }
      // And a cross for each of those who did not get up.
      for (let i = 0; i < 3; i++) {
        const x = 650 + i * 115
        stroke(x, 326, x + 4, 432); stroke(x - 32, 360, x + 36, 357)
      }
    }, { repeat: false })
    const face = stuff({ map: chalked, scan: null, normal: scanMaps('timber').normalMap, lift: .2, rough: .9 })
    const parts = new Parts('the count')
    const wire = span(parts, at)
    const rand = dice(9), top = 7.2, bottom = top - H
    // Boards, each its own, the chalk running across them.
    const n = 9
    for (let i = 0; i < n; i++) {
      const bh = H / n, y = bottom + bh * (i + .5), jut = (rand() - .5) * .07
      const g = box(W + jut, bh - .018, .07, jut / 2 * (i % 2 ? 1 : -1), y, (rand() - .5) * .018, (rand() - .5) * .004)
      const p = g.getAttribute('position'), uv = g.getAttribute('uv')
      for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / W + .5, (p.getY(k) - bottom) / H)
      parts.add(face, g, { tint: new THREE.Color().setScalar(.85 + rand() * .25) })
    }
    for (const x of [-W / 2 + .12, 0, W / 2 - .12]) {
      parts.add(timber(), box(.18, H + .25, .1, x, bottom + H / 2, -.1), { metres: 1.8, tint: 0x8a7560 })
      if (x) {
        parts.add(rust(), box(.09, H + .1, .014, x, bottom + H / 2, .05), { metres: 2 })
        for (let k = 0; k < 7; k++) parts.add(iron(), new THREE.SphereGeometry(.026, 6, 4).translate(x, bottom + .2 + k * .43, .065), { metres: 1 })
      }
    }
    parts.add(timber(), box(W + .35, .17, .2, 0, top + .08, -.02), { metres: 1.8, tint: 0xa08a70 })
    parts.add(timber(), box(W + .35, .12, .24, 0, bottom - .06, .03), { metres: 1.8, tint: 0xa08a70 })
    for (let i = 0; i < 4; i++) parts.add(wool(), rod([-1.8 + i * .5, bottom + .02, .11], [-1.63 + i * .5, bottom + .03, .12], .017), { tint: 0xd8d8cc, metres: .9 })
    for (const s of [-1, 1]) chain(parts, iron(), [[s * (W / 2 - .15), top + .15, 0], [s * (W / 2 + .35), wire(s * (W / 2 + .35)), wire.back(s * (W / 2 + .35))]], .085)
    const flames = [-2.1, 2.1].map(x => {
      parts.add(iron(), tube([[x, top + .16, 0], [x, top + .5, .1], [x, top + .48, .45]], .02), { metres: 1 })
      lantern(parts, x, top + .24, .45, 1.6)
      return [x, top + .27, .55]
    })
    const group = parts.done()
    glares(group, flames, .9, 0xc98a32)
    return group
  },
  // Saturday lost: the army's colours are up in the city.
  sun_lost(at) {
    const map = canvasCloth(512, 960, '#4d4c2c', star, { panels: 3, patches: 1 })
    const drab = stuff({ map, normal: weaveNormal(), bump: .8, lift: .09, side: THREE.DoubleSide })
    const parts = new Parts('army colours')
    const wire = span(parts, at)
    for (const [i, x] of [-2.6, 0, 2.6].entries()) {
      const tall = i === 1 ? 4.3 : 3.6, top = i === 1 ? 7.85 : 7.6
      spar(parts, wire, x - 1.07, x + 1.07, top + .09, { r: .06, splay: .14 })
      parts.add(drab, drape(2.15, tall, top, { x, folds: 2, ties: 4, deep: .15, sag: .08, seed: 23 + i, nx: 30 }))
      lashings(parts, 2.15, top, 4, { x, r: .063 })
      for (const s of [-1, 1]) parts.add(brass(), turned([[0, -.02], [.06, 0], [.04, .05], [.08, .14], [0, .24]], 8).rotateZ(-s * PI / 2).translate(x + s * 1.26, top + .09, -.07))
      // A heavy gilt fringe at the foot, following the folds.
      const probe = drape(2.15, tall, top, { x, folds: 2, ties: 4, deep: .15, sag: .08, seed: 23 + i, nx: 30, ny: 1 }).getAttribute('position')
      for (let k = 31; k < 62; k++) for (const half of k < 61 ? [0, .5] : [0]) {
        const a = V().fromBufferAttribute(probe, k), b = V().fromBufferAttribute(probe, Math.min(61, k + 1)).lerp(a, 1 - half)
        parts.add(brass(), rod([b.x, b.y + .02, b.z], [b.x, b.y - .2, b.z], .014, 3, .006), { tint: 0xc8b070 })
      }
    }
    return parts.done()
  }
}

// ---- what lies and stands ---------------------------------------------------------------------------
// The street's lorry, burnt: the same model, charred, its paint gone to rust and soot, on its side.
function lorry(parts) {
  const group = parts.group
  if (live) alsoWait(streetModel().then(gltf => {
    const copy = gltf.scene.getObjectByName('lorry').clone()
    copy.position.set(0, 0, 0)
    copy.scale.setScalar(3)
    copy.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const scorched = o.material.clone()
      scorched.color.setRGB(.34, .24, .19)
      scorched.roughness = .82
      scorched.metalness = .3
      scorched.envMapIntensity = .6
      scorched.emissive?.set(0x3a2c24)
      scorched.emissiveMap = scorched.map
      scorched.emissiveIntensity = .5
      scorched.side = THREE.DoubleSide
      o.material = scorched
      o.castShadow = false
    })
    // Along the street's width (east to west), rolled on to its side: its wheels and underside to the south.
    const rolled = new THREE.Group()
    rolled.add(copy)
    copy.rotation.y = PI / 2
    const lie = new THREE.Box3().setFromObject(copy)
    copy.position.sub(lie.getCenter(V()))
    rolled.rotation.x = -PI / 2
    rolled.position.y = (lie.max.z - lie.min.z) / 2 - .04
    group.add(rolled)
  }))
  const rand = dice(41)
  // What came off it: a wheel flat on the stones, charred boards, scraps of iron.
  const wheel = (x, z) => {
    parts.add(iron(), new THREE.TorusGeometry(.38, .13, 8, 22).rotateX(PI / 2).translate(x, .13, z), { metres: 1, tint: 0x3a3430 })
    parts.add(rust(), turned([[0, .06], [.1, .2], [.16, .12], [.28, .09], [.3, .13], [0, .14]], 16).translate(x, 0, z), { metres: 1, tint: 0x8a6a58 })
  }
  wheel(2.55, .75)
  for (let i = 0; i < 9; i++) {
    const x = (rand() - .5) * 5.2, z = .35 + rand() * .8, a = rand() * PI
    parts.add(timber(), box(.5 + rand() * 1.1, .05, .13, 0, 0, 0).rotateY(a).rotateZ((rand() - .5) * .12).translate(x, .05 + rand() * .04, z), { metres: 1.8, tint: 0x3a2c22 })
  }
  for (let i = 0; i < 26; i++) {
    parts.add(rust(), new THREE.DodecahedronGeometry(.03 + rand() * .07, 0).scale(1.4, .5, 1).rotateY(rand() * 6).translate((rand() - .5) * 5.8, .03, .2 + rand()), { metres: 1, tint: 0x5a4a40 })
  }
  // Hoops of the burnt tilt, bent, over the near end of the load bed.
  return parts.done()
}

// An Admiralty anchor laid on the quay on one fluke and its stock, a child's height to the upper fluke.
function anchor(parts) {
  const tint = 0xd8b8a4
  const put = (g, t = tint) => parts.add(rust(), g, { metres: 1.6, tint: t, ground: true })
  const own = new Parts('')
  const iron1 = g => own.add(rust(), g, { metres: 1.6, tint })
  const crown = /** @type {[number, number, number]} */ ([1.05, .72, 0]), eyeAt = [-1.25, .2, 0]
  iron1(rod(eyeAt, crown, .085, 10, .13))
  iron1(new THREE.SphereGeometry(.17, 10, 8).translate(...crown))
  // Arms sweeping back from the crown, flattened palms at their ends.
  for (const s of [1, -1]) {
    const path = [[crown[0] + .04, crown[1], 0], [crown[0], crown[1] + s * .36, 0], [crown[0] - .22, crown[1] + s * .61, 0], [crown[0] - .52, crown[1] + s * .66, 0]]
    const curve = new THREE.CatmullRomCurve3(path.map(p => V(...p)))
    for (let i = 0; i < 8; i++) {
      const a = curve.getPoint(i / 8), b = curve.getPoint((i + 1) / 8)
      iron1(rod([a.x, a.y, a.z], [b.x, b.y, b.z], .11 - i * .006, 8, .104 - i * .006))
    }
    const tip = curve.getPoint(1), way = curve.getTangent(1)
    const palm = new THREE.Shape([[-.2, 0], [0, -.24], [.34, 0], [0, .24]].map(([x, y]) => new THREE.Vector2(x, y)))
    iron1(new THREE.ExtrudeGeometry(palm, { depth: .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 })
      .translate(.04, 0, -.03).rotateZ(Math.atan2(way.y, way.x)).translate(tip.x, tip.y, tip.z))
  }
  // Stock, its band and balls, and the ring.
  iron1(rod([-1.0, .24, -.95], [-1.0, .24, .95], .055, 8, .055))
  iron1(rod([-1.0, .24, -.16], [-1.0, .24, .16], .12, 10))
  for (const z of [-.95, .95]) iron1(new THREE.SphereGeometry(.1, 8, 6).translate(-1.0, .24, z))
  iron1(new THREE.TorusGeometry(.19, .042, 8, 18).translate(-1.4, .22, 0))
  // Turned a little so that both the arms and the stock show.
  own.done().children.forEach(mesh => put(/** @type {THREE.Mesh} */ (mesh).geometry.clone().rotateY(-.42), 0xffffff))
  const spin = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 1, 0), -.42).toArray()
  chain(parts, rust(), [spin(-1.55, .16, .02), [-1.55, .06, -.45], [-.9, .05, .55], [-.2, .05, .66], [.45, .05, .5], [.85, .05, .2], [1.15, .05, .45], [1.2, .05, .7]], .085, 0xc8a896)
  // A heap of slack chain beside it.
  const rand = dice(61), heap = []
  for (let i = 0; i < 26; i++) {
    const a = i * 1.35, r = .1 + rand() * .2
    heap.push([1.0 + Math.cos(a) * r, .07 + Math.floor(i / 9) * .07 + rand() * .03, .32 + Math.sin(a) * r * .8])
  }
  chain(parts, rust(), heap, .085, 0xb89886)
  return parts.done()
}

// A filled sack slumps: full in the belly, gathered flat at the ends (as dress-cover.js fills them).
function slump(g) {
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), end = smooth(.36, .5, Math.abs(x)), side = smooth(.22, .5, Math.abs(z))
    p.setXYZ(i, x, .5 + (y - .5) * (1.12 - .36 * end - .22 * side) - .05 * end, z * (1 - .1 * end) + .025 * Math.sin(x * 11) * side)
  }
  g.computeVertexNormals()
}
// The barricade's scanned crates and sacks (public/dress/cover/cover.glb), stacked: merged by their own material.
let freight
const cases = () => freight ??= new GLTFLoader().loadAsync('/dress/cover/cover.glb')
/** list: [kind, x, y (foot), z, [wide, high, deep], yaw, tint] */
function stack(group, list) {
  if (!live) return
  alsoWait(cases().then(gltf => {
    const lists = new Map()
    for (const [kind, x, y, z, size, yaw = 0, tint = 0xffffff] of list) {
      gltf.scene.getObjectByName(kind).traverse(part => {
        if (!(part instanceof THREE.Mesh)) return
        const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
        if (kind === 'bag') slump(g)
        g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(...size)))
        const colour = new THREE.Color(tint), p = g.getAttribute('position'), c = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) {
          const k = .5 + .5 * smooth(0, .34, p.getY(i) - y)
          c.set([colour.r * k, colour.g * k, colour.b * k], i * 3)
        }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3))
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
        const key = kind === 'bag' ? 'bag' : part.material
        if (!lists.has(key)) lists.set(key, [])
        lists.get(key).push(g)
      })
    }
    for (const [key, geometries] of lists) {
      let material
      if (key === 'bag') material = dressMaterial('hessian_230', { gain: 1.15, roughness: .95, side: THREE.DoubleSide })
      else {
        material = key.clone()
        material.vertexColors = true
        material.roughness = 1.2
        material.color.setRGB(1.25, 1.45, 1.7)
        material.emissive.setScalar(.05)
        material.emissiveMap = material.map
      }
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material)
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }))
}
// Their cargo: crates stencilled with the watching lamp, stacked on the stones, roped, with sacks.
function cargo(parts) {
  stack(parts.group, [
    ['long', -.9, 0, -.1, [1.25, .66, .8], .03], ['chest', .33, 0, -.05, [1.05, .72, .9], -.06, 0xe0d6c4], ['case', 1.27, 0, -.1, [.72, .6, .8], .12],
    ['chest', -1.05, .66, -.12, [.92, .68, .78], -.08], ['long', .22, .72, -.1, [1.3, .56, .72], .06, 0xc4bcae], ['case', -.42, 1.28, -.16, [.85, .52, .66], .14, 0xf2e2c4],
    ['bag', -1.15, 1.34, -.05, [.72, .3, .46], .4, 0x8a806c], ['bag', 1.3, .6, -.02, [.68, .32, .48], 1.9, 0x9a8c72], ['bag', 1.2, 0, .48, [.74, .3, .34], .25, 0x8a806c],
    ['bag', -1.25, 0, .46, [.7, .34, .36], -.2, 0x9a8c72]
  ])
  const stencil = painted(256, 256, (g, w, h, rand) => worn(g, w, h, rand, (p, a, b) => {
    p.strokeStyle = p.fillStyle = '#e8e2d0'
    p.lineWidth = 16
    p.beginPath(); p.arc(a / 2, b * .42, a * .3, 0, 7); p.stroke()
    p.beginPath(); p.ellipse(a / 2, b * .42, a * .2, a * .09, 0, 0, 7); p.stroke()
    p.beginPath(); p.arc(a / 2, b * .42, a * .05, 0, 7); p.fill()
    p.fillRect(a * .2, b * .8, a * .6, 16)
  }, .7), { repeat: false })
  const ink = stuff({ map: stencil, cut: .3, lift: .06, colour: 0xb4ac9a })
  for (const [x, y, z, s, yaw] of [[.33, .36, .42, .44, -.06], [-1.05, 1, .29, .4, -.08]]) {
    parts.add(ink, new THREE.PlaneGeometry(s, s).translate(0, 0, .012).rotateY(yaw).translate(x, y, z))
  }
  // Two ropes thrown over the stack and pegged to iron rings in the stones.
  for (const [x, lean] of [[-.7, -.12], [.45, .14]]) {
    parts.add(hemp(), tube([[x - lean, .04, .66], [x, .7, .43], [x + .02, 1.3, .33], [x + .06, x < 0 ? 1.82 : 1.3, -.1], [x + lean, 1.2, -.55], [x + lean, .04, -.64]], .022), { metres: .5 })
    parts.add(iron(), new THREE.TorusGeometry(.07, .018, 5, 10).rotateX(PI / 2).translate(x - lean, .02, .66), { metres: 1 })
  }
  return parts.done()
}

// Bread for every house: a trestle table heaped with loaves, and the two who hand it out behind it.
const crust = once('crust', () => stuff({ map: painted(256, 256, (g, w, h, rand) => {
  g.fillStyle = '#b9782f'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = [`rgba(90,45,12,${rand() * .35})`, `rgba(232,185,110,${rand() * .35})`, `rgba(250,238,205,${rand() * .25})`][i % 3]
    g.beginPath(); g.ellipse(rand() * w, rand() * h, 1 + rand() * 6, 1 + rand() * 3, rand() * 3, 0, 7); g.fill()
  }
}), lift: .1, rough: .78 }))
function loaf(parts, x, y, z, yaw, kind, rand) {
  const long = kind === 'long'
  const g = new THREE.SphereGeometry(1, 12, 7)
  const p = g.getAttribute('position'), shade = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    let px = p.getX(i), py = p.getY(i), pz = p.getZ(i)
    if (py < 0) py *= .35
    // Cuts across the crown, opened in the oven: pale crumb in them.
    const score = py > .3 ? Math.pow(Math.max(0, Math.cos(px * (long ? 7 : 5) + pz * 2.5)), 8) : 0
    const bake = .72 + .34 * Math.max(0, py) + score * .5
    p.setXYZ(i, px * (long ? .19 : .14) * (1 + .03 * Math.sin(pz * 9)), py * (long ? .075 : .095) * (1 - .12 * score), pz * (long ? .085 : .13))
    shade.set([bake, bake * (.96 + score * .08), bake * (.92 + score * .2)], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  g.computeVertexNormals()
  g.rotateY(yaw).translate(x, y + .026, z)
  parts.add(crust(), g, { tint: new THREE.Color().setScalar(.82 + rand() * .32), under: .8 })
}
function bread(parts) {
  const rand = dice(12), top = .86
  for (const x of [-.95, .95]) {
    for (const z of [-.3, .3]) parts.add(timber(), rod([x, .02, z * 1.25], [x, top - .09, z * .5], .035, 6), { metres: 1.8, ground: true })
    parts.add(timber(), box(.1, .08, .72, x, top - .09, 0), { metres: 1.8 })
  }
  parts.add(timber(), box(1.9, .05, .04, 0, .36, 0), { metres: 1.8, tint: 0xa08a70 })
  for (let i = 0; i < 4; i++) parts.add(timber(), box(2.36, .045, .19, (rand() - .5) * .04, top - .025, -.29 + i * .195), { metres: 1.8, tint: new THREE.Color().setScalar(.85 + rand() * .3) })
  // A cloth over the left end, falling in front.
  const cloth = new THREE.PlaneGeometry(.95, 1.2, 24, 30), p = cloth.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), s = p.getY(i) + .6
    const fall = Math.max(0, s - .82), y = top + .008 - fall + (s < .82 ? .004 * Math.sin(x * 23 + s * 9) : 0)
    const z = Math.min(s, .82) - .41 + (fall > 0 ? .012 + .035 * Math.sin(x * 19) * Math.min(1, fall * 5) : 0)
    p.setXYZ(i, x - .66, y, z)
  }
  cloth.getIndex().array.reverse()   // laid flat like this, its face was to the ground
  cloth.computeVertexNormals()
  parts.add(wool(), cloth, { tint: 0xe2dccb, under: .8 })
  // Loaves in rows and a heap, tins at the back.
  for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) loaf(parts, -1 + i * .2 + rand() * .03, top + .012, .2 - k * .24, PI / 2 + (rand() - .5) * .3, 'long', rand)
  for (let i = 0; i < 4; i++) loaf(parts, -.9 + i * .22, top + .13, .09, PI / 2 + (rand() - .5) * .8, 'long', rand)
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - (i > 1 ? 1 : 0); k++) loaf(parts, .32 + i * .28, top, .23 - k * .25, rand() * 3, 'round', rand)
  loaf(parts, .5, top + .12, .1, .6, 'round', rand)
  // A wicker basket full of them at the front right.
  const wicker = turned([[0, 0], [.2, 0], [.28, .2], [.3, .22], [.27, .23], [.25, .2], [.18, .03], [0, .03]], 20)
  parts.add(wool(), wicker.translate(.98, top, .02), { tint: 0x9a7440, metres: .25 })
  for (let k = 0; k < 8; k++) parts.add(hemp(), new THREE.TorusGeometry(.205 + k * .011, .012, 4, 22).rotateX(PI / 2).translate(.98, top + .012 + k * .027, .02), { metres: .3, tint: 0xd8b878 })
  for (let i = 0; i < 6; i++) loaf(parts, .98 + Math.cos(i * 1.1) * .13, top + .14 + (i % 3) * .05, .02 + Math.sin(i * 1.1) * .13, i * 1.1, i % 2 ? 'long' : 'round', rand)
  stack(parts.group, [
    ['bag', -1.55, 0, .25, [.62, .34, .4], .25, 0xd8d0ba], ['bag', -1.55, .32, .22, [.58, .3, .38], -.2, 0xccc2a8], ['chest', 1.55, 0, .3, [.6, .5, .55], -.15],
  ])
  for (let i = 0; i < 4; i++) loaf(parts, 1.4 + (i % 2) * .26, .51, .2 + Math.floor(i / 2) * .2, rand() * 3, 'round', rand)
  const group = parts.done()
  if (live) for (const [x, pose, variant] of /** @type {[number, string, number][]} */ ([[-.55, 'parapet', 2], [.6, 'parapet', 0]])) {
    const man = standing('strikers', /** @type {any} */ (pose), { variant, rail: .94 })
    man.group.position.set(x, 0, .72)
    man.update(.05)
    // No shadow of their own: the street's budget has none to spare.
    man.group.traverse(o => { o.castShadow = false })
    group.add(man.group)
  }
  return group
}

// The iron door the money is behind, shut in a doorway of dressed stone. Its front is +z; 0 is the wall face.
function door(parts) {
  const stone = once('stone', () => stuff({ scan: 'large_sandstone_blocks', colour: new THREE.Color(1.05, 1.02, .98), lift: .07 }))()
  const plate = once('plate', () => stuff({ scan: 'rust', bump: .6, colour: new THREE.Color(.62, .74, .84), rough: .46, metal: .55, lift: .1 }))()
  const rand = dice(77)
  const block = (w, h, d, x, y, z) => parts.add(stone, box(w, h, d, x, y, z, 0, .03), { metres: 3, tint: new THREE.Color().setScalar(.82 + rand() * .3) })
  // Jambs of quoins, a deep lintel with a keystone, and a worn step.
  for (const s of [-1, 1]) for (let i = 0, y = 0; i < 6; i++) {
    const h = .41, w = i % 2 ? .34 : .5
    block(w, h - .014, .3, s * (.7 + w / 2), y + h / 2 + .06, .1)
    y += h
  }
  for (const [x, w, h] of [[-.75, .62, .38], [-.27, .34, .42], [.07, .34, .5], [.41, .34, .42], [.89, .62, .38]]) block(w - .014, h, .32, x - .07, 2.52 + h / 2, .11)
  block(2.3, .08, .62, 0, .04, .28)
  parts.add(plate, box(1.4, 2.46, .07, 0, 1.29, .045), { metres: 1.4, ground: true })
  const bar = (w, h, x, y) => {
    parts.add(iron(), box(w, h, .045, x, y, .1), { metres: 1 })
    const n = Math.round(Math.max(w, h) / .17)
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n - .5
      parts.add(plate, new THREE.SphereGeometry(.028, 6, 4, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).translate(x + (w > h ? t * w : 0), y + (w > h ? 0 : t * h), .125), { metres: 1, tint: 0xd0d0d0 })
    }
  }
  for (const y of [.18, 1.02, 1.72, 2.42]) bar(1.36, .12, 0, y)
  for (const x of [-.62, .62]) bar(.11, 2.4, x, 1.3)
  // Strap hinges on knuckles.
  for (const y of [.45, 1.38, 2.18]) {
    parts.add(iron(), box(.7, .09, .03, -.4, y, .145), { metres: 1 })
    parts.add(iron(), rod([-.73, y - .13, .13], [-.73, y + .13, .13], .045, 8), { metres: 1 })
  }
  // The wheel that draws the bolts, and the bolts into the stone.
  parts.add(brass(), new THREE.TorusGeometry(.3, .032, 8, 28).translate(.08, 1.37, .23), { tint: 0xc8b080 })
  for (let i = 0; i < 3; i++) parts.add(brass(), rod([.08 - Math.cos(i * PI / 3) * .34, 1.37 - Math.sin(i * PI / 3) * .34, .23], [.08 + Math.cos(i * PI / 3) * .34, 1.37 + Math.sin(i * PI / 3) * .34, .23], .019, 6), { tint: 0xc8b080 })
  for (let i = 0; i < 6; i++) parts.add(brass(), new THREE.SphereGeometry(.042, 8, 6).translate(.08 + Math.cos(i * PI / 3) * .34, 1.37 + Math.sin(i * PI / 3) * .34, .23))
  parts.add(iron(), rod([.08, 1.37, .08], [.08, 1.37, .25], .06, 10), { metres: 1 })
  for (const y of [.86, 1.9]) parts.add(rust(), rod([.45, y, .15], [.8, y, .15], .036, 8), { metres: 1 })
  // A padlock on its hasp, and a chain across.
  chain(parts, iron(), [[-.78, 1.05, .28], [-.35, .84, .17], [0, .78, .17], [.35, .84, .17], [.8, 1.05, .28]], .045)
  parts.add(brass(), box(.2, .18, .07, 0, .66, .18, 0, .025), { tint: 0xd8b868 })
  parts.add(iron(), new THREE.TorusGeometry(.06, .017, 6, 12, PI).translate(0, .75, .18), { metres: 1 })
  // A lantern over it, so that it is seen.
  parts.add(iron(), tube([[1.02, 2.62, .2], [1.02, 2.76, .42], [1.02, 2.62, .6]], .022), { metres: 1 })
  lantern(parts, 1.02, 2.38, .6, 1.5)
  const group = parts.done()
  glares(group, [[1.02, 2.41, .7]], 1.1, 0xc98a32)
  group.scale.setScalar(.85)   // lintel and all under the top of the wall it stands in
  return group
}

// A soldier's greatcoat hung over a rail by its shoulders: skirts in folds, sleeves dangling, buttons.
function greatcoat(parts, x, rail, z, seed) {
  const rand = dice(seed * 131 + 7), phase = rand() * 6, turn = (rand() - .5) * .08
  const khaki = new THREE.Color(0x66746a).multiplyScalar(.85 + rand() * .3)
  const front = .48 + rand() * .2, back = .36 + rand() * .18   // how far each side hangs below the rail
  const place = g => g.rotateY(turn).translate(x, rail, z)
  // One length of heavy cloth: up from the front hem, over the rail, down behind.
  const nx = 22, ny = 34, position = [], colour = [], index = []
  for (let j = 0; j <= ny; j++) {
    const t = j / ny * 2 - 1, side = t > 0 ? front : back, drop = Math.abs(t) * side
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, hang = smooth(.03, .4, drop)
      const fold = Math.sin(u * PI * 5 + phase + t * 1.3) * .045 * hang + Math.sin(u * PI * 11 + phase * 2) * .012 * hang
      const wide = .46 + .2 * hang + .02 * Math.sin(t * 9 + phase)
      const y = drop < .05 ? .035 - drop * drop * 14 : -drop + .035 * Math.sin(u * PI * 2 + phase) * hang
      const zz = (t > 0 ? 1 : -1) * (Math.min(.042, drop * 1.1) + .05 * hang) + fold
      position.push((u - .5) * wide + .025 * Math.sin(drop * 8 + phase) * hang, y, zz)
      // The front closes over: a dark seam down the middle, and the skirts part at the foot.
      const k = .96 + fold * 5 - (i === 0 || i === nx ? .3 : 0) - (t > 0 && i === nx / 2 ? .55 : 0)
      colour.push(k, k, k)
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1
    index.push(a, c, b, b, c, c + 1)
  }
  const cloth = new THREE.BufferGeometry()
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  cloth.setIndex(index)
  cloth.computeVertexNormals()
  parts.add(wool(), place(cloth), { tint: khaki, metres: .5, under: .75 })
  const add = (g, tint, material = wool(), metres = .5) => parts.add(material, place(g), { tint, metres, under: .75 })
  // One sleeve hanging loose past the skirts, the other tucked under; the cuff turned back.
  for (const s of [seed % 2 ? 1 : -1]) {
    const long = front + .08 + rand() * .12
    const path = new THREE.CatmullRomCurve3([V(s * .2, .02, .05), V(s * .27, -.1, .14), V(s * (.29 + rand() * .03), -long * .6, .16), V(s * (.3 + rand() * .06), -long, .14)])
    add(new THREE.TubeGeometry(path, 14, .055, 8), khaki.clone().multiplyScalar(.7))
    const end = path.getPoint(1), way = path.getTangent(1)
    add(rod([end.x - way.x * .1, end.y - way.y * .1, end.z - way.z * .1], [end.x, end.y, end.z], .07, 10), khaki.clone().multiplyScalar(.5))
  }
  // The collar lying over the top, two rows of brass buttons down the front, the belt hanging.
  for (const s of [-1, 1]) add(box(.17, .05, .2, s * .09, .055, .02, s * .35), khaki.clone().multiplyScalar(1.2))
  for (let j = 1; j < 4; j++) for (const s of [-1, 1]) add(new THREE.SphereGeometry(.022, 8, 6).translate(s * .07, -front * j / 4, .14), 0xffffff, brass(), 0)
  add(tube([[-.24, -front * .45, .12], [-.06, -front * .62, .17], [.12, -front * .5, .15], [.17, -front * 1.05, .14]], .022, 5, 14), 0x2c1f12)
  add(box(.06, .075, .025, .17, -front * 1.08, .145), 0xffffff, brass(), 0)
}
function coats(parts) {
  const rail = 1.02, rand = dice(88)
  for (let i = 0; i < 4; i++) {
    const x = -2.25 + i * 1.5
    parts.add(iron(), rod([x, 0, -.06], [x, rail + .06, -.06], .03, 8), { metres: 1, ground: true })
    parts.add(iron(), new THREE.SphereGeometry(.05, 8, 6).translate(x, rail + .1, -.06), { metres: 1 })
  }
  for (const y of [rail, .3]) parts.add(iron(), rod([-2.28, y, -.06], [2.28, y, -.06], .024, 8), { metres: 1 })
  for (let i = 0; i < 5; i++) greatcoat(parts, -1.76 + i * .88 + (rand() - .5) * .08, rail, -.06, i + 1)
  // Their caps hung on the posts.
  for (const x of [-.75, .75, 2.25]) {
    const cap = (g, tint) => parts.add(wool(), g.rotateZ((rand() - .5) * .5).translate(x, rail + .12, -.04), { tint, metres: .5, under: .8 })
    cap(turned([[0, 0], [.11, 0], [.115, .045], [.15, .075], [.145, .105], [.08, .125], [0, .13]], 16), 0x66603c)
    cap(new THREE.CylinderGeometry(.118, .118, .03, 16, 1, true).translate(0, .024, 0), 0x2a2014)
  }
  // The white flag, tied to the end post.
  parts.add(timber(), rod([-2.3, 0, -.02], [-2.42, 2.35, -.02], .026, 6), { metres: 1.8 })
  const flag = drape(.8, .56, 0, { folds: 1.4, ties: 1, deep: .06, sag: .02, seed: 3, nx: 18, ny: 10 })
  parts.add(wool(), flag.translate(.4, 0, 0).rotateZ(-.08).translate(-2.4, 2.3, -.02), { tint: 0xe4dfd0, metres: .9 })
  return parts.done()
}

// Candles on the stones at the foot of the wall, the dead men's caps among them.
function candles(parts) {
  const rand = dice(31), wax = once('wax', () => stuff({ colour: 0xe6dcbc, lift: .02, rough: .55 }))()
  wax.emissive.set(0x4a3418)
  const points = []
  const candle = (x, z, tall, r) => {
    parts.add(wax, turned([[r * 1.7, 0], [r * 1.25, .008], [r, .03], [r, tall - .01], [r * 1.15, tall], [r * .7, tall + .004], [0, tall - .008]], 8).translate(x, 0, z), { under: .8 })
    parts.add(flame(), turned([[0, 0], [.014, .018], [.011, .04], [0, .075]], 6).translate(x, tall + .006, z))
    points.push([x, tall + .045, z + .02])
  }
  for (let i = 0; i < 46; i++) {
    const x = (i / 45 * 2 - 1) * 2.15 + (rand() - .5) * .16, z = (rand() - .5) * .4 + .04
    candle(x, z, .09 + rand() * rand() * .34, .024 + rand() * .018)
  }
  // Jam jars with a stub in each.
  for (let i = 0; i < 7; i++) {
    const x = -1.8 + i * .6 + rand() * .2, z = .16 + rand() * .06
    parts.add(flame(), turned([[0, .004], [.052, .004], [.055, .09], [.047, .105]], 10).translate(x, 0, z), { tint: 0x5a3818 })
    parts.add(brass(), new THREE.TorusGeometry(.049, .006, 4, 14).rotateX(PI / 2).translate(x, .105, z))
    points.push([x, .09, z + .07])
  }
  // Three caps laid down.
  for (const [x, a] of [[-1.05, .3], [.08, -.2], [1.12, .15]]) {
    const cap = (g, tint) => parts.add(wool(), g.rotateY(a).translate(x, 0, .22), { tint, metres: .5, under: .8 })
    cap(turned([[0, 0], [.12, 0], [.125, .05], [.165, .08], [.16, .11], [.09, .13], [0, .135]], 18), 0x66603c)
    cap(new THREE.CylinderGeometry(.128, .128, .032, 18, 1, true).translate(0, .026, 0), 0x2a2014)
    cap(new THREE.CylinderGeometry(.17, .17, .012, 14, 1, false, -.8, 1.6).translate(0, .012, .0), 0x17100a)
    parts.add(brass(), new THREE.SphereGeometry(.02, 8, 6).translate(0, .07, .128).rotateY(a).translate(x, 0, .22))
  }
  const group = parts.done()
  glares(group, points, .34, 0xc87c20)
  return group
}

// Their rifles stacked as soldiers stack them: three by the muzzles, butts wide on the stones.
function rifle(parts, butt, head, around) {
  const way = head.clone().sub(butt).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way)
  const pose = new THREE.Matrix4().compose(butt, q, V(1, 1, 1))
  const add = (material, g, options) => parts.add(material, g.rotateY(-around).applyMatrix4(pose), options)
  // The stock from the side: a deep butt, the narrow wrist, the fore-end.
  const profile = new THREE.Shape([[-.085, 0], [.06, 0], [.045, .2], [.018, .33], [.04, .42], [.036, .9], [-.03, .9], [-.034, .46], [-.02, .34], [-.05, .24]].map(([a, b]) => new THREE.Vector2(a, b)))
  add(timber(), new THREE.ExtrudeGeometry(profile, { depth: .046, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 1 }).translate(0, 0, -.023), { tint: 0x9a6438, metres: 1.2 })
  add(iron(), rod([0, .86, 0], [0, 1.22, 0], .019, 8), { metres: 1 })
  add(iron(), rod([.006, .93, 0], [.006, .96, 0], .032, 8), { metres: 1 })
  add(iron(), box(.012, .05, .014, .03, 1.19, 0), { metres: 1 })
  add(iron(), box(.05, .2, .055, .02, .46, 0), { metres: 1 })
  add(iron(), rod([.03, .42, .02], [.035, .4, .085], .012, 6), { metres: 1 })
  add(iron(), new THREE.SphereGeometry(.022, 8, 6).translate(.035, .4, .095), { metres: 1 })
  add(iron(), box(.055, .1, .032, -.05, .47, 0), { metres: 1 })
  add(wool(), tube([[-.07, .08, 0], [-.11, .35, .01], [-.085, .62, 0], [-.035, .84, 0]], .013, 5, 12), { tint: 0x8a7c50, metres: .5 })
}
function rifles(parts) {
  const rand = dice(19)
  const stacks = [[-2, 0], [0, .1], [2, 0]]
  for (const [sx, sz] of stacks) {
    const spin = rand() * 2
    for (let i = 0; i < 3; i++) {
      const a = spin + i * PI * 2 / 3
      rifle(parts, V(sx + Math.cos(a) * .36, .02, sz + Math.sin(a) * .36), V(sx - Math.cos(a) * .05, 1.15, sz - Math.sin(a) * .05), a)
    }
  }
  for (const [sx, sz] of stacks) {
    // The webbing that ties each stack.
    parts.add(wool(), new THREE.TorusGeometry(.055, .018, 5, 12).rotateX(PI / 2).translate(sx, .96, sz), { tint: 0x8a7c50, metres: .5 })
    parts.add(wool(), tube([[sx - .05, .96, sz + .05], [sx - .14, .8, sz + .12], [sx - .06, .66, sz + .16]], .012), { tint: 0x8a7c50, metres: .5 })
  }
  // Their helmets set down on the stones.
  for (const [x, z, a] of [[-1.05, .24, .2], [1.1, .3, -.3]]) {
    const helmet = turned([[.175, 0], [.15, .016], [.13, .03], [.12, .085], [.085, .125], [0, .14]], 18).scale(1, 1, 1.12)
    parts.add(rust(), helmet.rotateZ(a).translate(x, .045, z), { tint: new THREE.Color(.42, .62, .36), metres: 1 })
  }
  return parts.done()
}

const LAID = { wed_won: lorry, fri_won: anchor, fri_lost: cargo, sat_won: bread, sat_lost: door, sun_home: coats, sun_shot: candles, sun_held: rifles }
const NAMES = { wed_won: 'their lorry, burnt', fri_won: 'their anchor', fri_lost: 'their cargo', sat_won: 'bread', sat_lost: 'the iron door', sun_home: 'their coats', sun_shot: 'candles', sun_held: 'their rifles' }

// ---- the boy in the basket --------------------------------------------------------------------------
// Thursday, beside whatever Wednesday's score left: what the player's own hands did about him.
// Both stand on an upturned crate a few steps from where Thursday starts.
function crate(parts) {
  for (let i = 0; i < 4; i++) for (const turn of [0, PI, PI / 2, -PI / 2]) {
    parts.add(timber(), box(.6, .15, .035, 0, .09 + i * .165, 0).translate(0, 0, turn % PI ? .31 : .29).rotateY(turn), { metres: 1.2, tint: 0x9a8062 - (i % 2) * 0x0c0a08, ground: true })
  }
  for (let i = 0; i < 4; i++) parts.add(timber(), box(.66, .035, .155, 0, .68, -.237 + i * .158), { metres: 1.2, tint: 0xb09878 })
  for (const x of [-.29, .29]) for (const z of [-.27, .27]) parts.add(timber(), box(.075, .68, .075, x, .34, z), { metres: 1.2, tint: 0x7a6248 })
}
// Spared: his lamp, still lit, and his cap beside it.
function spared(parts) {
  crate(parts)
  lantern(parts, -.13, 1.06, .04, 2.4)
  const cap = (g, tint) => parts.add(wool(), g.rotateZ(.08).rotateY(-.3).translate(.17, .7, .08), { tint, metres: .5, under: .8 })
  cap(turned([[0, 0], [.13, 0], [.135, .05], [.18, .085], [.172, .12], [.095, .145], [0, .15]], 18), 0x7a7446)
  cap(new THREE.CylinderGeometry(.14, .14, .035, 18, 1, true).translate(0, .028, 0), 0x2a2014)
  cap(new THREE.CylinderGeometry(.185, .185, .012, 14, 1, false, -.8, 1.6).translate(0, .012, 0), 0x17100a)
  parts.add(brass(), new THREE.SphereGeometry(.024, 8, 6).translate(.14, .775, .22))
  const group = parts.done()
  glares(group, [[-.13, 1.07, .2]], .75, 0xc98a32)
  return group
}
// Cut: the basket's lamp, dark and on its side, a length of its broken cable, and a piece of its rim.
function cutLoose(parts) {
  crate(parts)
  const lamp = new Parts('')
  lantern(lamp, 0, 0, 0, 2.4)
  lamp.done().children.forEach(o => {
    const mesh = /** @type {THREE.Mesh} */ (o)
    if (mesh.material === flame()) return   // out, its glass gone
    parts.add(mesh.material, mesh.geometry.clone().rotateZ(1.72).translate(.12, .83, .05), { under: 1 })
  })
  // The cable: two turns lying on the crate, over its edge and down to the stones, its wires sprung apart.
  const turns = Array.from({ length: 25 }, (_, i) => { const a = i / 12 * PI * 2; return [-.1 + Math.cos(a) * (.19 - i * .002), .715 + i * .002, Math.sin(a) * (.17 - i * .002)] })
  const down = [...turns, [-.02, .73, .3], [-.06, .55, .38], [-.16, .12, .46], [-.34, .03, .58], [-.62, .03, .56]]
  parts.add(iron(), tube(down, .022, 6, 110), { metres: .4, tint: 0xd8d0c8 })
  const rand = dice(61)
  for (let i = 0; i < 7; i++) parts.add(iron(), tube([[-.62, .03, .56], [-.72, .035 + rand() * .05, .56 + (rand() - .5) * .1], [-.8 - rand() * .08, .04 + rand() * .14, .56 + (rand() - .5) * .28]], .006, 3, 6), { metres: .3, tint: 0xf0e8e0 })
  // A piece of the wicker rim, torn off with it.
  for (let k = 0; k < 3; k++) parts.add(hemp(), new THREE.TorusGeometry(.3, .026 - k * .003, 6, 20, 2.1).rotateX(-PI / 2 + .18).rotateY(.5).translate(.2 + k * .012, .03 + k * .046, .42), { tint: 0xd0aa70, metres: .3 })
  return parts.done()
}
/** The thing for `id`, in its own frame: what hangs takes the walls it is slung between (x to the
 *  player's right, z towards him); what lies or stands is in the map's own directions round its spot. */
export function thing(id, walls) {
  if (id === 'boy_spared') return spared(new Parts('his lamp'))
  if (id === 'boy_cut') return cutLoose(new Parts('his cable'))
  return HUNG[id] ? HUNG[id](walls) : LAID[id](new Parts(NAMES[id]))
}
export const laid = id => id in LAID || id.startsWith('boy_')
export const spot = id => LEFT[id]?.at
