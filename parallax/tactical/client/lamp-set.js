// The story's own things: named people, the windows the player earns, and the ending at the great lamp.
// The director (campaign.js) owns time and input; this file only builds and moves what is seen.
import * as THREE from 'three'
import { createHarbour, LAMP } from './meridian.js'
import { horn, BROW } from './meridian-ferry.js'
import { glows } from './meridian-folk.js'
import { catchSun } from './meridian-dawn.js'
import { rand } from './meridian-stone.js'
import { coldLamp, createBody } from './crew-body.js'
import { flame } from './crew.js'
import { makeLantern } from './lamps.js'
import { textured } from './blackout-textures.js'
import { loadDeckCast, createReunion, LINE_AT } from './close-up.js'
import { visible } from '../shared/physics.js'
import { ENDING, OSEI } from './places.js'
import { words } from './hand-help.js'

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
export function createPerson(stage, look, { x = 0, y = 0, z = 0, face = 0, pose = 'lantern', glow = /** @type {THREE.PointLight | null} */ (null), shadow = true, far = false, spec = /** @type {any} */ (undefined), lantern = makeLantern } = {}) {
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
  // Pia keeps hers in the tin she came with: a small flame standing up out of it.
  const tin = look === 'child' && pose !== 'stand'
  const lamp = pose === 'stand' ? null : tin ? flame() : lantern()
  if (lamp) { if (!tin) lamp.scale.setScalar(.75); stage.add(lamp) }
  const cup = tin ? body.group.getObjectByName('held') : null
  // Pia's flame is a hand from her chin: a third as strong as a lantern, or her face is a white blot.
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
    stage.worldToLocal(cup ? cup.getWorldPosition(at) : body.hand(at))
    if (cup) at.y += .072
    else if (tin) {
      const turn = body.group.rotation.y
      at.x += Math.cos(turn) * .08 + Math.sin(turn) * .06
      at.y += .07
      at.z += -Math.sin(turn) * .08 + Math.cos(turn) * .06
    }
    lamp.position.copy(at)
    glow?.position.set(at.x + Math.sin(body.group.rotation.y) * .15, at.y + (tin ? .07 : 0), at.z + Math.cos(body.group.rotation.y) * .15)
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

// Panes above head height that `eye` can see within `spread` of heading `yaw`, each with the face turned our way.
function panesSeen(stage, eye, yaw, spread) {
  let glass = null
  stage.traverse(node => { if (node.name === 'Rain District / glass') glass = node })
  if (!glass) return []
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
    found.push({ pane, normal, off, up, far })
  }
  return found
}

function hang(stage, pane, normal, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pane.wide * .96, pane.tall * .96), material)
  mesh.name = 'earned window'
  mesh.position.copy(pane.at).addScaledVector(normal, .03)
  mesh.lookAt(mesh.position.clone().add(normal))
  stage.add(mesh)
  return { position: mesh.position, mesh }
}

/** Up to `count` windows in sight of `eye` around heading `yaw`, lit warm, most central first. Returns [{position, mesh}]. */
export function lightWindows(stage, eye, yaw, count = 1, spread = .5) {
  room ||= new THREE.MeshBasicMaterial({ map: roomTexture(), color: new THREE.Color(1.7, 1.5, 1.2) })
  const score = c => c.off + Math.abs(c.up - .2) + c.far * .012
  const out = []
  for (const { pane, normal } of panesSeen(stage, eye, yaw, spread).sort((a, b) => score(a) - score(b))) {
    if (out.length >= count) break
    if (out.some(o => o.position.distanceTo(pane.at) < 1.2)) continue
    out.push(hang(stage, pane, normal, room))
  }
  return out
}

