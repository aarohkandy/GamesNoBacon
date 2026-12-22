// How a night-crew member looks: a kit human (public/models) or the old athlete rig if the file is bad,
// the tools they carry, and the poses the clips do not have. Directions are in body space: +x left, +z forward.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { retroShader } from './flash.js'
import { createAthlete } from './avatars.js'
import { makeLantern } from './lamps.js'

const steel = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: .36, metalness: .85 })
const rust = new THREE.MeshStandardMaterial({ color: 0x3a2318, roughness: .75, metalness: .4 })
const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: .7 })
const hide = new THREE.MeshStandardMaterial({ color: 0x2c1c11, roughness: .62, side: THREE.DoubleSide })
const maskShell = new THREE.MeshStandardMaterial({ color: 0x23291f, roughness: .42, metalness: .55, side: THREE.DoubleSide })
const visorGlass = new THREE.MeshStandardMaterial({ color: 0x07120d, roughness: .04, metalness: .9 })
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
  bag: () => group(mesh(new THREE.BoxGeometry(.3, .2, .13), hide, 0, -.17, 0),
    mesh(new THREE.TorusGeometry(.08, .012, 6, 16, Math.PI), hide, 0, -.07, 0))
}

// Welding mask: a hinged curved shield with a dark window. Built around the head's centre.
function weldingMask() {
  const shell = new THREE.CylinderGeometry(.135, .112, .3, 20, 1, true, -1.45, 2.9)
  return group(
    mesh(shell, maskShell),
    mesh(new THREE.SphereGeometry(.135, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .55, 1), maskShell, 0, .148, 0),
    mesh(new THREE.BoxGeometry(.125, .07, .02), maskShell, 0, .03, .132),
    mesh(new THREE.BoxGeometry(.1, .048, .012), visorGlass, 0, .03, .142),
    ...[-1, 1].map(s => mesh(new THREE.CylinderGeometry(.022, .022, .018, 10).rotateZ(Math.PI / 2), steel, s * .132, .02, .02)))
}
function apron() {
  const sheet = new THREE.CylinderGeometry(.2, .23, .74, 14, 1, true, -1.15, 2.3).scale(1, 1, .8)
  return group(mesh(sheet, hide, 0, -.22, 0), mesh(new THREE.BoxGeometry(.24, .2, .012), hide, 0, .23, .155),
    ...[-1, 1].map(s => mesh(new THREE.BoxGeometry(.03, .28, .012), hide, s * .1, .42, .13)))
}

// ---- kit humans ----
const files = ['work_male', 'work_female', 'coat_male', 'coat_female']
const kits = new Map()
export function loadBodies(base = '/models/') {
  if (typeof document === 'undefined') return Promise.resolve()
  const loader = new GLTFLoader()
  return Promise.all(files.map(name => kits.has(name) ? null : loader.loadAsync(base + name + '.glb')
    .then(gltf => kits.set(name, gltf), error => console.warn('crew body ' + name, error.message))))
}

const retroTape = shader => retroShader(shader)
/** @type {Record<string, any>} */
const looks = {
  prybar: { file: 'work_male', tool: 'prybar' },
  visor: { file: 'work_male', tool: 'hammer', mask: true, apron: true, scale: [1.1, 1.02, 1.1] },
  thrower: { file: 'work_female', tool: 'lantern' },
  stripped: { file: 'work_male', tool: 'pipe', bare: true },
  snuffer: { file: 'work_female', tool: 'pipe' },
  line: { file: 'work_male', tool: 'prybar' },
  torch: { file: 'work_female', tool: 'lantern' },
  child: { file: 'coat_female', scale: [.66, .64, .66], head: 1.24, hide: /^(cap_|belt_|coat_(buttons|belt))/ },
  oldman: { file: 'coat_male', scale: [.95, .94, .95], hide: /^(cap_badge|coat_buttons|belt_)/, hair: 0xb9bbbd },
  nurse: { file: 'coat_female', scale: [1, 1, 1], tool: 'bag', hide: /^(cap_badge|cap_visor|coat_buttons)/, cap: 0xd8dcd8 }
}

const v = () => new THREE.Vector3()
const from = v(), to = v(), want = v(), local = v()
const q = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), turn = new THREE.Quaternion()
const UP = v().set(0, 1, 0)

export function createBody(kind) {
  const look = looks[kind] || looks.prybar
  const root = new THREE.Group()
  root.name = 'crew ' + kind
  const tool = look.tool ? tools[look.tool]() : null
  if (tool) root.add(tool)
  const gltf = kits.get(look.file)
  if (!gltf) return fallback(kind, look, root, tool)

  const model = clone(gltf.scene)
  const materials = [], bones = {}
  const scale = look.scale || [1, 1, 1]
  model.scale.fromArray(scale)
  model.traverse((/** @type {any} */ node) => {
    if (node.isBone) bones[node.name] = node
    if (!node.isMesh) return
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
    } else if (!/skin|eyes|teeth|tongue|hair|brows|lashes/.test(material.name)) material.color.multiplyScalar(.6) // wet, dark wool and oilskin
    if (look.hair && /hair|brows/.test(material.name)) { material.map = null; material.color.set(look.hair) }
    if (look.cap && /cap_/.test(material.name)) { material.map = null; material.color.set(look.cap) }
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
  if (look.head) bones.head.scale.setScalar(look.head)

  const mixer = new THREE.AnimationMixer(model)
  const actions = Object.fromEntries(['idle', 'walk'].map(name => [name, mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name))]))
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
    actions.walk.timeScale = pose.speed / 1.3 || 1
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
    for (const [side, arm, weight] of [['r', pose.armR, pose.wR], ['l', pose.armL, pose.wL]]) {
      if (!arm) continue
      point('upperarm_' + side, 'lowerarm_' + side, arm[0], weight)
      point('lowerarm_' + side, 'hand_' + side, arm[1], weight)
    }
    root.updateMatrixWorld(true)
  }

  function hand(out) {
    const bone = bones.hand_r, tip = bones.middle_01_r
    bone.getWorldPosition(out)
    if (tip) out.lerp(tip.getWorldPosition(local), .8)
    return out
  }
  return {
    group: root, tool, hand, apply, fallback: false,
    fade(opacity) {
      for (const m of materials) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true } m.opacity = opacity }
    },
    dispose() { mixer.stopAllAction(); for (const m of materials) m.dispose() }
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
    group: root, tool, fallback: true,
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
