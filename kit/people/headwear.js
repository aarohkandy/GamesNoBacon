// Mara's wet knitted watch cap and the hair that shows under it (three r187, WebGL2).
// Everything is grown here from a small measurement of her skull (build.py), then skinned to her own skeleton.
//
//   const data = await loadHeadwear(base)                        // once: mara_cap.bin, mara_hairmask.webp
//   const hw = attachHeadwear(person, data, { lod, wet: 1 })     // after createPerson; lod 'hero' | 'near' | 'far'
//   hw.wet.value = 0 ... 1                                       // dry ... soaked
//   hw.dispose()                                                 // before person.dispose()
import * as THREE from 'three'

const { Vector3: V3, Matrix4 } = THREE
const D2R = Math.PI / 180
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// smooth value noise, about -1..1
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1 }
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const f = [x - i, y - j, z - k].map(t => t * t * (3 - 2 * t))
  let out = 0
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, d = c >> 2
    out += hash(i + a, j + b, k + d) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (d ? f[2] : 1 - f[2])
  }
  return out
}
const gauss = rnd => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd())

export async function loadHeadwear(base) {
  const r = await fetch(`${base}mara_cap.bin`)
  if (!r.ok) throw new Error(`headwear: ${r.url} ${r.status}`)
  let buf = await r.arrayBuffer()
  if (new Uint8Array(buf)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
  const grids = new Uint16Array(buf.slice(4 + n))
  const size = head.NA * head.NE
  const mask = await new THREE.TextureLoader().loadAsync(`${base}mara_hairmask.webp`)
  mask.flipY = false
  return { ...head, bare: grids.subarray(0, size), full: grids.subarray(size, size * 2), mask }
}

// ------------------------------------------------------------------ the skull
function skull(data) {
  const C = new V3(...data.C)
  const look = (grid, phi, el) => {
    const x = (((phi / D2R + 180) % 360 + 360) % 360) / 360 * (data.NA - 1)
    const y = clamp((el / D2R - data.E0) / (data.E1 - data.E0)) * (data.NE - 1)
    const i = Math.min(Math.floor(x), data.NA - 2), j = Math.min(Math.floor(y), data.NE - 2), fx = x - i, fy = y - j
    const at = (a, b) => grid[b * data.NA + a]
    return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy) / 65535 * .2
  }
  const dir = (phi, el, to = new V3()) => to.set(Math.sin(phi) * Math.cos(el), Math.sin(el), Math.cos(phi) * Math.cos(el))
  const angles = d => [Math.atan2(d.x, d.z), Math.asin(clamp(d.y / d.length(), -1, 1))]
  return {
    C, dir, angles,
    R: (phi, el) => look(data.bare, phi, el),
    ears: (phi, el) => look(data.full, phi, el),
    at(phi, el, lift = 0, to = new V3()) { return dir(phi, el, to).multiplyScalar(look(data.bare, phi, el) + lift).add(C) },
    // a point on the skin at this azimuth (degrees) and height (metres)
    height(phiDeg, y, lift = 0) {
      const phi = phiDeg * D2R
      let el = 0
      for (let i = 0; i < 8; i++) el = Math.asin(clamp((y - C.y) / (look(data.bare, phi, el) + lift), -.99, .99))
      return this.at(phi, el, lift)
    },
  }
}

// lower edge of the cap: elevation from the skull centre by azimuth, degrees. Pushed back, a little crooked.
const EDGE = [[0, 30], [30, 28], [50, 21], [70, 12], [90, 6.5], [112, -13], [140, -29], [180, -34]]
function edgeEl(phi) {
  const a = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))) / D2R
  let i = 1
  while (EDGE[i][0] < a) i++
  const [a0, e0] = EDGE[i - 1], [a1, e1] = EDGE[i]
  const t = (a - a0) / (a1 - a0)
  return (lerp(e0, e1, t) + 2.4 * Math.sin(phi) + .9 * noise(phi * 2.3, 4.1, 0)) * D2R
}

// ------------------------------------------------------------------ the knit: one rib by one row of stitches
let knit
function knitTextures() {
  if (knit) return knit
  const W = 128, H = 64, height = new Float32Array(W * H), rnd = random(7)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H
    let h = 0
    // two legs of each stitch make a V; rows overlap
    for (const row of [-1, 0, 1]) {
      const fv = v - row
      for (const side of [-1, 1]) {
        const du = (u - (.5 + side * (.055 + .15 * clamp(fv / 1.3)))) / .125, dv = (fv - .65) / .75
        const d = du * du + dv * dv * dv * dv
        if (d < 1) h = Math.max(h, Math.sqrt(1 - d) * (.75 + .25 * clamp(fv)) * (1 + .13 * Math.sin((u * 26 + side * fv * 5) * 3.1416)))
      }
    }
    // purl bumps down in the groove
    const g = Math.min(u, 1 - u)
    if (g < .2) { const dv = (v - .5) / .42; h = Math.max(h, .34 * Math.sqrt(Math.max(0, 1 - dv * dv)) * smooth(.2, .12, g)) }
    height[y * W + x] = h + .07 * noise(u * 60, v * 34, 2)
  }
  const colour = new Uint8Array(W * H * 4), normal = new Uint8Array(W * H * 4)
  const at = (x, y) => height[((y + H) % H) * W + ((x + W) % W)]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    const c = clamp(.42 + .6 * at(x, y) + .1 * noise(x * .45, y * .45, 9) + (rnd() - .5) * .14)
    colour.set([c * 255, c * 255, c * 255, 255], i)
    // millimetres: a rib is 9.3 across, a row 5 up, a yarn 1.5 high
    const du = (at(x + 1, y) - at(x - 1, y)) * 1.3 / (2 * 9.3 / W), dv = (at(x, y + 1) - at(x, y - 1)) * 1.3 / (2 * 5 / H)
    const n = new V3(-du, -dv, 1).normalize()
    normal.set([(n.x * .5 + .5) * 255, (n.y * .5 + .5) * 255, (n.z * .5 + .5) * 255, 255], i)
  }
  const make = (d, srgb) => {
    const t = new THREE.DataTexture(d, W, H)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true; t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  return (knit = { colour: make(colour, true), normal: make(normal) })
}

