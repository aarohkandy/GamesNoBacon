// Shader test bench only. The head is "Infinite, 3D Head Scan" by Lee Perry-Smith (www.ir-ltd.net, triplegangers.com),
// CC BY 3.0: a real person, so it is never shipped, never committed and never leaves the render box.
// It is scanned with closed eyes; this opens the lids, sets eyeballs behind them and dresses it for a look test.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { hairMaterial, ribbons, scatter } from '../skin.js'

const S = .0525, MID = .1 // metres per scan unit (63 mm between pupils); scan midline is x = -MID
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { smoothstep, lerp, clamp } = THREE.MathUtils
const at = (x, y) => [(x + MID) * S, y * S]
// closed lid lines read off orthographic views, +x eye first
const LIDS = [
  [[.22, 1.693], [.30, 1.663], [.417, 1.63], [.533, 1.61], [.617, 1.607], [.717, 1.617], [.775, 1.642]],
  [[-.99, 1.635], [-.9, 1.604], [-.8, 1.597], [-.7, 1.603], [-.6, 1.633], [-.5, 1.683], [-.417, 1.707]]
].map(line => line.map(p => at(...p)))

let seed = 5
const R = () => (seed = seed * 48271 % 2147483647) / 2147483647

function lidShape(line, centreZ, radius) {
  const x0 = line[0][0], x1 = line.at(-1)[0]
  const closed = x => {
    let i = 1
    while (i < line.length - 1 && line[i][0] < x) i++
    const [a, b] = [line[i - 1], line[i]]
    return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))
  }
  const chord = x => lerp(line[0][1], line.at(-1)[1], (x - x0) / (x1 - x0))
  const arch = x => Math.sin(Math.PI * clamp((x - x0) / (x1 - x0), 0, 1))
  const cx = (x0 + x1) / 2
  const upper = x => Math.max(closed(x), chord(x) + .0038 * Math.pow(arch(x), .72) * (1 - .18 * (x - cx) / (x1 - x0)))
  const lower = x => closed(x) - .0016 * Math.pow(arch(x), .8)
  const centre = V(cx, chord(cx) - .0001, centreZ)
  const ball = (x, y) => {
    const d = radius * radius - (x - centre.x) ** 2 - (y - centre.y) ** 2
    return d > 0 ? centre.z + Math.sqrt(d) : null
  }
  // depth of a lid edge: hugging the ball, a lid's thickness in front of it
  const edge = (x, y) => (ball(x, y) ?? centre.z + radius * .35) + .0016
  return { x0, x1, closed, upper, lower, arch, centre, radius, ball, edge }
}

// vertex soup we can cut: each vertex is [x, y, z, nx, ny, nz, u, v, side]
function soup(geometry) {
  const { position, normal, uv } = geometry.attributes
  const verts = Array.from({ length: position.count }, (_, i) =>
    [position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i), 0])
  const tris = []
  const index = geometry.index.array
  for (let i = 0; i < index.length; i += 3) tris.push([index[i], index[i + 1], index[i + 2]])
  return { verts, tris }
}
const mixVertex = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))

function refine(mesh, inside) {
  const { verts } = mesh, mids = new Map(), out = []
  const mid = (a, b) => {
    const key = a < b ? a + ':' + b : b + ':' + a
    if (!mids.has(key)) mids.set(key, verts.push(mixVertex(verts[a], verts[b], .5)) - 1)
    return mids.get(key)
  }
  for (const [a, b, c] of mesh.tris) {
    if (!inside(verts[a]) && !inside(verts[b]) && !inside(verts[c])) { out.push([a, b, c]); continue }
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a)
    out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca])
  }
  mesh.tris = out
}

// split triangles along the closed lid line; the two halves stop sharing vertices
function cut(mesh, lid) {
  const { verts } = mesh, out = [], made = new Map()
  const near = v => v[0] > lid.x0 && v[0] < lid.x1 && v[2] > lid.centre.z && Math.abs(v[1] - lid.closed(v[0])) < .025
  const f = i => verts[i][1] - lid.closed(verts[i][0])
  const onLine = (a, b, side) => {
    const key = `${Math.min(a, b)}:${Math.max(a, b)}:${side}`
    if (!made.has(key)) {
      const fa = f(a), fb = f(b)
      const v = mixVertex(verts[a], verts[b], fa / (fa - fb))
      v[1] = lid.closed(v[0])
      v[8] = side
      made.set(key, verts.push(v) - 1)
    }
    return made.get(key)
  }
  for (const tri of mesh.tris) {
    if (!tri.every(i => near(verts[i]))) { out.push(tri); continue }
    const sides = tri.map(i => f(i) > 0 ? 1 : -1)
    for (const side of [1, -1]) {
      const poly = []
      for (let k = 0; k < 3; k++) {
        const a = tri[k], b = tri[(k + 1) % 3]
        if (sides[k] === side) { poly.push(a); verts[a][8] = side }
        if (sides[k] !== sides[(k + 1) % 3]) poly.push(onLine(a, b, side))
      }
      for (let k = 2; k < poly.length; k++) out.push([poly[0], poly[k - 1], poly[k]])
    }
  }
  mesh.tris = out
}

