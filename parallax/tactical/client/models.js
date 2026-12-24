// First person is two bare human hands (kit/humans arms, public/models/arms_bare.glb) posed from a LightState.
// createViewModel(camera).update(state, dt): state = {light, time, alive} (campaign, practice) or the 5v5 view.
// The gather ticks at .8 s and 1.5 s: rig.onTick(hand, 1|2) and a window 'blackout-tick' event {hand, level}.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createAthlete } from './avatars.js'
import { ember, gathered } from './flash.js'
import { TIERS, idleHand } from './light-events.js'
import { cup, restTurn } from './hand-pose.js'
import { createGlow, createMote, skin as fleshSkin, coat, cloth as coatCloth } from './hand-skin.js'

// Operators carry nothing: the light is in their hands.
export const createTagger = () => new THREE.Group()

export function createAvatar(team, id = 0) {
  return createAthlete(team, createTagger, id)
}

const { clamp, damp, lerp } = THREE.MathUtils
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const FINGERS = ['index', 'middle', 'ring', 'pinky']
const LANDMARKS = [[8, 5], [12, 9], [16, 13], [20, 17]]
const SPREAD = [.13, .02, -.09, -.22]

// Camera space (x right, y up, -z ahead) <-> the model, which faces +Z.
const model = v => V(-v.x, v.y, -v.z)

// The skin and canvas pictures, baked beside the GLB.
async function dressings() {
  if (typeof document === 'undefined') return null
  const loader = new THREE.TextureLoader()
  const [skin, skinN, skinD, cloth, clothN] = await Promise.all(['skin', 'skin_n', 'skin_d', 'sleeve', 'sleeve_n'].map(async name => {
    const texture = await loader.loadAsync(`/models/arms_${name}.jpg`)
    texture.flipY = false
    texture.anisotropy = 8
    return texture
  }))
  skin.colorSpace = cloth.colorSpace = THREE.SRGBColorSpace
  return { skin, skinN, skinD, cloth, clothN }
}

// Read the bind pose once: joint positions, rotations and the axis each knuckle bends about.
function articulate(scene, side) {
  const s = side === 'left' ? 'l' : 'r', sign = side === 'left' ? 1 : -1
  const bone = name => scene.getObjectByName(name + '_' + s)
  const at = node => node.getWorldPosition(V())
  const turn = node => node.getWorldQuaternion(new THREE.Quaternion())
  const upper = bone('upperarm'), lower = bone('lowerarm'), hand = bone('hand'), clavicle = bone('clavicle')
  const wrist = at(hand), elbow = at(lower), shoulder = at(upper)
  const forward = at(bone('middle_01')).sub(wrist).normalize()
  // Palm normal: the relaxed bind pose faces down and toward the body's middle.
  const palm = V().crossVectors(at(bone('index_01')).sub(wrist), at(bone('pinky_01')).sub(wrist)).normalize()
  if (palm.y > 0) palm.negate()
  palm.addScaledVector(forward, -palm.dot(forward)).normalize()
  const basis = new THREE.Matrix4().makeBasis(forward, palm, V().crossVectors(forward, palm))
  const joint = (node, axis, rest = 0) => {
    const inverse = turn(node).invert()
    return { node, rest, base: node.quaternion.clone(), axis: axis.clone().applyQuaternion(inverse), spread: palm.clone().applyQuaternion(inverse) }
  }
  const fingers = FINGERS.map(name => {
    const [a, b, c] = [1, 2, 3].map(i => bone(name + '_0' + i))
    const u = at(a).sub(wrist).normalize(), v = at(b).sub(at(a)).normalize(), w = at(c).sub(at(b)).normalize()
    const n1 = V().crossVectors(u, v).normalize(), n2 = V().crossVectors(v, w).normalize()
    return [joint(a, n1, u.angleTo(v)), joint(b, n2, v.angleTo(w)), joint(c, n2)]
  })
  const thumbs = [1, 2, 3].map(i => bone('thumb_0' + i))
  const fold = at(bone('middle_01')).addScaledVector(palm, .045).sub(at(thumbs[0])).normalize()
  const across = V().crossVectors(at(thumbs[1]).sub(at(thumbs[0])).normalize(), fold).normalize()
  return {
    sign, upper, lower, hand, wrist, elbow, shoulder, palm, fingers,
    thumb: thumbs.map(node => joint(node, across)),
    basisInverse: basis.transpose(),
    clavicleInverse: clavicle.matrixWorld.clone().invert(),
    clavicleTurn: turn(clavicle).invert(),
    upperTurn: turn(upper), lowerTurn: turn(lower), handTurn: turn(hand),
  }
}