// The room behind the window you have just earned, `t` seconds after its lamp: the curtains draw back, somebody
// comes to the glass and waves. Metres; row 0 is the sill. The real frame crosses the middle, so they stand beside it.
function drawHome(data, w, h, wide, tall, side, t) {
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
  const open = .04 + .8 * ease((t - .5) / 1.3), k = Math.min(1, tall / 1.2)
  const at = side * (wide * .5 + .25 - (wide * .5 + .02) * ease((t - 1.2) / 1.5))
  const head = tall * .47, neck = head - .1 * k
  const up = ease((t - 2.8) / .5), hx = at + side * (.2 + .07 * Math.sin(t * 7) * up) * k, hy = neck - .25 * k + .55 * k * up
  const sx = at + side * .12 * k, sy = neck - .08 * k
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = ((x + .5) / w - .5) * wide, Y = (y + .5) / h * tall
    let r = Math.max(.45, 1 - Math.hypot(X / wide, (Y / tall - .66) * .9)), g = r * .68, b = r * .34
    const along = Math.max(0, Math.min(1, ((X - sx) * (hx - sx) + (Y - sy) * (hy - sy)) / ((hx - sx) ** 2 + (hy - sy) ** 2 || 1)))
    if (Math.hypot(X - at, (Y - head) * .85) < .11 * k || Y < neck && Math.hypot((X - at) / (.21 * k), (Y - neck + .3 * k) / (.3 * k)) < 1 ||
      Y < neck - .28 * k && Math.abs(X - at) < .2 * k || up && Math.hypot(X - sx - (hx - sx) * along, Y - sy - (hy - sy) * along) < .045 * k) r = g = b = .015
    if (Math.abs(X) > open * wide * .5) {
      const fold = .7 + .3 * Math.sin(X * 48)
      r = .22 * fold, g = .07 * fold, b = .045 * fold
    }
    const i = (y * w + x) * 4
    data[i] = 255 * r; data[i + 1] = 255 * g; data[i + 2] = 255 * b; data[i + 3] = 255
  }
}

/** The one window a deed has earned: dark until now, near the middle of this view, with somebody behind it.
 *  Step it once a frame (one ray through the town is 20 ms); it ends with {position, mesh, small, play(t)}, or
 *  null where no dark window is in front of you. */
export function* wakeWindow(stage, eye, yaw, pitch = 0) {
  const taken = stage.children.filter(o => o.name === 'earned window')
  const score = c => c.off + c.far * .025 + Math.abs(c.up - pitch - .22) * .5 - (c.pane.tall - 1) * .3
  // Nothing built or hung may stand in the way (washing, awnings): the middle of the pane and three points round it.
  const solid = []
  stage.updateMatrixWorld()
  stage.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && o.material?.visible !== false && !o.material?.transparent) solid.push(o) })
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(eye.x, eye.y, eye.z), to = new THREE.Vector3()
  function* clear({ pane, normal }) {
    for (const [across, above] of [[0, 0], [-.3, 0], [.3, 0], [0, -.3]]) {
      to.copy(pane.at).addScaledVector(normal, .12)
      to[pane.thin === 'x' ? 'z' : 'x'] += across * pane.wide
      to.y += above * pane.tall
      const far = to.sub(from).length()
      ray.set(from, to.divideScalar(far))
      ray.far = far - .02
      // one mesh at a time, a new frame every 10 ms: a whole ray through the street is over 100 ms
      for (let i = 0, t = performance.now(); i < solid.length; i++) {
        if (ray.intersectObject(solid[i], false).length) { yield; return false }
        if (performance.now() - t > 10) { yield; t = performance.now() }
      }
      yield
    }
    return true
  }
  const seen = panesSeen(stage, eye, yaw, .65)
    .filter(c => c.pane.tall > .75 && c.far < 30 && c.up - pitch > -.1 && c.up - pitch < .55 && !taken.some(o => o.position.distanceTo(c.pane.at) < 1.2))
    .sort((a, b) => score(a) - score(b)).slice(0, 8)
  let best = null
  for (const c of seen) if (yield* clear(c)) { best = c; break }
  if (!best) return null
  const w = 48, h = 64, data = new Uint8Array(w * h * 4), side = best.pane.at.x + best.pane.at.z > eye.x + eye.z ? 1 : -1
  const draw = t => drawHome(data, w, h, best.pane.wide, best.pane.tall, side, t)
  draw(0)
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const made = hang(stage, best.pane, best.normal, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.7, 1.5, 1.2) }))
  // too far to make out who is in it: the words should show one of their own
  return { ...made, small: best.far > 11, play(t) { draw(t); map.needsUpdate = true } }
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
const ABOARD = save => [['mara', 'hero'], ['ines', 'hero'], ['old_man', 'near'], ['sil', 'near'], [save.osei === 'give' ? 'striker_2' : 'striker_1', 'near']]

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
// Both hands up fill the lamp. Lowered once it has enough, it opens narrow and warm; held on, it opens wide. No fist
// and no squeeze is asked. LAPSE: a hand the camera loses for a moment is not a hand put down. Seconds.
const ENOUGH = 1, WIDE_AT = 2.5, LAPSE = .5
// The Morrow's way in, [seconds after the lamp opens, x, z, heading]: a light out past the harbour mouth, head on,
// then she swings her whole side to the pier head and lies there, every window toward you.
export const DOCK = Object.freeze({ x: -8.5, z: -12.5 })
const COURSE = [[0, -2, -136, 0], [3.5, -3, -74, .05], [6.5, -1, -36, -.4], [9, -3, -22, -1.05], [12.5, DOCK.x, DOCK.z, -Math.PI / 2]]
const way = new THREE.CatmullRomCurve3(COURSE.map(([, x, z]) => new THREE.Vector3(x, -1.5, z)), false, 'centripetal')
function course(ship, k) {
  let i = 0
  while (i < COURSE.length - 2 && k > COURSE[i + 1][0]) i++
  let f = clamp((k - COURSE[i][0]) / (COURSE[i + 1][0] - COURSE[i][0]), 0, 1)
  if (i === COURSE.length - 2) f = Math.sin(f * Math.PI / 2) // she takes the way off her
  way.getPoint((i + f) / (COURSE.length - 1), ship.position)
  ship.rotation.y = lerp(COURSE[i][3], COURSE[i + 1][3], f)
}

