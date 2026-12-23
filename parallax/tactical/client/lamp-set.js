// The story's own things: named people, the windows the player earns, and the ending at the great lamp.
// The director (campaign.js) owns time and input; this file only builds and moves what is seen.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createBody } from './crew-body.js'
import { makeLantern } from './lamps.js'
import { textured } from './blackout-textures.js'
import { visible } from '../shared/physics.js'
import { ENDING, OSEI } from './places.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const ease = t => smoothstep(clamp(t, 0, 1), 0, 1)
const WARM = 0xffb060
let seed = 7
const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

// ---- people ----
// Friendly people wear no tape and carry a lantern or nothing.
const POSE = {
  stand: {},
  lantern: { armR: [[-.22, -.95, .2], [-.05, .05, 1]], wR: 1 },
  cup: { armR: [[-.2, -.9, .45], [.55, .1, .85]], armL: [[.2, -.9, .45], [-.55, .1, .85]], wR: 1, wL: 1 },
}
export const PEOPLE = {
  Pia: 'child', Aurel: 'oldman', Sena: 'nurse', Toma: 'stripped', Neri: 'thrower', Osei: 'visor', Marek: 'prybar', Lio: 'torch',
}

/** `glow` is a light the caller already has in the scene: adding one mid-fight would recompile every shader. */
export function createPerson(stage, look, { x = 0, y = 0, z = 0, face = 0, pose = 'lantern', glow = /** @type {THREE.PointLight | null} */ (null), shadow = true, far = false } = {}) {
  const body = createBody(look)
  if (body.tool) body.group.remove(body.tool)
  body.group.traverse(node => {
    // Back rows drop what cannot be seen at that distance: it halves their draw calls.
    if (/tape/.test(node.name) || far && /teeth|tongue|lashes|brows|eye_|boot_shaft|cap_badge|belt_|coat_buttons/.test(node.name)) node.visible = false
    if (node.isMesh && !shadow) node.castShadow = node.receiveShadow = false
  })
  body.group.position.set(x, y, z)
  body.group.rotation.y = face
  stage.add(body.group)
  // Pia keeps hers in the tin she came with: a coal of light above her cupped hands.
  const tin = look === 'child' && pose !== 'stand'
  const lamp = pose === 'stand' ? null : tin ? new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.4) })) : makeLantern()
  if (lamp) { if (!tin) lamp.scale.setScalar(.75); stage.add(lamp) }
  if (glow) glow.intensity = 5
  const at = new THREE.Vector3()
  const state = { speed: 0, drop: 0, body: 0, ...POSE[pose] }
  function update(dt, speed = 0) {
    state.speed = speed
    body.apply(state, dt)
    if (!lamp) return
    body.hand(at)
    if (tin) {
      const turn = body.group.rotation.y
      at.x += Math.cos(turn) * .08 + Math.sin(turn) * .06
      at.y += .07
      at.z += -Math.sin(turn) * .08 + Math.cos(turn) * .06
    }
    lamp.position.copy(at)
    glow?.position.set(at.x + Math.sin(body.group.rotation.y) * .15, at.y, at.z + Math.cos(body.group.rotation.y) * .15)
  }
  update(0)
  return {
    group: body.group, body, lamp, update,
    move(px, pz, facing) { body.group.position.x = px; body.group.position.z = pz; body.group.rotation.y = facing },
    fade(opacity) { body.fade(opacity); if (glow) glow.intensity = 5 * opacity; if (lamp) lamp.visible = opacity > .4 },
    dispose() {
      stage.remove(body.group)
      if (lamp) stage.remove(lamp)
      if (glow) glow.intensity = 0
      body.dispose()
    }
  }
}

// ---- windows the player has earned ----
// A lit room behind a sash: warm cloth, two dark mullions. Laid over real glass in the street.
function roomTexture() {
  const w = 32, h = 48, data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w - .5, v = y / h
    const bar = Math.abs(u) < .025 || Math.abs(v - .62) < .02 || Math.abs(u) > .45 || v < .04 || v > .96
    const fold = .82 + .18 * Math.sin(x * 1.1) * Math.sin(x * .37)
    const e = bar ? .04 : Math.max(.25, 1 - Math.hypot(u * 1.1, (v - .42) * .9)) * (u < -.18 ? .45 * fold : 1)
    data.set([255 * e, 178 * e, 96 * e, 255], (y * w + x) * 4)
  }
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}
let room = null

