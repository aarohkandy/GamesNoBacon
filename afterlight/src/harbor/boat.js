import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The Quince. Local origin is the helmsman's eye line at the waterline.
// All coordinates are metres. The bow faces -Z. The voyage owns the vessel's pose.
const { sin, cos, PI, sqrt, max, min } = Math
const TAU = PI * 2
const V = (x, y, z) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
const up = V(0, 1, 0)
const sides = [-1, 1]

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Build in local frames, then bake all static pieces by material. The only
// transforms that need to change each frame are the helm and the instruments.
function batch(parent, name, draw) {
  const bins = new Map()
  function local(matrix) {
    function transform(x, y, z, rx = 0, ry = 0, rz = 0) {
      const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz))
      m.setPosition(x, y, z)
      return m.premultiply(matrix)
    }
    function add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const geom = g.index ? g.toNonIndexed() : g
      geom.applyMatrix4(transform(x, y, z, rx, ry, rz))
      if (!bins.has(mat)) bins.set(mat, [])
      bins.get(mat).push(geom)
      return geom
    }
    function rod(mat, a, b, r, top = r, n = 8) {
      const d = b.clone().sub(a)
      const g = new T.CylinderGeometry(top, r, d.length(), n)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()))
      const c = a.clone().lerp(b, 0.5)
      return add(mat, g, c.x, c.y, c.z)
    }
    function arc(mat, pts, r, segments = pts.length * 2, n = 7) {
      const path = new T.CatmullRomCurve3(pts)
      return add(mat, new T.TubeGeometry(path, segments, r, n, false))
    }
    function ring(mat, x, y, z, r, size, rx = 0, segments = 28) {
      return add(mat, new T.TorusGeometry(r, size, 7, segments), x, y, z, rx)
    }
    function ball(mat, x, y, z, rx, ry = rx, rz = rx, n = 10) {
      return add(mat, new T.SphereGeometry(1, n, 6).scale(rx, ry, rz), x, y, z)
    }
    function box(mat, x, y, z, w, h, d, bevel = 0) {
      return add(mat, bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) :
        new T.BoxGeometry(w, h, d), x, y, z)
    }
    function post(mat, x, y, z, r, h, top = r, n = 12) {
      return add(mat, new T.CylinderGeometry(top, r, h, n), x, y, z)
    }
    function frame(x, y, z, rx = 0, ry = 0, rz = 0) {
      return local(transform(x, y, z, rx, ry, rz))
    }
    return { add, frame, rod, arc, ring, ball, box, post }
  }
  draw(local(new T.Matrix4()))
  for (const [mat, parts] of bins) {
    const g = parts.length === 1 ? parts[0] : mergeGeometries(parts)
    if (!g) throw new Error('Incompatible boat parts for ' + mat.name)
    const mesh = new T.Mesh(g, mat)
    mesh.name = name + ' / ' + mat.name
    mesh.receiveShadow = true
    parent.add(mesh)
  }
}

