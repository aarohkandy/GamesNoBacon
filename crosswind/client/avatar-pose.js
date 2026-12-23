// Drives a human skeleton in actor space: -z forward, +x right, feet at y = 0.
// Legs and arms are solved by two-bone IK onto the gait and the gun.
import * as THREE from 'three'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion()
const up = new THREE.Vector3(0, 1, 0), side_ = new THREE.Vector3(1, 0, 0)
const matrix = new THREE.Matrix4(), xAxis = V(), yAxis = V(), zAxis = V()
const e = new THREE.Euler()
/** @type {(out: THREE.Quaternion, x: number, y: number, z: number, order?: THREE.EulerOrder) => THREE.Quaternion} */
const euler = (out, x, y, z, order = 'XYZ') => out.setFromEuler(e.set(x, y, z, order))

// Orientation of the frame spanned by a bone direction and a second axis.
function basis(out, direction, normal) {
  xAxis.copy(direction).normalize()
  yAxis.copy(normal).addScaledVector(xAxis, -normal.dot(xAxis)).normalize()
  zAxis.crossVectors(xAxis, yAxis)
  return out.setFromRotationMatrix(matrix.makeBasis(xAxis, yAxis, zAxis))
}

export function createPoser(group, scene, scale, clips) {
  const holder = new THREE.Group()
  holder.name = 'Athlete'
  holder.rotation.y = Math.PI
  holder.scale.setScalar(scale)
  holder.add(scene)
  group.add(holder)
  const cap = scene.getObjectByName('human/cap')
  const bones = {}
  scene.traverse(node => { if (node.isBone) bones[node.name] = node })
  const groupInverse = Q(), worldQ = Q(), want = Q()
  group.updateWorldMatrix(true, true)
  group.getWorldQuaternion(groupInverse).invert()
  const rest = {}
  for (const [name, bone] of Object.entries(bones)) {
    rest[name] = {
      q: groupInverse.clone().multiply(bone.getWorldQuaternion(Q())),
      p: group.worldToLocal(bone.getWorldPosition(V())), local: bone.quaternion.clone(),
    }
  }
  // Curl the fingers round wood and steel.
  for (const side of ['l', 'r']) {
    for (const finger of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
      for (let i = 1; i <= 3; i++) {
        const name = finger + '_0' + i + '_' + side
        const bone = bones[name], child = bones[finger + '_0' + (i + 1) + '_' + side] ?? bone
        const along = (child === bone ? rest[name].p.clone().sub(rest[finger + '_02_' + side].p) : rest[child.name].p.clone().sub(rest[name].p)).normalize()
        const knuckles = rest['index_01_' + side].p.clone().sub(rest['pinky_01_' + side].p).normalize()
        const hand = rest['middle_01_' + side].p.clone().sub(rest['hand_' + side].p).normalize()
        // Palm normal points into the hand; fingers bend toward it.
        const palm = V().crossVectors(hand, knuckles).multiplyScalar(side === 'l' ? -1 : 1).normalize()
        const axis = V().crossVectors(along, palm).normalize()
        const angle = finger === 'thumb' ? 0.25 : finger === 'index' && side === 'r' ? 0.45 : 0.85
        const local = axis.applyQuaternion(rest[name].q.clone().invert())
        rest[name].local.multiply(Q().setFromAxisAngle(local, angle))
        bone.quaternion.copy(rest[name].local)
      }
    }
  }

  function at(name, out) {
    return group.worldToLocal(bones[name].getWorldPosition(out))
  }
  // Give a bone its rest orientation turned by delta, in actor space.
  function orient(name, delta) {
    const bone = bones[name]
    bone.parent.getWorldQuaternion(worldQ).premultiply(groupInverse)
    want.copy(delta).multiply(rest[name].q)
    bone.quaternion.copy(worldQ.invert().multiply(want))
  }

  const limb = (upper, lower, end) => {
    const a = rest[end].p, b = rest[lower].p, c = rest[upper].p
    const first = b.clone().sub(c), second = a.clone().sub(b)
    const normal = V().crossVectors(first, second).normalize()
    return {
      upper, lower, l1: first.length(), l2: second.length(),
      b1: basis(Q(), first, normal).invert(), b2: basis(Q(), second, normal).invert(),
    }
  }
  const arms = ['l', 'r'].map(s => limb('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s))
  const legs = ['l', 'r'].map(s => limb('thigh_' + s, 'calf_' + s, 'foot_' + s))
  const grips = ['l', 'r'].map(s => {
    const hand = rest['hand_' + s].p
    const forward = rest['middle_01_' + s].p.clone().sub(hand)
    const knuckles = rest['index_01_' + s].p.clone().sub(rest['pinky_01_' + s].p)
    return basis(Q(), forward, knuckles).invert()
  })

  const from = V(), mid = V(), reachTo = V(), dir = V(), bend = V(), normal = V(), part = V(), delta = Q()
  function solve(chain, target, pole) {
    at(chain.upper, from)
    dir.subVectors(target, from)
    const { l1, l2 } = chain
    const distance = clamp(dir.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004)
    dir.normalize()
    const along = (distance * distance + l1 * l1 - l2 * l2) / (2 * distance)
    bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
    mid.copy(from).addScaledVector(dir, along).addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
    reachTo.copy(from).addScaledVector(dir, distance)
    normal.crossVectors(part.subVectors(mid, from), dir.subVectors(reachTo, mid)).normalize()
    orient(chain.upper, basis(delta, part, normal).multiply(chain.b1))
    orient(chain.lower, basis(delta, part.subVectors(reachTo, mid), normal).multiply(chain.b2))
  }

  const pelvisQ = Q(), upperQ = Q(), headQ = Q(), turnQ = Q(), deathQ = Q(), footQ = Q(), tmpQ = Q(), gunQ = Q()
  const hips = V(), target = V(), pole = V(), wrist = V(), neck = V(), carry = V(), fingers = V(), knuckles = V()
  const soles = [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 0, yaw: 0 }]
  const ankle = rest.foot_l.p.y

  // Captured idle and walk for hips and feet; run and crouch stay procedural.
  const tracks = Object.fromEntries(Object.entries(clips ?? {}).map(([name, clip]) => [name, clip.tracks
    .filter(t => /^(pelvis|thigh|calf|foot)_?[lr]?\./.test(t.name))
    .map(t => {
      const [bone, property] = t.name.split('.')
      return { bone: bones[bone], property, sample: t.createInterpolant() }
    })]))
  const capture = { weight: 0, hips: V(), feet: [V(), V()], turns: [Q(), Q()] }
  function sample(m) {
    const still = 1 - smoothstep(m.speed, 0.15, 0.5)
    const walk = (1 - still) * (1 - smoothstep(m.speed, 2.2, 3.4)) * smoothstep(Math.abs(m.longitudinal), 0.6, 0.9)
    capture.weight = clips ? (0.3 * still + walk) * (1 - smoothstep(m.crouch, 0, 0.5)) * (1 - m.airborne) * (m.fall ? 0 : 1) : 0
    if (!capture.weight) return
    const name = walk > still ? 'walk' : m.variant === 1 ? 'idle_heavy' : 'idle'
    const clip = clips[name], stride = clip.userData.speed * scale
    const time = name === 'walk' ? m.distance / stride : m.time + m.rhythm
    const t = ((time % clip.duration) + clip.duration) % clip.duration
    for (const track of tracks[name]) track.bone[track.property].fromArray(track.sample.evaluate(t))
    at('pelvis', capture.hips).sub(rest.pelvis.p)
    for (const [i, s] of ['l', 'r'].entries()) {
      at('foot_' + s, capture.feet[i])
      bones['foot_' + s].getWorldQuaternion(capture.turns[i]).premultiply(groupInverse)
        .multiply(tmpQ.copy(rest['foot_' + s].q).invert())
    }
  }

  function pose(socket, m) {
    const { crouch, moving, airborne, turn, pivot, pitch, aim, reload, kick, flinch, deploying, fallSign, speed } = m
    const buckle = smoothstep(m.fall, 0, 0.7), topple = smoothstep(m.fall, 0.12, 1) ** 1.5
    // Short of a sprint or a reload, the gun is up in the shoulder.
    const raised = Math.max(aim, 0.85 * (1 - smoothstep(speed, 3, 4.6))) * (1 - deploying) * (1 - buckle)
    // The game drops the dead man's cap on the street: never show two.
    if (cap) cap.visible = m.fall === 0
    // Standing about, weight rests on one leg and the head looks around.
    const idle = 0.3 * (1 - moving) * (1 - crouch) * (1 - aim) * (1 - buckle), lean = Math.sin(m.rhythm) < 0 ? -1 : 1
    group.getWorldQuaternion(groupInverse).invert()
    for (const name of Object.keys(bones)) bones[name].quaternion.copy(rest[name].local)
    sample(m)
    const w = capture.weight
    for (const name of Object.keys(bones)) bones[name].quaternion.copy(rest[name].local)

    const c = Math.cos(turn), s = Math.sin(turn)
    const strafe = m.lateral * c + m.longitudinal * s, forward = m.longitudinal * c - m.lateral * s
    const swing = Math.sin(m.stride), pass = Math.cos(m.stride)
    const gait = moving * (1 - 0.84 * airborne)
    const sway = swing * gait, support = pass * gait
    const breath = Math.sin(m.time * 2.6 + m.rhythm) * 0.004 * (1 - moving)
    const leftLift = pivot.shoes[0].lift, rightLift = pivot.shoes[1].lift
    const height = 0.945 - crouch * 0.47 - 0.24 * (leftLift + rightLift)
      - gait * (1 - 0.63 * crouch) * (0.032 + 0.024 * Math.cos(m.stride * 2)) + breath
      - 0.06 * (1 - crouch)

    const twist = 0.129 * sway * forward + 0.042 * support * strafe
    const roll = 0.049 * support - 0.023 * sway * strafe
    turnQ.setFromAxisAngle(up, turn)
    deathQ.setFromAxisAngle(side_, 1.52 * fallSign * topple)
    hips.set(0.28 * (leftLift - rightLift) - 0.027 * support * (1 - 0.45 * Math.abs(strafe))
      + idle * lean * (0.035 + 0.008 * Math.sin(m.time * 0.7 + m.rhythm)),
    lerp(height - 0.012 * idle, 0.16, buckle), 0.1 * crouch)
    if (w) {
      hips.x += w * clamp(capture.hips.x, -0.08, 0.08)
      hips.y += w * clamp(capture.hips.y - 0.015, -0.09, 0.02)
      hips.z += w * clamp(capture.hips.z, -0.08, 0.08)
    }
    hips.applyQuaternion(turnQ)
    hips.z += 0.3 * fallSign * buckle

    // Chest: lean into the run and crouch, blade the left shoulder forward.
    euler(pelvisQ, -0.1 * crouch, twist + 0.08 * idle * lean, roll - 0.075 * idle * lean)
    euler(upperQ, -0.42 * crouch - 0.16 * moving * (1 - 0.75 * crouch) - 0.14 * deploying + 0.16 * pitch + 0.035 * kick
      + 0.36 * flinch - 0.15 - 0.11 * raised - 0.1 * buckle * (1 - topple),
    -0.34 + 0.12 * raised - 0.5 * twist, -0.74 * roll - 0.028 * sway + 0.035 * reload - 0.066 * strafe * gait + 0.17 * flinch
      + 0.05 * idle * lean)
    pelvisQ.premultiply(turnQ).premultiply(deathQ)
    upperQ.premultiply(deathQ)
    euler(headQ, 0.8 * pitch - 0.1 - 0.41 * deploying - 0.23 * reload + 0.52 * flinch - 0.2 * raised * (1 - topple),
      -0.05 * raised + idle * 0.3 * Math.sin(m.time * 0.43 + m.rhythm * 3),
      -0.22 * raised - 0.55 * fallSign * topple + 0.018 * sway + 0.07 * idle * Math.sin(m.rhythm * 2))
    headQ.premultiply(deathQ)

    bones.pelvis.parent.updateWorldMatrix(true, false)
    bones.pelvis.position.copy(bones.pelvis.parent.worldToLocal(group.localToWorld(target.copy(hips))))
    orient('pelvis', pelvisQ)
    for (let i = 1; i <= 3; i++) orient('spine_0' + i, tmpQ.copy(pelvisQ).slerp(upperQ, i / 3))
    orient('neck_01', tmpQ.copy(upperQ).slerp(headQ, 0.5))
    orient('head', headQ)

    // Legs.
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const flight = Math.max(0, (speed - 3.2) * 0.063)
      const lift = Math.max(0, (pass * side + flight) / (1 + flight)) * gait
      const travel = side * swing * gait * (0.34 - 0.14 * crouch)
      const reach = 0.19 + 0.04 * crouch + gait * (0.085 * Math.abs(strafe) - 0.045)
      target.set(side * reach + travel * strafe * 0.32,
        ankle + lift * (0.19 - 0.064 * crouch - 0.043 * side * swing) + pivot.shoes[i].lift + airborne * (0.145 - 0.082 * side),
        side * (0.19 * (1 - gait) + (0.1 + 0.07 * (1 - gait)) * crouch + 0.045 * gait * Math.abs(strafe)) - travel * forward - 0.02 * crouch
          + airborne * (0.214 * side - 0.024 * clamp(m.vy, -4, 4)))
      if (w) {
        target.lerp(capture.feet[i], w)
        target.y += w * pivot.shoes[i].lift
      }
      const footYaw = pivot.offset(i) * (1 - topple)
      target.applyQuaternion(tmpQ.setFromAxisAngle(up, footYaw))
      // A still crouch takes the right knee down toward the cobbles.
      pole.set(0.14 * side + 0.2 * gait * strafe, i ? -1.6 * crouch * (1 - gait) : 0, -1).applyQuaternion(tmpQ)
      if (topple > 0) {
        // Sprawled: one leg out straight, the other folded.
        const bent = i === (fallSign > 0 ? 1 : 0)
        target.lerp(part.set((bent ? 0.36 : 0.2) * side, ankle, fallSign * (bent ? -0.16 : -0.55)), topple)
        pole.lerp(part.set(side * (bent ? 1 : 0.4), fallSign > 0 ? 0.7 : 0.1, -0.3), topple)
      }
      solve(legs[i], target, pole)
      const rolling = lift * (-0.37 + 0.64 * side * swing) - 0.19 * airborne
      euler(footQ, rolling, footYaw - 0.1 * side, 0)
      if (w) footQ.slerp(tmpQ.setFromAxisAngle(up, footYaw).multiply(capture.turns[i]), w)
      footQ.slerp(deathQ, topple)
      orient(legs[i].lower.replace('calf', 'foot'), footQ)
      const sole = soles[i]
      at(legs[i].lower.replace('calf', 'foot'), part)
      sole.x = part.x - 0.055 * Math.sin(footYaw)
      sole.z = part.z - 0.055 * Math.cos(footYaw)
      sole.y = part.y - ankle
      sole.yaw = footYaw
    }

    // Gun: hung from the base of the neck so it follows stance and crouch.
    const pistol = m.gun === 'pulse'
    at('neck_01', neck)
    const aimed = pitch - 0.46 * reload - 0.77 * deploying + 0.13 * kick - 0.2 * (1 - raised) * (1 - Math.abs(pitch))
    euler(gunQ, aimed - 0.04 * sway, 0.04 - 0.3 * reload + 0.3 * twist + 0.12 * (1 - raised), 0.5 * reload - 0.03 * sway - 0.43 * deploying, 'YXZ')
    carry.set(0, -0.017, (pistol ? -0.4 : -0.27) + 0.046 * reload + 0.07 * kick).applyQuaternion(gunQ)
    socket.quaternion.copy(gunQ)
    socket.position.set((pistol ? 0.035 : 0.095) - 0.025 * raised + 0.012 * sway,
      (pistol ? -0.13 : -0.16) + 0.09 * raised - 0.095 * deploying - 0.02 * gait, -0.02).add(neck).add(carry)
    if (topple > 0) {
      // The gun leaves the hands and settles flat beside the body.
      socket.position.lerp(part.set(0.5, 0.05, -0.15), topple)
      socket.quaternion.slerp(euler(tmpQ, 0, 0.7, Math.PI / 2), topple)
    }

    // Arms: right hand on the grip, left under the fore end.
    for (let i = 0; i < 2; i++) {
      const right = i === 1, side = right ? 1 : -1
      if (right) {
        wrist.set(0.035, -0.062, 0.165)
        fingers.set(-0.4, 0.05, -0.9)
        knuckles.set(0, 1, -0.2)
      } else if (pistol) {
        wrist.set(-0.055, -0.09, 0.15)
        fingers.set(0.6, 0.05, -0.75)
        knuckles.set(0, 1, -0.3)
      } else {
        wrist.set(-0.055, -0.075, -0.13)
        fingers.set(0.7, 0.15, -0.65)
        knuckles.set(0, 0.1, -1)
      }
      wrist.applyQuaternion(gunQ).add(socket.position)
      fingers.applyQuaternion(gunQ)
      knuckles.applyQuaternion(gunQ)
      if (!right) {
        wrist.x -= 0.12 * reload + 0.12 * deploying
        wrist.y -= 0.24 * reload + 0.08 * deploying
        wrist.z += 0.2 * reload
      }
      if (topple > 0) {
        wrist.lerp(part.set(side * (right ? 0.62 : 0.34), 0.07, fallSign * (right ? 0.3 : 1.12)), topple)
      }
      pole.set(side * (0.65 - 0.3 * raised), -1, 0.25)
      solve(arms[i], wrist, pole)
      basis(delta, fingers, knuckles).multiply(grips[i])
      orient(right ? 'hand_r' : 'hand_l', tmpQ.copy(delta).slerp(deathQ, topple))
    }
    return soles
  }

  function dispose() {
    holder.removeFromParent()
    holder.traverse(node => { if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose() })
  }
  return { pose, dispose }
}
