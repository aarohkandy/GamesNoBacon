// Blackwater first person: the period gun held by real hands, with draw, recoil, bolt
// cycle, magazine change, inspecting, wire work, flash, smoke and ejected brass.
import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { createFlashGate } from './flash.js'
import { createKick } from './shot-kick.js'
import { Build } from './weapon-guns.js'
import { createRealGun, whenLoaded, COACH_HINGE } from './weapon-assets.js'
import { createArms, createPose, surface, packPose, unpackPose } from './weapon-arms.js'
import grips from './weapon-grips.js'
import { sideOf } from './avatars.js'
import { createCableWork } from './boy-hands.js'
import { dressPistol, endGrip } from './weapon-surfaces.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const window4 = (x, a, b, c, d) => smoothstep(x, a, b) * (1 - smoothstep(x, c, d))

// hip: carried position. eye: rear sight distance when aiming. kick: metres
// back, radians up, decay. grip: firing hand [y, z]. trigger: [y, z]. fore: z of the
// support hand under the stock, or `front` for a second grip [y, z]. wrap: how the firing hand
// lies, [fingers x, fingers y, palm y, knuckle x, y, z], searched per gun so the last three
// fingers close round it; laid along the stock they stuck out in the air beside it.
const poses = {
  // the pistol is held in two hands, near the eye; `size` is its scale against the hands, and the
  // shoulders sit higher than under a long gun, so that both sleeves run off the screen thick
  pulse: { hip: [0.104, -0.09, -0.445], eye: 0.47, size: 1.28, floor: -0.052, pistol: true, turn: 0.15, shoulders: [[0.27, -0.37, -0.02], [-0.2, -0.43, -0.08]], kick: [0.035, 0.17, 15], travel: 0.04, grip: [-0.091, 0.105], trigger: [-0.046, 0.055], wrap: [0.02, -0.15, -0.05, 0.018, 0.02, 0.014] },
  gust: { hip: [0.17, -0.16, -0.57], eye: 0.3, kick: [0.022, 0.05, 20], travel: 0.045, grip: [-0.07, 0.108], trigger: [-0.036, 0.053], wrap: [-0.3, 0.12, -0.05, 0.03, 0.012, -0.032], front: [-0.058, -0.152] },
  vector: { hip: [0.18, -0.17, -0.55], eye: 0.34, kick: [0.036, 0.075, 17], travel: 0.048, grip: [-0.066, 0.112], trigger: [-0.052, 0.05], wrap: [-0.3, 0.12, -0.05, 0.03, 0.012, -0.024], fore: -0.2 },
  prism: { hip: [0.18, -0.17, -0.57], eye: 0.2, kick: [0.085, 0.16, 8], travel: 0, grip: [-0.062, 0.122], trigger: [-0.05, 0.06], wrap: [-0.3, 0.12, -0.05, 0.03, 0.012, -0.032], fore: -0.23 },
  coach: { hip: [0.18, -0.17, -0.55], eye: 0.3, kick: [0.1, 0.2, 8], travel: 0, grip: [-0.058, 0.122], trigger: [-0.042, 0.06], wrap: [-0.3, 0.12, -0.05, 0.03, 0.012, -0.032], fore: -0.19 },
}
// Where each gun's working parts are, measured on the models.
const guns = {
  pulse: { muzzle: [0, 0.0038, -0.1], sight: 0.0251, rear: 0.128, port: [0.018, 0.01, 0.013] },
  gust: { muzzle: [0, 0.0245, -0.39], sight: 0.055, rear: 0.085, port: [0.024, 0.02, -0.01] },
  vector: { muzzle: [0, 0.0045, -0.514], sight: 0.031, rear: 0.052, port: [0.022, 0.012, -0.01] },
  prism: { muzzle: [0, 0.0065, -0.758], sight: 0.048, rear: -0.06, port: [0.024, 0.012, -0.02] },
  coach: { muzzle: [0, 0.02, -0.534], sight: 0.038, rear: 0.009, port: [0, 0.035, 0.02] },
}
const THUMB = [[-0.82, 0.45, -0.34], [-0.1, -0.02, -1], [0.14, -0.2, -0.97]]
// a pistol's grip is thin and short: the thumb goes round behind it and lies along the near face
const PISTOL_THUMB = [[-0.9, 0.15, -0.2], [-0.7, -0.2, -0.68], [0.18, -0.35, -0.92]]
const mirror = list => list.map(([x, y, z]) => [-x, y, z])

// The hands of one person on one gun: trigger hand, support hand, and the hand on the magazine.
// Finding them takes seconds of searching, so the game reads the answers from weapon-grips.js.
const hold = (arms, kind, id) => Object.fromEntries(Object.entries(grips[kind][id])
  .map(([name, numbers]) => [name, unpackPose(arms.sides[name === 'right' ? 'R' : 'L'], numbers)]))

// A gun as the player holds it: the pistol scaled up in the hand, its grain and steel brought out.
function makeGun(id) {
  const gun = createRealGun(id, guns[id]), size = poses[id].size
  if (size) whenLoaded(() => dressPistol(gun.model, size))
  return gun
}