// Repeatable pitted varnish and water beads. Stored as a linear height field,
// sampled for both fine surface distortion and breaks in the wet specular.
function droplets() {
  const rand = seededRandom(1753)
  const n = 256
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (y * n + x)
    data[i] = 26 + 8 * rand()
    data[i + 1] = 180 + 38 * sin(TAU * x / n * 4 + sin(12 * y * TAU / n)) + 25 * rand()
    data[i + 3] = 255
  }
  for (let drop = 0; drop < 850; drop++) {
    const cx = Math.floor(n * rand())
    const cy = Math.floor(n * rand())
    const r = 0.5 + rand() ** 5 * 3.1
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const q = 1 - (dx * dx + dy * dy * 0.82) / (r * r)
      if (q <= 0) continue
      const i = 4 * (((cy + dy + n) % n) * n + (cx + dx + n) % n)
      data[i] = max(data[i], 35 + sqrt(q) * 53 * r)
      data[i + 1] = 72
    }
  }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function paintTexture(w, h, paint) {
  // Geometry-only callers (including the graph tests) run without a DOM.
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function finishKit(lite) {
  function photo(file) {
    if (typeof document === 'undefined') return null
    const tex = new T.TextureLoader().load(new URL('../../assets/models/boat-' + file + '.jpg', import.meta.url).href)
    tex.colorSpace = T.SRGBColorSpace
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = lite ? 2 : 8
    return tex
  }
  const enamel = photo('enamel')
  const teak = photo('deck')
  const brass = photo('brass')
  const lacquer = photo('lacquer')
  const consolePaint = photo('console')
  const drops = droplets()
  const rain = { roughnessMap: drops, bumpMap: drops, bumpScale: lite ? 0.004 : 0.011 }
  const metal = { map: enamel, ...rain }
  const steel = (name, color, roughness, metalness, extra = {}) =>
    new T.MeshStandardMaterial({ name, color, roughness, metalness, ...extra })
  const lamp = (name, color, intensity) => steel(name, color, 0.26, 0.1,
    { emissive: color, emissiveIntensity: intensity })
  return {
    deck: steel('Wet teak', 0xdddcda, 0.32, 0.11, { map: teak, ...rain, vertexColors: true }),
    wood: steel('Oiled mahogany', 0xffe5d5, 0.28, 0.105, { map: lacquer, ...rain }),
    barrel: steel('Oak staves', 0xcea578, 0.53, 0.03, { map: teak, ...rain }),
    paint: steel('Chipped ivory', 0xd3c5aa, 0.39, 0.22, metal),
    hull: steel('Oxide red', 0x8f2519, 0.39, 0.25, metal),
    green: steel('Marine enamel', 0xe3fdff, 0.37, 0.16, { map: consolePaint, ...rain }),
    dark: steel('Cast iron', 0x292f30, 0.42, 0.49, metal),
    brass: steel('Worn brass', 0xfff5d7, 0.28, 0.57, { map: brass, ...rain }),
    steel: steel('Polished nickel', 0xadb8b8, 0.24, 0.83, rain),
    tar: steel('Vulcanised rubber', 0x111716, 0.59, 0.04, rain),
    rope: steel('Sisal', 0x9a7752, 0.76, 0.03, { map: enamel, bumpMap: drops, bumpScale: 0.02 }),
    bark: steel('Bark', 0x8f7451, 0.54, 0.03, { map: lacquer, bumpMap: drops, bumpScale: 0.06 }),
    leaves: steel('Winter leaves', 0xffffff, 0.37, 0, { side: T.DoubleSide, vertexColors: true }),
    fruit: steel('Quince', 0xffc04d, 0.34, 0, { map: enamel, ...rain }),
    warm: lamp('Tungsten', 0xff9c3e, 3.7),
    red: lamp('Port', 0xff230d, 4.5),
    cyan: lamp('Starboard', 0x14ff99, 3),
    pointer: lamp('Needle', 0xff6731, 1.2),
  }
}

// Depth is measured forward of the helmsman. Sample the bow more densely to
// keep the rail smooth through the very tight turn around the stem.
const stem = 10.15
const beam = d => 2.52 * sqrt(max(0, 1 - (max(0, d - 3) / (stem - 3)) ** 2.75))
const sheer = d => 1.25 + 0.17 * (max(0, d - 4) / (stem - 4)) ** 2
const rail = (s, d, h) => V(s * beam(d) * 0.961, sheer(d) + h, -d)

function hull(b, m, lite) {
  const rows = lite ? 36 : 60, cols = lite ? 24 : 44
  const deck = [], uv = [], shade = [], triangles = []
  const edge = []
  for (let j = 0; j <= rows; j++) {
    const d = stem - (stem + 2) * (1 - j / rows) ** 1.55
    const w = beam(d)
    edge.push(V(w, sheer(d), -d))
    for (let i = 0; i <= cols; i++) {
      const x = (2 * i / cols - 1) * w
      deck.push(x, sheer(d), -d)
      uv.push(x / 1.43, d / 3.9)
      // Ambient contact at the rail, skylight hatch, fruit tub and winches.
      const contact = (cx, cz, sx, sz) => {
        const q = ((x - cx) / sx) ** 2 + ((d - cz) / sz) ** 2
        return clamp(q * 0.87 + 0.13, 0.13, 1)
      }
      const occlusion = min(1, 0.23 + 1.82 * (w - Math.abs(x)),
        contact(0, 6.45, 1.04, 1.47), contact(-1.48, 5.78, 0.56, 0.56),
        contact(1.5, 6.82, 0.46, 0.63), contact(-1.5, 6.82, 0.46, 0.63),
        contact(0, 8.85, 0.69, 0.65))
      // Soft spill from the engine-room louvres and navigation glass. Bake it
      // into the deck so the local lights do not affect the distant waterfront.
      const spill = Math.exp(-((x / 1.19) ** 2 + ((d - 6.09) / 1.84) ** 2))
      const nav = Math.exp(-(((Math.abs(x) - 2.12) / 0.39) ** 2 + ((d - 5.85) / 0.84) ** 2))
      shade.push(occlusion * (1 + 5.8 * spill + (x < 0 ? 4.7 * nav : 0)),
        occlusion * (1 + 1.68 * spill + (x > 0 ? 3.9 * nav : 0)),
        occlusion * (1 + 0.34 * spill + (x > 0 ? 1.61 * nav : 0)))
      if (j === rows || i === cols) continue
      const a = j * (cols + 1) + i, c = a + cols + 1
      triangles.push(a, a + 1, c, a + 1, c + 1, c)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(deck, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  b.add(m.deck, g)

  const rim = edge.slice(0, -1).map(v => V(-v.x, v.y, v.z)).concat([...edge].reverse())
  const skin = [], skinUv = [], index = []
  rim.forEach((p, i) => {
    skin.push(p.x, p.y, p.z, 0.76 * p.x, -0.7, p.z * 0.92)
    skinUv.push(i / 8, 1, i / 8, 0)
    const a = 2 * i
    if (i > 0) index.push(a - 2, a - 1, a, a, a - 1, a + 1)
  })
  const shell = new T.BufferGeometry()
  shell.setAttribute('position', new T.Float32BufferAttribute(skin, 3))
  shell.setAttribute('uv', new T.Float32BufferAttribute(skinUv, 2))
  shell.setIndex(index)
  shell.computeVertexNormals()
  b.add(m.hull, shell)
  b.arc(m.tar, rim, 0.085, rows * 3)
  const course = h => rim.map(v => V(v.x * 0.961, v.y + h, v.z))
  b.arc(m.hull, course(0.075), 0.076, rows * 3)
  b.arc(m.paint, course(0.58), 0.019, rows * 3)
  b.arc(m.paint, course(1.04), 0.032, rows * 3, 10)
  for (const s of sides) {
    for (const d of [1.4, 2.92, 4.44, 5.96, 7.48, 8.82, 9.73, 10.1]) {
      const a = rail(s, d, 0.115)
      b.rod(m.paint, a, rail(s, d, 1.04), 0.028, 0.021)
      b.post(m.dark, a.x, a.y + 0.045, a.z, 0.054, 0.11, 0.04, 8)
      b.post(m.steel, a.x, a.y + 0.46, a.z, 0.03, 0.052, 0.03, 8)
      b.post(m.dark, a.x, a.y + 0.91, a.z, 0.034, 0.066, 0.034, 8)
    }
    // Sun-worn fenders, hung outside the sheer rather than floating in space.
    for (const d of [3.58, 5.18, 7.5]) {
      const p = rail(s, d, 0.08)
      const x = p.x + 0.19 * s
      b.add(m.tar, new T.TorusGeometry(0.255, 0.085, 7, 20), x, p.y - 0.27, p.z, 0, PI / 2)
      for (const offset of sides) b.rod(m.rope, V(x, p.y - 0.115, p.z + offset * 0.14),
        V(p.x, p.y + 0.08, p.z + offset * 0.06), 0.019)
    }
  }
}

function deckFittings(b, m, lite) {
  // Low engine-room skylight. Its warm slits separate the wet bars of the guard.
  const hatch = b.frame(0, sheer(6.45), -6.45, 0.022)
  hatch.box(m.dark, 0, 0.075, 0, 1.32, 0.16, 1.98, 0.05)
  hatch.box(m.green, 0, 0.16, 0, 1.26, 0.15, 1.92, 0.045)
  for (const s of sides) {
    const pane = hatch.frame(s * 0.307, 0.25, 0, 0, 0, -s * 0.146)
    pane.box(m.paint, 0, 0, 0, 0.61, 0.105, 1.89, 0.036)
    pane.box(m.dark, 0, 0.055, 0, 0.51, 0.032, 1.72, 0.014)
    pane.box(m.warm, 0, 0.087, 0, 0.44, 0.036, 1.61)
    for (let i = -5; i <= 5; i++) {
      pane.box(m.green, 0, 0.095, i * 0.149, 0.485, 0.038, 0.081, 0.009)
    }
    for (const x of [-0.145, 0, 0.145]) {
      pane.rod(m.steel, V(x, 0.119, -0.864), V(x, 0.119, 0.864), 0.012)
    }
    for (const z of [-0.62, 0.62]) pane.box(m.brass, s * 0.273, 0.063, z, 0.1, 0.04, 0.176, 0.012)
  }
  hatch.rod(m.dark, V(0, 0.35, -0.934), V(0, 0.35, 0.934), 0.041)

  // Paired mooring bitts and a taut hawser to each forward fairlead.
  for (const s of sides) {
    const p = b.frame(s * 1.5, sheer(6.82), -6.82, 0.02)
    p.box(m.dark, 0, 0.045, 0, 0.401, 0.09, 0.86, 0.026)
    for (const t of sides) {
      p.post(m.dark, 0, 0.26, t * 0.205, 0.102, 0.389, 0.083, 16)
      p.post(m.steel, 0, 0.456, t * 0.205, 0.131, 0.046, 0.116, 16)
      for (const u of sides) p.post(m.brass, u * 0.149, 0.099, t * 0.337, 0.022, 0.022, 0.022, 6)
    }
    for (let j = 0; j < 3; j++) {
      const loop = []
      for (let i = 0; i <= 18; i++) {
        const a = TAU * i / 18
        loop.push(V(0.119 * cos(a), 0.143 + j * 0.053, 0.202 * Math.sign(sin(a)) + 0.116 * sin(a)))
      }
      p.arc(m.rope, loop, 0.027, 24, 5)
    }
    b.arc(m.rope, [V(1.61 * s, 1.54, -6.86), V(1.7 * s, 1.48, -7.41),
      V(1.78 * s, 1.55, -8.14), V(1.98 * s, 1.49, -8.42), V(2.05 * s, 0.65, -8.46)], 0.029, 17)
    const cleat = b.frame(1.13 * s, sheer(9.18), -9.18, 0, 0.62 * s)
    cleat.box(m.dark, 0, 0.04, 0, 0.24, 0.08, 0.42, 0.025)
    for (const t of sides) cleat.post(m.dark, 0, 0.118, t * 0.076, 0.05, 0.125, 0.036)
    cleat.arc(m.steel, [V(0, 0.19, -0.25), V(0, 0.16, 0), V(0, 0.19, 0.25)], 0.033, 9)
  }
  const drum = b.frame(0, sheer(8.85), -8.85)
  drum.post(m.dark, 0, 0.046, 0, 0.41, 0.09, 0.35, 16)
  drum.post(m.green, 0, 0.18, 0, 0.28, 0.24, 0.198, 16)
  drum.post(m.dark, 0, 0.317, 0, 0.244, 0.059, 0.245, 16)
  drum.post(m.brass, 0, 0.374, 0, 0.121, 0.077, 0.09, 12)
  for (let i = 0; i < 8; i++) drum.post(m.steel, 0.31 * sin(i * PI / 4), 0.091, 0.31 * cos(i * PI / 4), 0.03, 0.028, 0.031, 6)

  const coil = []
  const turns = lite ? 4 : 7
  for (let i = 0; i <= turns * 22; i++) {
    const a = i * TAU / 22, r = 0.13 + 0.059 * i / 22
    coil.push(V(1.37 + r * cos(a), 1.293 + 0.009 * sin(3 * a), -4.8 + 1.34 * r * sin(a)))
  }
  coil.push(V(1.98, 1.3, -4.34), V(2.22, 1.29, -5.16), V(1.88, 1.34, -6.15), V(1.58, 1.51, -6.6))
  b.arc(m.rope, coil, 0.029, coil.length * 2, 6)
}

// One of Sil's orchard tubs is still lashed to the port rail. Crooked branches,
// a small clutch of leaves and the last yellow fruit stand out in the lamplight.
function orchard(b, m, lite) {
  const t = b.frame(-1.48, sheer(5.78), -5.78)
  const rand = seededRandom(1187)
  t.post(m.barrel, 0, 0.23, 0, 0.271, 0.46, 0.32, 20)
  t.post(m.tar, 0, 0.46, 0, 0.295, 0.018, 0.295, 20)
  for (const y of [0.045, 0.35, 0.452]) {
    const r = 0.278 + y * 0.11
    t.post(m.dark, 0, y, 0, r, 0.035, r, 20)
    for (let i = 0; i < 9; i++) t.ball(m.brass, r * sin(i * TAU / 9), y, r * cos(i * TAU / 9), 0.009)
  }
  t.arc(m.rope, [V(-0.84, 0.59, -0.4), V(-0.12, 0.29, -0.32), V(0.317, 0.23, 0),
    V(-0.12, 0.29, 0.32), V(-0.84, 0.59, 0.4)], 0.014, 18)
  // The trunk leans with the prevailing wind. Thinner limbs grow out of it
  // at different heights. Vary the taper along each curved centreline.
  function limb(path, radius, endRadius, segments) {
    const curve = new T.CatmullRomCurve3(path)
    const geometry = new T.TubeGeometry(curve, segments, 1, 6, false)
    const p = geometry.attributes.position
    for (let j = 0; j <= segments; j++) {
      const t = j / segments, c = curve.getPointAt(t)
      const r = T.MathUtils.lerp(radius, endRadius, t) * (1 + 0.08 * sin(j * 2.7))
      for (let k = 0; k < 7; k++) {
        const i = 7 * j + k
        p.setXYZ(i, c.x + r * (p.getX(i) - c.x), c.y + r * (p.getY(i) - c.y),
          c.z + r * (p.getZ(i) - c.z))
      }
    }
    t.add(m.bark, geometry)
    return curve
  }
  const stem = limb([V(0, 0.4, 0), V(-0.037, 0.63, 0.043), V(0.051, 0.89, 0.012),
    V(0.026, 1.077, -0.024), V(0.155, 1.27, 0), V(0.266, 1.5, -0.078)], 0.053, 0.014, 16)
  const verts = [], colors = [], idx = []
  function leaf(base, angle) {
    const length = 0.093 + 0.093 * rand()
    const width = (0.13 + 0.11 * rand()) * length
    const direction = V(0.57 + cos(angle), 0.85 * rand() - 0.49, sin(angle)).normalize()
    const across = V(-direction.z, rand() - 0.5, direction.x).normalize()
    const tone = new T.Color().setHSL(0.127 + 0.126 * rand(), 0.32 + 0.35 * rand(), 0.16 + 0.21 * rand())
    for (let j = 0; j <= 4; j++) {
      const f = j / 4, arch = sin(f * PI)
      const center = base.clone().addScaledVector(direction, f * length)
      center.y += length * (arch * 0.13 - 0.23 * f * f)
      const i = verts.length / 3
      for (const side of [-1, 0, 1]) {
        const p = center.clone().addScaledVector(across, side * width * arch)
        p.y += (side === 0 ? 0.009 : -0.003) * arch
        verts.push(p.x, p.y, p.z)
        const k = (side === 0 ? 1.22 : 0.76) * (0.53 + f * 0.83)
        colors.push(tone.r * k, tone.g * k, tone.b * k)
      }
      if (j) idx.push(i - 3, i, i + 1, i - 3, i + 1, i - 2, i - 2, i + 1, i + 2, i - 2, i + 2, i - 1)
    }
  }
  const count = lite ? 6 : 8
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + 0.32
    const from = stem.getPointAt(0.38 + 0.59 * i / count)
    const reach = 0.28 + 0.27 * rand()
    const tip = V(0.14 + reach * cos(a), from.y + 0.29 + rand() * 0.25, reach * sin(a))
    const elbow = from.clone().lerp(tip, 0.52).add(V(-0.075, -0.074, 0.044))
    const branch = limb([from, elbow, tip], 0.019, 0.004, 7)
    for (let j = 0; j < 4; j++) {
      const base = branch.getPointAt(0.31 + j * 0.205)
      const heading = a + (j % 2 ? 1.14 : -1.14)
      const end = base.clone().add(V(0.045 + 0.115 * cos(heading), 0.035 + 0.112 * rand(), 0.182 * sin(heading)))
      const mid = base.clone().lerp(end, 0.47).add(V(-0.02, 0.017, -0.012))
      limb([base, mid, end], 0.006, 0.0012, 4)
      const blades = lite ? 3 : 5
      for (let k = 0; k < blades; k++) {
        leaf(mid.clone().lerp(end, k / (blades - 1)), heading + 1.46 * k + 0.37 * rand())
      }
    }
    if (i === 0 || i === 1 || i === 3) {
      const fruit = branch.getPointAt(0.74)
      t.rod(m.bark, fruit, fruit.clone().add(V(0, -0.059, 0)), 0.004, 0.003, 5)
      const pear = new T.SphereGeometry(1, 14, 10)
      const p = pear.attributes.position
      for (let j = 0; j < p.count; j++) {
        const y = p.getY(j)
        const r = (1 - y * 0.184) * (1 + 0.039 * cos(5 * Math.atan2(p.getX(j), p.getZ(j))))
        p.setXYZ(j, p.getX(j) * r, y - 0.068 * y ** 9, p.getZ(j) * r)
      }
      pear.computeVertexNormals()
      t.add(m.fruit, pear.scale(0.055, 0.069, 0.054), fruit.x, fruit.y - 0.11, fruit.z, 0.1, a, -0.14)
    }
  }
  const crown = new T.BufferGeometry()
  crown.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  crown.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  crown.setIndex(idx)
  crown.computeVertexNormals()
  t.add(m.leaves, crown)
}

function glowMap() {
  return paintTexture(128, 128, c => {
    const fade = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [d, a] of [[0, 1], [0.12, 0.68], [0.25, 0.29], [0.47, 0.097], [1, 0]]) {
      fade.addColorStop(d, 'rgba(255,255,255,' + a + ')')
    }
    c.fillStyle = fade
    c.fillRect(0, 0, 128, 128)
  })
}

function lanterns(group, b, m, flares) {
  const halo = glowMap()
  function glow(color, x, y, z, size, strength) {
    const mat = new T.SpriteMaterial({ map: halo, color, transparent: true, blending: T.AdditiveBlending,
      opacity: strength, depthWrite: false, toneMapped: false })
    const sprite = new T.Sprite(mat)
    sprite.name = 'Quince / glass halation'
    sprite.position.set(x, y, z)
    sprite.scale.setScalar(size)
    group.add(sprite)
    flares.push({ mat, strength })
  }
  // Port and starboard Fresnel lanterns with bronze guards and weather caps.
  for (const s of sides) {
    const p = rail(s, 5.96, 1.04)
    const nav = b.frame(p.x, p.y, p.z)
    const lens = s < 0 ? m.red : m.cyan
    nav.post(m.dark, 0, 0.036, 0, 0.134, 0.071, 0.127, 18)
    nav.post(lens, 0, 0.167, 0, 0.086, 0.176, 0.086, 18)
    for (let i = 0; i < 5; i++) nav.ring(lens, 0, 0.098 + i * 0.033, 0, 0.085, 0.01, PI / 2, 16)
    nav.post(m.dark, 0, 0.273, 0, 0.142, 0.044, 0.093, 18)
    nav.post(m.brass, 0, 0.312, 0, 0.06, 0.044, 0.04)
    for (let i = 0; i < 5; i++) nav.post(m.brass, 0.106 * sin(i * TAU / 5), 0.16, 0.106 * cos(i * TAU / 5), 0.008, 0.2, 0.008, 6)
    glow(s < 0 ? 0xff360a : 0x14ffae, p.x - s * 0.07, p.y + 0.17, p.z + 0.11, 1.48, 0.61)
  }

  // A downward hooded work lamp just above the rail illuminates the tree and helm.
  const x = -2.03, y = 2.985, z = -3.09
  b.arc(m.paint, [V(-2.42, 1.33, z), V(-2.42, 2.88, z), V(-2.36, 3.15, z),
    V(-2.22, 3.22, z), V(x, 3.186, z), V(x, 3.09, z)], 0.031, 20)
  b.post(m.dark, x, y + 0.104, z, 0.096, 0.088, 0.061)
  b.post(m.green, x, y + 0.023, z, 0.237, 0.093, 0.091, 24)
  b.ring(m.brass, x, y - 0.023, z, 0.236, 0.012, PI / 2, 24)
  b.ball(m.warm, x, y - 0.087, z, 0.075, 0.113, 0.075)
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6
    b.arc(m.brass, [V(x + sin(a) * 0.11, y, z + cos(a) * 0.11),
      V(x + sin(a) * 0.108, y - 0.16, z + cos(a) * 0.108), V(x, y - 0.228, z)], 0.005, 6, 5)
  }
  glow(0xff9e3c, x + 0.074, y - 0.12, z + 0.102, 1.12, 0.58)
  const light = new T.PointLight(0xffa354, 8.9, 6.8, 2)
  light.name = 'Quince / work light'
  light.position.set(x + 0.046, y - 0.136, z)
  group.add(light)
  return light
}

// The bridge is open to the spray. Place beads in the emulsion as well as in
// the bump field so they still catch light when the moon is behind a building.
function spray(c, rand, width, height, count) {
  c.save()
  c.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const x = rand() * width, y = rand() * height, r = 0.54 + 4.45 * rand() ** 4
    if (r > 4.12) {
      const length = 0.045 * height + rand() * height * 0.217
      c.strokeStyle = '#03070c56'
      c.lineWidth = 2.9
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(x + 6, y - 0.46 * length, x + 2, y - 0.73 * length, x + 10, y - length)
      c.stroke()
      c.lineWidth = 0.8
      c.strokeStyle = '#b4e6ea55'
      c.stroke()
    }
    c.fillStyle = '#01050681'
    c.beginPath()
    c.ellipse(x + 0.9, y + 1, r, 1.2 * r, 0.15, 0, TAU)
    c.fill()
    c.fillStyle = '#c7eaf250'
    c.beginPath()
    c.ellipse(x, y, r, r * 1.16, 0.12, 0, TAU)
    c.fill()
    c.fillStyle = '#fff5ded7'
    c.beginPath()
    c.arc(x - 0.27 * r, y - 0.47 * r, r * 0.34, 0, TAU)
    c.fill()
  }
  c.restore()
}