// The albedo was shot with the lashes lying over the closed lids. Borrow clean skin from a little further off.
function retouch(mesh, lid, probe, ray) {
  for (const v of mesh.verts) {
    const [x, y, z] = v
    if (z < lid.centre.z || x < lid.x0 - .002 || x > lid.x1 + .002 || Math.abs(y - lid.closed(clamp(x, lid.x0, lid.x1))) > .0065) continue
    const line = lid.closed(clamp(x, lid.x0, lid.x1)), up = v[8] ? v[8] > 0 : y > line, d = Math.abs(y - line)
    const from = lerp(up ? .0048 : .0058, d, smoothstep(d, 0, .0065))
    ray.set(V(x, line + (up ? from : -from), 1), V(0, 0, -1))
    const hit = ray.intersectObject(probe)[0]
    if (hit) { v[6] = hit.uv.x; v[7] = hit.uv.y }
  }
}

function open(mesh, lid) {
  const moved = []
  mesh.verts.forEach((v, i) => {
    const [x, y, z] = v
    const skin = z > lid.centre.z ? lid.ball(x, y) : null
    if (skin !== null && !(x > lid.x0 && x < lid.x1 && y > lid.lower(x) - .0015 && y < lid.upper(x) + .0015) && z < skin + .0017) { v[2] = skin + .0017; moved.push(i) }
    if (z < lid.centre.z || x < lid.x0 - .004 || x > lid.x1 + .004 || Math.abs(y - lid.centre.y) > .024) return
    const inX = x > lid.x0 && x < lid.x1
    const line = lid.closed(clamp(x, lid.x0, lid.x1))
    const up = v[8] ? v[8] > 0 : y > line
    const reach = up ? .0145 : .009
    const fall = 1 - smoothstep(Math.abs(y - line), 0, reach)
    if (inX) v[1] += ((up ? lid.upper(x) : lid.lower(x)) - line) * fall
    const margin = up ? lid.upper(clamp(x, lid.x0, lid.x1)) : lid.lower(clamp(x, lid.x0, lid.x1))
    const hug = (1 - smoothstep(Math.abs(v[1] - margin), 0, up ? .0055 : .0032)) * (inX ? smoothstep(lid.arch(x), 0, .45) : 0)
    if (hug > 0) v[2] = lerp(v[2], lid.edge(x, v[1]), hug)
    if (up && inX) { // the fold of the upper lid
      const d = (v[1] - lid.upper(x) - .0042) / .0011
      v[2] -= .0014 * lid.arch(x) * Math.exp(-d * d)
      const hood = (v[1] - lid.upper(x) - .0064) / .0022
      v[2] += .0006 * Math.exp(-hood * hood)
    }
    moved.push(i)
  })
  return moved
}

// brows lifted unevenly, inner ends drawn up: a held breath
function act(mesh) {
  const pulls = [[...at(.14, 2.06), .0042, .011], [...at(-.36, 2.06), .0026, .011], [...at(.6, 2.12), .0006, .014], [...at(-.85, 2.1), .0014, .014], [...at(.1, 2.45), .0016, .022]]
  for (const v of mesh.verts) {
    if (v[2] < 1.4 * S) continue
    for (const [x, y, lift, r] of pulls) v[1] += lift * Math.exp(-((v[0] - x) ** 2 + (v[1] - y) ** 2) / (r * r)) * smoothstep(v[1], 1.86 * S, 2.0 * S)
  }
}

function geometryOf(mesh, moved) {
  const g = new THREE.BufferGeometry()
  const take = (from, n) => new THREE.Float32BufferAttribute(mesh.verts.flatMap(v => v.slice(from, from + n)), n)
  g.setAttribute('position', take(0, 3))
  g.setAttribute('normal', take(3, 3))
  g.setAttribute('uv', take(6, 2))
  g.setIndex(mesh.tris.flat())
  // new normals only where the lids moved; elsewhere keep the scan's (they hide its UV seams)
  const fresh = g.clone()
  fresh.computeVertexNormals()
  for (const i of moved) {
    const n = V().fromBufferAttribute(fresh.attributes.normal, i)
    if (n.lengthSq() > .5) g.attributes.normal.setXYZ(i, n.x, n.y, n.z)
  }
  return g
}