const basis = new THREE.Matrix4(), swing = new THREE.Quaternion(), twist = new THREE.Quaternion()
const upperQ = new THREE.Quaternion(), lowerQ = new THREE.Quaternion(), handQ = new THREE.Quaternion()
const q = new THREE.Quaternion(), a = V(), b = V(), c = V()

// wrist, forward, palm, elbow (direction elbow -> wrist): all in model space.
function poseArm(arm, wrist, forward, palm, elbow) {
  basis.makeBasis(forward, palm, c.crossVectors(forward, palm)).multiply(arm.basisInverse)
  handQ.setFromRotationMatrix(basis).multiply(arm.handTurn)
  swing.setFromUnitVectors(a.subVectors(arm.wrist, arm.elbow).normalize(), elbow)
  // The forearm takes the turn of the palm, so the wrist never wrings.
  a.copy(arm.palm).applyQuaternion(swing).addScaledVector(elbow, -a.dot(elbow)).normalize()
  b.copy(palm).addScaledVector(elbow, -palm.dot(elbow)).normalize()
  twist.setFromAxisAngle(elbow, Math.atan2(c.crossVectors(a, b).dot(elbow), a.dot(b)) * .85).multiply(swing)
  lowerQ.copy(twist).multiply(arm.lowerTurn)
  swing.setFromUnitVectors(a.subVectors(arm.elbow, arm.shoulder).normalize(), b.set(0, -.25, 1).normalize())
  upperQ.copy(swing).multiply(arm.upperTurn)
  // elbow joint, then shoulder, back from the wrist
  a.subVectors(arm.wrist, arm.elbow).applyQuaternion(twist)
  b.subVectors(arm.elbow, arm.shoulder).applyQuaternion(swing)
  arm.upper.position.copy(wrist).sub(a).sub(b).applyMatrix4(arm.clavicleInverse)
  arm.upper.quaternion.copy(arm.clavicleTurn).multiply(upperQ)
  arm.lower.quaternion.copy(upperQ).invert().multiply(lowerQ)
  arm.hand.quaternion.copy(lowerQ).invert().multiply(handQ)
}

function bend(joint, angle, spread = 0) {
  joint.node.quaternion.copy(joint.base)
  if (spread) joint.node.quaternion.multiply(q.setFromAxisAngle(joint.spread, spread))
  joint.node.quaternion.multiply(q.setFromAxisAngle(joint.axis, angle))
}

function poseFingers(arm, curls, splay) {
  for (const [i, [base, middle, tip]] of arm.fingers.entries()) {
    const curl = curls[i + 1]
    bend(base, .04 + curl * 1.38 - base.rest, SPREAD[i] * splay * arm.sign)
    bend(middle, .07 + curl * 1.66 - middle.rest)
    bend(tip, -.2 + curl * 1.2)
  }
  const curl = curls[0]
  bend(arm.thumb[0], lerp(-.3, .34, curl))
  bend(arm.thumb[1], lerp(-.42, .42, curl))
  bend(arm.thumb[2], lerp(-.2, .75, curl))
}

const curlOf = (lm, [tip, mcp]) => {
  const reach = p => Math.hypot(p.x - lm[0].x, p.y - lm[0].y, (p.z || 0) - (lm[0].z || 0))
  return clamp((1.85 - reach(lm[tip]) / Math.max(1e-4, reach(lm[mcp]))) / .85, 0, 1)
}