function panelDetails(side) {
  const map = paintTexture(1050, 412, c => {
    const rand = seededRandom(side < 0 ? 158 : 1021)
    const rings = side < 0 ? [[211, 105], [532, 150], [854, 109]] : [[175, 149]]
    // Contact shadows beneath the proud bezels and beneath each switch.
    function shade(x, y, r) {
      const g = c.createRadialGradient(x, y, 0.76 * r, x, y, 1.31 * r)
      g.addColorStop(0, '#000000ff')
      g.addColorStop(0.55, '#000000bc')
      g.addColorStop(1, '#00000000')
      c.fillStyle = g
      c.fillRect(x - 1.35 * r, y - 1.35 * r, 2.7 * r, 2.7 * r)
    }
    for (const [x, r] of rings) shade(x + 6, 223, r)
    if (side > 0) {
      c.fillStyle = '#02020195'
      c.fillRect(417, 95, 482, 96)
      for (let j = 0; j < 5; j++) {
        const x = 462 + j * 95
        shade(x + 4, 271, 41)
        c.font = 'bold 19px Georgia'
        c.textAlign = 'center'
        c.fillStyle = '#eecf91d9'
        c.fillText(['NAV', 'DECK', 'PUMP', 'BELL', 'AUX'][j], x, 343)
      }
    }
    c.strokeStyle = '#e0ba7f9c'
    c.lineWidth = 1.8
    c.strokeRect(16, 16, 1018, 380)
    for (let i = 0; i < 540; i++) {
      const x = rand() * 1050, y = (rand() < 0.5 ? 0 : 412) + (rand() - 0.5) * 25
      c.fillStyle = rand() < 0.65 ? '#dec9a178' : '#351b0fa3'
      c.fillRect(x, y, 2 + 30 * rand() ** 3, rand() * 4)
    }
    spray(c, rand, 1050, 412, 440)
  })
  return new T.MeshBasicMaterial({ name: 'Instrument weathering', map, transparent: true,
    depthWrite: false, toneMapped: false })
}

