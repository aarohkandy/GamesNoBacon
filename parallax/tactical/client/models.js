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

// How much light gets through at each vertex: fingertips a lot, the forearm none.
function thinness(mesh) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes
  const of = mesh.skeleton.bones.map(({ name }) => /_0[23]_/.test(name) ? 1 : /_01_/.test(name) ? .72 : /^hand_/.test(name) ? .34 : 0)
  const thin = new Float32Array(skinIndex.count)
  for (let i = 0; i < thin.length; i++)
    for (let k = 0; k < 4; k++) thin[i] += skinWeight.getComponent(i, k) * of[skinIndex.getComponent(i, k)]
  mesh.geometry.setAttribute('thin', new THREE.BufferAttribute(thin, 1))
}

// Flesh lit from inside: red where it is thick, orange at the thin edges, creases and pores stay dark.
function translucent(material, glow) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, glow)
    shader.vertexShader = 'attribute float thin;\nvarying float vThin;\nvarying vec3 vFlesh;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvThin = thin;\nvFlesh = position;')
    shader.fragmentShader = `uniform vec3 glowAt[2];
      uniform float glowK[2];
      varying float vThin;
      varying vec3 vFlesh;
      float flesh(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        float n = dot(i, vec3(1., 57., 113.));
        vec4 a = fract(sin(n + vec4(0., 1., 57., 58.)) * 43758.5453), b = fract(sin(n + 113. + vec4(0., 1., 57., 58.)) * 43758.5453);
        return mix(mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y), mix(mix(b.x, b.y, f.x), mix(b.z, b.w, f.x), f.y), f.z);
      }
    ` +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
        float tone = dot(diffuseColor.rgb, vec3(.299, .587, .114));
        float crease = clamp(pow(tone / .25, 4.), .16, 1.5);
        // Blood and bone under the skin: blotches, and thin dark veins.
        float warp = flesh(vFlesh * 90.);
        float vein = 1. - smoothstep(0., .07, abs(flesh(vFlesh * 62. + warp * 1.8) - .5));
        crease *= (.62 + .76 * flesh(vFlesh * 210.)) * (1. - .42 * vein);
        float held = 0.;
        for (int i = 0; i < 2; i++) {
          vec3 d = -vViewPosition - glowAt[i];
          float near = exp(-dot(d, d) / .0058);
          float k = glowK[i] * near * vThin;
          float hot = clamp(edge * edge * 1.5 + near * near * .5 - .35, 0., 1.);
          totalEmissiveRadiance += k * crease * mix(vec3(.5, .006, .001), vec3(2.6, .3, .03), hot) * (.3 + 2.2 * edge * edge + near * near);
          held = max(held, glowK[i] * near);
        }
        // What is lit from inside stops reading as lit from outside.
        diffuseColor.rgb *= 1. - .8 * min(1., held * 1.4);
      }`)
  }
  material.customProgramCacheKey = () => 'bare-hand'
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
  if (!hand.present) return {
    wrist: V(x * .27 * narrow, -.335, -.53), forward: V(-x * .3, .42, -.86), palm: V(-x * .75, -.6, .25),
    elbow: V(-x * .25, .4, -.88), curls: [.3, .3, .4, .48, .55], splay: 0,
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
    wrist: V((x * (hand.joined ? .045 : gathering || hand.shield ? .17 : .2) + Math.sin(yaw) * .2) * narrow,
      (hand.shield ? -.11 : gathering ? -.15 : -.23) + Math.sin(pitch) * .2, hand.shield ? -.47 : -.53),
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
      map: halo, color: 0xff4a18, opacity: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }))
    core.material.color.multiplyScalar(3)
    core.name = side + ' ember'
    core.visible = false
    made.push(/** @type {any} */ (core.material))
    group.add(light, core)
    return { side, light, core, arm: null, pose: null, charge: 0, punch: 0 }
  })
  let time = 0, rig = null

  function dress(scene) {
    scene.updateMatrixWorld(true)
    const skins = new Set()
    scene.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return
      mesh.frustumCulled = false
      const material = mesh.material
      made.push(material, mesh.geometry)
      if (/^skin/.test(material.name)) {
        thinness(mesh)
        skins.add(material)
      } else {
        material.color.setScalar(.34)
        material.roughness = .78
      }
    })
    for (const material of skins) {
      // Wet, cold skin: the pores catch the rim light.
      material.roughness = .43
      material.color.setRGB(.9, .86, .84)
      material.normalScale?.setScalar(.7)
      translucent(material, glow)
    }
    for (const hand of hands) hand.arm = articulate(scene, hand.side)
    group.add(scene)
    rig = scene
  }

  const load = source ?? (typeof window === 'undefined' ? null : new GLTFLoader().loadAsync('/models/arms_bare.glb').then(gltf => gltf.scene))
  const ready = Promise.resolve(load).then(scene => { if (scene) { dress(scene); update({}, 0) } })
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
        pose.curls = pose.curls.map((v, j) => lerp(v, aim.curls[j], 1 - Math.exp(-(rate + 9) * step)))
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
      const fill = charge > 0 ? .1 + .9 * Math.min(1, charge / TIERS.full.min) ** 1.35 : 0
      glow.glowK.value[i] = damp(glow.glowK.value[i], fill, fill ? 20 : 30, step || 1)
      const lit = glow.glowK.value[i]
      glow.glowAt.value[i].copy(heart)
      hand.light.position.copy(model(heart))
      hand.light.intensity = lit * .011
      hand.core.position.copy(model(heart))
      hand.core.visible = lit > .01
      hand.core.material.opacity = lit * lit * .9
      hand.core.scale.setScalar(.05 + lit * .12)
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
