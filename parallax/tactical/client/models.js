// First person is two bare human hands (kit/humans arms, public/models/arms_bare.glb) posed from a LightState.
// createViewModel(camera).update(state, dt): state = {light, time, alive} (campaign, practice) or the 5v5 view.
// The gather ticks at .8 s and 1.5 s: rig.onTick(hand, 1|2) and a window 'blackout-tick' event {hand, level}.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createAthlete } from './avatars.js'
import { ember } from './flash.js'
import { TIERS, idleHand } from './light-events.js'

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

function haloTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size + .5) / size - .5, (Math.floor(i / size) + .5) / size - .5) * 2
    data.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 2.4], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Flesh lit from inside, like a torch held in a closed hand. The bake (scripts/hands-bake.py) gives, per
// texel, how thin the flesh is (r) and where bone and vein stand in the way (b). Light loses green and blue
// first: thin webs and fingertips come through orange, thick meat a deep red, bone nearly nothing.
function translucent(material, glow) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, glow)
    shader.fragmentShader = `uniform vec3 glowAt[2];
      uniform float glowK[2];
    ` +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float thin = .5, bone = 0.;
        #ifdef USE_ROUGHNESSMAP
          vec3 inner = texture2D(roughnessMap, vRoughnessMapUv).rgb;
          thin = inner.r; bone = inner.b;
        #endif
        float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
        // creases, veins and freckles stay printed on the glow
        vec3 print = clamp(diffuseColor.rgb / vec3(.32, .17, .12), 0., 1.5);
        float grain = mix(1., print.g * print.g, .75);
        float held = 0.;
        for (int i = 0; i < 2; i++) {
          float d = length(-vViewPosition - glowAt[i]);
          // how much flesh the light had to cross to reach this point, and leave toward the eye
          float depth = max(0., d - .016) * 74. + (1. - thin) * 1.6 + bone * 1.7 - edge * edge * 1.1;
          // blood is not spread evenly: cloudy patches in the thick of it
          depth += (.5 - sin(vRoughnessMapUv.x * 310. + sin(vRoughnessMapUv.y * 170.) * 2.) * sin(vRoughnessMapUv.y * 260. + sin(vRoughnessMapUv.x * 130.) * 2.) * .5) * .5 - .25;
          vec3 through = exp(-max(depth, .1) * vec3(.85, 2.9, 4.6));
          totalEmissiveRadiance += glowK[i] * grain * through * vec3(2.1, 1.25, .85);
          held = max(held, glowK[i] * exp(-d * d / .007));
        }
        // What is lit from inside stops reading as lit from outside.
        diffuseColor.rgb *= 1. - .72 * min(1., held);
      }`)
  }
  material.customProgramCacheKey = () => 'bare-hand'
}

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

// Where a hand wants to be, in camera space.
function target(hand, sign, narrow) {
  const x = -sign
  // at rest: loose, half turned, never a matching pair
  if (!hand.present) return sign > 0 ? {
    wrist: V(x * .245 * narrow, -.292, -.485), forward: V(-x * .24, .56, -.8), palm: V(-x * .86, -.42, .2),
    elbow: V(-x * .3, .45, -.84), curls: [.18, .2, .3, .4, .52], splay: .12,
  } : {
    wrist: V(x * .265 * narrow, -.305, -.47), forward: V(-x * .3, .46, -.83), palm: V(-x * .7, -.68, .12),
    elbow: V(-x * .28, .42, -.86), curls: [.25, .14, .22, .34, .42], splay: .22,
  }
  const gathering = hand.charge > 0, lm = hand.landmarks?.length === 21 ? hand.landmarks : null
  const open = hand.shield ? 1 : clamp(hand.open ?? 1, 0, 1)
  const curls = lm ? LANDMARKS.map(pair => curlOf(lm, /** @type {[any, any]} */ (pair))) : Array(4).fill((1 - open) * .98)
  curls.unshift(curls.reduce((s, v) => s + v, 0) / 4)
  // A closed fist turns its curled side a little toward you; an open one shows the back and throws from the palm.
  const forward = V(-x * .2, .93, -.32).lerp(V(x * .1, .94, -.34), open)
  const palm = V(-x * .72, -.06, .7).lerp(V(-x * .12, -.2, -.97), open)
  if (hand.shield) { forward.set(0, 1, -.06); palm.set(0, 0, -1) }
  if (lm) forward.applyAxisAngle(V(0, 0, 1), -clamp(Math.atan2(lm[0].x - lm[9].x, lm[0].y - lm[9].y), -.9, .9))
  const yaw = clamp(hand.aim?.yaw || 0, -.75, .75), pitch = clamp(hand.aim?.pitch || 0, -.45, .45)
  return {
    wrist: V((x * (hand.joined ? .045 : gathering || hand.shield ? .15 : .19) + Math.sin(yaw) * .2) * narrow,
      (hand.shield ? -.11 : gathering ? -.135 : -.21) + Math.sin(pitch) * .2, gathering ? -.465 : hand.shield ? -.45 : -.5),
    forward, palm, elbow: V(-x * .36, .74, -.56), curls, splay: hand.shield ? .2 : open,
  }
}

export function createViewModel(camera, source) {
  const group = new THREE.Group()
  group.name = 'First person'
  group.rotation.y = Math.PI
  camera.add(group)
  const glow = { glowAt: { value: [V(), V()] }, glowK: { value: [0, 0] } }
  const halo = haloTexture(), made = [halo]
  const hands = ['left', 'right'].map(side => {
    const light = new THREE.PointLight(0xff3a18, 0, .4, 2)
    const core = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, color: 0xff6a28, opacity: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }))
    core.material.color.multiplyScalar(4)
    core.name = side + ' ember'
    core.visible = false
    made.push(/** @type {any} */ (core.material))
    group.add(light, core)
    return { side, light, core, arm: null, pose: null, charge: 0, punch: 0 }
  })
  let time = 0, rig = null

  function dress(scene, maps) {
    scene.updateMatrixWorld(true)
    const skins = new Set()
    scene.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return
      mesh.frustumCulled = false
      const material = mesh.material
      made.push(material, mesh.geometry)
      // the importer flips normal y for a mesh without tangents; these pictures need the same
      if (/^skin/.test(material.name)) {
        skins.add(material)
      } else {
        if (maps) Object.assign(material, { map: maps.cloth, normalMap: maps.clothN })
        material.color.setRGB(1, 1, 1)
        material.normalScale.set(1, -1)
        material.roughness = .66
        material.metalness = 0
      }
    })
    for (const material of skins) {
      if (maps) Object.assign(material, { map: maps.skin, normalMap: maps.skinN, roughnessMap: maps.skinD })
      // Cold wet skin: the baked roughness carries the sheen, the pores catch the rim.
      material.color.setRGB(1, 1, 1)
      material.normalScale.set(1, -1)
      material.roughness = maps ? 1 : .5
      material.metalness = 0
      translucent(material, glow)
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
      if (firing) Object.assign(hand, { present: true, open: 1 })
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
      hand.punch = Math.max(0, hand.punch - step * 2.4)
      const aim = target(input, hand.side === 'left' ? 1 : -1, narrow)
      const pose = hand.pose
      const rate = hand.punch > .5 ? 30 : 13, k = pose ? 1 - Math.exp(-rate * step) : 1
      if (!pose) hand.pose = aim
      else {
        for (const key of ['wrist', 'forward', 'palm', 'elbow']) pose[key].lerp(aim[key], k)
        // the camera already saw it open: a thrown hand is open on its first frame
        pose.curls = pose.curls.map((v, j) => lerp(v, aim.curls[j], 1 - Math.exp(-(hand.punch > .5 ? 90 : rate + 9) * step)))
        pose.splay = damp(pose.splay, aim.splay + hand.punch * .4, rate, step)
      }
      const { wrist, forward, palm, elbow, curls, splay } = hand.pose
      // Held too long: the arm shakes with it. The light itself never pulses.
      const shake = charge > 3 ? Math.min(1, (charge - 3) / 1.5) * .0028 : 0
      const at = wrist.clone()
      at.x += shake * (Math.sin(time * 47 + i) + Math.sin(time * 29.3))
      at.y += shake * (Math.sin(time * 53.1) + Math.sin(time * 34 + i * 2))
      at.y += Math.sin(time * 1.6 + i * 2.1) * .0022
      at.z -= Math.sin(hand.punch * Math.PI) * .075
      const f = forward.clone().normalize()
      const p = palm.clone().addScaledVector(f, -palm.dot(f)).normalize()
      if (hand.arm) {
        poseArm(hand.arm, model(at), model(f), model(p), model(elbow).normalize())
        poseFingers(hand.arm, curls, splay)
      }
      // The light is held where the curled fingers close.
      const heart = at.clone().addScaledVector(f, .07).addScaledVector(p, .028)
      // thrown open, the light is past the palm: only the edges of the fingers still carry it
      const thrown = charge > 0 ? 0 : hand.punch ** 4 * .5
      const fill = charge > 0 ? .1 + .9 * Math.min(1, charge / TIERS.full.min) ** 1.35 : thrown
      if (thrown) heart.addScaledVector(p, .045).addScaledVector(f, .03)
      glow.glowK.value[i] = damp(glow.glowK.value[i], fill, charge > 0 ? 20 : 26, step || 1)
      const lit = glow.glowK.value[i]
      glow.glowAt.value[i].copy(heart)
      hand.light.position.copy(model(heart))
      hand.light.intensity = lit * .014
      hand.core.position.copy(model(heart))
      hand.core.visible = lit > .01
      // only what escapes between the fingers: the sprite sits inside the fist and the flesh hides the rest
      hand.core.visible = lit > .01 && charge > 0
      hand.core.material.opacity = lit * lit * .4
      hand.core.scale.setScalar(.018 + lit * .045)
      if (charge > strongest) { strongest = charge; ember.at.copy(heart) }
    }
    ember.charge = group.visible ? strongest : 0
  }

  function dispose() {
    group.removeFromParent()
    for (const item of made) item.dispose()
    rig?.traverse(mesh => mesh.isSkinnedMesh && mesh.skeleton.dispose())
  }

  update({}, 0)
  return view
}
