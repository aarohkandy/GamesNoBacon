// The story's own things: named people, the windows the player earns, and the ending at the great lamp.
// The director (campaign.js) owns time and input; this file only builds and moves what is seen.
import * as THREE from 'three'
import { createHarbour } from './meridian.js'
import { createBody } from './crew-body.js'
import { makeLantern } from './lamps.js'
import { textured } from './blackout-textures.js'
import { createCloseUp } from './close-up.js'
import { visible } from '../shared/physics.js'
import { ENDING, OSEI } from './places.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const ease = t => smoothstep(clamp(t, 0, 1), 0, 1)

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
export function createPerson(stage, look, { x = 0, y = 0, z = 0, face = 0, pose = 'lantern', glow = /** @type {THREE.PointLight | null} */ (null), shadow = true, far = false, spec = /** @type {any} */ (undefined) } = {}) {
  const body = createBody(look, spec)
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
    group: body.group, body, lamp, update, pose: state,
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

  // Pier, lamp, sea, town and the Morrow (meridian.js); this file stages the people.
  const harbour = createHarbour(set)
  const ship = harbour.ship, houses = harbour.houses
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

  let deck = null, mum = null, iri = null, faces = [], breaths = []
  // Iri and her mother (close-up.js): built as the player arrives, used forty seconds later. Plain bodies stand in if not ready.
  let finished = null, gone = false
  if (typeof document !== 'undefined') Promise.all([createCloseUp('iri'), createCloseUp('mum')])
    .then(([a, b]) => { if (gone) { a.dispose(); b.dispose() } else finished = { iri: a, mum: b } })
    .catch(error => console.warn('dawn faces unavailable', error))
  const stand = (model, x, z, face, clip) => {
    model.group.position.set(x, 0, z)
    model.group.rotation.y = face
    deck.add(model.group)
    model.lamp(new THREE.Vector3(-7, 2.6, Z + 3.4))
    const expression = /** @type {any} */ ({})
    return { group: model.group, pose: {}, body: { head: model.head, expression }, update: dt => model.apply({ look: expression.look, mood: 'dawn', clip }, dt), dispose: () => model.dispose() }
  }
  // Her deck at dawn: built only when the screen is black. Two faces at arm's length, a few neighbours behind.
  function board() {
    for (const person of crowd) person.dispose()
    crowd.length = 0
    set.children.filter(o => o !== harbour.group && o !== sky && o !== moon && o !== moon.target).forEach(o => set.remove(o))
    harbour.board()
    houses.group.visible = true
    houses.light(choice === 'wide' ? houses.total : earned)
    deck = new THREE.Group()
    set.add(deck)
    const planks = std('planks', [3, 12], { color: 0x6d5f52, roughness: .3, metalness: .05 })
    const rail = std('iron', [1, 1], { color: 0x3c4046, metalness: .65, roughness: .35 })
    box(deck, planks, 0, -.2, -2, 9, .4, 14)
    for (let z = -8.5; z <= 4; z += 1.25) for (const s of [-1, 1]) rod(deck, rail, [s * 3.6, 0, z], [s * 3.6, 1.05, z], .035)
    for (let x = -3.6; x <= 3.6; x += 1.2) rod(deck, rail, [x, 0, -9], [x, 1.05, -9], .035)
    for (const y of [.55, 1.05]) {
      for (const s of [-1, 1]) rod(deck, rail, [s * 3.6, y, -9], [s * 3.6, y, 4], y > 1 ? .05 : .022)
      rod(deck, rail, [-3.6, y, -9], [3.6, y, -9], y > 1 ? .05 : .022)
    }
    mum = finished ? stand(finished.mum, -.27, .72, .16, 'idle') : createPerson(deck, 'nurse', { x: -.27, z: .72, face: .16, pose: 'stand' })
    iri = finished ? stand(finished.iri, .36, .62, -.3, 'idle') : createPerson(deck, 'thrower', { x: .36, z: .62, face: -.3, pose: 'stand' })
    if (!finished) Object.assign(mum.pose, { armR: [[-.2, -.8, .55], [.35, .15, .9]], armL: [[.2, -.8, .55], [-.35, .15, .9]], wR: 0, wL: 0 })
    faces = [mum, iri,
      createPerson(deck, 'child', { x: 1.02, z: -.45, face: -.45, pose: 'stand' }),
      createPerson(deck, 'oldman', { x: -1.05, z: -.7, face: .45, pose: 'stand' }),
      createPerson(deck, save.osei === 'give' ? 'visor' : 'prybar', { x: .55, z: -2.3, face: -.1, pose: 'stand' })]
    // Breath in the cold.
    const puff = glowTexture()
    breaths = faces.map((person, i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xcfd6e0, transparent: true, depthWrite: false, opacity: 0 }))
      deck.add(sprite)
      return { sprite, person, phase: i * .43 }
    })
    // First sun, low and warm from her side; the rest of the sky fills in cold.
    sky.color.set(0x8fa6c4)
    sky.groundColor.set(0x2c2420)
    sky.intensity = .95
    moon.color.set(0xffa860)
    moon.intensity = 3.6
    moon.position.set(-7, 2.6, 3.4)
    moon.target.position.set(0, 1.3, 0)
    moon.castShadow = true
    moon.shadow.mapSize.set(1024, 1024)
    moon.shadow.bias = -.0004
    moon.shadow.normalBias = .02
    Object.assign(moon.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 20 })
    moon.shadow.camera.updateProjectionMatrix()
    stage.background.copy(dawn)
    stage.fog.color.copy(dawn)
    stage.fog.density = .008
    stage.environmentIntensity = .6
  }
  const mouth = new THREE.Vector3()
  function breathe(since) {
    for (const { sprite, person, phase: offset } of breaths) {
      const k = ((since / 3.4 + offset) % 1) / .55
      sprite.material.opacity = k < 1 ? .13 * Math.sin(Math.PI * k) : 0
      person.body.head(mouth)
      const face = person.group.rotation.y, out = .11 + Math.min(1, k) * .14
      sprite.position.set(mouth.x + Math.sin(face) * out, mouth.y - set.position.y + .02 + Math.min(1, k) * .05, mouth.z - set.position.z + Math.cos(face) * out)
      sprite.scale.setScalar(.04 + Math.min(1, k) * .15)
    }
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
      camZ = lerp(2.25, 1.75, ease(since / 9))
      pitch = -.15
      yaw = Math.sin(since * .17) * .025
      // She looks at you, then down at your hands, and reaches for them. Iri cannot look away from her.
      mum.pose.wR = mum.pose.wL = ease((since - 3.2) / 1.6) * .9
      const eye = new THREE.Vector3(0, set.position.y + 1.55, set.position.z + camZ)
      mum.body.expression.look = since > 3.6 && since < 8 ? eye.clone().setY(1.05) : eye
      mum.body.expression.brow = .4
      iri.body.expression.look = since < 6 ? mum.body.head(new THREE.Vector3()) : eye
      iri.body.expression.mouth = .12
      breathe(since)
      if (since > 3.5) once('after', ENDING.after)
      if (since > 8 && save.osei) once('osei', { who: '', text: OSEI.epilogue[save.osei] })
      shown = quiet(light, ease((since - 2) / 3))
      if (since > 14) dim = ease((since - 14) / 1.8)
      done = since > 16
    }

    pose.z = Z + camZ
    pose.yaw = yaw
    pose.pitch = pitch
    pose.y = 1.55 + (phase === 'deck' ? Math.sin(since * 1.1) * .02 : 0)

    // The lamp.
    const level = choice ? 1 : flame
    const coming = phase === 'come' ? since : 0
    if (!deck) {
      // Wide opens a soft fan over the whole town; narrow is one hard lance at the ship.
      const spreadOut = choice === 'wide' ? ease(coming / 3) : choice === 'narrow' ? 0 : open * .5
      harbour.lamp(level, spreadOut, choice === 'narrow' ? undefined : 0)
      const travel = choice === 'narrow' ? ease(coming / 13) : choice === 'wide' ? ease((coming - 5) / 12) : 0
      ship.position.set(lerp(-9, -7.5, travel), -1.5 + Math.sin(t * .7) * .12, lerp(-88, -27, travel))
      ship.rotation.set(Math.sin(t * .5) * .008, lerp(.5, .28, travel), Math.sin(t * .62) * (choice === 'wide' ? .03 : .014))
      harbour.shipLit(.3 + travel * .7)
      houses.light(choice === 'wide' ? earned + ease(coming / 8) * houses.total : choice === 'narrow' ? earned * ease(coming / 3) : earned * level)
      stage.fog.density = .0135 - level * .003
    }
    harbour.update(dt, pose)
    for (const person of crowd) person.update(dt)
    for (const person of faces) person.update(dt)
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
      harbour.dispose()
      gone = true
      // Loaded but never shown: the deck was not reached.
      if (finished && !deck) { finished.iri.dispose(); finished.mum.dispose() }
      stage.remove(set)
      hidden.forEach(o => { o.visible = true })
      stage.fog = before.fog
      stage.background = before.background
      stage.environmentIntensity = before.env
    }
  }
}