// Every pane in the merged glass mesh is a thin box of 36 vertices; read the upright ones once.
const panes = new WeakMap()
function panesOf(mesh) {
  let list = panes.get(mesh)
  if (list) return list
  const p = mesh.geometry.attributes.position, box = new THREE.Box3(), v = new THREE.Vector3()
  panes.set(mesh, list = [])
  for (let i = 0; i + 36 <= p.count; i += 36) {
    box.makeEmpty()
    for (let k = i; k < i + 36; k++) box.expandByPoint(v.fromBufferAttribute(p, k))
    const s = box.getSize(new THREE.Vector3())
    const thin = s.x < s.z ? 'x' : 'z', wide = thin === 'x' ? s.z : s.x
    if (s[thin] < .05 && s.y > .5 && wide > .45 && wide < 1.7) list.push({ at: box.getCenter(new THREE.Vector3()), thin, wide, tall: s.y })
  }
  return list
}

/** Up to `count` windows in sight of `eye` around heading `yaw`, lit warm, most central first. Returns [{position, mesh}]. */
export function lightWindows(stage, eye, yaw, count = 1, spread = .5) {
  let glass = null
  stage.traverse(node => { if (node.name === 'Rain District / glass') glass = node })
  if (!glass) return []
  room ||= new THREE.MeshBasicMaterial({ map: roomTexture(), color: new THREE.Color(1.7, 1.5, 1.2) })
  const found = []
  for (const pane of panesOf(glass)) {
    const dx = pane.at.x - eye.x, dz = pane.at.z - eye.z, far = Math.hypot(dx, dz)
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw)))
    const up = Math.atan2(pane.at.y - eye.y, far)
    if (pane.at.y < 2.4 || far > 34 || off > spread || up > .55) continue
    // The face turned towards us, if nothing stands in the way.
    const side = pane.thin === 'x' ? Math.sign(eye.x - pane.at.x) : Math.sign(eye.z - pane.at.z)
    const normal = new THREE.Vector3(pane.thin === 'x' ? side : 0, 0, pane.thin === 'z' ? side : 0)
    const front = pane.at.clone().addScaledVector(normal, .35)
    if (!visible(eye.x, eye.z, front.x, front.z, eye.y, front.y)) continue
    found.push({ pane, normal, score: off + Math.abs(up - .2) + far * .012 })
  }
  const out = []
  for (const { pane, normal } of found.sort((a, b) => a.score - b.score)) {
    if (out.length >= count) break
    if (out.some(o => o.position.distanceTo(pane.at) < 1.2)) continue
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pane.wide * .96, pane.tall * .96), room)
    mesh.name = 'earned window'
    mesh.position.copy(pane.at).addScaledVector(normal, .03)
    mesh.lookAt(mesh.position.clone().add(normal))
    stage.add(mesh)
    out.push({ position: mesh.position, mesh })
  }
  return out
}

/** How many windows the night has earned: one per flag, three per place. */
export const earnedWindows = windows => windows.reduce((n, bits) => n + (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1), 0)

/** For the title screen: light the earned windows in the Rain District as seen from the title camera. */
export function titleWindows(stage, windows) {
  for (const old of stage.children.filter(o => o.name === 'earned window')) stage.remove(old)
  const eye = { x: 2.5, y: 3.1, z: 32.8 }
  return lightWindows(stage, eye, Math.atan2(eye.x + 7, eye.z - 14), earnedWindows(windows), .95).length
}

// ---- the ending ----
const Z = -600 // far from either map, so nothing of it can leak in