// the inner face of each lid: a wet pink ledge from the skin edge back to the eyeball
function ledge(lid, side) {
  const position = [], index = [], n = 48
  for (let i = 0; i <= n; i++) {
    const x = lerp(lid.x0 + .0004, lid.x1 - .0004, i / n)
    const y = (side > 0 ? lid.upper : lid.lower)(x)
    const out = V(x, y, lid.edge(x, y))
    const inner = V(x, y - side * .0002, lid.ball(x, y) ?? out.z - .0016).add(V(0, 0, .0001))
    position.push(...out, ...inner)
    if (i < n) { const o = i * 2; index.push(...(side > 0 ? [o, o + 1, o + 2, o + 2, o + 1, o + 3] : [o, o + 2, o + 1, o + 1, o + 2, o + 3])) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.27, .13, .11), roughness: .4, clearcoat: .4, clearcoatRoughness: .12, side: THREE.DoubleSide }))
  m.receiveShadow = true
  return m
}

function lashes(lid) {
  const list = [], colour = () => { const k = .5 + R(); return [.022 * k, .013 * k, .008 * k] }
  for (const [side, count, length] of [[1, 85, .0075], [-1, 18, .0028]]) {
    for (let i = 0; i < count; i++) {
      const t = .05 + .93 * (i + R()) / count, x = lerp(lid.x0, lid.x1, t)
      const y = (side > 0 ? lid.upper : lid.lower)(x)
      const out = (x - lid.centre.x) / (lid.x1 - lid.x0)
      const grow = .45 + .55 * Math.sin(Math.PI * t)
      list.push({
        root: V(x, y + side * .0003 * R(), lid.edge(x, y) + .0001), normal: V(0, side * .7, .7).normalize(),
        dir: V(out * 1.6 + (R() - .5) * .18, side * (side > 0 ? -.3 : .5), .8).normalize(),
        bend: V(out * .25, side * (.4 + R() * .2), -.1), length: length * grow * (.65 + R() * .55), color: colour()
      })
    }
  }
  return new THREE.Mesh(ribbons(list, .00016, 5), hairMaterial(new THREE.MeshStandardMaterial(), null, true))
}

function pixels(texture) {
  const { image } = texture, c = document.createElement('canvas')
  c.width = image.width; c.height = image.height
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(image, 0, 0)
  const data = x.getImageData(0, 0, c.width, c.height).data
  return (u, v) => { // flipY texture: v runs up
    const o = (Math.min(c.height - 1, Math.floor((1 - (v - Math.floor(v))) * c.height)) * c.width + Math.floor((u - Math.floor(u)) * c.width)) * 4
    return [data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, 1]
  }
}

// triangles whose centre passes the test, as their own mesh (for scattering)
function part(mesh, test) {
  const { position } = mesh.geometry.attributes, src = mesh.geometry.index.array, keep = [], c = V(), a = V()
  for (let t = 0; t < src.length; t += 3) {
    c.set(0, 0, 0)
    for (let k = 0; k < 3; k++) c.add(a.fromBufferAttribute(position, src[t + k]))
    if (test(c.multiplyScalar(1 / 3))) keep.push(src[t], src[t + 1], src[t + 2])
  }
  const g = mesh.geometry.clone()
  g.setIndex(keep)
  return new THREE.Mesh(g)
}