// ------------------------------------------------------------------ materials
/** wet: aWet (how soaked this spot is) times the person's wet uniform darkens and shines. */
function wetPatch(material, wet, { dark = .5, gloss = .5, strand = false, flat = false, key }) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uWet = wet
    shader.vertexShader = 'attribute float aWet; varying float vWet;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;')
    let f = 'uniform float uWet; varying float vWet;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1. - ${dark.toFixed(2)} * vWet * uWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${gloss.toFixed(2)}, vWet * uWet);`)
    // fibres keep their normal on both faces; a strand's normal attribute holds its direction
    if (flat || strand) f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);' +
      (strand ? '\n{ vec3 T = normal, E = normalize(vViewPosition); normal = normalize(E - T * dot(E, T) + 1e-4); }' : '') + '\nnonPerturbedNormal = normal;')
    shader.fragmentShader = f
  }
  material.customProgramCacheKey = () => 'headwear-' + key
  return material
}

// ------------------------------------------------------------------ the cap
const CAP = new THREE.Color(0x36565a) // faded harbour blue-green wool
// rows from the inner lip outward and up: [distance along the wool in mm, thickness over the skull in mm, shade]
const LIP = [[3, .2, .25], [.4, 1.6, .35], [0, 4.5, .55], [1, 7.2, .8], [3.5, 9, .95], [8, 10, 1], [15, 10.4, 1], [24, 10.1, 1],
  [33, 10.4, 1], [41, 10, 1], [46.5, 9.2, 1], [49.5, 7.8, .95], [50.6, 5.6, .5], [52, 4.3, .42], [55, 4.8, .6], [59, 5.6, .85], [65, 6, 1]]

/** @param {any} S @param {{ribs:number, per:number, body:number, flat?:boolean}} grid */
function capSurface(S, { ribs, per, body, flat }) {
  const pole = S.dir(Math.PI, 55 * D2R)
  const slouch = S.dir(Math.PI - .12, 36 * D2R)
  // spread the ribs evenly round the edge
  const M = 360, edge = [], along = [0]
  for (let i = 0; i <= M; i++) {
    const phi = -Math.PI + 2 * Math.PI * i / M
    edge.push(S.at(phi, edgeEl(phi), .008))
    if (i) along.push(along[i - 1] + edge[i].distanceTo(edge[i - 1]))
  }
  const cols = ribs * per
  const phis = Array.from({ length: cols + 1 }, (_, c) => {
    const want = along[M] * c / cols
    let i = 1
    while (i < M && along[i] < want) i++
    return -Math.PI + 2 * Math.PI * (i - 1 + (want - along[i - 1]) / (along[i] - along[i - 1] || 1)) / M
  })
  const lip = flat ? [[0, 1, .5], [1, 8, 1], [48, 9, 1], [52, 5, .6]] : LIP
  const rows = lip.length + body
  const n = (cols + 1) * rows
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), wet = new Float32Array(n)
  const d = new V3(), e = new V3()
  for (let c = 0; c <= cols; c++) {
    const phi = phis[c === cols ? 0 : c]
    S.dir(phi, edgeEl(phi), e)
    const omega = e.angleTo(pole)
    const arc = omega * .104
    for (let r = 0; r < rows; r++) {
      let s, o, shade
      if (r < lip.length) [s, o, shade] = lip[r]
      else {
        const t = (r - lip.length + 1) / body
        s = lerp(lip[lip.length - 1][0], arc * 1000, t); o = 6; shade = 1
      }
      const v = clamp(s / (arc * 1000))
      const inner = r < 2 && !flat
      if (inner) s = -s
      d.copy(e).multiplyScalar(Math.sin((1 - v) * omega)).addScaledVector(pole, Math.sin(v * omega)).divideScalar(Math.sin(omega)).normalize()
      const [az, el] = S.angles(d)
      let off = o / 1000
      const wool = smooth(40, 66, s), lumps = noise(d.x * 7, d.y * 7, d.z * 7)
      // the slack falls back off the crown and folds once, softly; nothing else crosses the ribs
      const fall = Math.exp(-((d.angleTo(slouch) / .66) ** 2))
      off += wool * (.024 * fall + .0012 * lumps)
      const fold = 92 + 9 * Math.sin(phi * 1.3 + 1) + 4 * lumps, kf = (s - fold) / 9
      off += wool * smooth(.25, -.55, d.z) * (-.0048 * Math.exp(-kf * kf) + .0022 * Math.exp(-((kf - 1.5) ** 2)))
      off -= .003 * smooth(.9, 1, v)
      off += (1 - wool) * (r > 2 ? .0012 * noise(phi * 9, s / 17, 3) : 0)
      // ribs
      const t = (c % per) / per
      const rib = per > 2 ? Math.pow(Math.abs(Math.sin(Math.PI * t)), .55) : .6
      const deep = (r < lip.length ? .0024 : .0018) * smooth(1, .9, v) * (inner ? 0 : 1) * smooth(-1, 8, r)
      off += deep * (rib - .7)
      let radius = S.R(az, el) + off + .55 * Math.min(Math.max(S.ears(az, el) - S.R(az, el), 0), .014) * (1 - wool)
      if (inner) radius = S.R(az, el) + o / 1000
      const at = (r * (cols + 1) + c)
      pos.set([S.C.x + d.x * radius, S.C.y + d.y * radius, S.C.z + d.z * radius], at * 3)
      uv.set([c / per, s / 5], at * 2)
      const groove = per > 2 ? lerp(.6, 1, smooth(0, .5, rib)) : .9
      const heather = 1 + .09 * noise(d.x * 60, d.y * 60, d.z * 60)
      const k = shade * groove * heather
      col.set([CAP.r * k, CAP.g * k, CAP.b * k], at * 3)
      // rain comes from above: the top and the upper back are soaked, in patches
      const w = d.y * .7 + .34 * d.z + .5 * noise(d.x * 14 + 3, d.y * 14, d.z * 14) + .12 * noise(d.x * 75, d.y * 75, d.z * 75)
      wet[at] = clamp(.08 + .92 * smooth(.2, .7, w) - (rib > .9 ? .08 : 0))
    }
  }
  const index = []
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, up = a + cols + 1
    index.push(a, b, up, b, up + 1, up)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  const nor = g.attributes.normal.array
  for (let r = 0; r < rows; r++) {
    const a = r * (cols + 1) * 3, b = a + cols * 3
    for (let k = 0; k < 3; k++) nor[a + k] = nor[b + k] = (nor[a + k] + nor[b + k]) / 2
  }
  return { g, cols, rows, lip: lip.length, pole }
}