function lensFinish() {
  const map = paintTexture(384, 384, c => {
    const g = c.createLinearGradient(70, 0, 194, 295)
    g.addColorStop(0, '#b0d5ee71')
    g.addColorStop(0.37, '#a3c9df2b')
    g.addColorStop(0.47, '#92bace14')
    g.addColorStop(0.49, '#19313903')
    g.addColorStop(1, '#261c1504')
    c.fillStyle = g
    c.fillRect(0, 0, 384, 384)
    for (const [start, length, width, color] of [
      [3.64, 0.73, 6, '#c4e1f1b0'], [4.39, 0.18, 4, '#ecfaff8a'],
      [0.44, 0.9, 3, '#fad79794'], [1.7, 0.91, 2, '#ffbc686e'],
    ]) {
      c.lineWidth = width
      c.strokeStyle = color
      c.beginPath()
      c.arc(192, 192, 184, Number(start), Number(start) + Number(length))
      c.stroke()
    }
  })
  return new T.MeshBasicMaterial({ name: 'Curved instrument glass', map, transparent: true,
    depthWrite: false, opacity: 0.76, toneMapped: false })
}

function domedGlass(radius) {
  const a = 0.305, r = radius / sin(a)
  const dome = new T.SphereGeometry(r, 32, 4, 0, TAU, 0, a)
    .rotateX(PI / 2).translate(0, 0, 0.032 - r * cos(a))
  const { position, uv } = dome.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + 0.5 * position.getX(i) / radius, 0.5 + 0.5 * position.getY(i) / radius)
  }
  return dome
}

