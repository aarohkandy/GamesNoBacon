// Work gloves closed around each grip, and greatcoat sleeves with the team
// armband. Hands are in gun space; sleeves run from the wrist in +z.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Build } from './weapon-guns.js'
import { weaponMaterials } from './weapon-surfaces.js'
import data from './weapon-hand-data.js'

const cache = new Map()

// ---------------------------------------------------------------- the glove

const unpack = (text, Type) => new Type(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer)
const glove = {
  position: unpack(data.position, Int16Array), normal: unpack(data.normal, Int8Array), uv: unpack(data.uv, Uint16Array),
  joint: unpack(data.joint, Uint8Array), weight: unpack(data.weight, Uint8Array), index: unpack(data.index, Uint16Array),
  bone: data.bind.map(m => new THREE.Vector3(m[12], m[13], m[14])),
}
const chain = name => [1, 2, 3].map(k => data.bones.indexOf(`${name}_0${k}_r`))
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const deg = Math.PI / 180

// Where the fingers' rest direction goes: straight ahead with a little splay,
// then bent `angle` toward the palm.
const bend = (spread, angle) => V(Math.sin(spread) * Math.cos(angle), Math.cos(spread) * Math.cos(angle), Math.sin(angle))

// Stitch lines: rays from inside the hand out to the leather, on the rest mesh.
let stitches
function seams() {
  if (stitches) return stitches
  const rest = i => V(...glove.position.subarray(i * 3, i * 3 + 3)).multiplyScalar(1e-5)
  const ray = new THREE.Ray(), hit = V(0, 0, 0)
  const surface = (from, towards, reach = 0.028) => {
    ray.set(from, towards.normalize())
    let found, far = 0
    for (let t = 0; t < glove.index.length; t += 3) {
      const [a, b, c] = glove.index.subarray(t, t + 3)
      const corners = [rest(a), rest(b), rest(c)]
      if (corners[0].distanceTo(from) > 0.05 || !ray.intersectTriangle(corners[0], corners[1], corners[2], false, hit)) continue
      const d = hit.distanceTo(from)
      if (d > far && d < reach) {
        far = d
        const near = corners.map(v => v.distanceTo(hit))
        found = { at: hit.clone().addScaledVector(towards, 0.0004), i: [a, b, c][near.indexOf(Math.min(...near))] }
      }
    }
    return found
  }
  // Three points down the back of the hand.
  stitches = [0.0045, -0.0145, -0.033].map(x =>
    [0.04, 0.055, 0.07, 0.085, 0.098].map(y => surface(V(x, y, 0), V(0, 0, -1))))
  // Both sides of the thumb, one of each finger.
  const sides = [V(1, 0, -0.8), V(-0.4, 0, -1)]
  for (const [i, name] of ['thumb', 'thumb', 'index', 'middle', 'ring', 'pinky'].entries()) {
    const side = sides[i === 1 ? 1 : 0]
    const bones = chain(name), line = []
    for (let k = 0; k < 3; k++) {
      const a = glove.bone[bones[k]]
      const along = k < 2 ? glove.bone[bones[k + 1]].clone().sub(a) : a.clone().sub(glove.bone[bones[1]]).multiplyScalar(0.7)
      const axis = along.clone().normalize()
      for (const t of [0.15, 0.6]) line.push(surface(a.clone().addScaledVector(along, t), side.clone().addScaledVector(axis, -side.dot(axis))))
    }
    stitches.push(line)
  }
  const ring = (centre, axis, reach) => {
    const u = V(0, 0, 1).cross(axis).normalize(), v = axis.clone().cross(u)
    return Array.from({ length: 17 }, (_, i) => surface(centre,
      u.clone().multiplyScalar(Math.cos(i * Math.PI / 8)).addScaledVector(v, Math.sin(i * Math.PI / 8)), reach))
  }
  const [root, next] = chain('thumb').map(b => glove.bone[b])
  stitches.push(ring(root.clone().lerp(next, 0.55), next.clone().sub(root).normalize(), 0.028))
  for (const y of [0.008, 0.016]) stitches.push(ring(V(0, y, 0), V(0, 1, 0), 0.036))
  stitches = stitches.map(line => line.filter(Boolean)).filter(line => line.length > 1)
  return stitches
}