// ---- the meeting ----
// A walk over [x, z] points at `speed`, `since` seconds after setting off.
function along(path, speed, since) {
  let left = Math.max(0, since) * speed
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], length = Math.hypot(bx - ax, bz - az)
    if (left < length) return { x: lerp(ax, bx, left / length), z: lerp(az, bz, left / length), face: Math.atan2(bx - ax, bz - az), speed: since > 0 ? speed : 0 }
    left -= length
  }
  return { x: path.at(-1)[0], z: path.at(-1)[1], face: null, speed: 0 }
}
// Where each of yours ends up at the pier head, in the order of SPOTS: [x, z, the way they face]. The brow lands
// between them (x -2.2). Those who set off on the left stay left, so nobody walks in front of your eye.
const HEAD = [[-1.6, -6.3, -Math.PI / 2], [.55, -6.4, -Math.PI / 2], [-3.6, -5.2, Math.PI], [-4, -4.3, Math.PI],
  [.9, -5.1, Math.PI], [-3, -4, Math.PI], [-.1, -4.6, Math.PI], [-3.3, -2.8, Math.PI]]
const LANE = [-2.8, 3.8, -2.8, -2.8, 3.8, -2.8, 3.8, -2.8]
// Those coming home: [who, along her (z), lamp or waving, where on the pier they go to (world x, z, facing) or nowhere].
/** @type {[string, number, string, number[]?][]} */
const HOMEWARD = [
  ['oda', -6.3, 'lantern', [-2.75, -6.3, Math.PI / 2]], ['company_4', -5.1, 'stand', [-.55, -6.5, Math.PI / 2]],
  ['company_3', -7.6, 'lantern', [-3.6, -6.4, .5]], ['crew_3', -9.1, 'stand'], ['teo', -3.1, 'lantern'], ['townsfolk_6', -.9, 'stand'],
  ['striker_4', 1.6, 'lantern'], ['crew_4', 4.5, 'stand']]
const RAISED = [[-.55, .12, .82], [-.12, .98, .14]]
// Both hands held out to whoever stands in front of you.
const REACH = { armR: [[-.2, -.72, .66], [.22, .1, 1]], armL: [[.2, -.72, .66], [-.22, .1, 1]], wR: 1, wL: 1 }

