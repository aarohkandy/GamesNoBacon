import * as THREE from 'three'
import { buildGlove } from '../../src/gloveModel.ts'
import { dressSkin } from './model-parts.js'

const up = new THREE.Vector3(0, 1, 0)
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
// Holding a pistol grip: knuckles forward, thumb on top, back of the hand outward.
const gripPose = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)))
const gripCurls = [.15, .42, .9, .95, 1]

// The shared skeleton starts each frame in its authored idle/pinch pose.
// Blend in the measured flexion independently for each digit. The two pads
// that make a pinch must converge even when one obscures the other's joints.
function fingerDriver(glove, thumb, fingers, left) {
  const prefix = left ? 'Left ' : 'Right '
  glove.hand.name = prefix + 'palm'
  const chains = [thumb, ...fingers].map((base, i) => {
    const mid = base.children[0], end = mid.children[0], tip = end.children[0]
    if (i > 1) tip.name = prefix + ['middle', 'ring', 'little'][i - 2]
    return { base, mid, end, tip, curl: 0, weight: 0 }
  })
  const pads = chains.map(() => new THREE.Vector3())
  return function articulate(curls, contact, step) {
    const k = step === 0 ? 1 : 1 - Math.exp(-35 * step)
    for (let i = 0; i < chains.length; i++) {
      const chain = chains[i]
      const { base, mid, end } = chain
      const value = curls?.[i]
      const valid = Number.isFinite(value)
      if (valid) {
        const target = clamp(value, 0, 1)
        chain.curl = chain.weight < .01 ? target : lerp(chain.curl, target, k)
      }
      chain.weight = lerp(chain.weight, valid ? 1 : 0, k)
      const w = chain.weight * (i < 2 ? 1 - contact : 1)
      if (w < .0001) continue
      const c = chain.curl
      if (i === 0) {
        // Thumb opposition travels diagonally across the palm.
        base.rotation.x = lerp(base.rotation.x, -.37 - .46 * c, w)
        base.rotation.y = lerp(base.rotation.y, -.09 + .27 * c, w)
        base.rotation.z = lerp(base.rotation.z, .94 - .62 * c, w)
        mid.rotation.x = lerp(mid.rotation.x, .13 - .08 * c, w)
        mid.rotation.z = lerp(mid.rotation.z, -.09 - .85 * c, w)
        end.rotation.x = lerp(end.rotation.x, -.05 - .2 * c, w)
        end.rotation.z = lerp(end.rotation.z, -.08 - .57 * c, w)
      } else {
        // The middle joint bends furthest. Spread an open hand and bring
        // the four fingers together as their pads approach the palm.
        const amount = i === 4 ? .92 * c : c
        base.rotation.x = lerp(base.rotation.x, -.055 - 1.09 * amount, w)
        base.rotation.z = lerp(base.rotation.z, (2.3 - i) * .119 * (1 - .8 * c), w)
        mid.rotation.x = lerp(mid.rotation.x, -.035 - 1.41 * amount, w)
        end.rotation.x = lerp(end.rotation.x, -.026 - .93 * amount, w)
      }
    }
    for (let i = 0; i < chains.length; i++) {
      const { tip, end, mid, base } = chains[i]
      pads[i].copy(tip.position).applyQuaternion(end.quaternion).add(end.position)
        .applyQuaternion(mid.quaternion).add(mid.position)
        .applyQuaternion(base.quaternion).add(base.position)
        .applyQuaternion(glove.hand.quaternion).multiply(glove.root.scale).multiplyScalar(.001)
    }
    return pads
  }
}

// Intersect the allowed wrist positions for all five pads. At steep angles
// a fingertip can be much nearer to the camera than the wrist. Its own depth
// defines its available width and height, especially on portrait displays.
function fitReach(position, pads, aspect, height) {
  const slope = height / -position.z
  const margin = .012
  let loX = -.5 * height * aspect + .033, hiX = -loX
  let loY = -.5 * height + .017, hiY = -loY
  for (const pad of pads) {
    const half = .5 * slope * (-position.z - pad.z)
    const w = half * aspect - margin, h = half - margin
    loX = Math.max(loX, -w - pad.x)
    hiX = Math.min(hiX, w - pad.x)
    loY = Math.max(loY, -h - pad.y)
    hiY = Math.min(hiY, h - pad.y)
  }
  position.x = clamp(position.x, loX, hiX)
  position.y = clamp(position.y, loY, hiY)
}