// A rounded box standing for the part of the gun a hand closes on.
function solid({ at, half, round = 0.008, rake = 0 }) {
  const turn = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -rake)
  const q = V(0, 0, 0), centre = V(...at)
  return point => {
    q.copy(point).sub(centre).applyQuaternion(turn)
    const d = [Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)].map((v, i) => v - half[i] + round)
    return Math.hypot(...d.map(v => Math.max(v, 0))) + Math.min(Math.max(...d), 0) - round
  }
}

// Poses the right glove in gun space. `knuckle` is where the middle finger
// joins the palm; fingers close until they meet `around`.
function grasp({ knuckle, forward, palm, thumb, around = null, curl = null }) {
  const z = V(...palm).normalize()
  const y = V(...forward).addScaledVector(z, -V(...forward).dot(z)).normalize()
  const x = new THREE.Vector3().crossVectors(y, z)
  const place = new THREE.Matrix4().makeBasis(x, y, z)
  place.setPosition(V(...knuckle).sub(glove.bone[chain('middle')[0]].clone().applyMatrix4(place)))
  const gun = around && solid(around)
  const rotation = data.bones.map(() => new THREE.Quaternion())
  const joint = glove.bone.map(p => p.clone())

  function pose(bones, directions) {
    bones.forEach((b, k) => {
      const next = bones[k + 1]
      const rest = next ? glove.bone[next].clone().sub(glove.bone[b]) : glove.bone[b].clone().sub(glove.bone[bones[k - 1]])
      rotation[b].setFromUnitVectors(rest.clone().normalize(), directions[k])
      if (next) joint[next].copy(joint[b]).add(rest.applyQuaternion(rotation[b]))
    })
  }

  const fingers = [['index', 0.06], ['middle', 0], ['ring', -0.05], ['pinky', -0.11]]
  for (const [name, spread] of fingers) {
    const bones = chain(name)
    const length = [0, 1, 2].map(k => k < 2 ? glove.bone[bones[k + 1]].distanceTo(glove.bone[bones[k]]) : 0.022)
    let angles = curl
    if (name === 'index' && curl) {
      // Trigger finger laid along the far side of the frame, out of the player's sight.
      angles = [-14, -6, 2]
    } else if (!curl) {
      angles = [6, 14, 22]
      // Close one joint at a time until the finger beyond it touches.
      for (let k = 0; k < 3; k++) {
        for (let extra = 4; extra <= [80, 95, 70][k]; extra += 4) {
          const trial = angles.map((a, i) => i < k ? a : a + extra)
          let point = glove.bone[bones[0]].clone(), hit = false
          for (let i = 0; i < 3; i++) {
            const step = bend(spread, Math.min(175, trial[i]) * deg).multiplyScalar(length[i])
            if (i >= k) for (const t of [0.55, 1]) {
              if (gun && gun(point.clone().addScaledVector(step, t).applyMatrix4(place)) < 0.0085) hit = true
            }
            point.add(step)
          }
          if (hit || trial[2] > 190) break
          angles = trial
          extra = 0
          if (angles[k] - [6, 14, 22][k] >= [80, 95, 70][k]) break
        }
      }
    }
    pose(bones, angles.map(a => bend(spread, a * deg)))
  }
  // Thumbs are aimed in gun space, so they lie along the wood whatever the wrist does.
  const local = new THREE.Quaternion().setFromRotationMatrix(place).invert()
  pose(chain('thumb'), thumb.map(d => V(...d).normalize().applyQuaternion(local)))

  // Linear blend skinning of one bind-space point, then into gun space.
  function skin(point, normal, i, out, lean) {
    const v = V(0, 0, 0), m = V(0, 0, 0)
    out.set(0, 0, 0)
    lean?.set(0, 0, 0)
    let total = 0, main = 0
    for (let k = 0; k < 4; k++) {
      const b = glove.joint[i * 4 + k], w = glove.weight[i * 4 + k] / 255
      if (!w) continue
      v.copy(point).sub(glove.bone[b]).applyQuaternion(rotation[b]).add(joint[b])
      out.addScaledVector(v, w)
      lean?.addScaledVector(m.copy(normal).applyQuaternion(rotation[b]), w)
      total += w
      if (w > (glove.weight[i * 4 + main] / 255) - 1e-6) main = k
    }
    out.divideScalar(total || 1).applyMatrix4(place)
    lean?.transformDirection(place)
    return glove.joint[i * 4 + main]
  }

  const count = glove.joint.length / 4
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2), color = new Float32Array(count * 3)
  const p = V(0, 0, 0), n = V(0, 0, 0), sum = V(0, 0, 0), lean = V(0, 0, 0)
  for (let i = 0; i < count; i++) {
    p.fromArray(glove.position, i * 3).multiplyScalar(1e-5)
    n.fromArray(glove.normal, i * 3).divideScalar(127)
    let shade = 1
    const bone = skin(p, n, i, sum, lean)
    sum.toArray(position, i * 3)
    lean.toArray(normal, i * 3)
    uv[i * 2] = glove.uv[i * 2] / 65535 * 11 / data.uvPerMetre
    uv[i * 2 + 1] = glove.uv[i * 2 + 1] / 65535 * 11 / data.uvPerMetre
    // Wear on knuckles and tips, shadow in the creases and between fingers.
    if (bone) {
      const near = p.distanceTo(glove.bone[bone])
      if (near < 0.011) shade = n.z < -0.2 ? 1.75 : n.z > 0.3 ? 0.45 : 0.8
      else if (Math.abs(n.x) > 0.7) shade = 0.55
      if (data.bones[bone].includes('_03') && near > 0.015) shade = n.z > 0 ? 1.45 : 1.2
    } else if (p.y < -0.012) shade = 0.6
    // Uneven wear, centimetre-sized, so the hide is never one flat tone.
    shade *= 1 + 0.4 * Math.sin(p.x * 330) * Math.sin(p.y * 270 + 1) * Math.sin(p.z * 350 + 2) + 0.25 * Math.sin(p.x * 900 + p.y * 500) * Math.sin(p.z * 800 - p.y * 640)
    color.fill(shade, i * 3, i * 3 + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  // Everything behind the wrist is under the coat sleeve.
  const behind = k => glove.position[k * 3 + 1] < -2300
  const kept = []
  for (let i = 0; i < glove.index.length; i += 3) {
    const tri = glove.index.subarray(i, i + 3)
    if (!tri.every(behind)) kept.push(...tri)
  }
  geometry.setIndex(kept)
  const threads = seams().map(line => {
    const points = line.map(({ at, i }) => (skin(at, at, i, sum), sum.clone()))
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 3, 0.0011, 4)
    const n = tube.attributes.position.count
    tube.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    tube.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(4), 3))
    return tube
  })
  return { geometry: mergeGeometries([geometry, ...threads]), wrist: new THREE.Vector3().setFromMatrixPosition(place).toArray() }
}