// Where a hand wants to be, in camera space. sign > 0 is the left hand. Hands stay low and small:
// fingertips never reach the aim point, and the two never mirror each other.
function target(hand, sign, narrow, camera, raised) {
  const x = -sign, left = sign > 0
  // lying on a rail at waist height: flat, palms down, the dawn deck
  if (hand.lie) return {
    wrist: V((x * .22) * narrow, left ? -.438 : -.43, left ? -.64 : -.625), forward: V(-x * (left ? .2 : .1), -.04, -1), palm: V(0, -1, .04),
    elbow: V(-x * .34, .16, -.93), curls: left ? [.14, .1, .14, .22, .34] : [.1, .06, .1, .18, .28], splay: left ? .22 : .3,
  }
  // at rest: low, half closed, half turned. They come up only to do something.
  const tracked = hand.at || hand.landmarks?.length === 21
  const sway = Math.sin(clamp(hand.aim?.yaw || 0, -.75, .75)) * .05
  if (!hand.present || (!raised && !tracked)) return cup(sign, narrow, sway)
  const gathering = hand.charge > 0, lm = hand.landmarks?.length === 21 ? hand.landmarks : null
  const open = hand.shield ? 1 : clamp(hand.open ?? 1, 0, 1)
  // an open hand is still a living one: the fingers keep a little curl, more toward the little finger
  const loose = left ? [.16, .12, .2, .3] : [.1, .1, .16, .25]
  const curls = lm ? LANDMARKS.map((pair, i) => Math.max(loose[i] * .6, curlOf(lm, /** @type {[any, any]} */ (pair))))
    : loose.map(rest => lerp(.98, hand.shield ? rest * .4 : rest, open))
  // the mouse opening a hand slowly is a gift: the palm turns up and offers it
  const giving = !lm && !hand.shield && !hand.fired && !gathering && open > .02 && open < .98
  if (giving) for (const i of curls.keys()) curls[i] *= .55
  curls.unshift(curls.reduce((s, v) => s + v, 0) / 4)
  // a flat palm holds its thumb in, not out like a claw
  if (hand.shield) curls[0] = .55
  // and a thumb never points straight at your eye
  else if (!lm) curls[0] = Math.max(curls[0], .42)
  // A closed fist turns its curled side a little toward you; an open one shows the back and throws from the palm.
  const forward = V(-x * (left ? .28 : .16), .9, -.42).lerp(V(x * .06, .86, -.5), open)
  const palm = V(-x * .72, -.06, .7).lerp(V(-x * (left ? .3 : .12), -.22, -.93), open)
  if (hand.shield) { forward.set(-x * .1, 1, -.06); palm.set(0, 0, -1) }
  if (giving) { forward.set(-x * .12, .32, -.94); palm.set(-x * .3, .93, .2) }
  if (lm) forward.applyAxisAngle(V(0, 0, 1), -clamp(Math.atan2(lm[0].x - lm[9].x, lm[0].y - lm[9].y), -.9, .9))
  const yaw = clamp(hand.aim?.yaw || 0, -.75, .75), pitch = clamp(hand.aim?.pitch || 0, -.45, .45)
  const reach = hand.joined ? .05 : gathering ? .17 : hand.shield ? .2 : .23
  const pose = {
    wrist: V(x * Math.max(hand.joined ? .04 : .12, reach + x * Math.sin(yaw) * .14) * narrow,
      (hand.shield ? -.185 : gathering ? -.215 : -.28) + Math.sin(pitch) * .07 - (left ? .022 : 0),
      (gathering ? -.5 : hand.shield ? -.5 : -.56) - (left ? .03 : 0)),
    forward, palm, elbow: V(-x * .36, .74, -.56), curls, splay: hand.shield ? -.75 : open * (left ? .5 : .62) - .55,
  }
  if (!hand.at || !camera) return pose
  // Camera play: the palm goes where the player's own palm is on screen, as large as it looks.
  const tan = Math.tan(camera.fov * Math.PI / 360)
  const d = clamp(.095 / (Math.max(.02, hand.at.size) * 2 * tan), .3, 1.2)
  const point = V((hand.at.x * 2 - 1) * tan * camera.aspect * d, (1 - hand.at.y * 2) * tan * d, -d)
  pose.wrist = point.clone().addScaledVector(forward.clone().normalize(), -.065)
  if (!raised) restTurn(pose, sign, hand)
  return { ...pose, point, follow: true }
}

/** Moves a posed arm so the middle of its palm sits on the player's own, however the hand is turned:
 *  otherwise closing or opening a hand that is held still would slide it across the screen. */
function onPalm(group, arm, at, point, repose) {
  arm.hand.updateWorldMatrix(true, true)
  const mean = arm.hand.getWorldPosition(V())
  for (const [root] of arm.fingers) mean.add(root.node.getWorldPosition(V()))
  const seen = model(group.worldToLocal(mean.divideScalar(5)))
  const scale = seen.z / point.z
  at.x += point.x * scale - seen.x
  at.y += point.y * scale - seen.y
  repose(at)
}

