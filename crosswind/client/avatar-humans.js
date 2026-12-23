// The clothed humans in public/humans: loaded once, merged to one skinned mesh
// per material, then cloned per player (geometry and materials are shared).
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { fabric, fold, lift, mask, weather } from './avatar-cloth.js'
import { motionFrom, retarget } from './avatar-motion.js'
import HANDS from './avatar-hands.js'

export const files = ['coat_male', 'coat_female', 'work_male', 'work_female']
// Cap crown ends near the top of the server head zone (eye height + 0.25).
export const scales = { male: 0.918, female: 1.048 }
// Ember strikers wear leather work jackets, Tide company men greatcoats. Three
// builds each: cloth, skin, hair, expression, face scarf, how the cap sits.
const teams = {
  a: {
    outfit: 'work', colour: 0xe8763c, scarf: 0x5e2618, cap: 0x55422f, masked: [true, true, false],
    top: ['leather', 'leather', 'wool'], coat: [0x4a2a18, 0x241f1c, 0x44462c], legs: [0x24262c, 0x4c3e2a, 0x1e2634],
    boots: [0.5, 0.36, 0.28], belt: 0x120e0a,
    tilt: [[0.07, 0.09], [0.02, -0.1], [0.05, -0.04]],
  },
  b: {
    outfit: 'coat', colour: 0x93c4c0, scarf: 0x1e3a40, cap: 0x23262e, masked: [true, false, true],
    top: ['wool', 'wool', 'wool'], coat: [0x222e48, 0x4a3f28, 0x27282d], legs: [0x56544e, 0x2a231e, 0x474d5a],
    boots: [0.2, 0.2, 0.22], belt: 0x6e4522,
    tilt: [[0.03, -0.07], [0.02, 0.1], [0.08, 0.02]],
  },
}
const faces = [{ browDown: 0.55, frown: 0.3, blinkL: 0.18 }, { browUp: 0.25, mouthWide: 0.3, jawOpen: 0.1, blinkR: 0.22 },
  { browDown: 0.3, frown: 0.55, mouthPucker: 0.2 }]
const skins = [[0.6, 0.55, 0.52], [0.42, 0.35, 0.3], [0.52, 0.45, 0.39]]
const hairs = [[0.7, 0.62, 0.55], [1.7, 1.25, 0.8], [0.42, 0.4, 0.4]]
export const variants = 3
const hidden = new Set(['teeth', 'tongue', 'lashes', 'tape_reflective'])
const hardware = { brass: 0x8a6a2c, button: 0x6d5324, cap_visor: 0x0b0908 }
const sources = new Map(), templates = new Map()
let loading

export const humansReady = () => sources.size === files.length
export const motionNames = ['idle', 'idle_heavy', 'walk']
const motions = new Map(), clips = new Map()
export function addMotion(name, gltf) { motions.set(name, motionFrom(name, gltf)) }
// Captured clips fitted to one build; every outfit of a sex shares a skeleton.
export function captured(sex) {
  if (!clips.has(sex) && motions.size === motionNames.length) {
    const body = clone(sources.get('coat_' + sex))
    clips.set(sex, Object.fromEntries([...motions].map(([name, motion]) => [name, retarget(body, motion)])))
  }
  return clips.get(sex)
}
export function addHuman(name, gltf) { sources.set(name, gltf.scene) }
export function loadHumans() {
  // Headless (node tests, the server) has no page to fetch from.
  if (typeof window === 'undefined') return Promise.resolve()
  const loader = new GLTFLoader()
  loading ??= Promise.all([
    ...files.map(async name => addHuman(name, await loader.loadAsync('/humans/' + name + '.glb'))),
    ...motionNames.map(async name => addMotion(name, await loader.loadAsync('/humans/motion/' + name + '.glb'))),
  ])
    // Built now, so the first round does not hitch.
    .then(() => {
      for (const sex of ['male', 'female']) {
        for (const team of ['a', 'b']) for (let v = 0; v < variants; v++) template(team, sex, v)
        captured(sex)
      }
    })
    .catch(error => { loading = null; console.error('Players failed to load', error) })
  return loading
}