// the groom: path C's groom.py run on this scan, its strand curves dumped as [n, 9, 3] floats in the scan file's space
async function strands(url) {
  const data = new Float32Array(await (await fetch(url)).arrayBuffer())
  const n = data.length / 27, position = new Float32Array(n * 54), normal = new Float32Array(n * 54), color = new Float32Array(n * 54), flow = new Float32Array(n * 54)
  const index = new Uint32Array(n * 48), roots = []
  const p = V(), next = V(), tangent = V(), side = V(), out = V(), centre = V(0, .025, -.078)
  const point = (s, i, to) => to.fromArray(data, s * 27 + i * 3).add(V(MID, 0, 0)).multiplyScalar(S)
  for (let s = 0; s < n; s++) {
    const k = .6 + R() * R() * 1.3, warm = .9 + R() * .25
    out.copy(point(s, 0, p)).sub(centre).normalize()
    roots.push(p.clone())
    const stray = V(R() - .5, R() - .5, R() - .5).multiplyScalar(.0065) // breaks the baked clumps apart
    const edge = 3.14 + (R() * R() - .35) * .34
    const long = .45 + .55 * R() * R() + (R() < .5 ? .4 : 0)
    const front = smoothstep(roots[s].z, .1 * S, .9 * S) * smoothstep(roots[s].y, 2.6 * S, 3.1 * S) // brushed up and back
    let keep = 1
    for (let i = 0; i < 9; i++) {
      point(s, i, p).addScaledVector(stray, Math.min(1, .15 + i / 6))
      const drop = roots[s].y - p.y
      if (drop > 0) p.y += drop * 1.7 * front // at the hairline hair stands up and goes over, never down
      p.y += .0085 * front * i / 8
      p.z -= .009 * front * (i / 8) ** 2
      tangent.copy(point(s, Math.min(8, i + 1), next)).sub(point(s, Math.max(0, i - 1), side)).normalize()
      const x = Math.abs(p.x / S)
      if (p.z > .7 * S && x < 1.45) keep = Math.min(keep, smoothstep(p.y / S, edge - .1 - .5 * smoothstep(x, 1.1, 1.45), edge + .08))
      keep = Math.min(keep, 1 - smoothstep(i / 8, long - .15, long))
      side.crossVectors(tangent, out).normalize().multiplyScalar(.00008 * (1 - i / 10) * keep)
      const t = i / 8, c = [(.028 + .07 * t) * k * warm, (.018 + .048 * t) * k, (.011 + .03 * t) * k]
      for (const [j, e] of [[0, -1], [1, 1]]) {
        const o = (s * 18 + i * 2 + j) * 3
        next.copy(p).addScaledVector(side, e).toArray(position, o)
        out.toArray(normal, o)
        color.set(c, o)
        tangent.toArray(flow, o)
      }
      if (i < 8) { const v = s * 18 + i * 2; index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], (s * 8 + i) * 6) }
    }
  }
  const g = new THREE.BufferGeometry()
  for (const [name, array] of [['position', position], ['normal', normal], ['color', color], ['aFlow', flow]]) g.setAttribute(name, new THREE.BufferAttribute(array, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  const mesh = new THREE.Mesh(g, hairMaterial(new THREE.MeshStandardMaterial(), null, true))
  mesh.castShadow = mesh.receiveShadow = true
  return { mesh, roots }
}

// the dark under the hair: skin darkens where many strands are rooted
function scalpShade(skin, roots) {
  const cell = .006, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z
  for (const r of roots) {
    const k = key(Math.floor(r.x / cell), Math.floor(r.y / cell), Math.floor(r.z / cell))
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(r)
  }
  const g = skin.geometry.clone(), { position, normal } = g.attributes, rgba = []
  for (let i = 0; i < position.count; i++) {
    const p = V().fromBufferAttribute(position, i), c = [p.x, p.y, p.z].map(v => Math.floor(v / cell))
    let near = 0
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++)
      for (const r of grid.get(key(c[0] + x, c[1] + y, c[2] + z)) ?? []) near += Math.max(0, 1 - r.distanceTo(p) / cell)
    p.addScaledVector(V().fromBufferAttribute(normal, i), .00025)
    position.setXYZ(i, p.x, p.y, p.z)
    rgba.push(.03, .019, .012, .8 * smoothstep(near, 1, 26))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4))
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  mesh.receiveShadow = true
  return mesh
}

function brows(skin, sample) {
  const region = part(skin, p => p.z > 1.5 * S && p.y > 1.88 * S && p.y < 2.36 * S && Math.abs(p.x) < 1.15 * S && Math.abs(p.x) > .14 * S)
  const dark = (u, v) => { const t = sample(u, v); t[3] = clamp((.36 - (t[0] * .4 + t[1] * .5 + t[2] * .1)) * 9, 0, 1); return t }
  const list = scatter(region, 1500, .5, R, dark).map(s => {
    const side = Math.sign(s.point.x), inner = 1 - smoothstep(Math.abs(s.point.x), .25 * S, .55 * S)
    const k = .5 + R() * R()
    return { root: s.point.clone().add(V(0, 0, .0004)), normal: V(0, 0, 1),
      dir: V(side * (1 - inner * .8), inner + (R() - .5) * .6, .3 + R() * .2).normalize(),
      bend: V(0, -.25 * R(), -.15), length: .0025 + R() * .0045, color: [s.texel[0] ** 2.2 * .7 * k, s.texel[1] ** 2.2 * .7 * k, s.texel[2] ** 2.2 * .7 * k] }
  })
  return new THREE.Mesh(ribbons(list, .0001, 3), hairMaterial(new THREE.MeshStandardMaterial(), null, true))
}