/** Searches out every grip, for scripts/bake-grips.js and the test that keeps its table honest. */
export function solveGrips() {
  return Object.fromEntries(['striker', 'company'].map(kind => {
    const arms = createArms(kind, new THREE.Group())
    return [kind, Object.fromEntries(Object.keys(poses).map(id => [id, Object.fromEntries(
      Object.entries(solveHold(arms, id, makeGun(id))).map(([name, pose]) => [name, packPose(pose)]))]))]
  }))
}

function solveHold(arms, id, gun) {
  const spec = poses[id]
  const meshes = []
  gun.model.updateMatrixWorld(true)
  for (const part of [gun.model.children.filter(o => o instanceof THREE.Group), [gun.model]].flat()) {
    part.traverse(o => { if (o instanceof THREE.Mesh && o.name !== 'muzzleFlash' && o.parent !== gun.mag && o.geometry.getAttribute('position')) meshes.push(o) })
  }
  const touch = surface(meshes.filter(m => !(m.material instanceof THREE.MeshBasicMaterial)))
  const [gy, gz] = spec.grip, [ty, tz] = spec.trigger
  const [fx, fy, py, kx, ky, kz] = spec.wrap
  const right = createPose(arms.sides.R, {
    knuckle: [kx, gy + ky, gz + kz], forward: [fx, fy, -1], palm: [-1, py, 0.1],
    thumb: spec.pistol ? PISTOL_THUMB : THUMB, touch, trigger: [0, ty + 0.002, tz - 0.004], press: 7
  })
  let left
  if (spec.pistol) {
    // The support hand closes over the firing hand's fingers from the near side, thumb forward.
    left = createPose(arms.sides.L, {
      knuckle: [-0.019, gy - 0.002, gz - 0.026], forward: [0.62, -0.3, -0.72], palm: [0.75, 0.45, 0.45],
      thumb: [[0.55, 0.2, -0.8], [0.3, -0.02, -0.95], [0.15, -0.05, -1]], curl: [[34, 46, 30], [42, 52, 34], [46, 56, 36], [50, 58, 38]]
    })
  } else if (spec.front) {
    const [fy, fz] = spec.front
    left = createPose(arms.sides.L, {
      knuckle: [-0.03, fy + 0.012, fz - 0.028], forward: [0.3, 0.1, -1], palm: [1, -0.05, 0.1], thumb: mirror(THUMB), touch
    })
  } else {
    // Measure the fore-end where the hand goes, and cup it from below.
    const z = spec.fore ?? gz
    let low = -0.025, high = 0.015, wide = 0.018
    for (let y = -0.12; y <= 0.08; y += 0.004) if (touch(new THREE.Vector3(0, y, z), 0.005)) { low = y; break }
    for (let y = 0.08; y >= -0.12; y -= 0.004) if (touch(new THREE.Vector3(0, y, z), 0.005)) { high = y; break }
    left = createPose(arms.sides.L, {
      knuckle: [wide + 0.012, Math.min(low - 0.008, high - 0.068), z - 0.008], forward: [1, 0.16, -0.5], palm: [-0.4, 1, 0.05],
      thumb: [[-0.3, 0.7, -0.65], [0.0, 0.4, -0.92], [0.2, 0.2, -0.96]], touch
    })
  }
  const box = new THREE.Box3().setFromObject(gun.mag)
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.01, -0.1, 0), new THREE.Vector3(0.01, 0, 0.04))
  const mz = (box.min.z + box.max.z) / 2
  const magazine = createPose(arms.sides.L, {
    knuckle: [0.018, box.min.y - 0.012, mz - 0.01], forward: [0.75, 0.25, -0.6], palm: [-0.15, 1, 0.05],
    thumb: spec.pistol ? [[0.1, 0.55, -0.83], [0.55, 0.4, -0.73], [0.8, 0.25, -0.55]] : [[-0.3, 0.8, -0.5], [0, 0.9, -0.45], [0.1, 0.9, -0.4]],
    // a pistol's magazine is a small thing: the hand closes round it, or it hangs open beside the gun
    curl: spec.pistol ? [[30, 46, 34], [52, 70, 50], [60, 76, 54], [64, 80, 56]] : [[24, 34, 30]]
  })
  return { right, left, magazine }
}

// Hands at the wire set, in view space: palms down, one pinching the lead, one on the terminal.
function wireWork(arms) {
  return {
    right: createPose(arms.sides.R, {
      knuckle: [0.085, -0.2, -0.46], forward: [-0.35, -0.3, -0.9], palm: [-0.35, -0.93, 0.1],
      thumb: [[-0.7, -0.4, -0.6], [-0.4, -0.5, -0.75], [-0.3, -0.6, -0.75]], curl: [[35, 40, 30], [55, 60, 40], [65, 70, 45], [70, 75, 45]]
    }),
    left: createPose(arms.sides.L, {
      knuckle: [-0.07, -0.21, -0.47], forward: [0.4, -0.25, -0.88], palm: [0.35, -0.93, 0.1],
      thumb: [[0.7, -0.4, -0.6], [0.4, -0.5, -0.75], [0.3, -0.6, -0.75]], curl: [[25, 35, 25], [40, 50, 35], [55, 60, 40], [60, 65, 45]]
    })
  }
}