export function createHand(left) {
  const sign = left ? -1 : 1
  const glove = buildGlove(!left, true)
  const skin = glove.root.children.filter(child => child instanceof THREE.SkinnedMesh)
  const thumbEnd = glove.hand.getObjectByName(left ? 'Left thumb' : 'Right thumb').parent
  const thumbMid = thumbEnd.parent, thumbBase = thumbMid.parent
  const fingers = glove.hand.children.filter(child => child instanceof THREE.Bone && child !== thumbBase)
  const articulate = fingerDriver(glove, thumbBase, fingers, left)
  for (const mesh of skin) {
    dressSkin(mesh)
    Object.assign(mesh.material, { roughness: .66, metalness: .02, bumpScale: .0007 })
  }
  const frame = new THREE.Group()
  frame.name = left ? 'supportGlove' : 'gripGlove'
  const metric = new THREE.Group()
  metric.scale.setScalar(.001)
  frame.add(metric)
  metric.add(glove.root)
  const palm = new THREE.Vector3()
  const tracking = new THREE.Quaternion()
  const axis = new THREE.Vector3()
  const adjustment = new THREE.Vector3()
  const tip = new THREE.Vector3()
  let pinch = 0, reach = 0, turn = left ? .43 : .47
  let x = left ? .205 : .751, y = left ? .875 : .784
  let pitch = -.4, yaw = .18

  // Coordinates arrive already mirrored. Apply the camera projection once,
  // then point the forearm back to an elbow just outside the view.
  function update(s, camera, step) {
    const tracked = s.hand
    const settled = s.snap || step === 0
    const approach = (a, b, rate) => settled ? b : damp(a, b, rate, step)
    reach = approach(reach, tracked ? 1 : 0, 20)
    pinch = approach(pinch, tracked?.pinch ? 1 : 0, 34)
    let tx = tracked ? clamp(tracked.x, .035, .965) : s.x
    const ty = tracked ? clamp(tracked.y, .092, .985) : s.y
    if (tracked) {
      // Reserve a narrow sightline around the fixed match crosshair, using
      // viewport height for both dimensions so the offset scales with FOV.
      const near = 1 - smoothstep(Math.abs(tx - .5) * camera.aspect, 0, .135)
      const across = 1 - smoothstep(Math.abs(ty - .5), .05, .19)
      tx += sign * near * across * .091 / camera.aspect
    }
    x = approach(x, tx, tracked ? 26 : 32)
    y = approach(y, ty, tracked ? 26 : 32)
    const depth = lerp(s.depth, .66 + (left ? .025 : 0), reach)
    const h = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2))
    frame.position.set((x - .5) * h * camera.aspect, (.5 - y) * h, -depth)
    const heading = Math.atan2((x - s.aimX) * sign * camera.aspect, y - s.aimY + .3)
    // The input is already mirrored. Left-hand bone space reflects X, so
    // yaw and roll must change sign once more in that local frame.
    const fallback = lerp(s.roll, clamp(heading, -.64, 1.23), reach * (left ? .24 : .64))
    const rollTarget = Number.isFinite(tracked?.roll) ? -sign * clamp(tracked.roll, -1.55, 1.55) : fallback
    const yawTarget = Number.isFinite(tracked?.yaw) ? sign * clamp(tracked.yaw, -1.2, 1.2) : s.twist
    const pitchTarget = Number.isFinite(tracked?.pitch) ? clamp(tracked.pitch, -1.15, 1.15) * .85 - .05 : lerp(s.pitch, -.39, reach)
    const edge = reach * (1 - smoothstep((.5 - Math.abs(x - .5)) * camera.aspect, .085, .24))
    const overhead = reach * (1 - smoothstep(y, .105, .29))
    const low = reach * smoothstep(y, .8, .97)
    const limit = Math.max(edge, overhead, low * .65)
    turn = approach(turn, lerp(rollTarget, sign * Math.sign(x - .5) * .38, edge), tracked ? 29 : 23)
    yaw = approach(yaw, lerp(yawTarget, .09, limit), 29)
    pitch = approach(pitch, lerp(pitchTarget, -1.07, limit), 29)
    glove.hand.rotation.set(pitch + s.kick * (1 - limit), yaw, turn, 'ZXY')
    // The rig's authoring units are millimetres. Compute the fingertip in
    // overlay metres, independently of any world transform on the camera.
    const contact = Math.max(pinch, s.grab ?? 0)
    glove.pose(contact, s.clench, s.time)
    // Relax the thumb toward the palm. Ease the opposition away as the
    // articulated pinch takes over, so contact stays exact at either speed.
    const relaxed = 1 - contact
    thumbBase.rotation.z -= (left ? .19 : .13) * relaxed
    thumbBase.rotation.x -= (left ? .2 : .12) * relaxed
    thumbMid.rotation.z -= (left ? .15 : .18) * relaxed
    thumbEnd.rotation.x -= (left ? .22 : .27) * relaxed
    if (left) {
      for (let i = 1; i < fingers.length; i++) {
        fingers[i].rotation.z -= i * .046 * relaxed
        fingers[i].rotation.x += i * .039 * relaxed
      }
    }
    const holding = !left && s.holding
    if (holding && reach < 1) {
      // Untracked right hand wraps the flashgun; a live hand takes over its pose.
      tracking.copy(glove.hand.quaternion)
      glove.hand.quaternion.copy(gripPose).slerp(tracking, reach)
    }
    const pads = articulate(tracked ? tracked.curls : holding ? gripCurls : undefined, contact, settled ? 0 : step)
    if (tracked) fitReach(frame.position, pads, camera.aspect, h)
    tip.copy(pads[1]).add(frame.position)
    palm.set(0, .056, -.029).applyQuaternion(glove.hand.quaternion)
    palm.x *= sign > 0 ? 1 : -1
    if (s.grab > 0) {
      adjustment.subVectors(s.contact, tip).multiplyScalar(s.grab)
      frame.position.add(adjustment)
      tip.add(adjustment)
    }
    // The cuff and palm remain rigid. Only the fabric length changes as
    // the user's wrist rises or crosses the midline.
    axis.set(sign * frame.position.x - .348 * camera.aspect / 1.78, frame.position.y + .397, .222 - depth)
    const length = axis.length()
    glove.cuff.quaternion.setFromUnitVectors(up, axis.normalize())
    glove.sleeve.scale.y = Math.max(.72, (length - .024) / .37)
  }

  function dispose() {
    skin[0].skeleton.dispose()
    glove.root.traverse(mesh => {
      if (mesh instanceof THREE.Mesh) mesh.geometry.dispose()
      if (mesh instanceof THREE.SkinnedMesh && !Array.isArray(mesh.material)) mesh.material.dispose()
    })
  }
  return { frame, hand: glove.hand, update, dispose, tip, palm, get reach() { return reach } }
}