/** A bag of thin triangles and little solids: position, normal (or strand direction), colour, wet. */
function bag() {
  const pos = [], nor = [], col = [], wet = [], index = []
  return {
    vert(p, n, c, w) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); wet.push(w); return pos.length / 3 - 1 },
    tri(a, b, c) { index.push(a, b, c) },
    count: () => pos.length / 3,
    stretch(from, c, k) { for (let i = from; i < pos.length / 3; i++) pos[i * 3 + 1] = c.y + (pos[i * 3 + 1] - c.y) * k },
    geometry() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setAttribute('aWet', new THREE.Float32BufferAttribute(wet, 1))
      g.setIndex(index)
      return g
    },
  }
}

/** Fuzz, pills and drops sampled over the cap. */
function dressing(S, cap, { fibres, pills, drops }) {
  const rnd = random(11)
  const P = cap.g.attributes.position, N = cap.g.attributes.normal, W = cap.g.attributes.aWet, U = cap.g.attributes.uv, idx = cap.g.index.array
  const tris = [], area = []
  let total = 0
  const a = new V3(), b = new V3(), c = new V3()
  for (let t = 0; t < idx.length; t += 3) {
    if (U.getY(idx[t]) < 0) continue // inner lip
    a.fromBufferAttribute(P, idx[t]); b.fromBufferAttribute(P, idx[t + 1]); c.fromBufferAttribute(P, idx[t + 2])
    total += b.sub(a).cross(c.sub(a)).length()
    tris.push(t); area.push(total)
  }
  const sample = () => {
    const x = rnd() * total
    let lo = 0, hi = area.length - 1
    while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < x) lo = m + 1; else hi = m }
    const t = tris[lo], r1 = Math.sqrt(rnd()), r2 = rnd(), w = [1 - r1, r1 * (1 - r2), r1 * r2]
    const p = new V3(), n = new V3()
    let wet = 0
    for (let k = 0; k < 3; k++) {
      const i = idx[t + k]
      p.addScaledVector(a.fromBufferAttribute(P, i), w[k]); n.addScaledVector(b.fromBufferAttribute(N, i), w[k]); wet += W.getX(i) * w[k]
    }
    return { p, n: n.normalize(), wet }
  }
  const fuzz = bag(), bits = bag(), water = bag()
  const t = new V3(), side = new V3(), tip = new V3(), col = new THREE.Color()
  for (let i = 0; i < fibres; i++) {
    const { p, n, wet } = sample()
    t.set(gauss(rnd), gauss(rnd), gauss(rnd)).normalize()
    t.addScaledVector(n, -t.dot(n)).normalize()
    const len = (.0012 + .0028 * rnd() * rnd()) * (rnd() < .03 ? 2.2 : 1) * (1 - .3 * wet)
    const lean = .35 + .8 * rnd()
    side.crossVectors(n, t).normalize().multiplyScalar(.00009)
    tip.copy(p).addScaledVector(n, len * lean).addScaledVector(t, len * (1 - lean * .5))
    col.copy(CAP).multiplyScalar(1.05 + .6 * rnd())
    const i0 = fuzz.vert(a.copy(p).add(side), n, col, wet), i1 = fuzz.vert(b.copy(p).sub(side), n, col, wet), i2 = fuzz.vert(tip, n, col, wet)
    fuzz.tri(i0, i1, i2)
  }
  const solid = (to, p, r, colour, wet, detail = 0) => {
    const g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position, base = []
    for (let k = 0; k < q.count; k++) {
      a.fromBufferAttribute(q, k).normalize()
      b.set(a.x * r, a.y * r, a.z * r).add(p)
      base.push(to.vert(b, a, colour, wet))
    }
    for (let k = 0; k < base.length; k += 3) to.tri(base[k], base[k + 1], base[k + 2])
    g.dispose()
  }
  for (let i = 0; i < pills; i++) {
    const { p, n, wet } = sample()
    solid(bits, p.addScaledVector(n, .0004), .0004 + .0006 * rnd() * rnd(), col.copy(CAP).multiplyScalar(1 + .5 * rnd()), wet)
  }
  for (let i = 0, tries = 0; i < drops && tries < drops * 30; tries++) {
    const { p, n } = sample()
    if (n.y < .05 && rnd() < .85) continue
    const r = .0004 + .0008 * rnd() ** 3
    solid(water, p.addScaledVector(n, .0009 + r * .6), r, col.setRGB(.05, .07, .08), 1, 1)
    i++
  }
  if (drops) for (const [deg, r] of [[-64, .0017], [-31, .0012], [-6, .0015], [22, .0011], [47, .0018], [88, .0013], [-103, .0014], [158, .0012]]) {
    const phi = deg * D2R, p = S.at(phi, edgeEl(phi), .0088)
    p.y -= r * 1.1
    const from = water.count()
    solid(water, p, r, col.setRGB(.05, .07, .08), 1, 1)
    water.stretch(from, p, 1.6)
  }
  return { fuzz: fuzz.geometry(), pills: bits.geometry(), drops: water.geometry() }
}