export function createViewModel(camera, source) {
  const group = new THREE.Group()
  group.name = 'First person'
  group.rotation.y = Math.PI
  camera.add(group)
  const glow = createGlow()
  const mote = createMote()
  group.add(mote.light)
  const held = V(), middle = V()
  let resting = 0
  const made = []
  const hands = ['left', 'right'].map(side => {
    const light = new THREE.PointLight(0xff9038, 0, .8, 2)
    // no sprite: what you see is the flesh, and this light on the palm side showing through the gaps
    light.name = side + ' ember'
    group.add(light)
    return { side, light, arm: null, pose: null, charge: 0, punch: 0, lift: 0, open: 1, recoil: 9, low: 0 }
  })
  let time = 0, rig = null, pair = false

  function dress(scene, maps) {
    scene.updateMatrixWorld(true)
    const skins = new Set()
    const joint = name => scene.getObjectByName(name).getWorldPosition(V())
    const joints = Object.fromEntries(['l', 'r'].map(s => [s, { elbow: joint('lowerarm_' + s), wrist: joint('hand_' + s) }]))
    scene.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return
      mesh.frustumCulled = false
      const material = mesh.material
      made.push(material, mesh.geometry)
      // the importer flips normal y for a mesh without tangents; these pictures need the same
      if (/^skin/.test(material.name)) {
        skins.add(material)
      } else {
        coatCloth(material, maps)
        coat(mesh, joints)
      }
    })
    for (const material of skins) {
      if (maps) Object.assign(material, { map: maps.skin, normalMap: maps.skinN, roughnessMap: maps.skinD })
      // Cold wet skin: the baked roughness carries the sheen, the pores catch the rim.
      material.color.setRGB(1, 1, 1)
      material.normalScale.set(1, -1)
      material.roughness = maps ? 1 : .5
      material.metalness = 0
      fleshSkin(material, glow)
    }
    if (maps) made.push(...Object.values(maps))
    for (const hand of hands) hand.arm = articulate(scene, hand.side)
    group.add(scene)
    rig = scene
  }

  const load = source ?? (typeof window === 'undefined' ? null : new GLTFLoader().loadAsync('/models/arms_bare.glb').then(gltf => gltf.scene))
  const ready = Promise.all([load, dressings()]).then(([scene, maps]) => { if (scene) { dress(scene, maps); update({}, 0) } })
    .catch(error => console.error('Unable to load your hands.', error))

  const view = { group, ready, update, dispose, onTick: null }

  // 5v5 has no LightState: hands rest low, and a shot snaps the right one open.
  function matchLight(state) {
    const input = state.motion?.webcam ? state.motion : null
    return Object.fromEntries(hands.map(({ side }) => {
      const tracked = input?.[side], firing = side === 'right' && (state.fireAge ?? 10) < .28
      const hand = idleHand()
      if (Number.isFinite(tracked?.x) && Number.isFinite(tracked?.y)) {
        hand.present = true
        const curls = tracked.curls?.filter(Number.isFinite) ?? []
        hand.open = 1 - (curls.length ? clamp(curls.reduce((s, v) => s + v, 0) / curls.length, 0, 1) : .15)
        hand.aim = { yaw: (tracked.x - (side === 'left' ? .34 : .66)) * 1.8, pitch: (.6 - tracked.y) * 1.4 }
      }
      if (firing) Object.assign(hand, { present: true, open: 1, fired: true })
      return [side, hand]
    }))
  }

  function update(state, dt) {
    const step = clamp(dt, 0, .1)
    time = state.time ?? time + step
    group.visible = state.alive !== false
    const light = state.light ?? matchLight(state)
    const narrow = clamp((camera.aspect || 1.78) / 1.5, .5, 1)
    let strongest = 0
    // Two fists held together and just opened: the big one is coming, and the rain holds its breath with you.
    const both = [light.left, light.right]
    if (pair && both.every(h => h && !h.charge && (h.open ?? 1) > .5)) ember.hang = .34
    pair = both.every(h => h?.joined && h.charge >= TIERS.big.min)
    for (const [i, hand] of hands.entries()) {
      const input = light[hand.side] ?? idleHand()
      const charge = input.present ? input.charge || 0 : 0
      for (const [level, at] of [TIERS.lance.min, TIERS.full.min].entries()) {
        if (hand.charge >= at || charge < at) continue
        view.onTick?.(hand.side, level + 1)
        globalThis.window?.dispatchEvent(new CustomEvent('blackout-tick', { detail: { hand: hand.side, level: level + 1 } }))
      }
      // Thrown open after a gather: the hand punches into the light.
      if (hand.charge > .1 && !charge && (input.open ?? 1) > .5) hand.punch = 1
      hand.charge = charge
      // Lock and go (camera): the light gathers in the resting palm; the rest of it is flash.js's.
      const lock = input.present && group.visible && input.lock || null
      ember.lock[i] = lock ? Math.max(.001, lock.p) : 0
      if (lock) ember.aim[i] = lock.aim
      if (ember.kick[i]) { ember.kick[i] = 0; hand.recoil = 0 }
      hand.recoil += step
      hand.punch = Math.max(0, hand.punch - step * 1.4)
      // acting, or only just done: a gather, a throw, the shield, a hand being opened
      const opening = input.open ?? 1
      const acting = charge > 0 || input.shield || input.lock || input.joined || input.fired || hand.punch > .3 || opening < .999 || opening !== hand.open
      hand.open = opening
      hand.lift = acting ? .5 : Math.max(0, hand.lift - step)
      // A camera hand rests on whoever it locks: draw it under them, or it hides the one it is lighting.
      let under = 0
      if (lock && input.at) {
        const { yaw, pitch } = lock.aim
        const theirs = (1 - Math.tan(pitch) / (Math.cos(yaw) * Math.tan(36 * Math.PI / 180))) / 2
        under = Math.max(0, Math.min(.84, theirs + .3) - input.at.y)
      }
      // (it stays down while the hit is watched)
      if (lock || hand.recoil > .7) hand.low = damp(hand.low, under, lock ? 11 : 5, step || 1)
      const seen = input.at && hand.low > .001 ? { ...input, at: { ...input.at, y: input.at.y + hand.low } } : input
      const aim = target(seen, hand.side === 'left' ? 1 : -1, narrow, camera, hand.lift > 0)
      // and it cups, turning its palm up toward you, so the light gathering in it is seen
      if (lock) {
        const cup = Math.min(1, lock.p * 1.6), inward = hand.side === 'left' ? 1 : -1
        aim.palm.lerp(V(inward * .7, .55, .3), .8 * cup)
        aim.forward.lerp(V(inward * .2, .62, -.76), .6 * cup)
        aim.curls = aim.curls.map((v, j) => v + (j ? .34 : .1) * cup)
      }
      // a thrown hand turns its palm in, so you see the light leave it
      if (hand.punch > .2 && !aim.follow) aim.palm.set(hand.side === 'left' ? .8 : -.8, .05, .38)
      // just thrown from: it rolls its palm up to you, the light standing in it (flash.js says how long)
      if (ember.turn[i] && !aim.follow) aim.palm.set(hand.side === 'left' ? .7 : -.7, .34, .62)
      const pose = hand.pose
      const rate = hand.punch > .65 ? 30 : ember.turn[i] ? 22 : hand.lift > 0 ? 13 : 7, k = pose ? 1 - Math.exp(-rate * step) : 1
      if (!pose) hand.pose = aim
      else {
        // a tracked hand is already smoothed and predicted: follow it closely, the arm as one piece
        for (const key of ['wrist', 'forward', 'palm', 'elbow']) pose[key].lerp(aim[key], key === 'wrist' && aim.follow ? 1 - Math.exp(-55 * step) : k)
        // the camera already saw it open: a thrown hand is open on its first frame
        pose.curls = pose.curls.map((v, j) => lerp(v, aim.curls[j], 1 - Math.exp(-(hand.punch > .65 ? 90 : rate + 9) * step)))
        pose.splay = damp(pose.splay, aim.splay + Math.max(0, hand.punch - .6), rate, step)
      }
      if (!aim.point) hand.pose.point = undefined
      else if (hand.pose.point) hand.pose.point.lerp(aim.point, 1 - Math.exp(-55 * step))
      else hand.pose.point = aim.point.clone()
      const { wrist, forward, palm, elbow, curls, splay } = hand.pose
      // Struck: both hands come up before your face, and what you were holding gutters.
      const struck = light.flinch || 0
      // Held too long: the arm shakes with it. The light itself never pulses.
      const shake = charge > 3 ? Math.min(1, (charge - 3) / 1.5) * .0028 : 0
      const at = wrist.clone()
      at.x += shake * (Math.sin(time * 47 + i) + Math.sin(time * 29.3))
      at.y += shake * (Math.sin(time * 53.1) + Math.sin(time * 34 + i * 2))
      at.y += Math.sin(time * 1.6 + i * 2.1) * .0022
      // what left the hand knocks it back and up, fast, and it settles
      const kick = hand.recoil < .05 ? hand.recoil / .05 : Math.exp(-(hand.recoil - .05) / .12)
      at.z += kick * .11
      at.y += kick * .04
      const up = Math.sin(Math.min(1, struck * 1.25) * Math.PI / 2) ** 2, mirror = i ? 1 : -1
      at.x += (mirror * .085 * narrow - at.x) * up
      at.y += (-.11 - (i ? 0 : .025) - at.y) * up
      at.z += (-.34 - at.z) * up
      const f = forward.clone().normalize().lerp(V(-mirror * .3, 1, -.15), up).normalize()
      f.y += kick * .45
      f.normalize()
      const p = palm.clone().lerp(V(-mirror * .15, -.1, -1), up)
      p.addScaledVector(f, -p.dot(f)).normalize()
      if (hand.arm) {
        const repose = from => poseArm(hand.arm, model(from), model(f), model(p), model(elbow).normalize())
        repose(at)
        poseFingers(hand.arm, curls, splay)
        // (a camera hand is held to its place on screen, so the knock has to move that place too)
        if (hand.pose.point) onPalm(group, hand.arm, at, V(0, kick * .05, 0).add(hand.pose.point), repose)
      }
      // The light is held where the curled fingers close.
      const heart = at.clone().addScaledVector(f, .07).addScaledVector(p, .028)
      if (i) middle.add(heart).multiplyScalar(.5)
      else middle.copy(heart)
      // flash.js puts the burst's source here, and says how bright it is this frame
      // on the skin of the palm, so the hand itself cuts it
      ember.palm[i].copy(heart).addScaledVector(p, -.008)
      // the hand that threw glows from inside and cools (flash.js times it); a locking camera hand warms first
      const warm = Math.max(ember.warm[i], lock ? .5 * lock.p * lock.p : 0)
      glow.warmK.value[i] = warm
      // camera hands: warm once raised enough to count, and brighter from the first frame the fist opens
      const fill = ember.hang > 0 ? 1 : charge > 0 ? Math.min(1, gathered(charge) + (input.open || 0) * .5)
        : Math.max(warm * .55, input.ready ? .07 : 0, i ? ember.boost * .9 : 0,
          lock ? .2 + 1.3 * lock.p * lock.p : 0)
      const gutter = struck ? 1 - struck * (.6 + .35 * Math.sin(time * 61 + i * 2) * Math.sin(time * 23)) : 1
      glow.glowK.value[i] = damp(glow.glowK.value[i], fill * gutter, charge > 0 ? 20 : 40, step || 1)
      const lit = glow.glowK.value[i]
      glow.glowAt.value[i].copy(heart)
      hand.light.position.copy(model(heart))
      // (the second part reaches the wrist and the cuff)
      hand.light.intensity = lit * lit * .012 + warm * warm * .014
      if (charge > strongest) { strongest = charge; ember.at.copy(heart) }
      else if (!strongest && (lock || i && !ember.lock[0])) ember.at.copy(heart)
    }
    ember.charge = group.visible ? strongest : 0
    // The ember is there while both hands have nothing else to do and are near enough to hold one thing.
    const idle = [light.left, light.right].every(h => !h || (!h.charge && !h.shield && !h.joined && !h.fired && !h.lock)) &&
      hands.every(h => h.punch < .2) && !light.flinch
    resting = damp(resting, idle ? 1 : 0, idle ? 4 : 18, step || 1)
    const gap = hands[0].pose && hands[1].pose ? hands[0].pose.wrist.distanceTo(hands[1].pose.wrist) : 1
    held.copy(middle)
    held.y += .012
    const k = resting * clamp((.37 - gap) / .05, 0, 1)
    mote.update(held, k, time)
    glow.emberAt.value.copy(held)
    glow.emberK.value = k
  }

  function dispose() {
    group.removeFromParent()
    mote.dispose()
    for (const item of made) item.dispose()
    rig?.traverse(mesh => mesh.isSkinnedMesh && mesh.skeleton.dispose())
  }

  update({}, 0)
  return view
}
