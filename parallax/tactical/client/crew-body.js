// How a night-crew member looks: a kit human (public/models) or the old athlete rig if the file is bad,
// the tools they carry, and the poses the clips do not have. Directions are in body space: +x left, +z forward.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { retroShader } from './flash.js'
import { createAthlete } from './avatars.js'
import { makeLantern } from './lamps.js'
import { lampLit } from './blackout-light.js'
import { loadMotion, motionClips } from './crew-motion.js'
import { mapId } from '../shared/arena.js'

const steel = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: .36, metalness: .85 })
const rust = new THREE.MeshStandardMaterial({ color: 0x3a2318, roughness: .75, metalness: .4 })
const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: .7 })
const hide = new THREE.MeshStandardMaterial({ color: 0x2c1c11, roughness: .62, side: THREE.DoubleSide })
const maskShell = new THREE.MeshStandardMaterial({ color: 0x23291f, roughness: .42, metalness: .55, side: THREE.DoubleSide })
const visorGlass = new THREE.MeshStandardMaterial({ color: 0x07120d, roughness: .04, metalness: .9 })
const canvasCloth = new THREE.MeshStandardMaterial({ color: 0x55543f, roughness: .78, side: THREE.DoubleSide })
const oilcloth = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: .46, side: THREE.DoubleSide })
const tin = new THREE.MeshStandardMaterial({ color: 0x8a8f91, roughness: .38, metalness: .8, side: THREE.DoubleSide })
const walnut = new THREE.MeshStandardMaterial({ color: 0x3b2012, roughness: .34 })
const dial = new THREE.MeshStandardMaterial({ color: 0xcbbf9d, roughness: .3 })
const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}
const group = (...children) => { const g = new THREE.Group(); g.add(...children); return g }
const tube = (points, radius, segments = 40) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, 8)

// Tools point along +y from the grip.
const tools = {
  prybar: () => group(
    mesh(tube([[0, -.16, 0], [0, .2, 0], [0, .56, 0], [0, .66, .025], [0, .69, .085], [0, .645, .125]], .019), steel),
    mesh(new THREE.BoxGeometry(.038, .08, .009), steel, 0, -.19, 0),
    mesh(new THREE.BoxGeometry(.042, .045, .016), rust, 0, .63, .133),
    mesh(new THREE.CylinderGeometry(.024, .024, .17, 10), rust, 0, -.02, 0)),
  hammer: () => group(
    mesh(new THREE.CylinderGeometry(.018, .023, .46, 8), wood, 0, .13, 0),
    mesh(new THREE.CylinderGeometry(.056, .056, .2, 8).rotateX(Math.PI / 2), steel, 0, .38, 0),
    mesh(new THREE.CylinderGeometry(.064, .064, .026, 8).rotateX(Math.PI / 2), rust, 0, .38, .09),
    mesh(new THREE.CylinderGeometry(.064, .064, .026, 8).rotateX(Math.PI / 2), rust, 0, .38, -.09)),
  pipe: () => group(
    mesh(new THREE.CylinderGeometry(.022, .022, .5, 10), rust, 0, .16, 0),
    mesh(new THREE.CylinderGeometry(.033, .033, .07, 8), rust, 0, .43, 0)),
  lantern: makeLantern,
  // A long pole with a brass cup at the end, for putting lamps out.
  snuffer: () => group(
    mesh(new THREE.CylinderGeometry(.014, .019, 2.3, 8), wood, 0, .8, 0),
    mesh(new THREE.ConeGeometry(.075, .15, 14, 1, true), maskShell, 0, 2.02, 0),
    mesh(new THREE.CylinderGeometry(.02, .02, .1, 8), rust, 0, 1.92, 0)),
  bag: () => group(mesh(new THREE.BoxGeometry(.3, .2, .13), hide, 0, -.17, 0),
    mesh(new THREE.TorusGeometry(.08, .012, 6, 16, Math.PI), hide, 0, -.07, 0))
}