// ------------------------------------------------------------------ hair
const HAIR = new THREE.Color(0x261a12)
/** one strand: a ribbon along pts, width w at the root, tapering over the last part */
function ribbon(to, pts, w, colour, wet, { across, taper = .45, tipWidth = .08 }) {
  const t = new V3(), s = new V3(), a = new V3()
  let prev
  for (let i = 0; i < pts.length; i++) {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize()
    s.crossVectors(t, across(pts[i])).normalize()
    const f = i / (pts.length - 1)
    const half = w / 2 * lerp(1, tipWidth, smooth(1 - taper, 1, f))
    const l = to.vert(a.copy(pts[i]).addScaledVector(s, half), t, colour, wet), r = to.vert(a.copy(pts[i]).addScaledVector(s, -half), t, colour, wet)
    if (prev) { to.tri(prev[0], prev[1], l); to.tri(prev[1], r, l) }
    prev = [l, r]
  }
}

// wet locks that have come out from under the brim: [azimuth deg, height m, lift mm], how many strands, root spread mm
const LOCKS = [
  // her left: two thin wisps before the ear, one behind it
  { n: 26, spread: 1.7, pts: [[61, 1.668, 2.5], [69, 1.649, 3], [72, 1.632, 1.6], [70, 1.617, 1.2], [66, 1.607, 1.4]] },
  { n: 14, spread: 1.1, pts: [[73, 1.664, 3], [78, 1.646, 2.6], [79, 1.63, 2], [77, 1.622, 2.4]] },
  { n: 9, spread: .7, pts: [[49, 1.68, 3], [58, 1.658, 2], [62, 1.64, 1], [60, 1.626, .9]] },
  // her right: a wisp stuck to the cheek, and a shorter one
  { n: 30, spread: 1.6, pts: [[-56, 1.678, 3], [-65, 1.652, 2.4], [-66, 1.627, .9], [-60, 1.606, .8], [-52, 1.594, .9]] },
  { n: 18, spread: 1.4, pts: [[-70, 1.666, 3], [-77, 1.646, 3], [-77, 1.628, 1.8], [-74, 1.614, 2]] },
  { n: 7, spread: .6, pts: [[-32, 1.684, 4], [-43, 1.668, 1.6], [-47, 1.652, 1], [-44, 1.638, .8]] },
]