// Plain float attributes so primitives from different files can be merged.
function flat(source, bones, skeleton, face) {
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
  const morphs = source.geometry.morphAttributes.position
  for (const [name, weight] of Object.entries(face ?? {})) {
    const index = source.morphTargetDictionary?.[name]
    if (index === undefined || !morphs) continue
    const to = geometry.getAttribute('position').array
    for (let i = 0; i < to.length; i++) to[i] += weight * morphs[index].getComponent(Math.floor(i / 3), i % 3)
  }
  geometry.setIndex(Array.from(source.geometry.index.array))
  return geometry
}

// The models close the back of the head with a few huge flat triangles and let
// the hair be the skull. A knit hood, open at the face, takes its place.
function hood(eye, head) {
  const open = 0.98
  const geometry = new THREE.SphereGeometry(1, 20, 12, Math.PI / 2 + open, Math.PI * 2 - 2 * open, 0, Math.PI * 0.8)
    .scale(0.09, 0.125, 0.11).translate(0, eye.y, eye.z - 0.09)
  const count = geometry.getAttribute('position').count
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) { index[i * 4] = head; weight[i * 4] = 1 }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return geometry
}

// Those flat triangles poke out past the hood, so they go.
function trimSkull(geometry, eye) {
  const p = geometry.getAttribute('position'), index = geometry.index.array, kept = []
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = corner.map((v, k) => v.fromBufferAttribute(p, index[t + k]))
    const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) > 0.05
    const behind = (a.y + b.y + c.y) / 3 > eye.y - 0.13 && (a.z + b.z + c.z) / 3 < eye.z - 0.03
    if (!(long && behind)) kept.push(index[t], index[t + 1], index[t + 2])
  }
  geometry.setIndex(kept)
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

// The clothed models stop at the cuffs: hands cut from the body models.
function handGeometry(sex, bones) {
  const data = HANDS[sex], geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3))
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4))
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex.map(i => bones.get(data.bones[i])), 4))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.position.flatMap((x, i) => i % 3 ? [] : [x * 2, data.position[i + 1] * 2]), 2))
  geometry.setIndex(data.index)
  return geometry
}

// A player costs a few draws up close and one for everything else. Layers say who
// sees which mesh: 1 the main view only, 2 the puddle mirror, 3 the shadow map.
export const layers = { near: 1, mirror: 2, shadow: 3 }
const farRange = 18

// Parts that differ only in colour become one draw: the colour moves to the vertices.
function join(slots, into, ...others) {
  const target = slots.get(into)
  for (const name of [into, ...others]) {
    const slot = slots.get(name)
    if (!slot) continue
    const { r, g, b } = slot.material.color
    for (const part of slot.parts) {
      const count = part.getAttribute('position').count
      if (!part.getAttribute('color')) part.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3))
      const c = part.getAttribute('color')
      for (let i = 0; i < count; i++) c.setXYZ(i, c.getX(i) * r, c.getY(i) * g, c.getZ(i) * b)
    }
    if (slot !== target) {
      target.parts.push(...slot.parts)
      slots.delete(name)
    }
  }
  target.material.color.setRGB(1, 1, 1)
}

// Per vertex: self light on the floor, extra with range, and the team wool's own.
function lit(part, floor, far, own) {
  const count = part.getAttribute('position').count, value = [floor, far, own]
  part.setAttribute('glow', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => value[i % 3]), 3))
}

// The texture's colour and alpha where a vertex sits; woven cloth just averages out.
const painted = new Map()
function sampler(map) {
  if (!map?.image) return null
  const image = map.image
  if (!painted.has(image)) {
    if (image.data) {
      const channels = image.data.length / (image.width * image.height), sum = [0, 0, 0, 0]
      for (let i = 0; i < image.data.length; i++) sum[i % channels] += image.data[i] / 255
      const mean = sum.map((v, k) => k < channels ? v / (image.width * image.height) : 1)
      painted.set(image, () => mean)
    } else {
      const size = 256, context = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })
      context.drawImage(image, 0, 0, size, size)
      const data = context.getImageData(0, 0, size, size).data
      const wrap = v => Math.min(size - 1, Math.floor((v - Math.floor(v)) * size))
      painted.set(image, (u, v) => {
        const i = (wrap(v) * size + wrap(u)) * 4
        return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, data[i + 3] / 255]
      })
    }
  }
  return painted.get(image)
}