// Welding mask: a hinged curved shield with a dark window. Built around the head's centre.
function weldingMask() {
  const shell = new THREE.CylinderGeometry(.132, .108, .23, 24, 1, true, -1.3, 2.6)
  return group(
    mesh(shell, maskShell),
    mesh(new THREE.TorusGeometry(.13, .009, 6, 32, 2.6).rotateX(Math.PI / 2).rotateY(-.27), steel, 0, .112, 0),
    mesh(new THREE.SphereGeometry(.128, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .7, 1), maskShell, 0, .07, -.02),
    mesh(new THREE.BoxGeometry(.125, .07, .02), maskShell, 0, .03, .132),
    mesh(new THREE.BoxGeometry(.1, .048, .012), visorGlass, 0, .03, .142),
    ...[-1, 1].map(s => mesh(new THREE.CylinderGeometry(.022, .022, .018, 10).rotateZ(Math.PI / 2), steel, s * .132, .02, .02)))
}
function apron() {
  const sheet = new THREE.CylinderGeometry(.2, .23, .74, 14, 1, true, -1.15, 2.3).scale(1, 1, .8)
  return group(mesh(sheet, hide, 0, -.22, 0), mesh(new THREE.BoxGeometry(.24, .2, .012), hide, 0, .23, .155),
    ...[-1, 1].map(s => mesh(new THREE.BoxGeometry(.03, .28, .012), hide, s * .1, .42, .13)))
}

// Worn or carried by one person, built around the bone that holds it.
const tinCup = () => group(
  mesh(new THREE.CylinderGeometry(.04, .034, .085, 18, 1, true), tin),
  mesh(new THREE.CircleGeometry(.034, 18).rotateX(-Math.PI / 2), tin, 0, -.041, 0),
  mesh(new THREE.TorusGeometry(.04, .004, 6, 24).rotateX(Math.PI / 2), tin, 0, .043, 0),
  mesh(new THREE.TorusGeometry(.024, .005, 6, 14, Math.PI * 1.3).rotateZ(-Math.PI * .65), tin, .048, 0, 0))
const clock = () => group(
  mesh(new THREE.BoxGeometry(.2, .15, .085), walnut),
  mesh(new THREE.CylinderGeometry(.1, .1, .086, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), walnut, 0, .072, 0),
  mesh(new THREE.TorusGeometry(.062, .006, 6, 28), tin, 0, .045, .046),
  mesh(new THREE.CircleGeometry(.06, 28), dial, 0, .045, .0455),
  mesh(new THREE.BoxGeometry(.004, .045, .002), steel, 0, .064, .048),
  mesh(new THREE.BoxGeometry(.03, .004, .002), steel, .012, .045, .048),
  mesh(new THREE.BoxGeometry(.22, .018, .1), walnut, 0, -.083, 0))
// A knitted watch cap, pulled down: ribbed, with a turned-up band. The kit heads need one, their hair
// stops short of the crown.
const knit = [0x1b222c, 0x2b2a28, 0x35201a, 0x6a221b].map(color => new THREE.MeshStandardMaterial({ color, roughness: .92 }))
function watchCap(width, depth, material) {
  const crown = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI * .5)
  const p = crown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = 1 + .022 * Math.sin(Math.atan2(z, x) * 20)
    // The slack of the crown slumps to the back.
    p.setXYZ(i, x * width * rib, y * .085 + Math.max(0, -z) * y * .03, z * depth * rib)
  }
  crown.computeVertexNormals()
  const band = new THREE.CylinderGeometry(1, 1.02, .034, 40, 1, true)
  const b = band.attributes.position
  for (let i = 0; i < b.count; i++) {
    const rib = 1.035 + .022 * Math.sin(Math.atan2(b.getZ(i), b.getX(i)) * 20)
    b.setXYZ(i, b.getX(i) * width * rib, b.getY(i) - .014, b.getZ(i) * depth * rib)
  }
  band.computeVertexNormals()
  return group(mesh(crown, material), mesh(band, material))
}
// An oilskin hood: open at the face, peaked at the back.
function hood() {
  const shell = new THREE.SphereGeometry(.16, 24, 16, Math.PI * .72, Math.PI * 1.56, 0, Math.PI * .72)
  const p = shell.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (z < 0) p.setZ(i, z * (1.1 + .5 * Math.max(0, y / .16)))
    p.setX(i, x * (1 + .03 * Math.sin(y * 90 + x * 40)))
  }
  shell.computeVertexNormals()
  const cape = new THREE.CylinderGeometry(.13, .3, .3, 22, 4, true)
  const c = cape.attributes.position
  for (let i = 0; i < c.count; i++) {
    const a = Math.atan2(c.getZ(i), c.getX(i)), low = .5 - c.getY(i) / .3
    const fold = 1 + .1 * low * Math.sin(a * 11)
    c.setXYZ(i, c.getX(i) * fold, c.getY(i) - low * .03 * Math.sin(a * 5), c.getZ(i) * fold * .72)
  }
  cape.computeVertexNormals()
  return group(mesh(shell, oilcloth, 0, .03, -.01), mesh(cape, oilcloth, 0, -.21, -.02))
}
// The tarpaulin three of them hold over their heads: sagging, creased, patched.
function tarpaulin() {
  const drape = (x, z) => -.08 * (1 - Math.cos(x * Math.PI / .82)) - Math.max(0, z - .32) * 1.7 - Math.max(0, Math.abs(x) - 1.02) * 1.4 +
    .02 * Math.sin(x * 9 + z * 4) + .012 * Math.sin(z * 17 - x * 5) + (z > .4 ? .035 * Math.sin(x * 13) : 0)
  const sheet = new THREE.PlaneGeometry(2.6, 1.5, 40, 24).rotateX(-Math.PI / 2)
  const p = sheet.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, drape(p.getX(i), p.getZ(i)))
  sheet.computeVertexNormals()
  const hem = z => mesh(tube(Array.from({ length: 21 }, (_, k) => {
    const x = -1.3 + k * 2.6 / 20
    return [x, drape(x, z), z]
  }), .016, 60), hide)
  return group(mesh(sheet, canvasCloth), hem(.75), hem(-.75))
}

