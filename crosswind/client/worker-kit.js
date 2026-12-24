// What a striker wears over his work clothes, so the teams differ by shape alone: a flat cap,
// and a kitbag or haversack on a strap, some with a neckerchief. Each set is built once from
// that person's own standing pose. Whatever lies on the body takes the body's skin weights,
// so it moves with him and nothing pokes through.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const outfits = {
  striker_1: { cap: 0x57493a, bag: 'kitbag', scarf: 0x7a2e1f },
  striker_2: { cap: 0x3b3833, bag: 'haversack' },
  townsfolk_5: { cap: 0x64503a, bag: 'haversack', scarf: 0x7d6231 },
  crew_2: { cap: 0x45423d, bag: 'kitbag' },
}

// The pose the kit is built in here: feet at the origin, facing -z, his right hand towards +x.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const materialName = mesh => /** @type {THREE.Material} */ (mesh.material).name

// A woven wool, worn by everything here; the colour comes from each piece.
let cloth
function wool() {
  if (cloth) return cloth
  const N = 128, height = new Float32Array(N * N), colour = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4)
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // herringbone: the twill turns every sixteen threads
    const slope = (x >> 4) & 1 ? x + y : x - y + N
    height[y * N + x] = ((slope >> 2) & 1) * 0.6 + random() * 0.4
  }
  const at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4
    const shade = 178 + height[y * N + x] * 55 + random() * 30 - 8
    colour.set([shade, shade, shade, 255], i)
    normal.set([128 - (at(x + 1, y) - at(x - 1, y)) * 70, 128 - (at(x, y + 1) - at(x, y - 1)) * 70, 255, 255], i)
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, N, N)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const map = texture(colour)
  map.colorSpace = THREE.SRGBColorSpace
  cloth = new THREE.MeshStandardMaterial({ map, normalMap: texture(normal), vertexColors: true, roughness: 0.94, side: THREE.DoubleSide })
  cloth.name = 'worker-wool'
  return cloth
}

// The person's own surface in the standing pose, with the weights that move each point.
function surface(person, bones, names) {
  const points = []
  for (const mesh of person.meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || !names.includes(materialName(mesh))) continue
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    for (let k = 0; k < position.count; k++) {
      const p = mesh.getVertexPosition(k, V()).applyMatrix4(mesh.matrixWorld)
      const index = [], weight = []
      for (let j = 0; j < 4; j++) {
        index.push(Math.max(0, bones.indexOf(mesh.skeleton.bones[skinIndex.getComponent(k, j)])))
        weight.push(skinWeight.getComponent(k, j))
      }
      points.push({ p, index, weight })
    }
  }
  return points
}

/** Colour, woven uv and skinning for one piece; `bind(point)` gives a vertex its weights. */
function piece(geometry, colour, bind) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const p = g.attributes.position, count = p.count
  if (!g.attributes.normal) g.computeVertexNormals()
  const n = g.attributes.normal
  const uv = new Float32Array(count * 2), tint = new Float32Array(count * 3)
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
  const c = new THREE.Color(colour), at = V()
  for (let i = 0; i < count; i++) {
    at.fromBufferAttribute(p, i)
    const side = Math.abs(n.getX(i)) > Math.abs(n.getZ(i))
    const flat = Math.abs(n.getY(i)) > 0.7
    uv[i * 2] = (side ? at.z : at.x) / 0.09
    uv[i * 2 + 1] = (flat ? at.z : at.y) / 0.09
    tint.set([c.r, c.g, c.b], i * 3)
    const bound = bind(at)
    index.set(bound.index, i * 4)
    weight.set(bound.weight, i * 4)
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].includes(name)) g.deleteAttribute(name)
  }
  return g
}