// The whole player as one vertex-coloured geometry, built once per build.
function farGeometry(slots) {
  const parts = [], colour = new THREE.Color(), texel = new THREE.Color()
  for (const [slot, { material, parts: own }] of slots) {
    if (slot === 'brows') continue
    const at = sampler(material.map)
    const bare = slot === 'skin' || slot === 'eyes' || slot === 'hair' || material.name === 'bare hands'
    for (const part of own) {
      const count = part.getAttribute('position').count, uv = part.getAttribute('uv')
      const tint = material.vertexColors ? part.getAttribute('color') : null
      const color = new Float32Array(count * 3), alpha = new Float32Array(count).fill(1)
      for (let i = 0; i < count; i++) {
        colour.copy(material.color)
        if (tint) colour.setRGB(colour.r * tint.getX(i), colour.g * tint.getY(i), colour.b * tint.getZ(i))
        if (at) {
          const [r, g, b, a] = at(uv.getX(i), uv.getY(i))
          colour.multiply(texel.setRGB(r, g, b, THREE.SRGBColorSpace))
          alpha[i] = a
        }
        colour.toArray(color, i * 3)
      }
      const geometry = new THREE.BufferGeometry()
      for (const key of ['position', 'normal', 'skinIndex', 'skinWeight']) geometry.setAttribute(key, part.getAttribute(key))
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
      lit(geometry, bare ? 0.02 : 0.08, bare ? 0.1 : 0.45, part.getAttribute('glow')?.getZ(0) ?? 0)
      const index = Array.from(part.index.array)
      geometry.setIndex(material.alphaTest ? index.filter((_, i) => {
        const t = i - i % 3
        return alpha[index[t]] + alpha[index[t + 1]] + alpha[index[t + 2]] > 1.2
      }) : index)
      parts.push(geometry)
    }
  }
  return mergeGeometries(parts)
}
let distant
const farMaterial = () => distant ??= lift(new THREE.MeshStandardMaterial({
  name: 'player far', vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.4,
}), null)

// Returns the switch for one player: how far off he is decides what is drawn.
export function ranged(human) {
  const near = [], far = human.getObjectByName('human/far')
  human.traverse(node => { if (node instanceof THREE.SkinnedMesh && node !== far) near.push(node) })
  return range => {
    const away = range > farRange
    for (const mesh of near) {
      // The cap's own visibility belongs to the pose: it comes off when he falls.
      if (mesh.name !== 'human/cap') mesh.visible = !away && range <= (mesh.userData.within ?? Infinity)
      else if (away) mesh.visible = false
    }
    if (away) far.layers.set(0)
    else {
      far.layers.set(layers.mirror)
      far.layers.enable(layers.shadow)
    }
  }
}