function locks(S, rnd, { share, width }) {
  const to = bag(), col = new THREE.Color()
  const across = p => p.clone().sub(S.C).normalize()
  for (const lock of LOCKS) {
    const curve = new THREE.CatmullRomCurve3(lock.pts.map(([phi, y, lift]) => S.height(phi, y, lift / 1000)))
    const N = 18
    const guide = curve.getSpacedPoints(N)
    const frame = guide.map((p, i) => {
      const t = guide[Math.min(i + 1, N)].clone().sub(guide[Math.max(i - 1, 0)]).normalize()
      const out = across(p), side = new V3().crossVectors(t, out).normalize()
      return { side, out }
    })
    // the lock splits into a few tips of different lengths
    const tips = [[0, 1, 1], [-1.6 * lock.spread, .8, .8], [1.5 * lock.spread, .62, .6]]
    for (let k = 0; k < Math.ceil(lock.n * share); k++) {
      const x = gauss(rnd) * .5, z = gauss(rnd) * .22, part = tips[rnd() < .55 ? 0 : rnd() < .6 ? 1 : 2]
      const length = part[1] * (.8 + .2 * rnd()), phase = rnd() * 6.28, wave = rnd() ** 3
      const pts = []
      for (let i = 0; i <= 14; i++) {
        const f = i / 14 * length, j = Math.min(Math.floor(f * N), N - 1), u = f * N - j
        const p = guide[j].clone().lerp(guide[j + 1], u)
        const { side, out } = frame[j]
        // gathered into one wet rope as it goes down, to a point
        const r = lock.spread * Math.pow(1 - f * .97, .75) / 1000
        p.addScaledVector(side, x * 2 * r + part[0] / 1000 * smooth(.35, 1, f) * .8 + Math.sin(f * 17 + phase) * .0006 * wave)
        p.addScaledVector(out, z * 1.4 * r + .0004 * rnd())
        const rel = p.clone().sub(S.C)
        const [az, el] = S.angles(rel)
        const floor = S.R(az, el) + .0005
        if (rel.length() < floor) p.copy(S.C).addScaledVector(rel.normalize(), floor)
        pts.push(p)
      }
      col.copy(HAIR).multiplyScalar(.6 + .9 * rnd())
      ribbon(to, pts, width * (.7 + .6 * rnd()), col, .6 + .4 * rnd(), { across, taper: .5 })
    }
  }
  // the temples: wet hair swept back and up under the brim, in clumps of a dozen
  for (const side of [-1, 1]) {
    let T
    for (let k = 0; k < Math.round(440 * share); k++) {
      if (k % 12 === 0) {
        const a = 42 + 44 * rnd()
        T = { a, y: lerp(1.618 + .0019 * Math.max(0, 62 - a), 1.668, rnd()), back: 12 + 16 * rnd(), rise: .014 + .022 * rnd(), shade: .65 + .7 * rnd() }
      }
      const phi = T.a + 2.6 * gauss(rnd), y = T.y + .0035 * gauss(rnd)
      const pts = []
      for (let i = 0; i <= 6; i++) {
        const t = i / 6
        pts.push(S.height(side * (lerp(phi, T.a, t * .8) + T.back * t), lerp(y, T.y, t * .7) + T.rise * t * (.4 + .6 * t), .0005 + .0022 * t + .0003 * rnd()))
      }
      col.copy(HAIR).multiplyScalar(T.shade * (.8 + .4 * rnd()))
      ribbon(to, pts, width * (.6 + .5 * rnd()), col, .5 + .5 * rnd(), { across, taper: .35, tipWidth: .25 })
    }
  }
  // loose ones: each starts under the brim or in the hair and curls down against the skin
  for (const [phi0, y0, turn, drop, n] of [[52, 1.672, 10, .045, 3], [78, 1.665, -8, .05, 3], [-58, 1.674, 14, .06, 3], [-76, 1.66, -6, .045, 3]]) {
    for (let k = 0; k < n; k++) {
      const a = phi0 + 5 * gauss(rnd), y = y0 + .004 * gauss(rnd), len = drop * (.5 + .7 * rnd()), bend = turn * (.4 + 1.2 * rnd()), phase = rnd() * 6.28
      const pts = []
      for (let i = 0; i <= 10; i++) {
        const t = i / 10
        pts.push(S.height(a + bend * t * t + 2.5 * Math.sin(phase + t * 6) * t, y - len * t, .0022 - .0012 * Math.sin(3.14 * t)))
      }
      col.copy(HAIR).multiplyScalar(.6 + .8 * rnd())
      ribbon(to, pts, width * .7, col, 1, { across, taper: .6 })
    }
  }
  return to.geometry()
}

// ------------------------------------------------------------------ the nape: she has tucked her hair up into the cap
// height where the hair ends, by azimuth (deg from the front): behind the ear, the two corners, the middle
const HAIRLINE = [[92, 1.606], [112, 1.578], [132, 1.556], [150, 1.54], [166, 1.55], [180, 1.553]]
function hairY(deg) {
  const a = Math.max(92, Math.min(180, Math.abs(deg)))
  let i = 1
  while (HAIRLINE[i][0] < a) i++
  const [a0, y0] = HAIRLINE[i - 1], [a1, y1] = HAIRLINE[i]
  return lerp(y0, y1, (a - a0) / (a1 - a0)) + .0025 * noise(deg * .11, 7, 1)
}
const brimY = (S, phi) => S.at(phi, edgeEl(phi), .008).y