/** A flat band through `path`, `width` across, lying against a body whose surface faces `outward`. */
function ribbon(path, width, outward) {
  const position = [], index = []
  const along = V(), across = V()
  path.forEach((p, i) => {
    along.copy(path[Math.min(i + 1, path.length - 1)]).sub(path[Math.max(i - 1, 0)])
    across.crossVectors(along, outward).normalize().multiplyScalar(width / 2)
    position.push(p.x + across.x, p.y + across.y, p.z + across.z, p.x - across.x, p.y - across.y, p.z - across.z)
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function flatCap(head, colour, bind) {
  let top = -Infinity
  for (const { p } of head) top = Math.max(top, p.y)
  const box = new THREE.Box3()
  for (const { p } of head) if (p.y > top - 0.08) box.expandByPoint(p)
  const centre = box.getCenter(V()), size = box.getSize(V())
  const a = size.x / 2 + 0.011, b = size.z / 2 + 0.012, high = 0.058, base = top - 0.05
  // The crown: low, full at the sides, drawn forward and down over the peak.
  const crown = new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = crown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = Math.max(0, p.getY(i)), z = p.getZ(i)
    const fore = Math.max(0, -z), full = 1 + 0.09 * Math.sin(Math.PI * Math.min(1, y))
    p.setXYZ(i, centre.x + x * a * full, base + Math.pow(y, 0.7) * high * (1 - 0.34 * fore * fore),
      centre.z + z * b * full - 0.03 * fore * fore)
  }
  crown.computeVertexNormals()
  const band = new THREE.CylinderGeometry(1, 1, 0.022, 22, 1, true).scale(a, 1, b).translate(centre.x, base - 0.006, centre.z)
  // The short stiff peak.
  const peak = [], faces = [], steps = 12
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps - 0.5) * 2.3, x = Math.sin(t) * a, z = -Math.cos(t) * b - 0.022 * Math.cos(t) ** 2
    const reach = 0.046 * Math.cos(t * 1.25)
    for (const [dy, out] of [[0.004, 0], [-0.012, 1], [-0.018, 1], [-0.004, 0]]) {
      peak.push(centre.x + x * (1 + 0.04 * out), base + dy, centre.z + z - reach * out)
    }
    if (i) for (let k = 0; k < 4; k++) {
      const u = (i - 1) * 4 + k, v = (i - 1) * 4 + (k + 1) % 4, w = i * 4 + k, s = i * 4 + (k + 1) % 4
      faces.push(u, w, v, v, w, s)
    }
  }
  const brim = new THREE.BufferGeometry()
  brim.setAttribute('position', new THREE.Float32BufferAttribute(peak, 3))
  brim.setIndex(faces)
  brim.computeVertexNormals()
  const dark = new THREE.Color(colour).multiplyScalar(0.6).getHex()
  return [piece(crown, colour, bind), piece(band, dark, bind), piece(brim, dark, bind)]
}