// Dead: the left hand lies open on the setts, palm up, the fingers slack.
const limpHand = arms => createPose(arms.sides.L, {
  // render.js turns the whole rig when he is down: this is where it lands left of the gun, in frame.
  knuckle: [0.02, -0.14, -0.56], forward: [0.5, -0.2, -0.84], palm: [0.1, 0.9, 0.42],
  thumb: [[-0.6, 0.3, -0.74], [-0.25, 0.4, -0.88], [0, 0.42, -0.9]], curl: [[10, 16, 12], [16, 24, 18], [24, 32, 24], [32, 38, 28]]
})
// Where the gun comes to rest beside him: on its side, across, low to the right.
const LAIN = new THREE.Vector3(0.27, -0.3, -0.6)
const LAIN_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, 1.15, 1.45, 'YXZ'))

// What the hands work with: the field wire being joined or cut, and the linesman's cutters.
function wireTools() {
  const group = new THREE.Group()
  group.name = 'Wire in hand'
  group.visible = false
  const v = (x, y, z) => new THREE.Vector3(x, y, z)
  const tube = (points, radius, material) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, radius, 7), material)
    group.add(mesh)
    return mesh
  }
  const rubber = new THREE.MeshStandardMaterial({ color: 0x5a1d14, roughness: .62 })
  const copper = new THREE.MeshStandardMaterial({ color: 0xc07a48, roughness: .34, metalness: .85 })
  const steel = new THREE.MeshStandardMaterial({ color: 0x8b9095, roughness: .3, metalness: .9 })
  const grip = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: .55 })
  // Insulated twin lead: up from the set, through the left fingers, across to the right.
  const run = [v(-.2, -.44, -.5), v(-.1, -.28, -.52), v(-.047, -.224, -.53), v(0, -.245, -.55), v(.043, -.222, -.53), v(.09, -.27, -.56), v(.14, -.44, -.62)]
  tube(run, .0042, rubber)
  tube(run.map(p => p.clone().add(v(.004, -.01, .004))), .0034, grip)
  // Bared ends twisted at the join.
  tube(Array.from({ length: 24 }, (_, i) => v(-.022 + i * .0019, -.233 - .011 * Math.sin(i / 23 * Math.PI) + .0022 * Math.sin(i * 1.7), -.541 + .0022 * Math.cos(i * 1.7))), .0017, copper)
  const cutters = new THREE.Group()
  for (const side of [-1, 1]) {
    const half = new THREE.Group()
    const jaw = new THREE.Shape()
    jaw.moveTo(0, -.004)
    jaw.lineTo(.012, -.009)
    jaw.lineTo(.04, -.002)
    jaw.lineTo(.043, .001)
    jaw.lineTo(0, .002)
    const head = new THREE.Mesh(new THREE.ExtrudeGeometry(jaw, { depth: .007, bevelEnabled: true, bevelSize: .0012, bevelThickness: .0012, bevelSegments: 1 }), steel)
    head.scale.y = side
    head.position.z = side * .001 - .0035
    half.add(head)
    const handle = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, -.002 * side, 0), v(-.03, -.012 * side, 0), v(-.07, -.021 * side, 0), v(-.115, -.017 * side, 0)]), 18, .0052, 8), grip)
    half.add(handle)
    half.rotation.z = -side * .13
    cutters.add(half)
  }
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(.0042, .0042, .013, 12).rotateX(Math.PI / 2), steel)
  cutters.add(pivot)
  cutters.position.set(.04, -.215, -.535)
  // Jaws toward the join, flat side half turned to the eye.
  cutters.rotation.set(-.85, 0, Math.PI + .18)
  cutters.scale.setScalar(1.15)
  group.add(cutters)
  return { group, cutters }
}