/** Short fine hairs lying flat on the skin of the nape, combed up and inward into the cap, and a few come loose. */
function nape(S, rnd, surface, { strands, width }) {
  const to = bag(), col = new THREE.Color()
  const d = new V3(), h = new V3(), q = new V3(), e1 = new V3(), e2 = new V3()
  // triangles sorted by azimuth, so a ray only tries the few it could hit
  const bins = Array.from({ length: 72 }, () => [])
  const bin = phi => ((Math.floor((phi / D2R + 180) / 5) % 72) + 72) % 72
  for (const tri of surface) {
    const b = tri.map(p => bin(Math.atan2(p.x - S.C.x, p.z - S.C.z)))
    const from = b.map(x => (x - b[0] + 108) % 72 - 36)
    for (let i = Math.min(...from); i <= Math.max(...from); i++) bins[(b[0] + i + 72) % 72].push(tri)
  }
  // the point on her real skin in the direction of azimuth and height, lifted off it
  const skinAt = (phi, y, lift) => {
    S.dir(phi, 0, d)
    const flat = S.R(phi, Math.asin(clamp((y - S.C.y) / .1, -.9, .9)))
    let dy = y - S.C.y, r = 0, guess = Math.max(.05, Math.sqrt(Math.max(0, flat * flat - dy * dy)))
    for (let n = 0; n < 2; n++) {
      const way = new V3(d.x * guess, dy, d.z * guess).normalize()
      r = 0
      for (const [a, b, c] of bins[bin(phi)]) {
        e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(way, e2)
        const det = e1.dot(h)
        if (Math.abs(det) < 1e-12) continue
        q.subVectors(S.C, a)
        const u = q.dot(h) / det
        if (u < 0 || u > 1) continue
        q.cross(e1)
        const v = way.dot(q) / det
        if (v < 0 || u + v > 1) continue
        r = Math.max(r, e2.dot(q) / det)
      }
      if (!r) return null
      const p = way.multiplyScalar(r + lift).add(S.C)
      guess *= guess > 0 ? Math.hypot(p.x - S.C.x, p.z - S.C.z) / guess : 1
      if (n || Math.abs(p.y - y) < .001) return p
      dy += y - p.y
    }
  }
  const across = p => p.clone().sub(S.C).normalize()
  const run = (deg0, y0, deg1, y1, bend, lift, w, shade, wet, n = 6) => {
    const pts = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = skinAt((lerp(deg0, deg1, t) + bend * Math.sin(Math.PI * t)) * D2R, lerp(y0, y1, t), lift * (.6 + .4 * t))
      if (p) pts.push(p)
    }
    if (pts.length < 3) return
    col.copy(HAIR).multiplyScalar(shade)
    // the root is at the skin, the free end goes under the brim: fine at the root
    ribbon(to, pts.reverse(), w, col, wet, { across, taper: .5, tipWidth: .15 })
  }
  let T
  for (let k = 0; k < strands; k++) {
    if (k % 7 === 0) {
      const deg = (rnd() < .5 ? -1 : 1) * (96 + 84 * rnd())
      const top = brimY(S, deg * D2R) + .006, low = hairY(deg)
      // thick under the brim, sparse towards the collar
      const y = lerp(top - .006, low, rnd() ** 2.2)
      T = { deg, y, top, shade: .6 + .7 * rnd() }
    }
    const deg = T.deg + 2.4 * gauss(rnd), y = T.y + .003 * gauss(rnd)
    const rise = Math.min(.008 + .016 * rnd(), Math.max(.004, T.top - y))
    const inward = Math.sign(T.deg) * (6 + 6 * rnd()) * Math.min(1, (180 - Math.abs(T.deg)) / 25)
    run(deg, y, T.deg + inward, y + rise, 1.5 * gauss(rnd), .0004 + .0006 * rnd(), width * (.5 + .4 * rnd()), T.shade * (.8 + .4 * rnd()), .6 + .4 * rnd())
  }
  // four that have slipped out and stuck to the wet skin
  for (const [deg, drop, turn] of [[124, .026, 9], [151, .019, -7], [-137, .031, -10], [-166, .017, 8]]) {
    const y = hairY(deg) + .006
    for (let k = 0; k < 4; k++) run(deg + turn + .8 * gauss(rnd), y - drop * (.75 + .25 * rnd()), deg + .5 * gauss(rnd), y + .012, -turn * .5, .0006, width, .8, 1, 12)
  }
  return to.geometry()
}

// ------------------------------------------------------------------ her own head underneath
// the ponytail's part of the atlas is shared with the front of the neck: it is the part behind the head
const onPony = (uv, at, a, b = a, c = a) => at.z < -.06 && (uv[a].x + uv[b].x + uv[c].x) / 3 > .47 && (uv[a].y + uv[b].y + uv[c].y) / 3 > .62

function atlasUv(mesh) {
  const uv = mesh.geometry.attributes.uv, map = mesh.material.map
  map?.updateMatrix()
  return Array.from({ length: uv.count }, (_, i) => {
    const v = new THREE.Vector2().fromBufferAttribute(uv, i)
    return map ? v.applyMatrix3(map.matrix) : v
  })
}

/** Takes off the modelled ponytail and tucks skull and ears inside the cap. Returns the old geometry to restore. */
function fitHead(S, meshes, M) {
  const undo = []
  const inv = M.clone().invert()
  const p = new V3()
  for (const mesh of meshes) {
    const name = mesh.material.name
    if (mesh.userData.eyeKit || !['head', 'hair'].includes(name)) continue
    const old = mesh.geometry, g = old.clone()
    const pos = g.attributes.position, idx = g.index.array
    const model = []
    for (let i = 0; i < pos.count; i++) model.push(new V3().fromBufferAttribute(pos, i).applyMatrix4(M))
    const atlas = atlasUv(mesh)
    const keep = []
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
      // head: the ponytail is its own island of the atlas. hair: only the lashes, at the front, stay
      const drop = name === 'head' ? onPony(atlas, model[a], a, b, c)
        : (model[a].z + model[b].z + model[c].z) / 3 < -.01
      if (!drop) keep.push(a, b, c)
    }
    g.setIndex(keep)
    if (name === 'head') {
      const array = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) {
        const rel = p.copy(model[i]).sub(S.C), r = rel.length(), [az, el] = S.angles(rel)
        const inside = el - edgeEl(az)
        if (inside > -6 * D2R && r > .04) {
          const floor = S.R(az, el) - .001
          if (r > floor) rel.multiplyScalar(lerp(r, floor, smooth(-6 * D2R, 2 * D2R, inside)) / r)
        }
        rel.add(S.C).applyMatrix4(inv)
        array.set([rel.x, rel.y, rel.z], i * 3)
      }
      g.setAttribute('position', new THREE.BufferAttribute(array, 3))
      // aNape: how far down the nape this is (0 where the hair ends, 1 at the brim), and whether it is nape at all
      const at = new Float32Array(pos.count * 2)
      for (let i = 0; i < pos.count; i++) {
        const m = model[i], rel = p.copy(m).sub(S.C), r = rel.length(), [az, el] = S.angles(rel)
        const deg = az / D2R, low = hairY(deg), top = brimY(S, az)
        const ear = Math.abs(deg) < 125 && S.ears(az, el) - S.R(az, el) > .004 && r > S.R(az, el) + .003
        at.set([(m.y - low) / Math.max(.012, top - low), ear || m.y < 1.45 || m.y > top + .03 ? 0 : smooth(90, 104, Math.abs(deg))], i * 2)
      }
      g.setAttribute('aNape', new THREE.BufferAttribute(at, 2))
    }
    mesh.geometry = g
    undo.push(() => { mesh.geometry = old; g.dispose() })
  }
  return undo
}