// A left hand is a right hand in a mirror: pose it mirrored, then flip back.
function mirrored(spec) {
  const flip = v => v && [-v[0], v[1], v[2]]
  const hand = grasp({
    ...spec, knuckle: flip(spec.knuckle), forward: flip(spec.forward), palm: flip(spec.palm),
    around: spec.around && { ...spec.around, at: flip(spec.around.at) }, thumb: spec.thumb.map(flip),
  })
  const { position, normal } = hand.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    position.setX(i, -position.getX(i))
    normal.setX(i, -normal.getX(i))
  }
  const index = hand.geometry.index.array.slice()
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
  hand.geometry.setIndex(new THREE.BufferAttribute(index, 1))
  hand.wrist[0] = -hand.wrist[0]
  return hand
}

// Trigger hand on a pistol grip or stock wrist at [y, z].
function firing({ grip: [gy, gz], w = 0.018 }) {
  return grasp({
    knuckle: [w + 0.012, gy + 0.008, gz - 0.04], forward: [-0.22, 0.16, -1], palm: [-1, -0.05, 0.06],
    // Across the front strap and back along the far side.
    curl: [72, 138, 182],
    // Round the back strap, then forward along the left face, clear of the fingers.
    thumb: [[-0.82, 0.5, -0.3], [-0.05, -0.02, -1], [0.14, -0.2, -0.97]],
  })
}

