// The story's own things: named people, the windows the player earns, and the ending at the great lamp.
// The director (campaign.js) owns time and input; this file only builds and moves what is seen.
import * as THREE from 'three'
import { createHarbour, LAMP } from './meridian.js'
import { createBody } from './crew-body.js'
import { makeLantern } from './lamps.js'
import { textured } from './blackout-textures.js'
import { loadDeckCast, createReunion, LINE_AT } from './close-up.js'
import { visible } from '../shared/physics.js'
import { ENDING, OSEI } from './places.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const ease = t => smoothstep(clamp(t, 0, 1), 0, 1)

// ---- people ----
// Friendly people wear no tape and carry a lantern or nothing.
const POSE = {
  stand: {},
  lantern: { armR: [[-.22, -.95, .2], [-.05, .05, 1]], wR: 1 },
  // Waiting a long while with a lamp: let hang by the leg, or held up to see by.
  low: { armR: [[-.17, -.98, .08], [-.1, -.93, .36]], wR: 1 },
  high: { armR: [[-.24, -.84, .48], [.12, .42, .9]], wR: 1 },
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
  const lamp = pose === 'stand' ? null : tin ? new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .38, .13) })) : makeLantern()
  if (lamp) { if (!tin) lamp.scale.setScalar(.75); stage.add(lamp) }
  // Pia's coal sits on bare tin: a third as strong, or the cup is a white blot.
  const shine = tin ? 1.7 : 5
  if (glow) { glow.intensity = shine; glow.color.setRGB(1, tin ? .52 : .29, tin ? .22 : .05) }
  const at = new THREE.Vector3()
  stage.updateWorldMatrix(true, false)
  const state = { speed: 0, drop: 0, body: 0, ...POSE[pose] }
  function update(dt, speed = 0) {
    state.speed = speed
    body.apply(state, dt)
    if (!lamp) return
    // The hand is found in the world; the lamp and its light are children of `stage`, which may sit far from it.
    stage.worldToLocal(body.hand(at))
    if (tin) {
      const turn = body.group.rotation.y
      at.x += Math.cos(turn) * .08 + Math.sin(turn) * .06
      at.y += .07
      at.z += -Math.sin(turn) * .08 + Math.cos(turn) * .06
    }
    lamp.position.copy(at)
    glow?.position.set(at.x + Math.sin(body.group.rotation.y) * .15, at.y + (tin ? .14 : 0), at.z + Math.cos(body.group.rotation.y) * .15)
  }
  update(0)
  return {
    group: body.group, body, lamp, update, pose: state,
    move(px, pz, facing) { body.group.position.x = px; body.group.position.z = pz; body.group.rotation.y = facing },
    fade(opacity) { body.fade(opacity); if (glow) glow.intensity = shine * opacity; if (lamp) lamp.visible = opacity > .4 },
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
const LANTERN = { x: .62, z: .52 } // on her deck
// Everyone close-up.js puts on it, made before they are needed; whoever is missing here is simply made then.
const ABOARD = save => [['mara', 'hero'], ['ines', 'hero'], ['old_man', 'near'], ['townsfolk_6', 'near'], [save.osei === 'give' ? 'striker_2' : 'striker_1', 'near']]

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
// What to do at the lamp, and how far along you are: the one thing on screen while it waits for you.
function createPrompt() {
  const root = typeof document !== 'undefined' && document.getElementById('story')
  if (!root) return null
  const make = (tag, css) => Object.assign(document.createElement(tag), { style: css })
  const node = make('div', 'position:absolute;left:50%;top:13vh;transform:translateX(-50%);width:max-content;max-width:90vw;display:grid;justify-items:center;gap:.7rem;text-align:center;font-weight:600;font-size:clamp(1.25rem,2.1vw,1.8rem);letter-spacing:.04em;color:#fff3df;text-shadow:0 1px 3px #000,0 0 6px #000,0 0 22px #000')
  node.setAttribute('role', 'status')
  const text = make('p', 'margin:0')
  const rail = make('div', 'width:16rem;height:5px;border-radius:3px;background:rgb(255 243 223 / .25);box-shadow:0 0 12px #000;overflow:hidden')
  const fill = make('div', 'height:100%;background:#ffb454;transform-origin:left')
  rail.append(fill)
  node.append(text, rail)
  // Under the pause sheet, over everything else.
  const pause = root.querySelector(':scope > #story-pause')
  if (pause) root.insertBefore(node, pause)
  else root.append(node)
  return {
    /** No words hides it. */
    show(words, progress = 0) {
      node.hidden = !words
      node.style.display = words ? 'grid' : 'none'
      if (text.textContent !== words) text.textContent = words
      fill.style.transform = `scaleX(${clamp(progress, 0, 1)})`
    },
    remove: () => node.remove()
  }
}
const WORDS = {
  mouse: {
    ready: 'Hold the button and Space', one: 'Both: button and Space', holding: 'Hold it\u2026',
    open: 'Keep holding. Now press E', again: 'Hold button and Space again', opening: 'Gently\u2026',
    threw: 'Too fast. Hold, then press E'
  },
  hands: {
    ready: 'Close both hands, and hold them', one: 'Both hands', holding: 'Hold it\u2026',
    open: 'Now open your hands, slowly', again: 'Open your hands, slowly', opening: 'Gently\u2026',
    threw: 'Too fast. Close, then open slowly'
  }
}

// A light thrown when it should have been given: it leaves your hands, falls across the harbour and drowns.
function createEmber(set) {
  const core = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3.4, 1), fog: false }))
  const light = new THREE.PointLight(0xff9440, 0, 12, 1.6)
  const velocity = new THREE.Vector3()
  let age = 9
  core.visible = false
  set.add(core, light)
  return {
    throw(pose, aim) {
      const yaw = pose.yaw - aim.yaw, pitch = pose.pitch + aim.pitch
      velocity.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch) + .22, -Math.cos(yaw) * Math.cos(pitch))
      core.position.set(pose.x, pose.y - .35, pose.z - set.position.z).addScaledVector(velocity, .7)
      velocity.multiplyScalar(11)
      age = 0
    },
    update(dt) {
      age += dt
      velocity.y -= 7 * dt
      core.position.addScaledVector(velocity, dt)
      const left = core.position.y < -1.5 ? 0 : Math.max(0, 1 - age / 1.8)
      core.visible = left > 0
      core.scale.set(1, 1, 1).multiplyScalar(.3 + left)
      light.position.copy(core.position)
      light.intensity = 22 * left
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
  const night = new THREE.Color(0x070b12)
  stage.background = night.clone()
  stage.fog = new THREE.FogExp2(night.getHex(), .0135)
  stage.environmentIntensity = .15
  stage.add(set)

  const sky = new THREE.HemisphereLight(0x52648a, 0x14100c, .12)
  const moon = new THREE.DirectionalLight(0x93a9d0, .4)
  moon.position.set(-20, 30, -40)
  moon.target.position.set(0, 0, 0)
  set.add(sky, moon, moon.target)
  // The lights in the picture stay the same in number from the pier to her deck (how many, and how many cast
  // shadows, is part of every shader): the moon and one lantern cast, and on deck they are only moved about.
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  moon.shadow.bias = -.0005
  moon.shadow.normalBias = .02
  Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 16, bottom: -16, near: .5, far: 100 })

  // Pier, lamp, sea, town and the Morrow (meridian.js); this file stages the people.
  const harbour = createHarbour(set)
  const ship = harbour.ship, houses = harbour.houses
  const earned = Math.max(1, earnedWindows(save.windows))

  // Only the people you helped tonight have come down to meet the boat (save.kept): each with their lamp, watching
  // you, then the great lamp, then her. [name, how the lamp is held, what the body does meanwhile]
  /** @type {[string, string, string][]} */
  const everyone = [['Pia', 'cup', 'idle_look_1'], ['Aurel', 'high', 'idle_weight'], ['Sena', 'low', 'idle_1'], ['Toma', 'low', 'idle_look_2'],
    ['Neri', 'high', 'idle_breathe'], ['Marek', 'high', 'idle_3'], ['Lio', 'low', 'idle_2'], ['Osei', 'low', 'idle_weight']]
  const waiting = everyone.filter(([name]) => save.kept?.[name.toLowerCase()])
  // Where they stand, filled in this order, so a few still make a group: two in front, one behind between them, then
  // beside them. [x, z, turn toward a neighbour (+ = toward -x), which spot that neighbour has]
  const SPOTS = [[-1.45, 12.2, .5, 3], [1.15, 11.9, -.45, 4], [.05, 14.1, -.5, 6], [-2.1, 12.4, -.55, 0], [1.9, 12.3, .6, 1],
    [-2.7, 15.2, -.4, 7], [.75, 14.4, .5, 2], [-2, 15.45, .45, 5]]
  // Five real lamps among them, there whether or not anyone is (how many lights is part of every shader); one of
  // them throws shadows. A lamp nobody holds stays dark.
  const lanterns = Array.from({ length: 5 }, (_, i) => {
    const light = new THREE.PointLight(0xff9440, 0, 8, 1.6)
    light.castShadow = i === 1
    light.shadow.mapSize.set(512, 512)
    light.shadow.bias = -.006
    light.shadow.camera.near = .12
    return light
  })
  set.add(...lanterns)
  const crowd = waiting.map(([name, pose, clip], i) => {
    const [x, z, turn, mate] = SPOTS[i]
    // Half to their neighbour, as people waiting do; alone, nearly square to you.
    const face = Math.atan2(LAMP.x - x, LAMP.z - z) + (mate < waiting.length ? turn : turn * .2)
    const person = createPerson(set, PEOPLE[name], { x, z, face, pose, glow: lanterns[i] })
    person.body.person?.play(clip, { fade: 0 })
    if (lanterns[i]) lanterns[i].intensity *= .6
    return person
  })
  // Nobody came: the pier still has one lamp burning on its stones, between you and the dark town.
  if (!waiting.length) {
    const alone = makeLantern()
    alone.scale.setScalar(1.6)
    // Far enough to stand clear above your cupped hands, in the middle of the turned-round view.
    alone.position.set(0, .53, 14.2)
    set.add(alone)
    Object.assign(lanterns[1], { intensity: 4.5, distance: 9 })
    lanterns[1].position.set(0, .23, 14.2)
  }
  // What their eyes are on. While you walk up, not all of them stare at you: the later ones are with their neighbour.
  const watched = new THREE.Vector3()
  const gaze = waiting.map((_, i) => {
    const mate = SPOTS[i][3]
    return i > 1 && mate < i ? new THREE.Vector3(SPOTS[mate][0], 1.5, Z + SPOTS[mate][1]) : null
  })
  // Iri, her mother and the neighbours (close-up.js): loaded as the player arrives, needed forty seconds later.
  let deck = null, reunion = null, cast = null, gone = false
  const aboard = new Map()
  const loading = typeof document === 'undefined' ? Promise.resolve() : loadDeckCast().then(kit => { if (!gone) cast = kit })
    .catch(error => console.warn('nobody on deck', error))
  let arrived = typeof document === 'undefined'
  loading.finally(() => { arrived = true })
  const prompt = createPrompt()
  const ember = createEmber(set)
  // A crate: under someone who sits, or under the lantern.
  function crate(x, z, face, top, foot = 0) {
    const seat = box(deck, std('planks', [1, 1], { color: 0x5a4a3a, roughness: .7 }), x, (top + foot) / 2, z, .46, top - foot, .4)
    seat.rotation.y = face
  }
  // Her deck at dawn: built only when the screen is black. You stand at the rail; they stand beside you.
  function board() {
    for (const person of crowd) person.dispose()
    crowd.length = 0
    const kept = [harbour.group, sky, moon, moon.target, ...lanterns]
    set.children.filter(o => !kept.includes(o)).forEach(o => set.remove(o))
    for (const light of lanterns) light.intensity = 0
    harbour.board()
    houses.group.visible = true
    houses.light(choice === 'wide' ? houses.total : earned)
    // The great lamp, small on its pier across the water, still burning.
    for (const part of harbour.group.children.flatMap(o => o.name === 'Meridian' ? o.children : [o])) {
      if (part.name !== 'Great lamp' && part.name !== 'Meridian / pier') continue
      part.visible = true
      part.position.x += -17
      part.position.z += -44
    }
    harbour.lamp(.6, 0, 0)
    deck = new THREE.Group()
    set.add(deck)
    const edge = [[-4, -3.6], [-1.05, -3.6], [-1.05, 0], [.85, 0], [.3, -1], [3.4, -1]]
    const shape = new THREE.Shape([...edge, [3.4, 8], [-4, 8]].map(([x, z]) => new THREE.Vector2(x, -z)))
    const planks = std('planks', [.45, .45], { color: 0xa18a72, roughness: .42, metalness: .05 })
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .6, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -.6, 0), planks)
    hull.receiveShadow = true
    deck.add(hull)
    const rail = std('iron', [1, 1], { color: 0x6a625a, metalness: .6, roughness: .32 })
    const cap = std('planks', [1, 4], { color: 0x8a6844, roughness: .3 })
    for (let i = 1; i < edge.length; i++) {
      const [ax, az] = edge[i - 1], [bx, bz] = edge[i], length = Math.hypot(bx - ax, bz - az), posts = Math.ceil(length / 1.1)
      for (let k = 0; k <= posts; k++) {
        const x = lerp(ax, bx, k / posts), z = lerp(az, bz, k / posts)
        rod(deck, rail, [x, 0, z], [x, 1.02, z], .024).castShadow = true
      }
      rod(deck, cap, [ax, 1.045, az], [bx, 1.045, bz], .042).castShadow = true
      rod(deck, rail, [ax, .55, az], [bx, .55, bz], .016).castShadow = true
    }
    // Iri and her mother a step along the rail, the neighbours on crates behind you.
    const ready = cast && { ...cast, createPerson: (who, options) => aboard.get(who) ?? cast.createPerson(who, options) }
    try { reunion = ready && createReunion(ready, deck, { osei: save.osei === 'give', seat: crate }) }
    catch (error) { console.warn('nobody on deck', error) } // an empty deck beats a game that cannot end
    // The sun is behind them as it comes. What lights their faces until then is here to be seen: a storm lantern
    // on two crates by the rail.
    crate(LANTERN.x, LANTERN.z, .3, .62)
    crate(LANTERN.x, LANTERN.z, -.2, 1.02, .6)
    const lantern = makeLantern()
    lantern.position.set(LANTERN.x, 1.35, LANTERN.z)
    const flame = lanterns[1]
    flame.color.set(0xff9a48)
    Object.assign(flame, { distance: 6, decay: 1.8, intensity: 3.4 })
    flame.position.set(LANTERN.x, 1.17, LANTERN.z)
    // Two dark spares stand for the ferry's saloon lamp and the thrown ember, neither in the picture from here.
    deck.add(lantern, new THREE.PointLight(0, 0, 1), new THREE.PointLight(0, 0, 1))
    // The renderer only redraws shadows when it is told to (render.js); these people move.
    hull.onBeforeRender = renderer => { renderer.shadowMap.needsUpdate = true }
    // The moon's shadow closes in on the deck while the screen is black; its light comes up where you can see it.
    Object.assign(moon.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .5, far: 60 })
    moon.shadow.camera.updateProjectionMatrix()
    moon.target.position.set(0, .7, 0)
    sunrise(0)
  }
  // Night to first sun, 0..1: the moon swings down into a low warm sun from ahead and to the right,
  // so the deck is striped with long shadows. The harbour's sky and sea follow the fog.
  const from = new THREE.Color(), moonAt = new THREE.Vector3(-20, 30, -40), sunAt = new THREE.Vector3(8, 2.5, -7)
  function sunrise(k) {
    const blend = (colour, a, b) => colour.set(a).lerp(from.set(b), k)
    blend(sky.color, 0x52648a, 0x8197bb)
    blend(sky.groundColor, 0x14100c, 0x4a3728)
    sky.intensity = lerp(.12, .55, k)
    blend(moon.color, 0x93a9d0, 0xff9a4c)
    moon.intensity = lerp(.5, 5.5, k)
    moon.position.copy(moonAt).lerp(sunAt, ease(k * 1.6))
    blend(stage.background, 0x070b12, 0x7d7480)
    stage.fog.color.copy(stage.background)
    stage.fog.density = lerp(.0135, .0085, k)
    stage.environmentIntensity = lerp(.18, .42, k)
    harbour.sunrise?.(k)
  }
  let t = 0, phase = 'arrive', held = 0, waited = 0, open = 0, choice = null, narrowing = false, since = 0, said = {}
  // Seconds left of the answer to a throw, and whether these are hands on a camera (a mouse has no landmarks and never loses one).
  let thrown = 0, camera = false
  const pose = { x: 0, y: 1.55, z: Z + 11, yaw: 0, pitch: 0, roll: 0 }
  const once = (key, line) => { if (!said[key]) { said[key] = true; say(line) } }
  const next = to => { phase = to; since = 0 }

  // Where the palms are: apart wakes the town, together makes one narrow beam.
  function together(light) {
    if (light.lean) return light.lean > 0
    const a = light.left.landmarks?.[0], b = light.right.landmarks?.[0]
    return !!(a && b) && Math.abs(a.x - b.x) < .24
  }

  // Her deck, seen three ways: the sunrise over your own hands, then the two of them, then both together.
  const OUT = { x: .12, y: 1.95, z: 1.1, yaw: -.24, pitch: -.14 }
  const NEAR = { x: .84, y: 1.56, z: .96, yaw: -.6, pitch: -.15 }
  const CLOSE = { x: 1.02, y: 1.5, z: .64, yaw: -.57, pitch: -.12 }
  // Back far enough to take in the neighbours on their crates, the two of them, the lantern and the sun.
  const WIDE = { x: .9, y: 1.95, z: 2.05, yaw: -.12, pitch: -.13 }
  const mix = (a, b, k) => { for (const key of Object.keys(a)) pose[key] = lerp(a[key], b[key], k) }
  const eye = new THREE.Vector3()

  // The player's two fists at the lamp, and what a throw does there.
  function atLamp(dt, events, light) {
    camera ||= !light.left.present || !light.right.present || !!(light.left.landmarks || light.right.landmarks)
    thrown = Math.max(0, thrown - dt)
    const burst = events.find(e => e.type === 'burst')
    if (burst && since > 1) {
      if (thrown < 1.5) say({ who: 'Iri', text: "Don't throw it. Hold it, then let it out slowly." })
      thrown = 4
      held *= .3
      ember.throw(pose, burst.aim)
    }
  }
  function ask(light) {
    if (!prompt) return
    const words = WORDS[camera ? 'hands' : 'mouse']
    const fists = (light.left.charge > 0 ? 1 : 0) + (light.right.charge > 0 ? 1 : 0)
    if (phase === 'join') {
      if (since < .8) prompt.show('')
      else prompt.show(held > 0 ? words.holding : thrown ? words.threw : fists ? words.one : words.ready, held / 3)
    } else if (phase === 'open') {
      const opening = open > 0 && open < .9
      prompt.show(opening ? words.opening : thrown ? words.threw : fists || camera ? words.open : words.again, open / .9)
    } else prompt.show('')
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
      atLamp(dt, events, light)
      const fists = both.charge > 0 && other.charge > 0
      waited += dt
      // Forgiving after a while: one fist will do, and after a minute the lamp takes the light itself.
      held = fists && (both.joined || other.joined || waited > 30) || waited > 30 && (both.charge > 0 || other.charge > 0)
        ? held + dt : Math.max(0, held - dt * 2)
      flame = Math.min(1, held / 3) * .45
      if (held >= 3 || waited > 75) next('open')
    } else if (phase === 'open') {
      camZ = lerp(4.6, 4, ease(open))
      pitch = .06
      atLamp(dt, events, light)
      let now = 0
      for (const e of events) if (e.type === 'give') now = Math.max(now, e.open)
      // Camera hands that are simply open count too, slowly.
      if (!now && since > 2 && !thrown && both.present && other.present && !both.charge && !other.charge && camera && both.open > .8 && other.open > .8) now = Math.min(1, open + dt / 1.5)
      if (!choice && now > open + .001 && open < .3) narrowing = together(light)
      if (now > open) thrown = 0
      open = Math.max(open, now)
      if (since > 20) open = Math.min(1, open + dt / 3)
      flame = .45 + open * .55
      if (open >= .9) {
        choice = narrowing ? 'narrow' : 'wide'
        next('come')
      }
    } else if (phase === 'come') {
      const k = since
      camZ = lerp(4, 1.2, ease(k / 15))
      pitch = .07
      // Narrow: she turns for home at once. Wide: the town first, and she limps in last.
      yaw = choice === 'wide' ? Math.sin(Math.PI * ease(k / 9)) * .42 : 0
      flame = 1
      once('choice', ENDING[choice])
      if (k > 16) dim = ease((k - 16) / 1.5)
      // Held in the dark a moment longer if the people are still loading, never for good.
      // Each of them takes up to 90 ms to make: one a frame, while it is black.
      const who = k > 17.5 && cast && ABOARD(save).find(([name]) => !aboard.has(name))
      if (who) aboard.set(who[0], cast.createPerson(who[0], { lod: who[1] }))
      else if (k > 17.6 && (arrived || k > 26)) { board(); next('deck') }
      shown = quiet(light, 0)
    } else if (phase === 'deck') {
      dim = 1 - ease((since - .4) / 2.2)
      sunrise(ease(since / 14))
      // The windows go out one by one as the sun comes up.
      const lit = choice === 'wide' ? houses.total : earned
      houses.light(lit * (1 - .8 * ease((since - 4) / 17)))
      lanterns[1].intensity = 3.4 + Math.sin(t * 9) * .15 + Math.sin(t * 23) * .1
      if (since > LINE_AT) once('after', ENDING.after)
      if (since > 15.6 && save.osei) once('osei', { who: '', text: OSEI.epilogue[save.osei] })
      if (since > 21) dim = ease((since - 21) / 1.8)
      done = since > 23
    }

    if (phase === 'deck') {
      // Walk the eye from the rail to the two of them, lean in, and step back for the sun.
      if (since < 2.4) mix(OUT, OUT, 0)
      else if (since < 6) mix(OUT, NEAR, ease((since - 2.4) / 3.6))
      else if (since < 15.4) mix(NEAR, CLOSE, ease((since - 6) / 8))
      else mix(CLOSE, WIDE, ease((since - 15.4) / 5.5))
      pose.z += Z
      pose.y += Math.sin(since * 1.1) * .008
      // Your work is done: your hands are down, out of the picture, and nothing stands between you and her face.
      shown = lowered(light)
    } else {
      pose.x = 0
      pose.y = 1.55
      pose.z = Z + camZ
      pose.yaw = yaw
      pose.pitch = pitch
    }

    // The lamp.
    const gutter = thrown > 3 ? (thrown - 3) * (.6 + .4 * Math.sin(t * 40)) : 0
    const level = choice ? 1 : flame * (1 - .7 * Math.min(1, thrown)) + gutter * .5
    const coming = phase === 'come' ? since : 0
    if (!deck) {
      // Wide opens a soft fan over the whole town and comes to rest on her; narrow is one hard lance at the ship.
      const spreadOut = choice === 'wide' ? ease(coming / 3) * (1 - .65 * ease((coming - 9) / 4)) : choice === 'narrow' ? 0 : open * .5
      const travel = choice === 'narrow' ? ease(coming / 13) : choice === 'wide' ? ease((coming - 5) / 12) : 0
      ship.position.set(lerp(-9, -5.5, travel), -1.5 + Math.sin(t * .7) * .12, lerp(-88, -21, travel))
      ship.rotation.set(Math.sin(t * .5) * .008, lerp(.5, .28, travel), Math.sin(t * .62) * (choice === 'wide' ? .03 : .014))
      const at = Math.atan2(LAMP.x - ship.position.x, LAMP.z - ship.position.z)
      harbour.lamp(level, spreadOut, choice === 'narrow' ? at : choice === 'wide' ? at * ease((coming - 9) / 4) : 0)
      harbour.fill(phase === 'join' ? held / 3 : phase === 'open' || phase === 'come' ? 1 : 0)
      harbour.shipLit(.3 + travel * .7)
      houses.light(choice === 'wide' ? earned + ease(coming / 8) * houses.total : earned)
      stage.fog.density = .0135 - level * .003
    }
    ember.update(dt)
    harbour.update(dt, pose)
    if (!deck) {
      if (phase === 'arrive' || phase === 'behind') watched.set(pose.x, pose.y, pose.z)
      else if (phase === 'come') ship.getWorldPosition(watched).setY(3)
      else watched.set(LAMP.x, LAMP.y, Z + LAMP.z)
    }
    crowd.forEach((person, i) => {
      person.body.expression.look = (phase === 'arrive' || phase === 'behind') && gaze[i] || watched
      person.update(dt)
    })
    reunion?.update(since, dt, eye.set(pose.x, pose.y, pose.z))
    ask(light)
    return { pose, light: shown, dim, done, phase, choice }
  }
  // Unlit and lowered: a palm asked to sit far under the screen (models.js puts it where `at` says).
  function lowered(light) {
    const rest = (hand, x) => ({ ...hand, present: true, charge: 0, shield: false, joined: false, open: 1, aim: { yaw: 0, pitch: 0 }, at: { x, y: 3, size: .1 } })
    return { ...light, left: rest(light.left, .2), right: rest(light.right, .8), lean: 0 }
  }
  // The hands stop being a weapon: whatever they do, show them open and unlit.
  function quiet(light, rest) {
    const still = hand => ({ ...hand, charge: 0, shield: false, open: rest ? 1 : hand.open, landmarks: hand.landmarks })
    return { ...light, left: still(light.left), right: still(light.right), lean: 0 }
  }

  return {
    update,
    /** Who is on the pier tonight. */
    who: waiting.map(([name]) => name),
    get phase() { return phase },
    get choice() { return choice },
    dispose() {
      for (const person of crowd) person.dispose()
      crowd.length = 0
      reunion?.dispose()
      prompt?.remove()
      harbour.dispose()
      gone = true
      stage.remove(set)
      hidden.forEach(o => { o.visible = true })
      stage.fog = before.fog
      stage.background = before.background
      stage.environmentIntensity = before.env
    }
  }
}