// Carried and worn things stand in the same street light as the people: patched once, never twice.
let dressed = false
function dressWorn() {
  if (dressed || mapId !== 'ridge') return
  dressed = true
  for (const cloth of [canvasCloth, oilcloth, hide, maskShell, ...knit]) {
    cloth.onBeforeCompile = wool
    lampLit(cloth, { grime: false })
  }
  for (const hard of [steel, rust, wood, tin, walnut, dial]) lampLit(hard, { grime: false })
}

// ---- kit humans ----
const mirror = (/** @type {number[][]} */ [a, b]) => [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]]]
const files = ['work_male', 'work_female', 'coat_male', 'coat_female']
const kits = new Map()
// Captured walk and stance (public/motion). If they fail to load the bodies keep their built-in clips.
let captured = null
export function loadBodies(base = '/models/') {
  if (typeof document === 'undefined') return Promise.resolve()
  const loader = new GLTFLoader()
  const motion = captured ? null : loadMotion(new URL('../motion/', new URL(base, location.href)), ['idle_heavy', 'walk', 'walk_slow'])
    .then(lib => { captured = lib }, error => console.warn('crew motion', error.message))
  return Promise.all([motion, ...files.map(name => kits.has(name) ? null : loader.loadAsync(base + name + '.glb')
    .then(gltf => kits.set(name, gltf), error => console.warn('crew body ' + name, error.message)))])
}

// Readable before you fire, in any place, lit or not: the light you carry spills a little onto whoever
// is in front of you, tape throws some of it straight back, and wet oilskin keeps an edge of sky.
const show = (shader, glsl) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    {
      float gap = length(vViewPosition);
      float toEye = abs(dot(normal, normalize(vViewPosition)));
      // One side only, from the left at 45 degrees at any distance: brows, noses and folds keep their shape.
      float hand = max(dot(normal, normalize(normalize(vViewPosition) + vec3(-1., .2, 0.))), 0.);
      ${glsl}
    }
    #include <opaque_fragment>`)
}
const retroTape = shader => {
  retroShader(shader)
  show(shader, `outgoingLight += vec3(1., .78, .52) * (.022 + .16 * diffuseColor.rgb) * (.55 + .45 * toEye)
    // Real tape holds its shine across a street: a little more as the figure gets small.
    * (1. + 1.2 * smoothstep(8., 18., gap)) / (1. + gap * gap / 1600.);`)
}
// Cloth and skin also take the flash the way dark wool does (no tape glow), so a burst shows folds and
// faces instead of white paper.
const wool = shader => {
  retroShader(shader, '0.0')
  show(shader, `outgoingLight += diffuseColor.rgb * vec3(1., .74, .52) * .46 * hand * hand / (1. + gap * gap / 90.);
      float up = .5 + .5 * dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
      outgoingLight += vec3(.022, .03, .046) * pow(1. - toEye, 3.) * (.35 + up);`)
}