// Period gauge artwork is drawn once. The brass rims, stems, needles and
// separate raised hubs are real geometry with their own parallax and shadows.
function dialFace(label, numbers, compass = false) {
  const map = paintTexture(384, 384, c => {
    c.translate(192, 192)
    const fade = c.createRadialGradient(-40, 5, 0, 0, 0, 192)
    fade.addColorStop(0, '#3e3724')
    fade.addColorStop(0.65, '#231f16')
    fade.addColorStop(1, '#0c0c09')
    c.fillStyle = fade
    c.fillRect(-192, -192, 384, 384)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const divisions = (numbers.length - (compass ? 0 : 1)) * 5
    c.fillStyle = '#f4d59c'
    for (let i = 0; i <= divisions; i++) {
      const a = compass ? TAU * i / divisions : (i / divisions - 0.5) * 4.72
      const major = i % 5 === 0
      c.save()
      c.rotate(a)
      c.fillStyle = (!compass && i > divisions * 0.85) || (compass && !i) ? '#ff5d28' : '#f5d394'
      c.fillRect(major ? -3 : -1.4, -176, major ? 6 : 2.8, major ? 23 : 10)
      c.restore()
      if (major && i < numbers.length * 5) {
        c.font = 'bold 33px Georgia'
        c.fillText(numbers[i / 5], 128 * sin(a), -128 * cos(a))
      }
    }
    c.font = 'bold 25px Georgia'
    c.fillText(label, 0, compass ? 61 : 71)
    c.strokeStyle = '#d4b476'
    c.lineWidth = 2
    c.beginPath()
    c.arc(0, 0, compass ? 86 : 181, 0, TAU)
    c.stroke()
    if (compass) {
      // Engraved eight-point compass rose, with a vermilion north point.
      for (let j = 0; j < 8; j++) {
        c.save()
        c.rotate(j * PI / 4)
        c.fillStyle = !j ? '#da4128' : j % 2 ? '#765f45' : '#c49754'
        c.beginPath()
        c.moveTo(-12, -4)
        c.lineTo(0, j % 2 ? -48 : j === 4 ? -39 : -76)
        c.lineTo(11, -4)
        c.fill()
        c.restore()
      }
    } else {
      c.font = '17px Georgia'
      c.fillText('BELLWEATHER', 0, 111)
    }
    c.translate(-192, -192)
    const rand = seededRandom(768 + label.charCodeAt(0))
    spray(c, rand, 384, 384, 83)
    if (label === 'KNOTS') {
      c.strokeStyle = '#ecf7ff8a'
      c.lineWidth = 1.3
      c.beginPath()
      c.moveTo(316, 339)
      c.lineTo(282, 303)
      c.lineTo(287, 291)
      c.lineTo(264, 244)
      c.moveTo(282, 303)
      c.lineTo(257, 288)
      c.lineTo(247, 289)
      c.lineTo(231, 268)
      c.stroke()
    }
  })
  return new T.MeshStandardMaterial({ name: label + ' face', color: 0x988665, map, emissive: 0xffc584,
    emissiveMap: map, emissiveIntensity: 1.21, roughness: 0.25, metalness: 0.21 })
}

