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

export function createPoser(group, scene, scale) {
  const holder = new THREE.Group()
  holder.name = 'Athlete'
  holder.rotation.y = Math.PI
  holder.scale.setScalar(scale)
  holder.add(scene)
  group.add(holder)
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

  function pose(socket, m) {
    const { crouch, moving, airborne, turn, pivot, pitch, aim, reload, kick, flinch, deploying, fallSign, speed } = m
    const buckle = smoothstep(m.fall, 0, 0.7), topple = smoothstep(m.fall, 0.12, 1) ** 1.5
    group.getWorldQuaternion(groupInverse).invert()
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

    const twist = 0.129 * sway * forward + 0.042 * support * strafe
    const roll = 0.049 * support - 0.023 * sway * strafe
    turnQ.setFromAxisAngle(up, turn)
    deathQ.setFromAxisAngle(side_, 1.52 * fallSign * topple)
    hips.set(0.28 * (leftLift - rightLift) - 0.027 * support * (1 - 0.45 * Math.abs(strafe)),
      lerp(height, 0.16, buckle), 0.1 * crouch)
    hips.applyQuaternion(turnQ)
    hips.z += 0.3 * fallSign * buckle

    // Chest: lean into the run and crouch, blade the left shoulder forward.
    euler(pelvisQ, -0.1 * crouch, twist, roll)
    euler(upperQ, -0.42 * crouch - 0.16 * moving * (1 - 0.75 * crouch) - 0.14 * deploying + 0.16 * pitch + 0.035 * kick
      + 0.2 * flinch - 0.04 - 0.1 * buckle * (1 - topple),
    -0.34 + 0.12 * aim - 0.5 * twist, -0.74 * roll - 0.028 * sway + 0.035 * reload - 0.066 * strafe * gait + 0.09 * flinch)
    pelvisQ.premultiply(turnQ).premultiply(deathQ)
    upperQ.premultiply(deathQ)
    euler(headQ, 0.8 * pitch - 0.1 - 0.41 * deploying - 0.23 * reload + 0.34 * flinch - 0.2 * aim * (1 - topple),
      -0.05 * aim, -0.1 * aim - 0.35 * fallSign * topple + 0.018 * sway)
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
      const reach = 0.165 + 0.06 * crouch + gait * (0.085 * Math.abs(strafe) - 0.045)
      target.set(side * reach + travel * strafe * 0.32,
        ankle + lift * (0.19 - 0.064 * crouch - 0.043 * side * swing) + pivot.shoes[i].lift + airborne * (0.145 - 0.082 * side),
        side * (0.13 * (1 - gait) + 0.1 * crouch + 0.045 * gait * Math.abs(strafe)) - travel * forward - 0.02 * crouch
          + airborne * (0.214 * side - 0.024 * clamp(m.vy, -4, 4)))
      const footYaw = pivot.offset(i) * (1 - topple)
      target.applyQuaternion(tmpQ.setFromAxisAngle(up, footYaw))
      pole.set(0.14 * side + 0.2 * gait * strafe, 0, -1).applyQuaternion(tmpQ)
      if (topple > 0) {
        target.lerp(part.set(0.17 * side, ankle, fallSign * (-0.5 - (i ? 0.02 : 0.12))), topple)
        pole.lerp(part.set(side * 0.6, fallSign > 0 ? 1 : 0.15, -0.3), topple)
      }
      solve(legs[i], target, pole)
      const rolling = lift * (-0.37 + 0.64 * side * swing) - 0.19 * airborne
      euler(footQ, rolling, footYaw - 0.1 * side, 0)
      footQ.slerp(deathQ, topple)
      orient(legs[i].lower.replace('calf', 'foot'), footQ)
      const sole = soles[i]
      sole.x = target.x
      sole.z = target.z - 0.055
      sole.y = target.y - ankle
      sole.yaw = footYaw
    }

    // Gun: hung from the base of the neck so it follows stance and crouch.
    const pistol = m.gun === 'pulse'
    at('neck_01', neck)
    const aimed = pitch - 0.46 * reload - 0.77 * deploying + 0.13 * kick - 0.2 * (1 - aim) * (1 - Math.abs(pitch))
    euler(gunQ, aimed - 0.04 * sway, 0.04 - 0.3 * reload + 0.3 * twist + 0.12 * (1 - aim), 0.5 * reload - 0.03 * sway - 0.43 * deploying, 'YXZ')
    carry.set(0, -0.017, (pistol ? -0.4 : -0.27) + 0.046 * reload + 0.07 * kick).applyQuaternion(gunQ)
    socket.quaternion.copy(gunQ)
    socket.position.set((pistol ? 0.035 : 0.095) - 0.025 * aim + 0.012 * sway,
      (pistol ? -0.13 : -0.16) + 0.09 * aim - 0.095 * deploying - 0.02 * gait, -0.02).add(neck).add(carry)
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
        wrist.lerp(part.set(side * (right ? 0.5 : 0.62), 0.07, fallSign * (right ? 0.45 : 0.75)), topple)
      }
      pole.set(side * (0.65 - 0.3 * aim), -1, 0.25)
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