// The skin mesh runs down the chest in a bright V; below the chin it is a high wool collar instead.
function collared(material, limit) {
  // Crowd skin: mottled, a little ruddy, warm in the shade, so it is not one flat plastic colour.
  material.roughness = .68
  material.envMapIntensity = .4
  material.color.multiply(new THREE.Color(1, .93, .88))
  material.onBeforeCompile = shader => {
    wool(shader)
    // A uniform, not a number in the source: men and women share one compiled program.
    shader.uniforms.collarAt = { value: limit }
    shader.vertexShader = 'varying vec3 vSkin;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSkin = position;')
    shader.fragmentShader = 'uniform float collarAt;\nvarying vec3 vSkin;\nfloat n3(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.rgb *= .9 + .2 * n3(vSkin * 220.); diffuseColor.r *= 1. + .08 * n3(vSkin * 60.);
    if (vSkin.y < collarAt) diffuseColor.rgb = vec3(.011, .012, .015) * (.8 + .2 * step(.5, fract(vSkin.y * 90.)));`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.035, .008, .004);')
  }
  material.customProgramCacheKey = () => 'crew-skin'
}
// A painted steel hard hat, scuffed dark.
const paint = [0x4a3a12, 0x232a30, 0x4c2016].map(color => new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .35 }))
function helmet(width, depth, material) {
  const dome = new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(width * 1.08, .098, depth * 1.08)
  const brim = new THREE.CylinderGeometry(1, 1.04, .011, 30, 1, true).scale(width * 1.2, 1, depth * 1.28)
  const rib = new THREE.TorusGeometry(1, .09, 6, 24, Math.PI).rotateY(Math.PI / 2).scale(.1, .1, depth * 1.08)
  return group(mesh(dome, material), mesh(brim, material, 0, -.002, .008), mesh(rib, material))
}
// What they carry, so no two are the same outline.
const carried = [
  () => null,
  () => ({ bone: 'pelvis', at: [.21, -.05, -.02], object: group(mesh(new THREE.CylinderGeometry(.048, .048, .27, 16), paint[1]),
    mesh(new THREE.CylinderGeometry(.036, .036, .05, 16), steel, 0, .16, 0)) }),
  () => ({ bone: 'spine_02', at: [0, .02, -.19], tilt: .55, object: group(mesh(new THREE.ConeGeometry(.062, .78, 12), oilcloth, 0, -.02, 0),
    mesh(new THREE.TorusGeometry(.045, .013, 8, 14, Math.PI * 1.2), wood, .045, .42, 0)) }),
  () => ({ bone: 'pelvis', at: [-.23, -.03, .02], object: group(mesh(new THREE.BoxGeometry(.09, .22, .28), hide),
    mesh(new THREE.BoxGeometry(.1, .08, .29), hide, -.004, .085, 0)) })
]
const jackets = [[1, 1, 1], [.78, 1.02, .7], [1.45, .92, .6], [.7, .85, 1.3], [1.5, 1.45, 1.35]]

/** @type {Record<string, any>} */
const looks = {
  prybar: { file: 'work_male', tool: 'prybar', vary: true },
  visor: { file: 'work_male', knit: true, slow: true, tool: 'hammer', mask: true, apron: true, scale: [1.1, 1.02, 1.1] },
  thrower: { file: 'work_female', tool: 'lantern', vary: true },
  stripped: { file: 'work_male', tool: 'pipe', bare: true, knit: true },
  snuffer: { file: 'work_female', tool: 'snuffer', hood: true, scale: [1.05, 1.06, 1.05] },
  line: { file: 'work_male', knit: true },
  tarpline: { file: 'work_male' },
  torch: { file: 'work_female', tool: 'lantern', vary: true },
  child: { file: 'coat_female', scale: [.66, .64, .66], head: 1.24, hide: /^(cap_|belt_|coat_(buttons|belt))/, knit: 3, held: tinCup },
  oldman: { file: 'coat_male', scale: [.95, .94, .95], hide: /^(cap_badge|coat_buttons|belt_)/, hair: 0xb9bbbd, held: clock },
  nurse: { file: 'coat_female', scale: [1, 1, 1], tool: 'bag', hide: /^(cap_badge|cap_visor|coat_buttons)/, cap: 0xd8dcd8 }
}

const v = () => new THREE.Vector3()
const from = v(), to = v(), want = v(), local = v()
const q = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), turn = new THREE.Quaternion()
const UP = v().set(0, 1, 0), identity = new THREE.Quaternion()
let dealt = 0

export function createBody(kind, look = looks[kind] || looks.prybar) {
  if (kits.size) dressWorn()
  // 'tarpline' is the crew's three under one sheet; 'line' alone is one of them (the story's Marek).
  if (kind === 'tarpline' && kits.size) return tarpLine()
  const root = new THREE.Group()
  root.name = 'crew ' + kind
  const tool = look.tool ? tools[look.tool]() : null
  if (tool) root.add(tool)
  const gltf = kits.get(look.file)
  if (!gltf) return fallback(kind, look, root, tool)

  const model = clone(gltf.scene)
  const materials = [], bones = {}, morphs = []
  // Height, build, jacket, headgear and load are dealt round the crew, so neighbours differ.
  const deal = look.vary ? dealt++ : -1
  const build = deal < 0 ? [1, 1] : [[1, 1], [1.055, .95], [.94, 1.09], [1.02, 1.04], [.965, .93]][deal % 5]
  const scale = (look.scale || [1, 1, 1]).map((n, i) => n * build[i === 1 ? 0 : 1])
  const jacket = deal < 0 ? jackets[0] : jackets[deal % jackets.length]
  model.scale.fromArray(scale)
  // Where this head is: the face mesh gives the crown and nose, the hair the back and sides.
  const skull = { top: 0, nose: 0, wide: .085, back: -.05, front: .155 }
  const facing = /** @type {any} */ (gltf.scene.getObjectByName('body'))?.geometry.attributes.position
  const mop = /** @type {any} */ (gltf.scene.getObjectByName('hair'))?.geometry.attributes.position
  if (facing) {
    let out = -Infinity
    for (let i = 0; i < facing.count; i++) {
      skull.top = Math.max(skull.top, facing.getY(i))
      if (facing.getZ(i) > out) { out = facing.getZ(i); skull.nose = facing.getY(i) }
    }
  }
  if (mop) {
    let wide = 0, back = Infinity, front = -Infinity
    for (let i = 0; i < mop.count; i++) {
      if (mop.getY(i) < skull.top - .09) continue
      wide = Math.max(wide, Math.abs(mop.getX(i))); back = Math.min(back, mop.getZ(i)); front = Math.max(front, mop.getZ(i))
    }
    Object.assign(skull, { wide, back, front })
  }
  const under = knit[deal < 0 ? 0 : deal % 3]
  model.traverse((/** @type {any} */ node) => {
    if (node.isBone) bones[node.name] = node
    if (!node.isMesh) return
    if (node.morphTargetDictionary) morphs.push(node)
    node.frustumCulled = false
    node.castShadow = node.receiveShadow = true
    const tape = /tape/.test(node.name)
    node.visible = !(look.hide?.test(node.name) || (look.bare && tape))
    const material = node.material = node.material.clone()
    materials.push(material)
    if (tape) {
      material.color.multiplyScalar(.5)
      material.roughness = .45
      material.onBeforeCompile = retroTape
      material.customProgramCacheKey = () => 'crew-tape'
    } else {
      if (!/skin|eyes|teeth|tongue|hair|brows|lashes/.test(material.name)) {
        material.color.multiplyScalar(.45) // wet, dark wool and oilskin
        material.color.r *= jacket[0]; material.color.g *= jacket[1]; material.color.b *= jacket[2]
      }
      material.onBeforeCompile = wool
      material.customProgramCacheKey = () => 'crew-wool'
      // Hair cards with soft edges instead of saw teeth.
      if (/lashes/.test(material.name)) material.alphaToCoverage = true
      if (node.name === 'body' && skull.nose) collared(material, skull.nose - .36 * (skull.top - skull.nose))
      // No hair: what covers the back and sides of the head is the dark wool under the hat.
      if (node.name === 'hair') {
        material.map = material.alphaMap = material.normalMap = null
        material.alphaTest = 0; material.transparent = false; material.roughness = .95
        material.color.copy(under.color)
      }
    }
    if (look.hair && /brows/.test(material.name)) { material.map = null; material.color.set(look.hair) }
    if (look.cap && /cap_/.test(material.name)) { material.map = null; material.color.set(look.cap) }
    // The street's lamps are baked, not lights: without this a person is a black hole beside a lit wall.
    if (mapId === 'ridge') lampLit(material, { grime: false })
  })
  root.add(model)
  root.updateMatrixWorld(true)
  // Things worn are placed in the bind pose, then handed to their bone.
  const wear = (object, bone, x, y, z) => {
    bones[bone].getWorldPosition(object.position)
    object.position.x += x; object.position.y += y; object.position.z += z
    object.scale.fromArray(scale)
    root.add(object)
    object.updateMatrixWorld(true)
    bones[bone].attach(object)
  }
  if (look.mask) wear(weldingMask(), 'head', 0, .075, .035)
  if (look.apron) wear(apron(), 'spine_01', 0, -.02, .015)
  if (look.hood) wear(hood(), 'head', 0, .05, -.005)
  // Everybody wears something on their head.
  const gear = look.mask || look.hood ? 'knit' : deal < 0 ? (look.cap ? null : 'knit') : ['knit', 'helmet', 'hood', 'knit', 'helmet'][(deal * 3 + 1) % 5]
  if (gear && skull.top) {
    const size = (skull.top - skull.nose) / .178
    const head = bones.head.getWorldPosition(from)
    const wide = skull.wide + .006, depth = (skull.front - skull.back) / 2 + .006, z = (skull.front + skull.back) / 2 * scale[2] - head.z
    const crown = y => (skull.top - y * size) * scale[1] - head.y
    const cap = knit[typeof look.knit === 'number' ? look.knit : deal < 0 ? 0 : deal % 3]
    if (gear === 'helmet') wear(helmet(wide, depth, paint[deal % paint.length]), 'head', 0, crown(.07), z)
    else {
      wear(watchCap(wide, depth, cap), 'head', 0, crown(.07), z)
      if (gear === 'hood' && !look.hood) wear(hood(), 'head', 0, crown(.09), z - .045)
    }
    // A rolled collar gives the throat its edge.
    bones.neck_01.getWorldPosition(from)
    const chin = (skull.nose - .5 * (skull.top - skull.nose)) * scale[1]
    wear(mesh(new THREE.TorusGeometry(.066 * size, .024 * size, 10, 28).rotateX(Math.PI / 2 + .18), cap), 'neck_01', 0, chin - from.y, .045 - from.z)
  }
  if (deal >= 0) {
    const load = carried[(deal + 1) % carried.length]()
    if (load) {
      load.object.rotation.z = load.tilt || 0
      wear(load.object, load.bone, load.at[0], load.at[1], load.at[2])
    }
  }
  if (look.held) {
    // In the hands, wherever the cupped pose puts them.
    const held = look.held()
    held.traverse(n => { if (n.isMesh) n.castShadow = false })
    held.name = 'held'
    root.add(held)
  }
  if (look.head) bones.head.scale.setScalar(look.head)

  const mixer = new THREE.AnimationMixer(model)
  const clips = captured ? motionClips(model, captured) : gltf.animations
  const clip = name => THREE.AnimationClip.findByName(clips, name) || THREE.AnimationClip.findByName(gltf.animations, name)
  // Heavy men plod; the quick ones stride.
  const gait = clip(look.slow && captured ? 'walk_slow' : 'walk'), pace = /** @type {any} */ (gait.userData).speed || 1.3
  const actions = { idle: mixer.clipAction(clip(captured ? 'idle_heavy' : 'idle')), walk: mixer.clipAction(gait) }
  actions.idle.play(); actions.walk.play()
  mixer.setTime(Math.random() * 6)

  // Turn a bone so that it points at its child along `dir` (body space), by weight w.
  function point(bone, child, dir, w) {
    const b = bones[bone], c = bones[child]
    if (!b || !c || w <= 0) return
    b.updateWorldMatrix(true, false)
    c.updateWorldMatrix(false, false)
    from.setFromMatrixPosition(b.matrixWorld)
    to.setFromMatrixPosition(c.matrixWorld).sub(from).normalize()
    want.fromArray(dir).normalize().applyQuaternion(root.getWorldQuaternion(world))
    turn.setFromUnitVectors(to, want)
    b.getWorldQuaternion(q).premultiply(turn)
    b.parent.getWorldQuaternion(parent).invert()
    b.quaternion.slerp(q.premultiply(parent), Math.min(1, w))
  }

  // pose: { speed, drop (metres), spine, head, armR:[upper,lower], armL, legs:[thigh,calf], w: {arms, body}, toolDir }
  function apply(pose, dt) {
    const walking = Math.min(1, pose.speed / .5)
    actions.walk.setEffectiveWeight(walking)
    actions.idle.setEffectiveWeight(1 - walking)
    actions.walk.timeScale = pose.speed / pace || 1
    mixer.update(dt)
    model.position.y = -(pose.drop || 0) * scale[1]
    root.updateMatrixWorld(true)
    if (pose.spine) { point('spine_01', 'spine_02', pose.spine, pose.body); point('spine_02', 'spine_03', pose.spine, pose.body) }
    if (pose.head) point('neck_01', 'head', pose.head, pose.body)
    if (pose.legs) for (const [side, x] of /** @type {[string, number][]} */ ([['l', 1], ['r', -1]])) {
      const [thigh, calf] = /** @type {number[][]} */ (pose.legs)
      point('thigh_' + side, 'calf_' + side, [thigh[0] * x, thigh[1], thigh[2]], pose.body)
      point('calf_' + side, 'foot_' + side, [calf[0] * x, calf[1], calf[2]], pose.body)
      point('foot_' + side, 'ball_' + side, [0, -.45, 1], pose.body)
    }
    // Sitting: the hips go to the ground, whatever the clip left them at.
    const down = Math.min(1, ((pose.drop || 0) - .62) / .2)
    if (down > 0 && bones.pelvis) {
      root.updateMatrixWorld(true)
      from.setFromMatrixPosition(bones.pelvis.matrixWorld)
      model.position.y += (.16 * scale[1] - root.worldToLocal(from).y) * down
    }
    for (const [side, arm, weight] of [['r', pose.armR, pose.wR], ['l', pose.armL, pose.wL]]) {
      if (!arm) continue
      point('upperarm_' + side, 'lowerarm_' + side, arm[0], weight)
      point('lowerarm_' + side, 'hand_' + side, arm[1], weight)
    }
    root.updateMatrixWorld(true)
    const held = root.getObjectByName('held')
    // Only when the arms are posed to hold it: a standing crowd is not forty people with clocks.
    if (held) held.visible = (pose.wR || 0) > .5
    if (held?.visible) {
      bones.hand_r.getWorldPosition(from)
      bones.hand_l.getWorldPosition(to)
      // Between both hands when they are together, else in the left one (the right holds a lamp).
      const together = from.distanceTo(to) < .35
      root.worldToLocal(together ? from.add(to).multiplyScalar(.5) : from.copy(to))
      held.position.set(from.x, from.y + (together ? .02 : -.05), from.z + .06)
    }
    face(dt)
  }

  // Eyes and lids. Within 8 m they find the camera by themselves; a caller can override with
  // body.expression = { look (world point), blink 0..1, brow -1..1, mouth 0..1 }.
  const expression = {}
  const eyes = ['eye_L', 'eye_R'].map(name => bones[name]).filter(Boolean).map(bone => ({ bone, rest: bone.quaternion.clone() }))
  const seen = new THREE.Vector3()
  let watched = false, life = Math.random() * 4
  const every = 2.4 + Math.random() * 2.4
  model.traverse((/** @type {any} */ node) => {
    if (node.isMesh && /^eyes/.test(node.material.name)) node.onBeforeRender = (_r, _s, camera) => { camera.getWorldPosition(seen); watched = true }
  })
  const morph = (name, value) => {
    for (const m of morphs) {
      const i = m.morphTargetDictionary[name]
      if (i !== undefined) m.morphTargetInfluences[i] = value
    }
  }
  function face(dt) {
    life += dt
    const blink = Math.max(expression.blink || 0, life % every < .11 ? 1 : 0), brow = expression.brow || 0
    morph('blinkL', blink); morph('blinkR', blink)
    morph('browUp', Math.max(0, brow)); morph('browDown', Math.max(0, -brow))
    morph('jawOpen', expression.mouth || 0)
    let look = expression.look
    if (look === undefined && watched) {
      bones.head.getWorldPosition(from)
      if (from.distanceTo(seen) < 8) look = seen
    }
    for (const { bone, rest } of eyes) {
      bone.quaternion.copy(rest)
      if (!look) continue
      bone.updateWorldMatrix(true, false)
      bone.getWorldPosition(from)
      bone.getWorldQuaternion(q)
      to.set(0, 1, 0).applyQuaternion(q)
      want.copy(look).sub(from).normalize()
      const angle = to.angleTo(want)
      // A few degrees of eye, never a rolled one.
      if (angle > .9 || angle < 1e-3) continue
      turn.setFromUnitVectors(to, want)
      if (angle > .3) turn.slerp(identity, 1 - .3 / angle)
      q.premultiply(turn)
      bone.parent.getWorldQuaternion(parent).invert()
      bone.quaternion.copy(q.premultiply(parent))
    }
  }

  function hand(out) {
    const bone = bones.hand_r, tip = bones.middle_01_r
    bone.getWorldPosition(out)
    if (tip) out.lerp(tip.getWorldPosition(local), .8)
    return out
  }
  return {
    group: root, tool, hand, apply, expression, fallback: false, head: out => bones.head.getWorldPosition(out),
    fade(opacity) {
      for (const m of materials) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true } m.opacity = opacity }
    },
    dispose() { mixer.stopAllAction(); for (const m of materials) m.dispose() }
  }
}

// Three neighbours shoulder to shoulder under one tarpaulin: one body to the crew, three to the eye.
function tarpLine() {
  const root = new THREE.Group()
  root.name = 'crew line'
  const three = ['work_male', 'work_female', 'work_male'].map((file, i) => {
    const body = createBody('bearer', { file, knit: file === 'work_male' })
    body.group.position.set((i - 1) * .82, 0, i === 1 ? .04 : -.02)
    body.group.scale.setScalar([1.02, .97, .99][i])
    root.add(body.group)
    return body
  })
  const tarp = tarpaulin()
  tarp.name = 'tarp'
  tarp.position.set(0, 1.97, .08)
  root.add(tarp)
  const hold = [[-.2, .55, .35], [.05, 1, .1]]
  return {
    group: root, tool: null, fallback: false,
    hand: out => root.localToWorld(out.set(0, 1.9, .5)),
    head: out => root.localToWorld(out.set(0, 1.62, .1)),
    expression: {},
    apply(pose, dt) {
      const down = (pose.drop || 0) > .1
      three.forEach((body, i) => body.apply({ ...pose, ...(down || pose.wR > .6 && pose.body > .6 ? {} : {
        armR: hold, armL: mirror(hold), wR: 1, wL: 1 }) }, dt * (1 + i * .07)))
      // Let go and the sheet comes down over their knees.
      tarp.position.y += (Math.max(.06, down ? .1 : 1.97) - tarp.position.y) * Math.min(1, dt * 6)
      tarp.position.z += ((down ? .75 : .08) - tarp.position.z) * Math.min(1, dt * 6)
      tarp.rotation.x += ((down ? .2 : 0) - tarp.rotation.x) * Math.min(1, dt * 6)
    },
    fade(opacity) {
      three.forEach(b => b.fade(opacity))
      tarp.visible = opacity > .35
    },
    dispose() { three.forEach(b => b.dispose()) }
  }
}

// The athlete rig faces -z and poses itself; it only walks, crouches and aims.
function fallback(kind, look, root, tool) {
  const athlete = createAthlete('a', () => new THREE.Group(), kind.length)
  athlete.group.rotation.y = Math.PI
  root.add(athlete.group)
  if (look.mask) { const m = weldingMask(); m.position.set(0, 1.62, .04); root.add(m) }
  if (look.scale) athlete.group.scale.fromArray(look.scale)
  return {
    group: root, tool, fallback: true, expression: {}, head: out => root.localToWorld(out.set(0, 1.6, 0)),
    hand: out => root.localToWorld(out.set(-.28, 1, .2)),
    apply(pose, dt) {
      athlete.update({ alive: true, speed: pose.speed, crouch: (pose.drop || 0) > .1 }, dt)
      root.updateMatrixWorld(true)
      if (tool && (pose.wR ?? 0) > .5 && pose.armR[0][1] > .3) root.localToWorld(tool.position.set(0, 0, 0))
    },
    fade: opacity => { athlete.group.visible = opacity > .5 },
    dispose: () => athlete.dispose()
  }
}

// Put the tool in the hand, pointing along `dir` (body space).
export function holdTool(body, dir, ease = 1) {
  if (!body.tool) return
  body.hand(local)
  body.group.worldToLocal(local)
  body.tool.position.copy(local)
  q.setFromUnitVectors(UP, want.fromArray(dir).normalize())
  body.tool.quaternion.slerp(q, ease)
}