const std = (name, tile, options) => {
  const { map, normalMap, roughnessMap } = textured(name)
  const copy = m => { const c = m.clone(); c.repeat.set(tile[0], tile[1]); c.needsUpdate = true; return c }
  return new THREE.MeshStandardMaterial({ map: copy(map), normalMap: copy(normalMap), roughnessMap: copy(roughnessMap), ...options })
}
function box(group, material, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}
const rod = (group, material, a, b, radius) => {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, d.length(), 6), material)
  mesh.position.copy(from).addScaledVector(d, .5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  group.add(mesh)
  return mesh
}
function glowTexture(stretch = false) {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1
    let a = Math.max(0, 1 - Math.hypot(x, y)) ** 2
    // A broken reflection: the streak is chopped by ripples.
    if (stretch) a = Math.max(0, 1 - Math.abs(x)) ** 2 * (1 - Math.abs(y)) * (.35 + .65 * Math.abs(Math.sin(y * 23 + Math.sin(y * 7) * 2)))
    data.set([255, 255, 255, 255 * a], i * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}
function rippleNormals() {
  const size = 128, data = new Uint8Array(size * size * 4), height = (x, y) => {
    let h = 0
    for (const [fx, fy, p, a] of [[3, 1, 0, 1], [-2, 5, 1.7, .6], [7, 4, 4.1, .35], [11, -9, 2.2, .2], [-13, -6, .4, .16]])
      h += Math.sin((x * fx + y * fy) / size * Math.PI * 2 + p) * a
    return h
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (height(x - 1, y) - height(x + 1, y)) * 2.2, ny = (height(x, y - 1) - height(x, y + 1)) * 2.2
    const n = new THREE.Vector3(nx, ny, 1).normalize()
    data.set([127.5 + 127 * n.x, 127.5 + 127 * n.y, 127.5 + 127 * n.z, 255], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.repeat.set(40, 40)
  map.needsUpdate = true
  return map
}

// The great lamp: stone drum, brass cage, rings of ribbed glass, copper cap.
function greatLamp(set) {
  const lamp = new THREE.Group()
  const brass = new THREE.MeshStandardMaterial({ color: 0x8a6a34, roughness: .34, metalness: .92 })
  const copper = new THREE.MeshStandardMaterial({ color: 0x3f5348, roughness: .55, metalness: .6 })
  const stone = std('concrete', [4, 1], { color: 0x8d877c })
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfd0c8, roughness: .06, metalness: .35, transparent: true, opacity: .5, emissive: WARM, emissiveIntensity: .03, side: THREE.DoubleSide })
  const lathe = (points, material, y = 0, segments = 40) => {
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), segments), material)
    mesh.position.y = y
    mesh.castShadow = mesh.receiveShadow = true
    lamp.add(mesh)
    return mesh
  }
  lathe([[0, 0], [1.55, 0], [1.55, .18], [1.3, .26], [1.22, 1.0], [1.36, 1.08], [1.36, 1.2], [0, 1.2]], stone)
  lathe([[.9, 1.2], [.96, 1.26], [.96, 1.34], [.8, 1.4], [0, 1.4]], brass)
  // Fresnel: a belly of prisms, each a small tooth.
  const teeth = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, r = .5 + Math.sin(Math.PI * (t * .8 + .1)) * .28
    teeth.push([r, 1.42 + t * 1.5], [r + .07, 1.42 + t * 1.5 + .03], [r - .015, 1.42 + t * 1.5 + .085])
  }
  lathe(teeth, glass, 0, 48)
  for (const y of [1.42, 1.96, 2.46, 2.98]) lathe([[.84, 0], [.9, .02], [.9, .06], [.84, .08]], brass, y)
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + .2
    rod(lamp, brass, [Math.cos(a) * .9, 1.34, Math.sin(a) * .9], [Math.cos(a) * .9, 3.05, Math.sin(a) * .9], .028)
  }
  lathe([[.98, 0], [1.02, .08], [.82, .2], [.46, .5], [.14, .66], [.12, .82], [.2, .9], [0, 1.02]], copper, 3.04)
  const core = new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 14), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }))
  core.position.y = 2.15
  core.scale.y = 1.5
  lamp.add(core)
  set.add(lamp)
  return { lamp, glass, core }
}