// Support hand under a fore-end: [z, underside y, half width, top y].
function cradle([fz, bottom, w, top]) {
  return mirrored({
    // Knuckles low on the far side, so the fingertips come up over the wood into view.
    knuckle: [w + 0.005, Math.min(bottom - 0.002, top - 0.046), fz - 0.008], forward: [1, 0.35, -0.45], palm: [-0.35, 1, 0.05],
    around: { at: [0, (bottom + top) / 2, fz], half: [w, (top - bottom) / 2 + 0.004, 0.14], round: 0.012 },
    // Up the near face and forward along it.
    thumb: [[-0.25, 0.75, -0.6], [0.1, 0.45, -0.89], [0.3, 0.2, -0.93]],
  })
}

export function createHands(id, spec) {
  if (!cache.has(id)) {
    const [gy, gz] = spec.grip
    cache.set(id, { right: firing(spec), left: cradle(spec.fore ?? [gz + 0.004, gy - 0.07, 0.015, gy - 0.02]) })
  }
  const hand = ({ geometry, wrist }, name) => {
    const mesh = new THREE.Mesh(geometry, weaponMaterials().leather)
    mesh.name = 'glove/' + name
    return { mesh, wrist: new THREE.Vector3(...wrist) }
  }
  const { right, left } = cache.get(id)
  return { right: hand(right, 'firing'), left: hand(left, 'support') }
}

// Bakelite signal set held up while linking a station.
function handset() {
  const b = new Build()
  b.box('bakelite', 0.11, 0.135, 0.046, 0, 0, 0, 0.014)
  b.box('brass', 0.094, 0.064, 0.006, 0, 0.024, 0.023, 0.003)
  b.box('dark', 0.086, 0.056, 0.004, 0, 0.024, 0.0245, 0.001)
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10 - 0.5) * 1.8
    b.box('dark', 0.0016, i % 5 ? 0.006 : 0.01, 0.001, Math.sin(a) * 0.036, Math.cos(a) * 0.036 - 0.001, 0.0288, 0, [0, 0, -a])
  }
  for (const s of [-1, 1]) {
    b.turn('brass', [[0.022, 0.011], [0.031, 0.01], [0.034, 0]], s * 0.027, -0.038, 20)
    for (const y of [-0.056, 0.056]) b.turn('bright', [[0.022, 0.004], [0.026, 0.003], [0.027, 0]], s * 0.044, y, 10)
  }
  b.wire('dark', [[-0.04, -0.068, 0], [-0.05, -0.11, 0.01], [-0.02, -0.16, 0.02], [-0.06, -0.22, 0.03]], 0.0045)
  b.rod('steel', 0.0028, -0.01, 0.01, 0.04, 0.075)
  const panel = b.build('signalSet')
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0xa8894f }))
  face.position.set(0, 0.024, 0.0275)
  panel.add(face)
  const needle = new THREE.Group()
  needle.position.set(0, -0.001, 0.0296)
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.04, 0.001), new THREE.MeshBasicMaterial({ color: 0x5a0d05 }))
  hand.position.y = 0.02
  needle.add(hand)
  panel.add(needle)
  return { panel, needle }
}


export { handset as createHandset }