function build(team, sex, variant) {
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
  const paint = (geometry, hex) => {
    const c = new THREE.Color(hex).toArray(), count = geometry.getAttribute('position').count
    geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => c[i % 3]), 3))
  }
  const colour = new THREE.Color(look.colour)
  const wool = new THREE.MeshStandardMaterial({
    name: 'team_' + team, color: colour, side: THREE.DoubleSide, ...fabric('wool'),
    // A little self light keeps the side readable at 30 m in the dark.
    emissive: colour, emissiveIntensity: 0.09,
  })
  wool.emissiveMap = wool.map
  const trim = new THREE.MeshStandardMaterial({ name: 'hardware', vertexColors: true, roughness: 0.38, metalness: 0.65 })
  const capCloth = new THREE.MeshStandardMaterial({ name: 'cap', vertexColors: true, side: THREE.DoubleSide, ...fabric('wool') })
  const cloth = (name, kind, hex) => new THREE.MeshStandardMaterial({
    name, color: hex, vertexColors: true, side: THREE.DoubleSide, ...fabric(kind),
    normalScale: new THREE.Vector2(1, 1).multiplyScalar(kind === 'leather' ? 0.8 : 1.3), envMapIntensity: name === 'trousers' ? 0.2 : kind === 'leather' ? 1 : 0.5,
  })
  const knit = new THREE.MeshStandardMaterial({ name: 'mask', color: new THREE.Color(look.scarf).lerp(new THREE.Color(0x14120f), 0.45), side: THREE.DoubleSide, ...fabric('wool') })
  const tilt = look.tilt[variant]
  const points = {
    waist: joint('spine_01').y, depth: joint('spine_01').z, hem: joint('calf_l').y - 0.14,
    elbows: [joint('lowerarm_l'), joint('lowerarm_r')], knees: [joint('calf_l'), joint('calf_r')],
  }
  const eye = joint('eye_L')
  add('mask', hood(eye, bones.get('head')), knit)
  for (const mesh of worn) {
    // The work jacket's waist tape serves as the strikers' belt.
    const slot = mesh.name === 'tape_waist' ? 'trim' : mesh.material.name.replace(/_(coat|work)_(male|female)$/, '')
    // The coat files carry hands of their own; ours are gloved and fitted for both outfits.
    if (hidden.has(slot) || mesh.name === 'hands') continue
    const geometry = flat(mesh, bones, mesh.skeleton, slot === 'skin' || slot === 'brows' ? faces[variant] : null)
    if (slot.startsWith('cap_')) {
      // Pulled down and over one ear, never dead level.
      const pivot = joint('head').add(new THREE.Vector3(0, 0.1, 0.02))
      geometry.translate(-pivot.x, -pivot.y, -pivot.z).rotateX(tilt[0]).rotateZ(tilt[1]).translate(pivot.x, pivot.y, pivot.z)
      paint(geometry, slot === 'cap_band' ? look.colour : hardware[slot] ?? look.cap)
      add('cap', geometry, capCloth)
    } else if (hardware[slot] != null) {
      paint(geometry, hardware[slot])
      add('hardware', geometry, trim)
    } else if (slot === 'jacket' || slot === 'wool_sleeves' || slot === 'wool' || slot === 'trousers' || slot === 'trim') {
      if (slot === 'trim') paint(geometry, 0xffffff)
      else fold(geometry, slot, points)
      const material = slots.get(slot)?.material ?? (slot === 'trousers' ? cloth('trousers', 'wool', look.legs[variant])
        : slot === 'trim' ? cloth('belt', 'leather', look.belt) : cloth(slot + '_' + team, look.top[variant], look.coat[variant]))
      add(slot, geometry, material)
    } else {
      if (slot === 'hair') {
        // The skin already paints a cropped head, and hair cards only showed a
        // hard cut edge. Women keep what hangs behind the ears.
        if (sex === 'male') continue
        const p = geometry.getAttribute('position'), index = geometry.index.array, kept = []
        for (let t = 0; t < index.length; t += 3) {
          const corners = [index[t], index[t + 1], index[t + 2]]
          if (!corners.some(i => p.getZ(i) > eye.z - 0.1 && p.getY(i) > eye.y - 0.06)) kept.push(...corners)
        }
        geometry.setIndex(kept)
      }
      if (slot === 'skin') {
        trimSkull(geometry, eye)
        weather(geometry, eye, variant, sex === 'male', Boolean(tilt))
        if (look.masked[variant]) add('mask', mask(geometry, eye), knit)
      }
      if (slots.has(slot)) { add(slot, geometry); continue }
      const material = mesh.material.clone()
      if (material.transparent) { material.transparent = false; material.alphaTest = 0.4; material.depthWrite = true }
      if (slot === 'skin') {
        material.vertexColors = true
        material.color.setRGB(...skins[variant])
        // Matte: any sheen under the lamps reads as wax.
        material.roughnessMap = null
        material.roughness = 1
        material.envMapIntensity = 0.15
        material.normalScale.setScalar(0.9)
      }
      if (slot === 'hair' || slot === 'brows') material.color.setRGB(...hairs[variant])
      // Eyes sit in the shade of the brim.
      if (slot === 'eyes' && tilt) material.color.multiplyScalar(0.55)
      if (slot === 'boots') {
        material.roughness = 0.8
        material.envMapIntensity = 0.3
        material.color.setRGB(...look.boots)
      }
      add(slot, geometry, material)
    }
  }
  // Company men wear leather gloves; strikers work bare-handed.
  const hands = handGeometry(sex, bones), gloved = look.outfit === 'coat'
  const flesh = new THREE.Color(0xb07a60).multiply(new THREE.Color(...skins[variant])).getHex()
  paint(hands, gloved ? 0x3a2a1e : flesh)
  add('hands', hands, new THREE.MeshStandardMaterial({
    name: gloved ? 'gloves' : 'bare hands', vertexColors: true, side: THREE.DoubleSide,
    ...(gloved ? fabric('leather') : { roughness: 0.95 }),
  }))
  const clothes = ['jacket', 'wool_sleeves', 'wool'].flatMap(slot => slots.get(slot)?.parts ?? [])
  for (const geometry of teamWool(clothes, bones, joint)) add('team', geometry, wool)
  for (const mesh of meshes) mesh.removeFromParent()
  // Armbands and scarf go into the wool they sit on: their glow moves to the vertices.
  const woollen = team === 'b' ? ['wool', 'wool_sleeves', 'trousers', 'mask']
    : look.top[variant] === 'wool' ? ['jacket', 'trousers', 'mask'] : ['trousers', 'mask']
  for (const name of [...woollen, 'team']) {
    for (const part of slots.get(name)?.parts ?? []) lit(part, 0.08, 0.45, name === 'team' ? wool.emissiveIntensity : 0)
  }
  join(slots, woollen[0], ...woollen.slice(1), 'team')
  const cloths = slots.get(woollen[0])
  cloths.material.userData.glows = true
  slots.delete(woollen[0])
  slots.set('team', cloths)
  if (team === 'b') join(slots, 'hands', 'trim')
  else if (look.top[variant] !== 'wool') join(slots, 'jacket', 'trim')
  const hang = (name, geometry, material) => {
    const mesh = new THREE.SkinnedMesh(geometry, material)
    mesh.name = 'human/' + name
    mesh.receiveShadow = true
    parent.add(mesh)
    mesh.bind(skeleton, bindMatrix)
    // Fixed bounds cover every pose, the fall included.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2)
    return mesh
  }
  const far = farGeometry(slots)
  for (const [slot, { material, parts }] of slots) {
    const mesh = hang(slot, mergeGeometries(parts), material)
    mesh.layers.set(layers.near)
    // Too small to see past these ranges.
    if (slot === 'brows') mesh.userData.within = 4.5
    if (slot === 'hardware') mesh.userData.within = 12
  }
  // Cloth needs the floor to leave the dark; faces and hair would look self-lit.
  for (const mesh of parent.children) {
    if (!(mesh instanceof THREE.SkinnedMesh)) continue
    const bare = /^human\/(skin|eyes|hair|brows)$/.test(mesh.name) || mesh.material.name === 'bare hands'
    lift(mesh.material, mesh.material.userData.glows ? null : bare ? 0.02 : 0.08, bare ? 0.1 : 0.45, bare)
  }
  // Starts in every view, so the loading screen compiles it; ranged() moves it.
  hang('far', far, farMaterial()).castShadow = true
  // Narrower and broader heads.
  skeleton.bones[bones.get('head')].scale.set(...[[1, 1, 1], [0.93, 1.03, 0.97], [1.05, 0.97, 1.02]][variant])
  return scene
}

function template(team, sex, variant) {
  const key = team + sex + variant
  if (!templates.has(key)) templates.set(key, build(team, sex, variant))
  return templates.get(key)
}

export function createHuman(team, sex, variant = 0) {
  return clone(template(team, sex, variant))
}