function alphaTexture(size, paint) {
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = paint((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
    pixels.set([r, g, b, clamp(a, 0, 1) * 255], (y * size + x) * 4)
  }
  const t = new THREE.DataTexture(pixels, size, size)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// Ragged star of burning gas seen down the barrel, and a tongue seen side on.
export function flashTextures() {
  const hot = k => [255, 160 + 95 * k, 60 + 180 * k * k]
  return {
    star: alphaTexture(128, (x, y) => {
      const a = Math.atan2(y, x), d = Math.hypot(x, y)
      const reach = 0.42 + 0.3 * Math.max(0, Math.sin(a * 3 + 1)) ** 4 + 0.22 * Math.max(0, Math.sin(a * 7)) ** 6
      const k = clamp(1 - d / reach, 0, 1)
      return [...hot(k), k * 1.7]
    }),
    tongue: alphaTexture(128, (x, y) => {
      const t = (x + 1) / 2
      const width = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.6) * (1 - 0.6 * t) * (1 + 0.25 * Math.sin(t * 23))
      const k = clamp(1 - Math.abs(y) / Math.max(0.02, width), 0, 1) * (1 - t * t)
      return [...hot(k), k * 1.5]
    }),
  }
}

export function puffTexture() {
  return alphaTexture(64, (x, y) => {
    const d = Math.hypot(x, y)
    const churn = 0.75 + 0.25 * Math.sin(x * 9 + 3 * Math.sin(y * 7)) * Math.cos(y * 11 + x * 4)
    return [255, 255, 255, (1 - smoothstep(d, 0.1, 1)) * churn]
  })
}

function muzzleFlash() {
  const { star, tongue } = flashTextures()
  const additive = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })
  const group = new THREE.Group()
  group.name = 'muzzleFlash'
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), additive(star))
  const side = additive(tongue)
  for (const roll of [0, Math.PI / 2]) {
    const geometry = new THREE.PlaneGeometry(0.4, 0.17)
    geometry.translate(0.2, 0, 0)
    geometry.rotateY(Math.PI / 2)
    geometry.rotateZ(roll)
    group.add(new THREE.Mesh(geometry, side))
  }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), additive(puffTexture()))
  halo.material.color.setRGB(1, 0.42, 0.12)
  halo.material.opacity = 0.35
  group.add(front, halo)
  group.visible = false
  return group
}

// Looking through the brass telescope: black surround, soft rim, post reticle.
function scopeView() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { opacity: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy / .0697; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float opacity; varying vec2 p;
      void main(){
        float d = length(p);
        float dark = smoothstep(.8, 1.0, d);
        vec3 c = vec3(.012,.01,.009);
        float post = (1. - smoothstep(.009,.014,abs(p.x))) * step(p.y,-.07);
        float bars = (1. - smoothstep(.006,.01,abs(p.y))) * step(.16,abs(p.x));
        float rim = smoothstep(1.015,1.03,d) * (1. - smoothstep(1.045,1.09,d));
        c += vec3(.16,.11,.05) * rim;
        c += vec3(.02,.045,.06) * smoothstep(.6,.98,d) * (1. - smoothstep(.98,1.,d));
        gl_FragColor = vec4(c, max(dark, max(post,bars)*.92) * opacity);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), material)
  mesh.position.z = -0.1
  mesh.renderOrder = 10
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}

export function casingGeometry(length = 0.028, radius = 0.0056) {
  const b = new Build()
  b.turn('brass', [[0, 0], [0, radius * 1.1], [0.002, radius * 1.1], [0.0025, radius], [length * 0.7, radius], [length * 0.8, radius * 0.78], [length, radius * 0.78], [length, 0.001]], 0, 0, 10)
  return /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>} */ (b.build('casing').children[0])
}