// a dark wool collar so it is a man in a coat and not a bust
function coat(skin) {
  const above = p => { // how far under the neckline, scan units
    const x = Math.abs(p.x / S)
    return -1.02 - .75 * Math.exp(-x * x / .2) * smoothstep(p.z / S, 0, 1) + .25 * smoothstep(x, .8, 1.6) - p.y / S
  }
  const g = part(skin, p => above(p) > -.3).geometry
  const { position, normal } = g.attributes
  g.setAttribute('aCut', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => above(V().fromBufferAttribute(position, i))), 1))
  for (let i = 0; i < position.count; i++) {
    const p = V().fromBufferAttribute(position, i), n = V().fromBufferAttribute(normal, i)
    const fold = .0022 * Math.sin(p.x * 240 + Math.sin(p.y * 90) * 2) * Math.sin(p.y * 130 + p.x * 60)
    p.addScaledVector(n, .007 + fold)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  const n = 256, weave = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) weave.fill(90 + R() * 120 + ((i % n + Math.floor(i / n)) % 4 < 2 ? 40 : 0), i * 4, i * 4 + 4)
  const bump = new THREE.DataTexture(weave, n, n)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  bump.repeat.set(14, 14)
  bump.magFilter = THREE.LinearFilter
  bump.needsUpdate = true
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.012, .014, .018), roughness: .82, bumpMap: bump, bumpScale: 2.5,
    sheen: .6, sheenRoughness: .5, sheenColor: new THREE.Color(.05, .065, .08), side: THREE.DoubleSide }))
  m.material.onBeforeCompile = shader => { // a clean neckline, cut per pixel
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut; varying float vCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCut < 0.) discard;\nif (vCut < .045) diffuseColor.rgb *= 1.9;')
  }
  m.receiveShadow = true
  return m
}

export async function scanHead(base = '/scan/', hairUrl = '/hair/strands.bin') {
  const gltf = await new GLTFLoader().loadAsync(base + 'LeePerrySmith.glb')
  const load = async (file, srgb) => {
    const t = await new THREE.TextureLoader().loadAsync(base + file)
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  let source
  gltf.scene.traverse(o => { if (o.isMesh) source = o })
  const geometry = source.geometry.clone().translate(MID, 0, 0).scale(S, S, S)
  const ray = new THREE.Raycaster(), probe = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  const radius = .0119
  const lids = LIDS.map(line => {
    const mid = line[Math.floor(line.length / 2)]
    ray.set(V(mid[0], mid[1] + .001, 1), V(0, 0, -1))
    const front = ray.intersectObject(probe)[0].point.z
    return lidShape(line, front - radius - .0032, radius)
  })
  const mesh = soup(geometry)
  const around = v => v[2] > lids[0].centre.z && lids.some(l => Math.abs(v[0] - l.centre.x) < .022 && Math.abs(v[1] - l.centre.y) < .021)
  refine(mesh, around)
  refine(mesh, around)
  for (const lid of lids) cut(mesh, lid)
  for (const lid of lids) retouch(mesh, lid, probe, ray)
  const moved = lids.flatMap(lid => open(mesh, lid))
  act(mesh)
  const material = new THREE.MeshStandardMaterial({ name: 'skin_scan', map: await load('Map-COL.jpg', true),
    normalMap: await load('Infinite-Level_02_Tangent_SmoothUV.jpg'), roughness: .55 })
  material.userData = { specMap: await load('Map-SPEC.jpg'), heightMap: await load('Infinite-Level_02_Disp_NoSmoothUV-4096.jpg'), heightDepth: .0022 }
  const skin = new THREE.Mesh(geometryOf(mesh, moved), material)
  skin.castShadow = skin.receiveShadow = true
  const scene = new THREE.Group()
  scene.add(skin)
  const sample = pixels(material.map)
  const groom = await strands(hairUrl)
  scene.add(groom.mesh, scalpShade(skin, groom.roots), brows(skin, sample), coat(skin))
  const eyes = lids.map(lid => {
    const columns = []
    for (let x = lid.x0 + .001; x < lid.x1 - .001; x += .0011) {
      if (lid.ball(x, lid.centre.y) === null) continue
      columns.push({ x: x - lid.centre.x, lo: lid.lower(x) - lid.centre.y, hi: lid.upper(x) - lid.centre.y })
    }
    scene.add(ledge(lid, 1), ledge(lid, -1), lashes(lid))
    return { centre: lid.centre, radius: lid.radius, columns }
  })
  return { scene, eyes, mid: eyes[0].centre.clone().add(eyes[1].centre).multiplyScalar(.5) }
}