function nameplate() {
  const map = paintTexture(768, 154, c => {
    c.fillStyle = '#2b2318'
    c.fillRect(0, 0, 768, 154)
    c.strokeStyle = '#ddb373'
    c.lineWidth = 3
    c.strokeRect(8, 8, 752, 138)
    c.textAlign = 'center'
    c.font = 'bold 86px Georgia'
    c.fillStyle = '#ffe5b9'
    c.fillText('Q U I N C E', 384, 105)
    spray(c, seededRandom(619), 768, 154, 105)
  })
  return new T.MeshStandardMaterial({ name: 'The Quince', color: 0xffdfb3, emissive: 0xffc38e,
    emissiveMap: map, emissiveIntensity: 0.42, map, roughness: 0.34, metalness: 0.4 })
}

function helm(group, b, m, needles, lite) {
  const glazing = lensFinish()
  // The old bridge's central sill is deliberately lower than the gauge banks.
  // The angled corner posts enter the extreme edges of the 16:9 sightline.
  b.box(m.green, 0, 2.01, -1.49, 3.38, 1.38, 0.42, 0.075)
  b.box(m.wood, 0, 2.712, -1.49, 3.39, 0.106, 0.46, 0.041)
  for (const s of sides) {
    b.rod(m.paint, V(1.459 * s, 2.66, -1.62), V(1.412 * s, 4.54, -1.51), 0.049, 0.044, 12)
    b.rod(m.dark, V(1.405 * s, 2.66, -1.62), V(1.36 * s, 4.54, -1.51), 0.014)
    for (const y of [2.97, 3.6, 4.21]) {
      const x = s * (1.459 - (y - 2.66) * 0.025)
      const z = -1.62 + (y - 2.66) * 0.058
      b.post(m.dark, x, y, z, 0.053, 0.036)
      b.ball(m.brass, x, y, z + 0.053, 0.01)
    }
    const bank = b.frame(s * 0.953, 2.825, -1.562, -0.65)
    bank.box(m.wood, 0, 0, -0.05, 1.124, 0.48, 0.22, 0.065)
    bank.box(m.brass, 0, 0, 0.061, 1.071, 0.432, 0.025, 0.012)
    bank.box(m.green, 0, 0, 0.078, 1.05, 0.412, 0.018, 0.008)
    bank.add(panelDetails(s), new T.PlaneGeometry(1.05, 0.412), 0, 0, 0.0877)
    for (const t of sides) for (const u of sides) {
      bank.add(m.brass, new T.CylinderGeometry(0.013, 0.013, 0.013, 8), 0.49 * t, 0.163 * u, 0.092, PI / 2)
      bank.box(m.dark, 0.49 * t, 0.163 * u, 0.099, 0.014, 0.002, 0.0015)
    }
  }
  // The needles have individual pivots in dial-local coordinates, so a speed
  // or rudder change turns just the needle, without redrawing a texture.
  function gauge(x, radius, label, ticks, compass = false) {
    const theta = -0.65
    const cx = x, cy = 2.825 + 0.13 * -sin(theta), cz = -1.562 + 0.13 * cos(theta)
    const dial = b.frame(cx, cy, cz, theta)
    dial.add(m.dark, new T.CylinderGeometry(radius, radius, 0.08, 32), 0, 0, -0.024, PI / 2)
    dial.ring(m.brass, 0, 0, 0.022, radius * 0.953, radius * 0.078, 0, 36)
    dial.ring(m.steel, 0, 0, 0.025, radius * 0.87, 0.0028, 0, 36)
    dial.add(dialFace(label, ticks, compass), new T.CircleGeometry(radius * 0.866, 48), 0, 0, 0.021)
    dial.add(glazing, domedGlass(radius * 0.86))
    dial.ball(m.brass, 0, 0, 0.032, radius * 0.092, radius * 0.092, 0.01)
    const holder = new T.Group()
    holder.position.set(cx, cy, cz)
    holder.rotation.x = theta
    const needle = new T.Mesh(new T.CylinderGeometry(0.00165, 0.0053, radius * 0.92, 6)
      .translate(0, radius * 0.292, 0.029), m.pointer)
    needle.name = 'Quince / ' + label + ' needle'
    holder.add(needle)
    group.add(holder)
    needles.push(needle)
  }
  gauge(-1.267, 0.105, 'OIL', [0, 1, 2, 3, 4, 5, 6])
  gauge(-0.946, 0.15, 'KNOTS', [0, 2, 4, 6, 8, 10, 12])
  gauge(-0.624, 0.109, 'RPM × 100', [0, 5, 10, 15, 20, 25, 30])
  gauge(0.603, 0.149, 'B.W.', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], true)
  const switches = b.frame(1.08, 2.825, -1.562, -0.65)
  switches.box(m.brass, 0, 0.087, 0.099, 0.488, 0.106, 0.021, 0.01)
  switches.add(nameplate(), new T.PlaneGeometry(0.461, 0.092), 0, 0.087, 0.111)
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.095
    switches.ring(m.brass, x, -0.055, 0.106, 0.029, 0.006, 0, 13)
    switches.ball(m.dark, x, -0.055, 0.109, 0.028, 0.028, 0.029)
    const end = V(x, i % 2 === 0 ? -0.024 : -0.088, 0.17)
    switches.rod(m.steel, V(x, -0.055, 0.11), end, 0.007, 0.009)
    switches.ball(i === -2 ? m.warm : m.tar, end.x, end.y, end.z, 0.015)
  }

  // Two-part wheel: rake about X at the mounting, rotation around the axle.
  const mount = new T.Group(), wheel = new T.Group()
  mount.position.set(0, 2.534, -1.095)
  mount.rotation.x = -0.38
  wheel.name = 'Quince / helm'
  mount.add(wheel)
  group.add(mount)
  batch(wheel, 'Quince helm', w => {
    w.ring(m.wood, 0, 0, 0, 0.407, 0.028, 0, 64)
    w.ring(m.brass, 0, 0, 0.022, 0.397, 0.005, 0, 64)
    w.add(m.brass, new T.CylinderGeometry(0.089, 0.103, 0.123, 18), 0, 0, 0, PI / 2)
    for (let i = 0; i < 8; i++) {
      const spoke = w.frame(0, 0, 0, 0, 0, i * PI / 4)
      spoke.post(m.brass, 0, 0.23, 0, 0.024, 0.328, 0.015)
      spoke.post(m.brass, 0, 0.406, 0, 0.034, 0.085)
      spoke.post(m.wood, 0, 0.482, 0, 0.022, 0.093, 0.027)
      spoke.ball(m.wood, 0, 0.526, 0, 0.027, 0.026, 0.027)
      if (!lite) {
        spoke.post(m.brass, 0, 0.503, 0, 0.027, 0.005)
        spoke.ball(m.steel, 0, 0.406, 0.034, 0.009)
      }
    }
  })
  // A single forward/reverse throttle beside the compass on its quadrant.
  const throttle = new T.Group()
  throttle.name = 'Quince / throttle'
  throttle.position.set(1.201, 2.723, -1.266)
  batch(throttle, 'Quince throttle', p => {
    p.post(m.brass, 0, 0.162, 0, 0.023, 0.329, 0.016)
    p.post(m.brass, 0, 0.314, 0, 0.031, 0.034)
    p.ball(m.tar, 0, 0.38, 0, 0.062, 0.067, 0.062, 18)
    p.ring(m.brass, 0, 0.38, 0, 0.062, 0.0035, PI / 2, 24)
  })
  group.add(throttle)
  return { wheel, throttle }
}