// The ferry: a sheared hull, two decks of cabins, a funnel, forty small windows.
function morrow(windowMaterial) {
  const ship = new THREE.Group()
  const paint = std('iron', [3, 1], { color: 0x6d7378, metalness: .35, roughness: .55 })
  const white = std('plaster', [4, 1], { color: 0xb9b6ac, roughness: .6 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5, metalness: .5 })
  // Seen bow-on and a little to one side: x is her beam, z her length.
  const plan = new THREE.Shape()
  plan.moveTo(0, 11)
  plan.quadraticCurveTo(3.8, 8, 4, 1)
  plan.lineTo(3.6, -9)
  plan.quadraticCurveTo(0, -10.4, -3.6, -9)
  plan.lineTo(-4, 1)
  plan.quadraticCurveTo(-3.8, 8, 0, 11)
  const hull = new THREE.ExtrudeGeometry(plan, { depth: 2.6, bevelEnabled: true, bevelSize: .25, bevelThickness: .2, bevelSegments: 2, curveSegments: 20 })
  hull.rotateX(Math.PI / 2)
  hull.translate(0, 2.3, 0)
  const p = hull.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 1) p.setX(i, p.getX(i) * .72)
  hull.computeVertexNormals()
  ship.add(new THREE.Mesh(hull, dark))
  box(ship, paint, 0, 2.55, -.5, 7.4, .25, 17)
  box(ship, white, 0, 3.5, -1.5, 5.6, 1.7, 12)
  box(ship, white, 0, 5.05, -2.2, 4.4, 1.3, 8)
  box(ship, dark, 0, 5.78, -2.2, 4.8, .14, 8.6)
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(.7, .85, 2.4, 20), paint)
  funnel.position.set(0, 7, -3)
  funnel.rotation.x = -.08
  ship.add(funnel)
  box(ship, dark, 0, 8.3, -3.1, 1.6, .25, 1.6)
  rod(ship, dark, [0, 5.8, 2], [0, 11, 1.4], .07)
  rod(ship, dark, [-1.6, 9.4, 1.6], [1.6, 9.4, 1.6], .04)
  for (const s of [-1, 1]) for (let z = -9; z <= 9; z += 1.5) rod(ship, dark, [s * 3.6, 2.6, z], [s * 3.6, 3.5, z], .03)
  for (const s of [-1, 1]) rod(ship, dark, [s * 3.6, 3.5, -9], [s * 3.6, 3.5, 9], .035)
  // Forty windows: the cabin fronts and both sides.
  const spots = []
  for (let i = 0; i < 6; i++) spots.push([-2.2 + i * .88, 3.6, 4.52, 0])
  for (let i = 0; i < 4; i++) spots.push([-1.5 + i, 5.1, 1.82, 0])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) spots.push([s * 2.82, 3.6, -6.6 + i * 1.3, s])
    for (let i = 0; i < 6; i++) spots.push([s * 2.22, 5.1, -5.4 + i * 1.2, s])
  }
  const pane = new THREE.PlaneGeometry(.44, .6)
  const windows = new THREE.InstancedMesh(pane, windowMaterial, spots.length)
  const m = new THREE.Object3D()
  spots.forEach(([x, y, z, s], i) => {
    m.position.set(x, y, z)
    m.rotation.set(0, s * Math.PI / 2, 0)
    m.updateMatrix()
    windows.setMatrixAt(i, m.matrix)
    windows.setColorAt(i, new THREE.Color().setHSL(.08 + rand() * .025, .85, .35 + rand() * .25))
  })
  ship.add(windows)
  return ship
}

// Two shores of dark houses whose windows the player can wake.
function town(set) {
  const walls = [], spots = []
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++) {
    const w = 6 + rand() * 7, h = 4 + rand() * 11, x = side * (36 + rand() * 24 + i), z = 4 - i * 8 - rand() * 4
    const house = new THREE.BoxGeometry(w, h, 6)
    const roof = new THREE.ConeGeometry(w * .72, 2 + rand() * 2, 4, 1).rotateY(Math.PI / 4).scale(1, 1, .6)
    walls.push(house.translate(x, h / 2 - 1.5, z).toNonIndexed(), roof.translate(x, h - .5, z).toNonIndexed())
    for (let wy = .8; wy < h - 2; wy += 2.4) for (let wx = -w / 2 + 1.1; wx < w / 2 - .8; wx += 1.9)
      if (rand() < .72) spots.push([x + wx, wy, z + 3.06, rand()])
  }
  set.add(new THREE.Mesh(mergeGeometries(walls), new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: .9 })))
  const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(.75, 1.05), new THREE.MeshBasicMaterial({ fog: true }), spots.length)
  const m = new THREE.Object3D(), black = new THREE.Color(0x020203)
  spots.forEach(([x, y, z], i) => {
    m.position.set(x, y, z)
    m.updateMatrix()
    lights.setMatrixAt(i, m.matrix)
    lights.setColorAt(i, black)
  })
  set.add(lights)
  // Shuffled once: the order in which windows wake.
  const order = spots.map((_, i) => i).sort((a, b) => spots[a][3] - spots[b][3])
  const tint = new THREE.Color()
  let lit = 0
  return {
    total: spots.length,
    light(count) {
      count = Math.min(spots.length, Math.floor(count))
      if (count === lit) return
      for (let k = lit; k < count; k++) {
        const i = order[k], s = spots[i][3]
        lights.setColorAt(i, tint.setRGB(1.5, .72 + s * .25, .26 + s * .18).multiplyScalar(.55 + rand() * .7))
      }
      lit = count
      lights.instanceColor.needsUpdate = true
    }
  }
}

