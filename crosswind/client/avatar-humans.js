// The clothed humans in public/humans: loaded once, merged to one skinned mesh
// per material, then cloned per player (geometry and materials are shared).
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

export const files = ['coat_male', 'coat_female', 'work_male', 'work_female']
// Cap crown ends near the top of the server head zone (eye height + 0.25).
export const scales = { male: 0.918, female: 1.048 }
// Ember strikers wear work jackets and leather, Tide company men greatcoats.
const teams = {
  a: { outfit: 'work', colour: 0xb23a1c, tint: { jacket: [4.4, 2.8, 1.8], trousers: [2.3, 2, 1.7], cap_wool: [2.6, 2, 1.5] } },
  b: { outfit: 'coat', colour: 0x2f7a80, tint: { wool: [2.1, 2.15, 2.3], wool_sleeves: [2.1, 2.15, 2.3], trousers: [1.7, 1.7, 1.7] } },
}
const hidden = new Set(['teeth', 'tongue', 'lashes', 'tape_reflective'])
const hardware = { brass: 0x8a6a2c, button: 0x6d5324, cap_visor: 0x0b0908 }
const casters = new Set(['skin', 'boots', 'jacket', 'trousers', 'wool', 'wool_sleeves', 'cap_wool'])
const sources = new Map(), templates = new Map()
let loading

export const humansReady = () => sources.size === files.length
export function addHuman(name, gltf) { sources.set(name, gltf.scene) }
export function loadHumans() {
  // Headless (node tests, the server) has no page to fetch from.
  if (typeof window === 'undefined') return Promise.resolve()
  const loader = new GLTFLoader()
  loading ??= Promise.all(files.map(async name => addHuman(name, await loader.loadAsync('/humans/' + name + '.glb'))))
    .catch(error => { loading = null; console.error('Players failed to load', error) })
  return loading
}

// Plain float attributes so primitives from different files can be merged.
function flat(source, bones, skeleton) {
  const geometry = new THREE.BufferGeometry()
  for (const key of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    const from = source.geometry.getAttribute(key)
    const size = from.itemSize
    const array = key === 'skinIndex' ? new Uint16Array(from.count * size) : new Float32Array(from.count * size)
    for (let i = 0; i < from.count; i++) {
      for (let k = 0; k < size; k++) {
        const value = from.getComponent(i, k)
        array[i * size + k] = key === 'skinIndex' ? bones.get(skeleton.bones[value].name) : value
      }
    }
    geometry.setAttribute(key, new THREE.BufferAttribute(array, size))
  }
  geometry.setIndex(Array.from(source.geometry.index.array))
  return geometry
}

function skinTo(geometry, weightsAt) {
  const p = geometry.getAttribute('position')
  const index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const [a, b, t] = weightsAt(p.getY(i))
    index[i * 4] = a
    index[i * 4 + 1] = b
    weight[i * 4] = 1 - t
    weight[i * 4 + 1] = t
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return geometry
}

function crumple(geometry, depth) {
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const wave = Math.sin(x * 190 + y * 131) * Math.sin(z * 170 - y * 97)
    p.setXYZ(i, x + depth * wave, y + depth * 0.7 * Math.sin(x * 83 + z * 59), z + depth * wave)
  }
  geometry.computeVertexNormals()
}

// Rib knit with grime, shared by both sides.
function knit() {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1
      const grime = 0.5 + 0.5 * Math.sin(x * 0.196 + Math.sin(y * 0.098) * 2.5) * Math.sin(y * 0.294)
      const rib = Math.abs(Math.sin((x + (y >> 1 & 1) * 2) * Math.PI / 4))
      const value = 255 * (0.62 + 0.2 * rib + 0.18 * grain) * (0.72 + 0.28 * grime)
      data.set([value, value, value, 255], (x + y * n) * 4)
    }
  }
  const map = new THREE.DataTexture(data, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(5, 3)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}
let yarn