export function createPeriodView(camera) {
  const kick = createKick()
  const group = new THREE.Group()
  group.name = 'First person'
  camera.add(group)
  const mount = new THREE.Group()
  mount.name = 'Carry'
  group.add(mount)
  const flash = muzzleFlash()
  const front = flash.children.at(-2)
  const gate = createFlashGate()
  let glaring = false, clock = 0
  const glare = new THREE.PointLight(0xffa451, 0, 2.2, 2)
  // Named, so the sweep that takes stray studio lamps out of the hand scene leaves it: losing it
  // would change the light count and relink every hand and gun material mid-match.
  glare.name = 'Muzzle glare'
  group.add(glare)
  // Cold sky from above left and fire bounce from below keep the steel legible.
  const edge = new THREE.PointLight(0xa9c4ff, 0.8, 3, 2)
  edge.position.set(-0.45, 0.25, -0.55)
  const bounce = new THREE.PointLight(0xffc486, 0.2, 3, 2)
  bounce.position.set(0.55, -0.05, -0.75)
  // A soft key over the shoulder models the knuckles and the receiver flats.
  const key = new THREE.PointLight(0xd6dcf5, 0.6, 2, 2)
  key.position.set(-0.12, 0.2, -0.08)
  group.add(edge, bounce, key)
  const scope = scopeView()
  group.add(scope)
  const tools = wireTools()
  const cable = createCableWork()
  group.add(tools.group, cable.group)
  const rack = new Map()
  // Every gun and both pairs of arms are built at load, never mid-match.
  const people = {}
  whenLoaded(() => {
    for (const [side, kind] of [['strikers', 'striker'], ['company', 'company']]) {
      const arms = createArms(kind, group)
      const holds = {}
      for (const id in poses) holds[id] = hold(arms, kind, id)
      arms.group.visible = side === 'strikers'
      people[side] = { arms, holds, work: wireWork(arms), cut: cable.poses(arms), limp: limpHand(arms) }
    }
  })
  function take(id) {
    if (!rack.has(id)) {
      const gun = makeGun(id), floor = poses[id].floor
      if (floor) whenLoaded(() => gun.whole = endGrip(gun.model, floor))
      gun.model.visible = false
      mount.add(gun.model)
      rack.set(id, { gun, pose: poses[id] })
    }
    return rack.get(id)
  }
  for (const id in poses) take(id)

  const casingSource = casingGeometry()
  const hot = casingSource.material.clone()
  hot.emissive.setHex(0x4a2e0a)
  const casings = new THREE.InstancedMesh(casingSource.geometry, hot, 12)
  casings.frustumCulled = false
  group.add(casings)
  const shells = Array.from({ length: 12 }, () => ({ age: 9, brief: false, position: new THREE.Vector3(), velocity: new THREE.Vector3(), spin: new THREE.Euler(), rate: 0 }))
  let nextShell = 0

  const haze = puffTexture()
  const wisps = Array.from({ length: 14 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, color: 0x9a9690, transparent: true, depthWrite: false, opacity: 0 }))
    sprite.visible = false
    group.add(sprite)
    return { sprite, age: 9, velocity: new THREE.Vector3(), strength: 0 }
  })
  let nextWisp = 0

  const dummy = new THREE.Object3D()
  const rp = new THREE.Vector3(), lp = new THREE.Vector3(), mp = new THREE.Vector3(), wp = new THREE.Vector3()
  const rq = new THREE.Quaternion(), lq = new THREE.Quaternion(), mq = new THREE.Quaternion()
  let still = 0, inspect = 0
  let time = 0, stride = 0, motion = 0, focus = 0, draw = 1, link = 0
  let horizontal = 0, vertical = 0, lateral = 0, drift = 0, falling = 0, airborne = false, landing = 1, strength = 0, pace = 0
  let warm = 4, activeId, current, lastOwner, lastShot, previousAge = 10, age = 10, ejected = true, heat = 0

  function equip(id) {
    if (current) current.gun.model.visible = false
    current = take(id)
    current.gun.model.visible = true
    current.gun.model.add(flash)
    flash.position.fromArray(current.gun.muzzle)
    draw = activeId ? 1 : 0
    activeId = id
  }

  function eject(gun) {
    const shell = shells[nextShell++ % shells.length]
    shell.age = 0
    shell.brief = activeId !== 'coach'
    shell.position.fromArray(gun.port).applyQuaternion(mount.quaternion).add(mount.position)
    shell.velocity.set(0.75 + Math.random() * 0.35, 0.55 + Math.random() * 0.3, 0.05 + Math.random() * 0.25)
    shell.spin.set(Math.PI / 2, Math.random(), 0)
    shell.rate = 14 + Math.random() * 16
  }

  function smoke(gun, amount) {
    const wisp = wisps[nextWisp++ % wisps.length]
    wisp.age = 0
    wisp.strength = amount
    wisp.sprite.position.fromArray(gun.muzzle).applyQuaternion(mount.quaternion).add(mount.position)
    wisp.velocity.set((Math.random() - 0.5) * 0.05, 0.07 + Math.random() * 0.05, -0.12 - Math.random() * 0.08)
    wisp.sprite.material.rotation = Math.random() * 6
  }

  // A pose held in gun space, carried by the gun and nudged by `x, y, z` in gun space.
  function carried(pose, x, y, z, position, quaternion) {
    position.copy(pose.position).add(wp.set(x, y, z)).applyQuaternion(mount.quaternion).add(mount.position)
    quaternion.copy(mount.quaternion).multiply(pose.quaternion)
  }

  // Barrels and shells tip about the hinge pin; spent shells fly, fresh ones slide in.
  function breakOpen(gun, open, out) {
    const angle = -0.62 * open, [hy, hz] = COACH_HINGE
    const y = hy - (hy * Math.cos(angle) - hz * Math.sin(angle))
    const z = hz - (hy * Math.sin(angle) + hz * Math.cos(angle))
    for (const part of [gun.moving, gun.mag]) {
      part.rotation.set(angle, 0, 0)
      part.position.set(0, y, z)
    }
    // Slide along the tipped barrel axis, out of the breech and back.
    gun.mag.position.y -= Math.sin(angle) * 0.11 * out
    gun.mag.position.z += Math.cos(angle) * 0.11 * out
    if (open > 0.8 && !ejected) { eject(gun); eject(gun); ejected = true }
    if (!open) ejected = false
  }

  function update(state, dt) {
    const step = clamp(dt, 0, 0.1)
    clock += step
    time = state.time ?? time + step
    const id = state.gun ?? 'pulse'
    const changed = id !== activeId
    if (changed) equip(id)
    const newOwner = state.id !== lastOwner
    if (newOwner) {
      lastOwner = state.id
      lateral = drift = falling = strength = horizontal = vertical = 0
      pace = (state.vx ?? 0) * -Math.sin(state.yaw ?? 0) + (state.vz ?? 0) * -Math.cos(state.yaw ?? 0)
      airborne = false
      focus = state.aim ? 1 : 0
      draw = 0
    }
    const { gun, pose } = current
    const team = state.team === 'b' ? 'b' : 'a'

    const speed = clamp(state.speed ?? 0, 0, 6)
    const timing = state.reloadTime || GEAR[id].reload
    const reload = state.reload > 0 ? clamp(1 - state.reload / timing, 0, 1) : 0
    const progress = clamp(state.interact ?? 0, 0, 1)
    const snapshotAge = Math.max(0, state.fireAge ?? 10)
    const restarted = newOwner || changed || state.lastShot !== lastShot || snapshotAge < previousAge
    const before = age
    age = restarted ? snapshotAge : Math.max(snapshotAge, age + step)
    const fired = restarted && age < 0.12 && !changed
    lastShot = state.lastShot
    previousAge = snapshotAge
    heat = Math.max(0, heat - step * 2.2)

    draw = Math.max(0, draw - step * 3.2)
    const shown = cable.update(state, progress, link, step)
    link = damp(link, shown > 0 ? 1 : 0, 12, step)
    // The boy's cable has its own tools; every other wire keeps the leads.
    cable.group.visible = cable.active && link > .25
    cable.group.position.y = -.2 * (1 - link)
    tools.group.visible = !cable.active && link > .25
    tools.group.position.y = -.2 * (1 - link)
    tools.cutters.visible = team === 'b'
    // The jaws close as the cut goes through.
    tools.cutters.children[0].rotation.z = .13 * (1 - .8 * progress)
    tools.cutters.children[1].rotation.z = -.13 * (1 - .8 * progress)
    focus = damp(focus, state.aim && !progress && !reload ? 1 : 0, 16, step)
    motion = damp(motion, Math.min(1, speed / 5.4), 9, step)
    horizontal = damp(horizontal, clamp(state.swayX ?? 0, -0.06, 0.06), 9, step)
    vertical = damp(vertical, clamp(state.swayY ?? 0, -0.052, 0.052), 9, step)
    stride += step * (5.8 + speed * 1.2) * Math.min(1, speed * 2)
    const airborneNow = state.grounded === false
    if (airborne && !airborneNow) {
      strength = clamp(-falling * 0.0065, 0, 0.04)
      landing = drift = 0
    }
    airborne = airborneNow
    falling = airborne ? clamp(state.vy ?? 0, -8, 8) : 0
    drift = damp(drift, -0.0045 * falling, 14, step)
    landing += step
    const settle = landing < 0.65 ? strength * Math.sin(landing * 22) * Math.exp(-9 * landing) : 0
    const yaw = state.yaw ?? 0
    lateral = damp(lateral, clamp((state.vx ?? 0) * Math.cos(yaw) - (state.vz ?? 0) * Math.sin(yaw), -6, 6), 8, step)

    const free = 1 - focus
    // The gun has weight: it hangs back as he starts, and carries on and dips as he stops.
    const ahead = (state.vx ?? 0) * -Math.sin(yaw) + (state.vz ?? 0) * -Math.cos(yaw)
    pace = damp(pace, ahead, 6, step)
    const surge = clamp(ahead - pace, -4, 4) * free
    const roll = motion * Math.sin(stride) * free
    const bob = motion * Math.cos(stride * 2) * free
    const breath = (1 - 0.6 * motion) * Math.sin(time * 1.9) * free
    const lowering = smoothstep(draw, 0, 1)
    // Stand still long enough and the hands turn the gun over to look at it.
    const busy = speed > 0.2 || state.aim || reload || progress || age < 1 || changed
    still = busy ? 0 : still + step
    if (state.inspect || still > 14) inspect = inspect || step, still = 0
    if (inspect) inspect = busy || inspect > 3.2 ? 0 : inspect + step
    const gaze = inspect ? window4(inspect, 0, 0.6, 2.4, 3.2) : 0
    const flip = inspect ? window4(inspect, 1.2, 1.7, 2.1, 2.6) : 0

    // Recoil and the gun's way home (shot-kick.js).
    if (newOwner || changed) kick.reset()
    // The spring runs on the round's own clock, so a late snapshot finds the gun where it would be by then.
    if (fired) kick.step(step), kick.fire(pose.kick)
    const jolt = kick.step(fired ? age : Math.max(0, age - before))
    const bolted = id === 'prism' && !reload
    const cycle = bolted ? 0 : age < 0.085 ? Math.sin(Math.PI * age / 0.085) : 0

    // Magazine change: tilt in, strip, fetch, seat, charge.
    const tilt = window4(reload, 0, 0.18, 0.82, 1)
    const reach = window4(reload, 0.06, 0.22, 0.68, 0.82)
    const out = window4(reload, 0.22, 0.4, 0.48, 0.66)
    const seat = window4(reload, 0.66, 0.7, 0.71, 0.8)
    const charge = window4(reload, 0.8, 0.86, 0.9, 0.96)

    const span = clamp(camera.aspect / (16 / 9), 0.6, 1.08)
    const [hx, hy, hz] = pose.hip
    mount.position.set(
      free * (hx * span + horizontal * 0.3 + 0.012 * roll + 0.002 * lateral) - 0.07 * tilt - 0.05 * link - 0.1 * gaze,
      lerp(hy, -gun.sight, focus) + 0.0026 * breath + 0.007 * bob + vertical * 0.3 * free + (drift - settle) * free
        + jolt.back * 0.12 * free - 0.004 * Math.abs(surge) - 0.3 * lowering - 0.42 * link + 0.045 * tilt + 0.014 * seat + 0.03 * gaze,
      lerp(hz, -pose.eye - gun.rear, focus) + jolt.back * (1 - focus * 0.35) + 0.07 * lowering + 0.012 * motion * free + 0.035 * tilt + 0.008 * surge
    )
    mount.rotation.set(
      0.01 * surge + jolt.rise * (1 - focus * 0.62) + free * (0.03 + vertical * 0.7 + 0.006 * breath) + 0.009 * bob
        + 0.3 * tilt - 0.6 * lowering - 0.55 * link + seat * 0.05 + 0.12 * gaze,
      free * ((pose.turn ?? 0.085) * span + horizontal * 0.9) + 0.012 * roll + jolt.side * (1 - focus * 0.6) + 0.2 * tilt - 0.15 * lowering + 0.75 * gaze - 1.1 * flip,
      free * -0.035 - 0.004 * lateral * free - 0.026 * roll + jolt.roll * (1 - focus * 0.6) - 0.55 * tilt + 0.3 * lowering - 0.5 * gaze + 0.9 * flip,
      'YXZ'
    )

    // Moving bolt or slide, and the bolt-action stroke on the long rifle.
    let lift = 0, draw2 = 0, handOn = 0
    if (bolted && age < 0.72) {
      handOn = window4(age, 0.14, 0.25, 0.57, 0.71)
      lift = window4(age, 0.24, 0.31, 0.52, 0.58)
      draw2 = window4(age, 0.3, 0.4, 0.43, 0.52)
      if (!ejected && age >= 0.38) { eject(gun); ejected = true }
    }
    if (id === 'prism' && reload) {
      lift = window4(reload, 0.02, 0.1, 0.86, 0.94)
      draw2 = window4(reload, 0.08, 0.18, 0.8, 0.9)
    }
    const dry = id === 'pulse' && state.ammo === 0 && !reload
    const stroke = id === 'prism' ? 0.075 * draw2
      : id === 'pulse' && reload ? pose.travel * (1 - smoothstep(reload, 0.83, 0.88))
      : dry ? pose.travel : pose.travel * Math.max(cycle, charge)
    const spin = 1.05 * lift
    gun.moving.rotation.z = spin
    gun.moving.position.set(0.038 * Math.sin(spin), 0.038 * (1 - Math.cos(spin)), stroke)
    gun.hammer.position.set(0, 0, cycle * 0.004)
    gun.whole?.(reload > 0 || (state.fallen ?? 0) > 300)

    gun.mag.position.set(-0.05 * out, -0.34 * out, 0.06 * out)
    gun.mag.rotation.set(-0.25 * out, 0, 0.5 * out)
    if (id === 'coach') breakOpen(gun, window4(reload, 0.05, 0.2, 0.76, 0.9), out)

    // Hands: the trigger hand works the bolt; the support hand swaps magazines.
    const scoped = id === 'prism' ? smoothstep(focus, 0.82, 0.97) : 0
    // The sleeves are those of the side he fights for, which is not always his spawn letter.
    const person = people[sideOf(team, state.side)]
    for (const other of Object.values(people)) other.arms.group.visible = other === person && scoped < 0.6
    if (person) {
      const { arms, holds } = person
      const work = cable.active ? person.cut : person.work
      const grip = holds[id]
      carried(grip.right, 0.02 * handOn + 0.01 * lift, 0.06 * handOn + 0.02 * lift, -0.02 * handOn + stroke * handOn, rp, rq)
      carried(grip.left, 0, 0, 0, lp, lq)
      if (reach > 0) {
        carried(grip.magazine, gun.mag.position.x, gun.mag.position.y, gun.mag.position.z, mp, mq)
        lp.lerp(mp, reach)
        lq.slerp(mq, reach)
      }
      // At the wire both hands leave the gun and work in front of the chest.
      const twiddle = cable.active ? 0 : Math.sin(time * 6.5) * link
      let squeeze = age < 0.14 ? window4(age, 0, 0.02, 0.07, 0.14) : 0
      if (link > 0.001) {
        rp.lerp(wp.copy(work.right.position), link)
        if (cable.active) rp.addScaledVector(cable.right, link)
        else rp.y += 0.006 * Math.sin(time * 9) * link
        rp.x += 0.008 * twiddle
        rq.slerp(work.right.quaternion, link)
        lp.lerp(wp.copy(work.left.position), link)
        if (cable.active) lp.addScaledVector(cable.left, link)
        lp.y += 0.004 * twiddle
        lq.slerp(work.left.quaternion, link)
        squeeze = cable.active ? link * cable.squeeze : link * (0.5 + 0.5 * twiddle) * 3
      }
      // Dead: the hands let go.
      const gone = smoothstep(state.fallen ?? 0, 250, 550)
      if (gone) {
        lp.lerp(person.limp.position, gone); lq.slerp(person.limp.quaternion, gone)
        rp.x += 0.09 * gone; rp.y -= 0.2 * gone
      }
      // Each gun may carry its own shoulders; hands at the wire go back to the usual ones.
      for (const [i, side] of ['R', 'L'].entries()) {
        const arm = arms.sides[side]
        arm.home ??= arm.shoulder.clone()
        arm.shoulder.copy(arm.home)
        if (pose.shoulders) arm.shoulder.lerp(wp.fromArray(pose.shoulders[i]), 1 - link)
      }
      arms.place('R', rp, rq, grip.right, link > 0.001 ? work.right : grip.right, link, squeeze)
      arms.place('L', lp, lq, grip.left, gone ? person.limp : link > 0.001 ? work.left : reach > 0 ? grip.magazine : grip.left, gone || (link > 0.001 ? link : reach))
    }

    // The gun drops out of them and knocks once on the stones.
    const slip = clamp(((state.fallen ?? 0) - 300) / 380, 0, 1)
    if (slip) {
      const bounce = clamp((state.fallen - 680) / 220, 0, 1)
      mount.position.lerp(LAIN, slip * slip)
      mount.position.y += 0.035 * Math.sin(bounce * Math.PI) * (1 - bounce)
      mount.quaternion.slerp(LAIN_TURN, slip * slip)
    }

    scope.visible = scoped > 0.01
    scope.material.uniforms.opacity.value = scoped
    mount.visible = scoped < 0.6 && link < 0.97

    if (fired) {
      ejected = false
      heat = Math.min(1, heat + 0.3)
      smoke(gun, 0.14 + heat * 0.1)
      if (id !== 'prism' && id !== 'coach') eject(gun)
      flash.userData.roll = Math.random() * 6.28
      glaring = gate(clock)
      flash.userData.size = (id === 'coach' ? 1.8 : id === 'prism' ? 1.5 : id === 'pulse' ? 0.8 : 1) * (0.8 + Math.random() * 0.45)
    }
    flash.visible = age < 0.05 && before !== undefined && !scope.visible
    glare.intensity = 0
    if (age < 0.09) {
      const fade = 1 - age / 0.09
      flash.scale.setScalar(flash.userData.size ?? 1)
      // No two shots burn alike.
      flash.rotation.z = flash.userData.roll ?? 0
      front.scale.setScalar(0.75 + 0.5 * Math.abs(Math.sin((flash.userData.roll ?? 0) * 7)))
      glare.intensity = (glaring ? 3.4 : 0) * fade * (flash.userData.size ?? 1)
      glare.position.fromArray(gun.muzzle).applyQuaternion(mount.quaternion).add(mount.position)
      glare.position.y += 0.07
      glare.position.z += 0.1
    }
    // A thin thread keeps curling from a hot muzzle after a burst.
    if (heat > 0.45 && age > 0.12 && Math.floor(time * 14) !== Math.floor((time - step) * 14)) smoke(gun, 0.07 * heat)

    let live = 0
    for (const shell of shells) {
      shell.age += step
      if (shell.age > (shell.brief ? 0.16 : 0.75)) continue
      shell.velocity.y -= 4.2 * step
      shell.position.addScaledVector(shell.velocity, step)
      shell.spin.x += shell.rate * step
      shell.spin.z += shell.rate * 0.4 * step
      dummy.position.copy(shell.position)
      dummy.rotation.copy(shell.spin)
      dummy.scale.setScalar(id === 'pulse' ? 0.72 : 1)
      dummy.updateMatrix()
      casings.setMatrixAt(live++, dummy.matrix)
    }
    casings.count = live
    casings.instanceMatrix.needsUpdate = true
    for (const wisp of wisps) {
      wisp.age += step
      wisp.sprite.visible = wisp.age < 1.1 && scoped < 0.5
      if (!wisp.sprite.visible) continue
      wisp.sprite.position.addScaledVector(wisp.velocity, step)
      wisp.velocity.multiplyScalar(Math.exp(-2.2 * step))
      wisp.velocity.y += 0.09 * step
      wisp.sprite.scale.setScalar(0.035 + wisp.age * 0.13)
      wisp.sprite.material.opacity = wisp.strength * (1 - wisp.age / 1.1) ** 2
    }
    // Draw every effect once, invisibly small, so the first shot of a match
    // does not stop to compile its shaders.
    if (warm > 0 && state.id !== undefined) {
      warm--
      flash.visible = scope.visible = wisps[0].sprite.visible = cable.group.visible = true
      flash.scale.setScalar(1e-4)
      wisps[0].sprite.material.opacity = 0
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      casings.setMatrixAt(live, dummy.matrix)
      casings.count = live + 1
      casings.instanceMatrix.needsUpdate = true
    }
  }

  function dispose() {
    group.removeFromParent()
    casings.dispose()
    casingSource.geometry.dispose()
    hot.dispose()
    haze.dispose()
    for (const wisp of wisps) wisp.sprite.material.dispose()
    scope.geometry.dispose()
    scope.material.dispose()
    for (const part of /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]} */ (flash.children)) {
      part.geometry.dispose()
      part.material.map.dispose()
      part.material.dispose()
    }
  }

  update({ gun: 'pulse' }, 0)
  return { group, update, dispose }
}