/**
 * Build a first-person workboat at the origin. Speed is in metres per second,
 * with positive steering to starboard. Time is absolute voyage time in seconds.
 */
export function createBoat({ quality = 'high' } = {}) {
  const group = new T.Group()
  group.name = 'M.V. Quince'
  const lite = quality === 'low'
  const m = finishKit(lite)
  const needles = [], flares = []
  let lamp, controls
  batch(group, 'Quince', b => {
    hull(b, m, lite)
    deckFittings(b, m, lite)
    orchard(b, m, lite)
    lamp = lanterns(group, b, m, flares)
  })
  // the dash sits low: the wheel's rim and the rail, and the water over them
  const dash = new T.Group()
  dash.position.y = -.17
  group.add(dash)
  batch(dash, 'Quince dash', b => { controls = helm(dash, b, m, needles, lite) })

  const materials = new Set(Object.values(m))
  const geometries = new Set()
  group.traverse(part => {
    if (part instanceof T.Mesh) geometries.add(part.geometry)
    if (part instanceof T.Mesh || part instanceof T.Sprite) materials.add(part.material)
  })
  const textures = new Set()
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof T.Texture) textures.add(value)
    }
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    group.clear()
    geometries.forEach(g => g.dispose())
    materials.forEach(mat => mat.dispose())
    textures.forEach(texture => texture.dispose())
    lamp.dispose()
  }

  function update(elapsedSeconds, speed = 0, steer = 0) {
    const t = max(0, elapsedSeconds)
    const turn = clamp(steer, -1, 1)
    const power = clamp(Math.abs(speed) / 5.5, 0, 1)
    const vibration = power * (sin(21.1 * t) + 0.37 * sin(48.5 * t))
    const startup = T.MathUtils.smoothstep(t, 0.08, 0.68)
    const current = startup * (1 + 0.029 * sin(t * 11.9) + 0.016 * vibration)
    m.red.emissiveIntensity = 5.1 * current
    m.cyan.emissiveIntensity = 3.3 * current
    m.warm.emissiveIntensity = 2.75 + 0.75 * current
    lamp.intensity = 6.6 + 2.3 * current
    for (const flare of flares) flare.mat.opacity = flare.strength * current
    controls.wheel.rotation.z = -turn * 2.24 + vibration * 0.004
    controls.throttle.rotation.x = -0.126 - 0.49 * power
    needles[0].rotation.z = 2.36 - 4.72 * (0.29 + power * 0.31) * startup + vibration * 0.014
    needles[1].rotation.z = 2.36 - 4.72 * min(1, Math.abs(speed) * 1.94384 / 12) + vibration * 0.008
    needles[2].rotation.z = 2.36 - 4.72 * (0.21 + power * 0.62) * startup + vibration * 0.021
    needles[3].rotation.z = group.rotation.y - turn * 0.09 + sin(1.18 * t) * 0.017
  }
  update(0)
  return { group, update, dispose }
}