function build(person, name, bones) {
  const look = outfits[name]
  const body = surface(person, bones, ['body']), head = surface(person, bones, ['head', 'hair'])
  const where = bone => person.bones['Bip01 ' + bone].getWorldPosition(V())
  const only = bone => {
    const fixed = { index: [bones.indexOf(person.bones['Bip01 ' + bone]), 0, 0, 0], weight: [1, 0, 0, 0] }
    return () => fixed
  }
  const nearest = point => {
    let best = body[0], near = Infinity
    for (const q of body) {
      const d = q.p.distanceToSquared(point)
      if (d < near) { near = d; best = q }
    }
    return best
  }
  // Just off the front (-1) or back (+1) of the body at a height and sideways position.
  const skin = (x, y, side) => {
    for (let reach = 0.03; reach < 0.4; reach *= 1.6) {
      let best = null
      for (const { p } of body) {
        if (Math.abs(p.x - x) > reach || Math.abs(p.y - y) > reach) continue
        if (best == null || p.z * side > best * side) best = p.z
      }
      if (best != null) return V(x, y, best + side * 0.016)
    }
    return V(x, y, side * 0.12)
  }
  const spine = where('Spine2'), pelvis = where('Pelvis'), neck = where('Neck'), arm = where('R UpperArm')
  const middle = spine.x, shoulder = arm.y + 0.045, wide = Math.abs(arm.x - middle)

  const cap = mergeGeometries(flatCap(head, look.cap, only('Head')))
  const kit = []
  const canvas = 0x7d7253, leather = 0x4a3524
  // A strap over one shoulder to the other hip, front and back. `from` is +1 for his right.
  function strap(from, colour) {
    for (const side of [-1, 1]) {
      const path = []
      for (let i = 0; i <= 18; i++) {
        const t = i / 18
        const x = middle + from * wide * THREE.MathUtils.lerp(0.62, -0.78, t)
        path.push(skin(x, THREE.MathUtils.lerp(shoulder, pelvis.y + 0.04, t), side))
      }
      // over the top of the shoulder
      path[0].z = spine.z
      path[0].y += 0.012
      kit.push(piece(ribbon(path, 0.048, V(0, 0, side)), colour, nearest))
    }
  }
  if (look.bag === 'kitbag') {
    const bag = new THREE.CapsuleGeometry(0.11, 0.34, 6, 20, 10)
    const p = bag.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), round = Math.atan2(z, x)
      // soft and unevenly packed: creased, with boots and a tin making corners, slumped at the foot
      const lump = 1 + 0.11 * Math.sin(y * 29 + round * 3) * Math.sin(y * 17 + 1) + 0.07 * Math.sin(round * 7 + y * 53)
        + (y < 0 ? -y * 0.4 : 0)
      p.setXYZ(i, x * lump * 1.08, Math.max(y, -0.25 + 0.02 * Math.sin(round * 2)), z * lump * 0.66)
    }
    bag.computeVertexNormals()
    const tie = new THREE.TorusGeometry(0.043, 0.01, 6, 16).rotateX(Math.PI / 2).translate(0, 0.27, 0)
    const mouth = new THREE.CylinderGeometry(0.058, 0.032, 0.075, 14, 2, true).translate(0, 0.31, 0)
    // lying across his back, the neck standing over the left shoulder
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, V(-0.52, 0.85, 0).normalize())
    const lay = new THREE.Matrix4().compose(V(middle - 0.015, spine.y - 0.04, 0), turn, V(1, 1, 1))
    // It rests against him: its depth follows the hollow and swell of his back.
    const backAt = y => skin(middle, THREE.MathUtils.clamp(y, pelvis.y + 0.08, shoulder - 0.07), 1).z
    const rest = y => (backAt(y - 0.06) + backAt(y) + backAt(y + 0.06)) / 3 + 0.048
    const parts = /** @type {[THREE.BufferGeometry, number][]} */ ([[bag, 0x554b36], [tie, 0x2e281b], [mouth, 0x4b4230]])
    for (const [g, colour] of parts) {
      g.applyMatrix4(lay)
      const q = g.attributes.position
      for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + rest(q.getY(i)))
      g.computeVertexNormals()
      kit.push(piece(g, colour, only('Spine2')))
    }
    strap(-1, leather)
  } else {
    let edge = middle
    for (const { p } of body) if (Math.abs(p.y - pelvis.y) < 0.04 && p.x < edge && p.x > middle - 0.26) edge = p.x
    const at = V(edge - 0.05, pelvis.y - 0.015, pelvis.z + 0.035)
    const sack = new RoundedBoxGeometry(0.105, 0.25, 0.29, 3, 0.035).translate(at.x, at.y, at.z)
    const flap = new RoundedBoxGeometry(0.02, 0.14, 0.3, 2, 0.008).translate(at.x - 0.056, at.y + 0.056, at.z)
    const lid = new RoundedBoxGeometry(0.115, 0.02, 0.3, 2, 0.008).translate(at.x - 0.005, at.y + 0.124, at.z)
    const hold = only('Pelvis')
    kit.push(piece(sack, 0x6b6548, hold), piece(flap, 0x77704f, hold), piece(lid, 0x77704f, hold))
    for (const z of [-0.08, 0.08]) {
      kit.push(piece(new THREE.BoxGeometry(0.008, 0.13, 0.026).translate(at.x - 0.069, at.y + 0.01, at.z + z), leather, hold))
    }
    strap(1, canvas)
  }
  if (look.scarf) {
    const base = neck.y - 0.005
    const around = []
    for (let i = 0; i < 20; i++) {
      const t = i / 20 * Math.PI * 2, x = Math.sin(t), z = -Math.cos(t)
      const y = base - 0.022 * Math.max(0, -z) + 0.012 * Math.max(0, z)
      let r = 0.05
      for (const { p } of body.concat(head)) {
        if (Math.abs(p.y - y) > 0.016) continue
        const dx = p.x - neck.x, dz = p.z - neck.z, d = Math.hypot(dx, dz)
        if (d < 0.105 && (dx * x + dz * z) / d > 0.96) r = Math.max(r, d)
      }
      around.push(V(neck.x + x * (r + 0.01), y, neck.z + z * (r + 0.01)))
    }
    const collar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(around, true), 40, 0.019, 8, true)
    kit.push(piece(collar, look.scarf, nearest))
    for (const side of [-1, 1]) {
      const path = [around[0].clone().add(V(side * 0.008, 0, -0.012))]
      for (let i = 1; i <= 7; i++) path.push(skin(neck.x + side * (0.008 + i * 0.006), base - 0.02 - i * 0.024, -1).add(V(0, 0, -0.004)))
      kit.push(piece(ribbon(path, 0.042, V(0, 0, -1)), look.scarf, nearest))
    }
    kit.push(piece(new THREE.SphereGeometry(0.024, 10, 8).translate(around[0].x, around[0].y - 0.012, around[0].z - 0.014), look.scarf, nearest))
  }
  return { cap, kit: mergeGeometries(kit), inverses: bones.map(bone => bone.matrixWorld.clone().invert()) }
}

const wardrobe = new Map()
/**
 * Puts a striker's cap and bag on a freshly made person, before he first moves and with his
 * root already scaled and turned. Returns the two meshes, or null for someone who wears neither.
 */
export function dressWorker(person) {
  if (!Object.hasOwn(outfits, person.name)) return null
  const skinned = person.meshes.find(mesh => mesh instanceof THREE.SkinnedMesh && materialName(mesh) === 'body')
  if (!skinned) return null
  const bones = skinned.skeleton.bones
  let worn = wardrobe.get(person.name)
  if (!worn) wardrobe.set(person.name, worn = build(person, person.name, bones))
  const [cap, kit] = [worn.cap, worn.kit].map((geometry, i) => {
    const mesh = new THREE.SkinnedMesh(geometry, wool())
    mesh.name = i ? 'worker-kit' : 'worker-cap'
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    person.root.add(mesh)
    mesh.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton(bones, worn.inverses), new THREE.Matrix4())
    return mesh
  })
  return { cap, kit }
}