// Real people at her rail, on the side the pier sees, riding with her; three of them come ashore.
function createHomeward(harbour) {
  const ship = harbour.ship
  const people = HOMEWARD.map(([who, z, pose, ashore]) => {
    const person = createPerson(ship, 'torch', { x: 2.35, y: BROW.deck, z, face: Math.PI / 2, pose, spec: { who }, shadow: false, far: !ashore })
    harbour.dry(person.group)
    if (person.lamp) harbour.dry(person.lamp)
    // Her ship in the world: the foot of the brow, then their place (world → her deck, once she lies at DOCK).
    const local = (x, wz) => [wz - DOCK.z, DOCK.x - x]
    const path = ashore && [[2.35, z], [2.6, BROW.z], local(DOCK.x - BROW.z, -6.95), local(ashore[0], ashore[1])]
    return { person, pose, ashore, path }
  })
  const halos = glows(people.flatMap(() => [0, -9, 0]), .15, 0xffb060)
  ship.add(halos)
  return {
    people,
    /** `k`: seconds since the lamp opened. */
    update(dt, k, look) {
      ship.updateWorldMatrix(true, false)
      people.forEach(({ person, pose, ashore, path }, i) => {
        // Not drawn while she is only a light: they could not be seen, and the player waits at the lamp with her out there.
        person.group.visible = k > 3
        if (person.lamp) person.lamp.visible = k > 3
        // Arms up as she comes in: lamps held high, empty hands waving.
        const up = ease((k - 7.5 - i * .25) / 1.5)
        const walk = path ? along(path, 1.35, k - 13.6 - i * 1.2) : null
        const landed = walk && walk.face === null
        if (landed) Object.assign(person.pose, REACH)
        else if (walk?.speed) Object.assign(person.pose, pose === 'stand' ? { wR: 0, wL: 0 } : POSE.lantern)
        else if (up > 0) Object.assign(person.pose, { armR: pose === 'stand' ? [[-.62, .5, .4], [-.15 + .55 * Math.sin(k * 7 + i * 2), 1, .12]] : RAISED, wR: up })
        if (walk) {
          // On the pier their feet are on its stones, however she rides.
          person.group.position.y = walk.speed || landed ? -ship.position.y : BROW.deck
          // (her heading is -90°: a facing in the world is that much more on her deck)
          const face = landed ? /** @type {number[]} */ (ashore)[2] + Math.PI / 2 : walk.speed ? walk.face : Math.PI / 2
          person.move(walk.x, walk.z, face)
        }
        person.body.expression.look = look
        person.update(dt, walk?.speed || 0)
        const p = halos.geometry.attributes.position
        if (person.lamp) p.setXYZ(i, person.lamp.position.x, person.lamp.position.y, person.lamp.position.z)
      })
      halos.geometry.attributes.position.needsUpdate = true
    },
    dispose() {
      for (const { person } of people) person.dispose()
      people.length = 0
      ship.remove(halos)
      halos.geometry.dispose()
      halos.material.dispose()
    }
  }
}
// Everyone else who came down: places further back on the pier, the nearer rows filled first.
function behind(count) {
  const random = rand(58), seats = []
  for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) {
    const x = (col - 3) * 1.08 + (random() - .5) * .5, z = 16.9 + row * 1.3 + (random() - .5) * .8
    seats.push({ x: clamp(x, -3.45, 3.45), z })
  }
  for (const side of [-1, 1]) for (const z of [13.6, 15.1]) seats.push({ x: side * (3.3 + random() * .2), z })
  return seats.map(seat => ({ ...seat, order: seat.z + random() * 4 })).sort((a, b) => a.order - b.order).slice(0, count).map(({ x, z }) => ({
    x, y: 0, z, face: Math.atan2(LAMP.x - x, LAMP.z - z) + (random() - .5) * .6, scale: random() < .12 ? .72 : .95 + random() * .11 }))
}