// Armbands on both sleeves and a long wool scarf, fitted to the clothes by
// measuring them in the bind pose.
function teamWool(clothes, bones, joint) {
  const parts = [], v = new THREE.Vector3()
  const eachVertex = visit => {
    for (const geometry of clothes) {
      const p = geometry.getAttribute('position')
      const bone = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight')
      for (let i = 0; i < p.count; i++) {
        let main = 0
        for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, main)) main = k
        visit(v.fromBufferAttribute(p, i), bone.getComponent(i, main))
      }
    }
  }
  for (const side of ['l', 'r']) {
    const from = joint('upperarm_' + side), axis = joint('lowerarm_' + side).clone().sub(from)
    const length = axis.length()
    axis.normalize()
    const around = [], upper = bones.get('upperarm_' + side)
    const d = new THREE.Vector3()
    eachVertex((point, main) => {
      d.copy(point).sub(from)
      const along = d.dot(axis)
      if (main !== upper || along < length * 0.4 || along > length * 0.75) return
      around.push(d.addScaledVector(axis, -along).length())
    })
    around.sort((a, b) => a - b)
    const radius = THREE.MathUtils.clamp(around[Math.floor(around.length * 0.8)] ?? 0.055, 0.045, 0.075)
    const band = new THREE.CylinderGeometry(radius + 0.003, radius + 0.005, 0.085, 20, 3, true)
    crumple(band, 0.004)
    band.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis))
    const centre = from.clone().addScaledVector(axis, length * 0.55)
    band.translate(centre.x, centre.y, centre.z)
    const bone = bones.get('upperarm_' + side)
    parts.push(skinTo(band, () => [bone, bone, 0]))
  }
  const neck = joint('neck_01'), chest = bones.get('spine_03'), ribs = bones.get('spine_02')
  const low = joint('spine_02').y
  const bend = y => [chest, ribs, THREE.MathUtils.clamp((neck.y - 0.14 - y) / (neck.y - 0.14 - low), 0, 1)]
  const wrap = new THREE.TorusGeometry(0.068, 0.027, 9, 28)
  wrap.rotateX(Math.PI / 2 + 0.14)
  wrap.scale(1.08, 1.25, 1.12)
  wrap.translate(0, neck.y + 0.012, neck.z + 0.018)
  crumple(wrap, 0.007)
  parts.push(skinTo(wrap, () => [chest, bones.get('neck_01'), 0.4]))
  // One tail down the chest, a shorter one down the back.
  for (const [face, drop, x, width] of [[1, 0.36, 0.032, 0.075], [-1, 0.25, -0.04, 0.09]]) {
    const tail = new THREE.PlaneGeometry(width, drop, 4, 12)
    if (face < 0) tail.rotateY(Math.PI)
    tail.translate(x, neck.y - 0.03 - drop / 2, 0)
    const p = tail.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      let z = face * 0.07
      eachVertex(point => {
        if (Math.abs(point.y - y) < 0.035 && Math.abs(point.x - p.getX(i)) < 0.05 && point.z * face > z * face) z = point.z
      })
      // Folds run down the tail.
      p.setZ(i, z + face * (0.012 + 0.006 * Math.sin(p.getX(i) * 210 + y * 23)))
    }
    tail.computeVertexNormals()
    parts.push(skinTo(tail, bend))
  }
  return parts
}

function build(team, sex) {
  const look = teams[team]
  const scene = clone(sources.get(look.outfit + '_' + sex))
  scene.updateMatrixWorld(true)
  const meshes = []
  scene.traverse(node => { if (node instanceof THREE.SkinnedMesh) meshes.push(node) })
  const { skeleton, bindMatrix, parent } = meshes[0]
  const bones = new Map(skeleton.bones.map((bone, i) => [bone.name, i]))
  const joint = name => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[bones.get(name)].clone().invert())
  // Work jackets borrow the flat cap from the greatcoat of the same build.
  const worn = [...meshes]
  if (look.outfit === 'work') {
    sources.get('coat_' + sex).traverse(node => {
      if (node instanceof THREE.SkinnedMesh && node.material.name.startsWith('cap_')) worn.push(node)
    })
  }
  const slots = new Map()
  const add = (slot, geometry, material) => {
    if (!slots.has(slot)) slots.set(slot, { material, parts: [] })
    slots.get(slot).parts.push(geometry)
  }
  const colour = new THREE.Color(look.colour)
  const wool = new THREE.MeshStandardMaterial({
    name: 'team_' + team, color: colour, roughness: 0.97, side: THREE.DoubleSide,
    map: yarn ??= knit(), bumpMap: yarn, bumpScale: 2,
    // A little self light keeps the side readable at 30 m in the dark.
    emissive: colour, emissiveMap: yarn, emissiveIntensity: 0.13,
  })
  const trim = new THREE.MeshStandardMaterial({ name: 'hardware', vertexColors: true, roughness: 0.42, metalness: 0.55 })
  for (const mesh of worn) {
    const slot = mesh.material.name.replace(/_(coat|work)_(male|female)$/, '')
    if (hidden.has(slot)) continue
    const geometry = flat(mesh, bones, mesh.skeleton)
    if (slot === 'cap_band') add('team', geometry, wool)
    else if (hardware[slot] != null) {
      const c = new THREE.Color(hardware[slot]), count = geometry.getAttribute('position').count
      geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => c.toArray()[i % 3]), 3))
      add('hardware', geometry, trim)
    } else {
      if (!slots.has(slot)) {
        const material = mesh.material.clone()
        if (material.transparent) { material.transparent = false; material.alphaTest = 0.4; material.depthWrite = true }
        const tint = look.tint[slot]
        if (tint) material.color.setRGB(...tint)
        add(slot, geometry, material)
      } else add(slot, geometry)
    }
  }
  const clothes = ['jacket', 'wool_sleeves', 'wool'].flatMap(slot => slots.get(slot)?.parts ?? [])
  for (const geometry of teamWool(clothes, bones, joint)) {
    if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
    add('team', geometry, wool)
  }
  for (const mesh of meshes) mesh.removeFromParent()
  for (const [slot, { material, parts }] of slots) {
    const mesh = new THREE.SkinnedMesh(mergeGeometries(parts), material)
    mesh.name = 'human/' + slot
    mesh.castShadow = casters.has(slot)
    mesh.receiveShadow = true
    parent.add(mesh)
    mesh.bind(skeleton, bindMatrix)
    // Fixed bounds cover every pose, the fall included.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2)
  }
  return scene
}

export function createHuman(team, sex) {
  const key = team + sex
  if (!templates.has(key)) templates.set(key, build(team, sex))
  return clone(templates.get(key))
}