/** The great lamp, the Morrow and her deck. `stage` is the render scene; everything else in it is hidden until dispose. */
export function createEnding(stage, { save, say }) {
  const set = new THREE.Group()
  set.name = 'the great lamp'
  set.position.z = Z
  const hidden = stage.children.filter(o => o.visible && o !== set)
  hidden.forEach(o => { o.visible = false })
  const before = { fog: stage.fog, background: stage.background, env: stage.environmentIntensity }
  const night = new THREE.Color(0x070b12), dawn = new THREE.Color(0x66737f)
  stage.background = night.clone()
  stage.fog = new THREE.FogExp2(night.getHex(), .0135)
  stage.environmentIntensity = .55
  stage.add(set)

  const sky = new THREE.HemisphereLight(0x52648a, 0x14100c, .5)
  const moon = new THREE.DirectionalLight(0x93a9d0, .55)
  moon.position.set(-20, 30, -40)
  moon.target.position.set(0, 0, 0)
  set.add(sky, moon, moon.target)

  const pier = new THREE.Group()
  set.add(pier)
  const setts = std('cobble', [5, 18], { color: 0x8b8680, roughness: .7 })
  const blocks = std('concrete', [3, 1], { color: 0x76716a })
  const iron = std('iron', [1, 1], { color: 0x55565a, metalness: .6 })
  box(pier, setts, 0, -.25, 8, 8, .5, 30)
  // Coursed stone below the walkway and a low kerb, each block a little out of true.
  for (const s of [-1, 1]) for (let z = -6.5; z < 23; z += 1.5) {
    box(pier, blocks, s * (4.02 + rand() * .06), -.95, z, .3, .9 + rand() * .1, 1.42)
    box(pier, blocks, s * (3.78 + rand() * .05), .1, z + rand() * .08, .42, .2, 1.3 + rand() * .12).rotation.y = (rand() - .5) * .05
  }
  box(pier, blocks, 0, -.9, -7.1, 8.3, 1.3, .35)
  for (const [x, z] of [[-3.2, -5.4], [3.3, 2.5], [-3.3, 9]]) {
    const post = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.19, 0], [.14, .08], [.13, .42], [.2, .52], [.14, .6], [0, .6]].map(p => new THREE.Vector2(p[0], p[1])), 16), iron)
    post.position.set(x, 0, z)
    post.castShadow = true
    pier.add(post)
  }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-3.2, .45, -5.4], [-3.6, .06, -3.5], [-2.9, .04, -2.4], [-2.4, .05, -3.2], [-3, .06, -3.6]].map(p => new THREE.Vector3(...p))), 48, .045, 6),
    new THREE.MeshStandardMaterial({ color: 0x4d4130, roughness: .95 }))
  pier.add(rope)

  const great = greatLamp(set)
  great.lamp.position.set(2.1, 0, -4.2)
  const bulb = new THREE.PointLight(WARM, 0, 46, 1.4)
  bulb.position.set(2.1, 2.2, -4.2)
  set.add(bulb)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: WARM, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 }))
  halo.position.set(2.1, 2.2, -3.4)
  set.add(halo)
  const beamMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { power: { value: 0 } },
    vertexShader: 'varying vec3 vN, vE; varying float vT; void main(){ vT = uv.y; vec4 p = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vE = -p.xyz; gl_Position = projectionMatrix*p; }',
    fragmentShader: 'uniform float power; varying vec3 vN, vE; varying float vT; void main(){ float soft = pow(abs(dot(normalize(vN), normalize(vE))), 2.); gl_FragColor = vec4(vec3(1.,.72,.42)*soft*pow(vT, 2.2)*power, 1.); }'
  })
  // A cone with its tip at the lamp; scale.x/y sets how wide it opens.
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 40, 1, true).translate(0, -.5, 0).rotateX(Math.PI / 2), beamMaterial)
  beam.position.set(2.1, 2.2, -4.6)
  set.add(beam)

  const normals = rippleNormals()
  const water = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x04070a, roughness: .16, metalness: .75, normalMap: normals, normalScale: new THREE.Vector2(.5, .5) }))
  water.position.y = -1.5
  set.add(water)
  const windowMaterial = new THREE.MeshBasicMaterial({ fog: true, color: new THREE.Color(.5, .5, .5) })
  const ship = morrow(windowMaterial)
  set.add(ship)
  const shipLight = new THREE.PointLight(WARM, 6, 22, 1.6)
  ship.add(shipLight)
  shipLight.position.set(0, 4, 8)
  const streakMap = glowTexture(true)
  const streak = (x, z, w, length, opacity, color = WARM) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, length).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: streakMap, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity }))
    mesh.position.set(x, -1.47, z)
    set.add(mesh)
    return mesh
  }
  const shipStreaks = [-2.4, -.8, .9, 2.2].map(x => ({ x, mesh: streak(x, 0, .5, 9, .3) }))
  const lampStreak = streak(2.6, -20, 2.4, 30, 0)
  const houses = town(set)
  const earned = Math.max(1, earnedWindows(save.windows))

  // Everyone you gave light to stands behind you, holding it.
  const names = ['Pia', 'Aurel', 'Sena', 'Toma', 'Neri', 'Marek', 'Lio', ...(save.osei === 'give' ? ['Osei'] : [])]
  const spots = [[-1.3, 12.6], [1.2, 12.2], [-2.6, 13.4], [2.7, 13.1], [.1, 14.3], [-1.8, 15], [1.9, 15.2], [-.6, 16]]
  const lanterns = [0, 1, 2].map(() => new THREE.PointLight(0xff9440, 0, 8, 1.6))
  set.add(...lanterns)
  const crowd = names.map((name, i) => {
    const [x, z] = spots[i]
    return createPerson(set, PEOPLE[name], { x, z, face: Math.atan2(2.1 - x, -4.2 - z), pose: name === 'Pia' ? 'cup' : 'lantern', glow: lanterns[i] })
  })

  let deck = null, faces = []
  // Her deck at dawn: built only when the screen is black.
  function board() {
    for (const person of crowd) person.dispose()
    crowd.length = 0
    set.children.filter(o => o !== water && o !== sky && o !== moon && o !== moon.target).forEach(o => set.remove(o))
    deck = new THREE.Group()
    set.add(deck)
    const planks = std('planks', [3, 12], { color: 0x9b8f80, roughness: .72 })
    const rail = std('iron', [1, 1], { color: 0x5a5e62, metalness: .65, roughness: .5 })
    const cabin = std('plaster', [3, 1], { color: 0xaaa69b })
    box(deck, planks, 0, -.2, -4, 11, .4, 22)
    for (let z = -12; z <= 6; z += 1.5) for (const s of [-1, 1]) rod(deck, rail, [s * 5.2, 0, z], [s * 5.2, 1.1, z], .04)
    for (const s of [-1, 1]) for (const y of [.55, 1.1]) rod(deck, rail, [s * 5.2, y, -12], [s * 5.2, y, 6], y > 1 ? .055 : .025)
    // The wheelhouse behind them, its lamps still on from the night.
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, .55) })
    box(deck, cabin, 0, 1.5, -14.5, 7.4, 3, 1.4)
    box(deck, rail, 0, 3.1, -14.4, 8, .18, 1.9)
    box(deck, cabin, 0, 3.8, -14.8, 4.2, 1.3, 1)
    for (let x = -2.8; x <= 2.8; x += 1.4) box(deck, x === 0 ? rail : lit, x, 1.85, -13.78, .7, .72, .04)
    for (let x = -1.4; x <= 1.4; x += .7) box(deck, rail, x, 3.85, -14.28, .5, .5, .04)
    rod(deck, rail, [1.6, 4.4, -14.8], [1.6, 7.2, -15], .06)
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: .5 }))
    sun.position.set(-38, 1, -110)
    sun.scale.set(95, 34, 1)
    deck.add(sun)
    // Forty people. The front row is near enough to be faces, with a gap down the middle for yours.
    const looks = ['prybar', 'oldman', 'thrower', 'child', 'stripped', 'oldman', 'torch', 'nurse', 'prybar']
    for (let i = 0; i < 40; i++) {
      const row = Math.floor(i / 8), col = i % 8
      const x = (col - 3.5) * (row ? 1.18 : .92) + (row % 2) * .5 - (row ? .25 : 0) + (rand() - .5) * .3
      const z = -1.5 - row * 1.5 - (rand() - .5) * .6 - (row ? 0 : Math.abs(col - 3.5) * .1)
      const name = i === 3 ? 'nurse' : i === 4 ? 'child' : looks[(i * 5 + row) % looks.length]
      const person = createPerson(deck, name, { x, z, face: Math.atan2(-x, 2.5 - z) + (rand() - .5) * .35, pose: 'stand', shadow: row < 2, far: row > 1 })
      faces.push(person)
    }
    sky.color.set(0xb7c4d2)
    sky.groundColor.set(0x3b3630)
    sky.intensity = 1.7
    moon.color.set(0xffd2b0)
    moon.intensity = 2.2
    moon.position.set(7, 7, 12)
    stage.background.copy(dawn)
    stage.fog.color.copy(dawn)
    stage.fog.density = .022
    stage.environmentIntensity = .7
  }

  let t = 0, phase = 'arrive', held = 0, waited = 0, open = 0, choice = null, narrowing = false, since = 0, said = {}
  const pose = { x: 0, y: 1.55, z: Z + 11, yaw: 0, pitch: 0, roll: 0 }
  const once = (key, line) => { if (!said[key]) { said[key] = true; say(line) } }
  const next = to => { phase = to; since = 0 }

  // Where the palms are: apart wakes the town, together makes one narrow beam.
  function together(light) {
    if (light.lean) return light.lean > 0
    const a = light.left.landmarks?.[0], b = light.right.landmarks?.[0]
    return !!(a && b) && Math.abs(a.x - b.x) < .24
  }

  function update(dt, { events, light }) {
    t += dt
    since += dt
    let dim = 0, shown = light, done = false
    const both = light.left, other = light.right
    let flame = 0, camZ = pose.z - Z, yaw = 0, pitch = .02

    if (phase === 'arrive') {
      dim = 1 - ease(since / 2)
      camZ = lerp(11, 8.5, ease(since / 9))
      pitch = .05
      if (since > 1.5) once('before', ENDING.before)
      if (since > 9) next('behind')
    } else if (phase === 'behind') {
      // Turn round to see who came.
      camZ = 8.5
      yaw = Math.PI * (ease(since / 2) - ease((since - 5.2) / 2))
      pitch = -.06
      if (since > 7.4) next('join')
    } else if (phase === 'join') {
      camZ = lerp(8.5, 4.6, ease(since / 4))
      pitch = .06
      once('ask', ENDING.ask)
      const fists = both.charge > 0 && other.charge > 0
      waited += dt
      // Forgiving after a while: one fist will do, and after a minute the lamp takes the light itself.
      held = fists && (both.joined || other.joined || waited > 30) || waited > 30 && (both.charge > 0 || other.charge > 0)
        ? held + dt : Math.max(0, held - dt * 2)
      flame = Math.min(1, held / 3) * .45
      if (held >= 3 || waited > 75) next('open')
    } else if (phase === 'open') {
      camZ = 4.6
      pitch = .06
      let now = 0
      for (const e of events) if (e.type === 'give') now = Math.max(now, e.open)
      // Camera hands that are simply open count too, slowly.
      if (!now && since > 2 && both.present && other.present && both.open > .8 && other.open > .8) now = Math.min(1, open + dt / 1.5)
      if (!choice && now > open + .001 && open < .3) narrowing = together(light)
      open = Math.max(open, now)
      if (since > 20) open = Math.min(1, open + dt / 3)
      flame = .45 + open * .55
      if (open >= .9) {
        choice = narrowing ? 'narrow' : 'wide'
        next('come')
      }
    } else if (phase === 'come') {
      const k = since
      camZ = lerp(4.6, 2.4, ease(k / 14))
      pitch = .07
      // Narrow: she turns for home at once. Wide: the town first, and she limps in last.
      yaw = choice === 'wide' ? Math.sin(Math.PI * ease(k / 9)) * .42 : 0
      flame = 1
      once('choice', ENDING[choice])
      if (k > 16) dim = ease((k - 16) / 1.5)
      if (k > 17.6) { board(); next('deck') }
      shown = quiet(light, 0)
    } else if (phase === 'deck') {
      dim = 1 - ease((since - .6) / 2.5)
      camZ = lerp(2.4, .9, ease(since / 14))
      pitch = -.07
      yaw = Math.sin(since * .17) * .09
      if (since > 3.5) once('after', ENDING.after)
      if (since > 8 && save.osei) once('osei', { who: '', text: OSEI.epilogue[save.osei] })
      shown = quiet(light, ease((since - 2) / 3))
      if (since > 14) dim = ease((since - 14) / 1.8)
      done = since > 16
    }

    pose.z = Z + camZ
    pose.yaw = yaw
    pose.pitch = pitch
    pose.y = 1.55 + (phase === 'deck' ? Math.sin(since * 1.1) * .03 : 0)

    // The lamp.
    const level = choice ? 1 : flame
    const coming = phase === 'come' ? since : 0
    if (!deck) {
      great.glass.emissiveIntensity = .03 + level * level * 2.2
      great.core.material.color.setRGB(14, 8, 3.4).multiplyScalar(level * level)
      bulb.intensity = level * level * 70
      halo.material.opacity = level * level * .75
      halo.scale.setScalar(2 + level * 5)
      lampStreak.material.opacity = level * level * .5
      // Wide opens a soft fan over the whole town; narrow is one hard lance at the ship.
      const spreadOut = choice === 'wide' ? ease(coming / 3) : choice === 'narrow' ? 0 : open * .5
      const radius = choice === 'narrow' ? lerp(8, 3.2, ease(coming / 2)) : 6 + spreadOut * 55
      beam.scale.set(radius, radius * (choice === 'narrow' ? 1 : .32), 90)
      beamMaterial.uniforms.power.value = level * level * (choice === 'narrow' ? .42 : lerp(.22, .09, spreadOut))
      const travel = choice === 'narrow' ? ease(coming / 13) : choice === 'wide' ? ease((coming - 5) / 12) : 0
      ship.position.set(lerp(-9, -7.5, travel), -1.7 + Math.sin(t * .7) * .12, lerp(-88, -27, travel))
      ship.rotation.set(Math.sin(t * .5) * .008, lerp(.5, .28, travel), Math.sin(t * .62) * (choice === 'wide' ? .03 : .014))
      windowMaterial.color.setScalar(.45 + travel * 1.4)
      for (const s of shipStreaks) {
        s.mesh.position.set(ship.position.x + s.x, -1.47, ship.position.z + 14)
        s.mesh.material.opacity = .16 + travel * .3 + Math.sin(t * 3 + s.x) * .03
      }
      houses.light(choice === 'wide' ? earned + ease(coming / 8) * houses.total : choice === 'narrow' ? earned * ease(coming / 3) : earned * level)
      stage.fog.density = .0135 - level * .003
    }
    normals.offset.set(t * .012, t * .02)
    for (const person of crowd) person.update(dt)
    // Only the front row breathes; forty animated rigs would cost the frame.
    for (const person of faces.slice(0, 8)) person.update(dt)
    return { pose, light: shown, dim, done, phase, choice }
  }
  // The hands stop being a weapon: whatever they do, show them open and unlit.
  function quiet(light, rest) {
    const still = hand => ({ ...hand, charge: 0, shield: false, open: rest ? 1 : hand.open, landmarks: hand.landmarks })
    return { ...light, left: still(light.left), right: still(light.right), lean: 0 }
  }

  return {
    update,
    get phase() { return phase },
    get choice() { return choice },
    dispose() {
      for (const person of [...crowd, ...faces]) person.dispose()
      faces = []
      crowd.length = 0
      stage.remove(set)
      hidden.forEach(o => { o.visible = true })
      stage.fog = before.fog
      stage.background = before.background
      stage.environmentIntensity = before.env
    }
  }
}