/** The painted hair under it all: darker when wet, and it shines. */
// her head's material is one for every copy of her: patched twice it does not compile, and one copy going away must
// not take it from the others. So once, and it stays.
const scalped = new WeakSet()
function wetScalp(material, data, wet) {
  if (scalped.has(material)) return
  scalped.add(material)
  const before = material.onBeforeCompile, keyBefore = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uHairMask = { value: data.mask }
    shader.uniforms.uCapWet = wet
    shader.vertexShader = 'attribute vec2 aNape; varying vec2 vNape;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNape = aNape;')
    shader.fragmentShader = 'uniform sampler2D uHairMask; uniform float uCapWet; varying vec2 vNape;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
float hairHere = smoothstep(.08, .6, texture2D(uHairMask, vMapUv).r);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.010, .0068, .0052), hairHere * (.78 + .15 * uCapWet));
{
  // below the cap at the back: her own neck skin, fine hair combed upward over it, thinning to nothing
  vec2 m = 1. - abs(fract(vMapUv * vec2(5., 7.)) * 2. - 1.);
  vec3 bare = texture2D(map, vec2(.45, .665) + m * vec2(.1, .05)).rgb * diffuse;
  float nx = vMapUv.x * 900. + 3. * sin(vMapUv.y * 90.);
  float streak = .5 + .25 * sin(nx) + .25 * sin(nx * 2.37 + 1.7 + vMapUv.y * 260.);
  float f = clamp(vNape.x, 0., 1.);
  float dense = smoothstep(.05, .95, f);
  float hair = clamp((dense * 1.5 - streak) * 1.6, 0., 1.) * step(.001, vNape.x);
  hair = max(hair, smoothstep(.7, 1., vNape.x));
  vec3 nape = mix(bare, vec3(.012, .008, .006), hair);
  nape *= 1. - .35 * smoothstep(.55, 1.05, vNape.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, nape, vNape.y);
  hairHere = mix(hairHere, hair, vNape.y);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .82, max(hairHere, vNape.y));')
  }
  material.customProgramCacheKey = () => keyBefore.call(material) + '-capwet'
  material.needsUpdate = true
}

const cellKey = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512

/** For each vertex, the bones of the nearest head vertex, so that all of it moves as the skin below it does. */
function skin(geometry, donor) {
  const pos = geometry.attributes.position, n = pos.count
  const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4)
  // the donors in 2 cm cells: each vertex only looks at the cells round its own, wider if they are empty
  const CELL = .02, p = new V3(), memo = new Map()
  const cells = donor.cells ??= donor.points.reduce((m, q, i) => {
    const key = cellKey(Math.floor(q.x / CELL), Math.floor(q.y / CELL), Math.floor(q.z / CELL))
    return (m.get(key) ?? m.set(key, []).get(key)).push(i), m
  }, new Map())
  const near = q => {
    const key = cellKey(Math.round(q.x / .012), Math.round(q.y / .012), Math.round(q.z / .012))
    let best = memo.get(key)
    if (best !== undefined) return best
    const x = Math.floor(q.x / CELL), y = Math.floor(q.y / CELL), z = Math.floor(q.z / CELL)
    let d = Infinity
    best = 0
    for (let r = 1; r < 16 && d === Infinity; r *= 2) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
      for (const i of cells.get(cellKey(x + a, y + b, z + c)) ?? []) { const e = q.distanceToSquared(donor.points[i]); if (e < d) { d = e; best = i } }
    }
    memo.set(key, best)
    return best
  }
  for (let i = 0; i < n; i++) {
    const j = donor.ids[near(p.fromBufferAttribute(pos, i))]
    for (let k = 0; k < 4; k++) { index[i * 4 + k] = donor.skinIndex.getComponent(j, k); weight[i * 4 + k] = donor.skinWeight.getComponent(j, k) }
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return geometry
}