// One cylinder of cloth: radius(z) with compressed folds, darker in them.
function cloth(z0, z1, radius, material, folds, rows = 60) {
  const sides = 96, position = [], uv = [], color = [], index = []
  for (let j = 0; j <= rows; j++) {
    const z = z0 + (z1 - z0) * j / rows
    const [base, depth] = [radius(z), folds(z)]
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2
      // Creases are narrow troughs between broad rolls of cloth.
      const roll = t => Math.sqrt(Math.abs(Math.sin(t))) * 2 - 1.4
      const wave = 0.65 * roll(z * 62 + 1.7 * Math.sin(a * 2 + z * 11) + Math.sin(a)) +
        0.35 * roll(a * 1.5 + z * 34 + 2 * Math.sin(z * 23))
      // The sleeve seam: a welted ridge down the underside and outer edge.
      const seam = Math.max(0, Math.cos(a - 3.9)) ** 60
      const r = base + depth * wave + seam * 0.0035
      position.push(Math.cos(a) * r * 1.06, Math.sin(a) * r * 0.94, z + 0.006 * Math.sin(a * 2 + z * 30) * Math.min(1, depth * 300))
      uv.push(a / (Math.PI * 2) * 3, z * 8.5)
      const stitched = Math.max(0, Math.cos(a - 3.76)) ** 500 * (Math.sin(z * 900) > 0 ? 1 : 0)
      const shade = 1 + Math.min(0.2, wave * depth * 45) + Math.min(0, wave * depth * 75) + stitched * 1.2 - seam * 0.2
      color.push(shade, shade, shade)
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, c = a + 1
    index.push(a, c, a + sides + 1, c, c + sides + 1, a + sides + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return new THREE.Mesh(g, weaponMaterials()[material])
}

const bulk = z => THREE.MathUtils.lerp(0.028, 0.042, THREE.MathUtils.smoothstep(z, 0.03, 0.4))
let sleeveParts

export function createSleeve() {
  if (!sleeveParts) {
    const trim = new Build()
    for (const z of [0.042, 0.06]) trim.ball('brass', 0.0045, 0, bulk(z) * 0.94 + 0.0055, z)
    const merged = parts => new THREE.Mesh(mergeGeometries(parts.map(p => p.geometry)), parts[0].material)
    sleeveParts = [
      // Smooth along the forearm, bunched only where the elbow bends.
      // The first piece fills the cuff, so a bent wrist never shows daylight.
      merged([cloth(-0.006, 0.036, () => 0.027, 'wool', () => 0, 4),
      cloth(0.028, 0.62, bulk, 'wool', z => 0.0007 + 0.0065 * Math.exp(-(((z - 0.29) / 0.085) ** 2)), 150),
      // Turned-back cuff with stitched welts.
      cloth(0.026, 0.074, z => bulk(z) + 0.0018, 'wool', () => 0.0005, 10),
      cloth(0.025, 0.03, z => bulk(z) + 0.0028, 'wool', () => 0, 2),
      cloth(0.072, 0.077, z => bulk(z) + 0.003, 'wool', () => 0, 2)]),
      merged([cloth(0.168, 0.205, z => bulk(z) + 0.0062, 'armA', () => 0.0022, 24),
      cloth(0.171, 0.175, z => bulk(z) + 0.0065, 'armA', () => 0.0004, 2),
      cloth(0.198, 0.202, z => bulk(z) + 0.0065, 'armA', () => 0.0004, 2)]),
      trim.build('sleeve/trim'),
    ]
  }
  const sleeve = new THREE.Group()
  const bands = []
  for (const part of sleeveParts) {
    const copy = part.clone()
    if (copy.material === weaponMaterials().armA) bands.push(copy)
    sleeve.add(copy)
  }
  sleeve.userData.team = team => {
    const material = weaponMaterials()[team === 'b' ? 'armB' : 'armA']
    for (const band of bands) band.material = material
  }
  return sleeve
}