// Everyone else: real people of the shared cast, so no head turned to you is blank. They wear the faces of those
// coming home, who are never in the picture with them. Posed once and left so (bones sent again only while the lamps
// go up): no shadows, not in the water, and culled once all of theirs has been drawn behind the first black.
function createTown(set, harbour, seats, eyes) {
  const group = new THREE.Group()
  group.name = 'the great lamp / behind'
  set.add(group)
  const halos = glows(seats.flatMap(() => [0, -9, 0]), .15, 0xffb060)
  if (seats.length) group.add(halos)
  const clips = ['idle_1', 'idle_weight', 'idle_2', 'idle_3', 'idle_breathe']
  const people = seats.map(({ x, z, face, scale }, i) => {
    const person = createPerson(group, 'torch', { x, z, face, spec: { who: HOMEWARD[i % HOMEWARD.length][0] }, shadow: false, far: z > 17.5, lantern: coldLamp }) // crew-body's one-draw lantern, warm until chilled
    person.group.scale.multiplyScalar(scale)
    person.body.person?.play(clips[i % clips.length], { fade: 0 })
    person.body.expression.look = eyes
    for (let n = 0; n < 10; n++) person.update(.1)
    harbour.dry(person.group)
    if (person.lamp) harbour.dry(person.lamp)
    return person
  })
  let version = 0, up = 0, frames = 0
  const skinned = []
  set.updateWorldMatrix(true, true)
  group.traverse((/** @type {any} */ mesh) => {
    if (!mesh.isSkinnedMesh) return
    skinned.push(mesh)
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius *= 1.15
    mesh.userData.still = true // frame.js: no motion to draw
    const skeleton = mesh.skeleton, send = skeleton.update.bind(skeleton)
    let sent = -1
    skeleton.update = () => { if (sent !== version) { sent = version; send() } }
  })
  const flames = () => {
    const at = halos.geometry.attributes.position
    people.forEach(({ lamp }, i) => { if (lamp) at.setXYZ(i, lamp.position.x, lamp.position.y - .15, lamp.position.z) })
    at.needsUpdate = true
  }
  flames()
  return {
    update() { if (frames < 8 && ++frames === 8) for (const mesh of skinned) mesh.frustumCulled = true },
    raise(k) {
      k = clamp(k, 0, 1)
      if (k === up) return
      up = k
      people.forEach((person, i) => {
        const own = ease(k * 1.6 - i % 5 * .12)
        person.pose.armR = POSE.lantern.armR.map((part, n) => part.map((v, a) => lerp(v, RAISED[n][a], own)))
        person.update(.033)
      })
      version++
      flames()
    },
    dispose() {
      for (const person of people) person.dispose()
      people.length = 0
      halos.geometry.dispose()
      halos.material.dispose()
      group.removeFromParent()
    }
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
  houses.keepDark(earned, earnedWindows(save.dark || []))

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
  // Behind those, the rest of the town that came: more of them the more windows are lit. None, if nobody was helped.
  const homeward = createHomeward(harbour)
  const town = createTown(set, harbour, behind(waiting.length ? clamp(Math.round(3 + earnedWindows(save.windows) * .4), 4, 12) : 0),
    new THREE.Vector3(LAMP.x, 1.6, Z + LAMP.z))
  // Iri, her mother and the neighbours (close-up.js): loaded as the player arrives, needed forty seconds later.
  let reunion = null, cast = null, gone = false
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
  // Her deck at dawn, where you stand at the rail and they stand beside you. It is all made now and kept hidden,
  // so the night is not stopped for it when you go aboard: the set's first black builds its shaders.
  const deck = new THREE.Group()
  deck.name = 'the great lamp / deck'
  deck.visible = false
  set.add(deck)
  // Two dark spares stand for the ferry's saloon lamp and the thrown ember, neither in the picture from her deck:
  // how many lamps are lit is part of every shader.
  const spares = [new THREE.PointLight(0, 0, 1), new THREE.PointLight(0, 0, 1)]
  for (const spare of spares) spare.visible = false
  set.add(...spares)
  buildDeck()
  function buildDeck() {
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
    // The sun is behind them as it comes. What lights their faces until then is a storm lantern on a crate by the
    // rail, low enough that no view catches only its handle.
    crate(LANTERN.x, LANTERN.z, .3, .62)
    const lantern = makeLantern()
    lantern.position.set(LANTERN.x, .95, LANTERN.z)
    deck.add(lantern)
    // The renderer only redraws shadows when it is told to (render.js); these people move.
    hull.onBeforeRender = renderer => { renderer.shadowMap.needsUpdate = true }
  }
  // Her people, one a frame, then the whole deck drawn a few times while the screen is still black: every
  // texture and shadow of hers goes up then, and nothing is left to build when you step aboard.
  let ready = false, seated = false, shownFor = 0
  function prepare() {
    if (ready || !arrived) return
    const who = cast && !seated && ABOARD(save).find(([name]) => !aboard.has(name))
    if (who) return void aboard.set(who[0], cast.createPerson(who[0], { lod: who[1] }))
    if (cast && !seated) {
      // Iri and her mother a step along the rail, the neighbours on crates behind you.
      seated = true
      try { reunion = createReunion({ ...cast, createPerson: (name, options) => aboard.get(name) ?? cast.createPerson(name, options) }, deck, { osei: save.osei === 'give', seat: crate }) }
      catch (error) { console.warn('nobody on deck', error) } // an empty deck beats a game that cannot end
      // The sunrise's warm edge, on the people only (as meridian.js would at the first light), patched now.
      for (const thing of deck.children) {
        let person = /** @type {any} */ (thing).geometry?.type === 'LatheGeometry'
        thing.traverse((/** @type {any} */ node) => { person ||= node.isSkinnedMesh })
        if (person) catchSun(thing)
      }
      return
    }
    deck.visible = true
    deck.traverse(o => { o.frustumCulled = false })
    if (++shownFor > 5) { deck.visible = false; ready = true }
  }
  function board() {
    for (const person of crowd) person.dispose()
    crowd.length = 0
    town.dispose()
    homeward.dispose()
    const kept = [harbour.group, sky, moon, moon.target, ...lanterns, ...spares, deck]
    set.children.filter(o => !kept.includes(o)).forEach(o => set.remove(o))
    for (const light of lanterns) light.intensity = 0
    harbour.reach(0)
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
    deck.visible = true
    for (const spare of spares) spare.visible = true
    const flame = lanterns[1]
    flame.color.set(0xff9a48)
    Object.assign(flame, { distance: 6, decay: 1.8, intensity: 3.4 })
    flame.position.set(LANTERN.x, 1.17, LANTERN.z)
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
  let t = 0, phase = 'arrive', held = 0, open = 0, choice = null, since = 0, said = {}, holding = 0
  // When both hands were last up; seconds without getting further; seconds with both hands put down.
  let upAt = -9, stall = 0, down = 0, level = 0, lastAim = 0, camera = false, boarded = false
  const pose = { x: 0, y: 1.55, z: Z + 11, yaw: 0, pitch: 0, roll: 0 }
  const white = new THREE.Color(1.04, 1.1, 1.16), warm = new THREE.Color(1.08, .78, .5), tint = new THREE.Color(1, 1, 1)
  const lens = new THREE.Vector3(LAMP.x, LAMP.y, LAMP.z), toHands = new THREE.Vector3(), struck = new THREE.Vector3()
  const once = (key, line) => { if (!said[key]) { said[key] = true; say(line) } }
  const next = to => { phase = to; since = 0 }

  // Her deck, seen three ways: the sunrise over your own hands, then the two of them, then both together.
  const OUT = { x: .12, y: 1.95, z: 1.1, yaw: -.24, pitch: -.14 }
  const NEAR = { x: .84, y: 1.56, z: .96, yaw: -.6, pitch: -.15 }
  const CLOSE = { x: 1.02, y: 1.5, z: .64, yaw: -.57, pitch: -.12 }
  // Back far enough to take in the neighbours on their crates, the two of them, the lantern and the sun.
  const WIDE = { x: .9, y: 1.95, z: 2.05, yaw: -.12, pitch: -.13 }
  const mix = (a, b, k) => { for (const key of Object.keys(a)) pose[key] = lerp(a[key], b[key], k) }
  const eye = new THREE.Vector3()

  // What the two hands are doing this frame. Up: holding light, or raised as a shield.
  function hands(events, light) {
    const { left, right } = light
    camera ||= !left.present || !right.present || !!(left.landmarks || right.landmarks)
    const both = [left, right].every(h => h.charge > 0 || h.shield)
    if (both) upAt = t
    return { both, burst: events.find(e => e.type === 'burst') }
  }
  // A light thrown at the harbour: it flies, and the water, the house fronts and the ring answer at once.
  function throwIt(burst) {
    ember.throw(pose, burst.aim)
    const yaw = pose.yaw - burst.aim.yaw
    harbour.flash(struck.set(pose.x - Math.sin(yaw) * 32, 1.5, pose.z - Z - Math.cos(yaw) * 32), 1.25)
  }
  function ask() {
    if (!prompt) return
    const act = phase === 'open' ? 'lampKeep' : phase === 'join' && since >= .8 ? 'lamp' : ''
    prompt.show(act && words(act, camera), held / WIDE_AT)
  }

  // Lamps go up with the arms that hold them, at the front and behind.
  const rest = waiting.map((_, i) => crowd[i].pose.armR)
  function raise(k) {
    town.raise(k)
    crowd.forEach((person, i) => {
      if (waiting[i][0] === 'Pia' || !rest[i]) return
      const own = ease(k * 1.6 - i * .08)
      person.pose.armR = rest[i].map((part, n) => part.map((v, a) => lerp(v, RAISED[n][a], own)))
    })
  }

  // As she comes round, yours walk down to the pier head to meet her.
  const paths = waiting.map((_, i) => [[SPOTS[i][0], SPOTS[i][1]], [LANE[i], SPOTS[i][1] - 1.6], [LANE[i], i % 2 && LANE[i] > 0 ? -6.2 : -1], [HEAD[i][0], HEAD[i][1]]])
  const pace = waiting.map(() => 0)
  function meet(k) {
    crowd.forEach((person, i) => {
      const walk = along(paths[i], 1.45, k - 3.6 - i * .3)
      pace[i] = walk.speed
      if (walk.speed) person.move(walk.x, walk.z, walk.face)
      else if (walk.face === null) {
        person.move(walk.x, walk.z, HEAD[i][2])
        // The two nearest the brow put their lamps by and take the hands of whoever comes off it.
        if (i < 2 && k > 16.4 + i * 1.2 && waiting[i][0] !== 'Pia') Object.assign(person.pose, REACH)
      }
    })
  }

  function update(dt, { events, light }) {
    t += dt
    since += dt
    let dim = 0, shown = light, done = false, hint = 0
    let camX = 0, camY = 1.55, camZ = pose.z - Z, yaw = 0, pitch = .02, target = 0

    if (phase === 'arrive') {
      // Black a moment longer while her deck is made ready (never for good: a slow load finishes it later).
      if (!ready && (holding += dt) < 12) { prepare(); since = 0 }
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
    } else if (phase === 'join' || phase === 'open') {
      // The lamp waits as long as it takes. Nothing here moves on without the hands.
      const act = hands(events, light)
      once('ask', ENDING.ask)
      const gone = t - upAt >= LAPSE
      if (act.both) held += dt
      // The longer they are up, the wider it will open: the words and the bar say so while it can still be chosen.
      if (held >= WIDE_AT) choice = 'wide'
      else if (held >= ENOUGH && gone) choice = 'narrow'
      else if (held >= ENOUGH) phase = 'open'
      else {
        // Put down before it has enough, it drains away.
        if (gone) held = Math.max(0, held - dt * .12)
        if (act.burst && !act.both) throwIt(act.burst)
      }
      open = choice ? 1 : clamp((held - ENOUGH) / (WIDE_AT - ENOUGH), 0, 1)
      if (choice) {
        harbour.flash(struck.copy(lens), choice === 'wide' ? 1.1 : .35)
        next('come')
      }
      stall = act.both || choice ? 0 : stall + dt
      // Both hands put down for minutes on end dims the night. It never wins it.
      const aim = light.left.aim.yaw + light.right.aim.yaw + light.left.aim.pitch
      const busy = events.length || light.left.charge || light.right.charge || light.left.shield || light.right.shield || Math.abs(aim - lastAim) > .03
      lastAim = aim
      down = busy ? 0 : down + dt
      dim = .6 * ease((down - 150) / 40)
      camZ = lerp(lerp(8.5, 4.6, ease(since / 4)), 4, ease(open))
      if (choice) camZ = 4
      pitch = .06
      target = choice ? 1 : phase === 'open' ? .45 + open * .4 : held / ENOUGH * .42
      hint = choice ? 0 : ease((stall - 10) / 2)
    } else if (phase === 'come') {
      const k = since, wide = choice === 'wide'
      // Over your shoulder while she crosses the harbour: the pier lifts its lamps and sets off. Then round to her,
      // and up a step, so that you see all of her over the heads of those who meet her.
      const back = waiting.length ? ease((k - 3) / 1.6) - ease((k - 6.2) / 1.6) : 0
      const ahead = (wide ? Math.sin(Math.PI * ease(k / 8)) * .3 : 0) + .39 * ease((k - 8) / 5)
      const rise = ease((k - 8) / 6)
      yaw = lerp(ahead, Math.PI, back)
      camX = -.3 * rise
      camY = lerp(1.55, 3.15, rise)
      camZ = lerp(lerp(4, .2, rise), 8.3, back)
      pitch = lerp(lerp(.07, -.045, rise), -.05, back)
      raise(ease((k - 3.6) / 2.6))
      meet(k)
      harbour.ferry.brow(ease((k - 12.2) / 1.4))
      once('choice', ENDING[choice])
      if (k > .8 && !said.horn1) { said.horn1 = true; horn(.45) }
      if (k > 7.8 && !said.horn2) { said.horn2 = true; horn(.75) }
      if (k > 12 && !said.horn3) { said.horn3 = true; horn(1) }
      target = wide ? 1 : .92
      dim = ease((k - 22.8) / 1.1)
      // A load too slow for the first black is finished in this one: nothing of hers is ever built in sight.
      if (k > 23.9) prepare()
      if (k > 24 && (ready || k > 36)) { board(); boarded = true; next('deck') }
      // As she draws close your hands come down, so nothing stands between you and her.
      shown = k > 10 ? lowered(light) : quiet(light, 0)
    } else if (phase === 'deck') {
      dim = 1 - ease((since - .1) / 1.7)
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
      pose.x = camX
      pose.y = camY
      pose.z = Z + camZ
      pose.yaw = yaw
      pose.pitch = pitch
    }

    // The lamp and the Morrow.
    level += (target - level) * Math.min(1, dt * 5)
    if (!boarded) {
      const coming = phase === 'come' ? since : 0, wide = choice === 'wide'
      // The Morrow comes: straight home for a narrow lamp; a wide one wakes the town first and she follows.
      course(ship, wide ? Math.max(0, coming - 1) * 1.05 : coming)
      // Alongside, she lies almost still.
      const docked = ease((coming - 9) / 3.5), ride = 1 - .85 * docked
      ship.position.y += Math.sin(t * .7) * .12 * ride
      ship.rotation.x = Math.sin(t * .5) * .008 * ride
      ship.rotation.z = Math.sin(t * .62) * .014 * ride
      const on = !choice ? 0 : wide ? ease((coming - 6.5) / 3) : ease(coming / 2.5)
      const at = Math.atan2(LAMP.x - ship.position.x, LAMP.z - ship.position.z)
      const spreadOut = wide ? lerp(.95, .05, on) * ease(coming / 1.2) : 0
      tint.setRGB(1, 1, 1).lerp(wide ? white : warm, choice ? ease(coming / 2) : open)
      // The beam brings her in and then leaves the picture to her.
      harbour.aim(on, Math.hypot(LAMP.x - ship.position.x, LAMP.z - ship.position.z) + 1, tint, docked)
      // Waiting, it breathes toward you, and its rings fill and empty.
      harbour.lamp(level + hint * (.05 + .04 * Math.sin(t * 2.2)), spreadOut, at * on)
      harbour.fill(phase === 'join' ? Math.max(held / WIDE_AT, hint * (.3 + .2 * Math.sin(t * 2.2))) : phase === 'open' || phase === 'come' ? 1 : 0)
      toHands.set(pose.x - Math.sin(pose.yaw) * .9, pose.y - .32, pose.z - Z - Math.cos(pose.yaw) * .9)
      harbour.reach(hint, lens, toHands)
      harbour.shipLit(.4 + .6 * ease(coming / 9))
      harbour.ferry.flare(clamp((-ship.position.z - 40) / 60, 0, 1))
      houses.light(wide ? earned + ease(coming / 8) * houses.total : earned)
      stage.fog.density = .0135 - level * (wide ? .005 : .003)
    }
    ember.update(dt)
    if (!boarded) town.update()
    harbour.update(dt, pose)
    if (!boarded) {
      if (phase === 'arrive' || phase === 'behind') watched.set(pose.x, pose.y, pose.z)
      else if (phase === 'come') ship.getWorldPosition(watched).setY(3)
      else watched.set(LAMP.x, LAMP.y, Z + LAMP.z)
    }
    crowd.forEach((person, i) => {
      person.body.expression.look = (phase === 'arrive' || phase === 'behind') && gaze[i] || watched
      person.update(dt, pace[i])
    })
    if (!boarded) homeward.update(dt, phase === 'come' ? since : 0, eye.set(pose.x, pose.y, pose.z))
    if (boarded) reunion?.update(since, dt, eye.set(pose.x, pose.y, pose.z))
    ask()
    return { pose, light: shown, dim, done, phase, choice, ghost: hint > 0 && (phase === 'join' || phase === 'open') ? camera ? 'shield' : 'join' : null }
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
      town.dispose()
      homeward.dispose()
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