function grow(S, lod, surface) {
  const hero = lod === 'hero', far = lod === 'far'
  const cap = capSurface(S, far ? { ribs: 16, per: 2, body: 8, flat: true } : hero ? { ribs: 62, per: 6, body: 38 } : { ribs: 62, per: 2, body: 14 })
  if (far) return { cap }
  const rnd = random(29)
  const locked = locks(S, rnd, hero ? { share: 1.3, width: .0003 } : { share: .3, width: .0008 })
  const neck = nape(S, rnd, surface, hero ? { strands: 700, width: .0003 } : { strands: 200, width: .0007 })
  return { cap, ...dressing(S, cap, hero ? { fibres: 9000, pills: 90, drops: 26 } : { fibres: 2000, pills: 0, drops: 0 }), locks: locked, nape: neck }
}

export function attachHeadwear(person, data, { lod = 'hero', wet = 1 } = {}) {
  const wetness = typeof wet === 'object' ? wet : { value: wet } // the kit's own wetness uniform, or a number
  const S = skull(data)
  const meshes = []
  person.root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o) })
  const head = meshes.find(m => m.material.name === 'head') ?? meshes[0]
  const bone = head.skeleton.bones.findIndex(b => /Head$/.test(b.name))
  // from the head mesh's own numbers to metres of the model in its rest pose, and back
  const M = new Matrix4().fromArray(data.headBind).multiply(head.skeleton.boneInverses[bone]).multiply(head.bindMatrix)
  const bind = head.bindMatrix.clone().multiply(M.clone().invert())
  const undo = []
  const hidden = meshes.filter(m => m.material.name === 'strand' && m.visible)
  hidden.forEach(m => { m.visible = false })

  // donors for skin weights: the head as it came
  const donor = { points: [], ids: [], skinIndex: head.geometry.attributes.skinIndex, skinWeight: head.geometry.attributes.skinWeight }
  const hp = head.geometry.attributes.position
  const atlas = atlasUv(head)
  for (let i = 0; i < hp.count; i++) {
    const q = new V3().fromBufferAttribute(hp, i).applyMatrix4(M)
    if (q.y > 1.45 && q.y < 1.66 && !onPony(atlas, q, i)) { donor.points.push(q); donor.ids.push(i) }
  }

  const hero = lod === 'hero', far = lod === 'far'
  if (head.material.name === 'head') undo.push(...fitHead(S, meshes, M))
  if (head.material.name === 'head') wetScalp(head.material, data, wetness)

  const made = [], textures = []
  const add = (geometry, material, { cast = true } = {}) => {
    if (!geometry.attributes.skinIndex) skin(geometry, donor)
    const mesh = new THREE.SkinnedMesh(geometry, material)
    mesh.position.copy(head.position); mesh.quaternion.copy(head.quaternion); mesh.scale.copy(head.scale)
    head.parent.add(mesh)
    mesh.bind(head.skeleton, bind)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.name = 'headwear'
    made.push(mesh)
    return mesh
  }

  // growing takes a few hundred ms: once per level, shared by every person made after it
  // the real skin of the back of the neck, for hair to lie on
  const surface = () => {
    const at = i => new V3().fromBufferAttribute(hp, i).applyMatrix4(M), out = [], idx = head.geometry.index.array
    for (let t = 0; t < idx.length; t += 3) {
      const tri = [at(idx[t]), at(idx[t + 1]), at(idx[t + 2])]
      if (tri.some(q => q.z < -.04 && q.y > 1.5 && q.y < 1.64)) out.push(tri)
    }
    return out
  }
  const G = (data.grown ??= {})[lod] ??= grow(S, lod, surface())
  const { cap } = G
  const wool = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .93, side: THREE.DoubleSide, specularIntensity: .35,
    sheen: far ? 0 : .35, sheenColor: new THREE.Color(0x7fa3a6), sheenRoughness: .5 })
  if (!far) {
    const k = knitTextures()
    wool.map = k.colour
    wool.normalMap = k.normal
    wool.normalScale.set(.85, .85)
    wool.color.setScalar(1.35) // the knit's own shading takes about this much out
  }
  add(cap.g, wetPatch(wool, wetness, { dark: .68, gloss: .38, key: 'wool' }))

  if (!far) {
    const d = G
    const fibre = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide })
    add(d.fuzz, wetPatch(fibre, wetness, { dark: .4, gloss: .35, flat: true, key: 'fuzz' }), { cast: false })
    if (hero) {
      add(d.pills, wetPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), wetness, { dark: .45, gloss: .5, key: 'pill' }))
      const water = new THREE.MeshPhysicalMaterial({ color: 0x50646a, roughness: .06, metalness: 0, transmission: 0, transparent: true, opacity: .45,
        envMapIntensity: 2.5, specularIntensity: 1, depthWrite: false })
      const drops = add(d.drops, water, { cast: false })
      drops.visible = wetness.value > .05
      drops.userData.water = true
    }
    const strand = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .68, side: THREE.DoubleSide, specularIntensity: .25 })
    wetPatch(strand, wetness, { dark: .3, gloss: .42, strand: true, key: 'strand' })
    add(G.locks, strand, { cast: hero })
    add(G.nape, strand, { cast: false })
  }

  return {
    wet: wetness,
    meshes: made,
    get triangles() { return made.reduce((s, m) => s + m.geometry.index.count / 3, 0) },
    dispose() {
      for (const m of made) { m.removeFromParent(); m.material.dispose() }
      for (const t of textures) t.dispose()
      for (const f of undo.reverse()) f()
      hidden.forEach(m => { m.visible = true })
    },
  }
}
