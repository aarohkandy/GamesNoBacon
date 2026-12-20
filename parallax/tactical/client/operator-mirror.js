import { Vector3, Quaternion, Euler, MathUtils } from 'three'
import { fingerPose } from './operator-fingers.js'

const { clamp, smoothstep, damp } = MathUtils
const reach = new Vector3(), elbow = new Vector3(), anchor = new Vector3()
const handRotation = new Quaternion(), rotation = new Quaternion(), local = new Euler()
const finite = value => Number.isFinite(value) ? clamp(value,-1.4,1.4) : 0

// A camera frame can arrive between rendered frames. Smooth just the
// avatar, never the controls. Values are measured in shoulder widths,
// allowing a close seated player and a distant player the same reach.
export function mirroredArm(side) {
  const offset = new Vector3(), bend = new Vector3(), collar = new Vector3()
  const orientation = new Quaternion(), open = new Quaternion(.5,-side*.5,side*.5,.5)
  let missing = 0
  const state = { amount:0, spread:0, touch:0, pair:0, digits:fingerPose(), bend, pose, reset }

  function reset() {
    state.amount = state.spread = state.touch = state.pair = 0
    state.digits.reset()
    collar.set(0,0,0)
    missing = 0
  }

  function pose(cue, shoulder, glove, invSpine, dt, spacing) {
    const arm = cue?.reach
    const valid = Number.isFinite(arm?.lateral) && Number.isFinite(arm?.lift)
    const initial = state.amount < .001
    const alpha = initial ? 1 : 1 - Math.exp(-19*dt)
    // Hold only the rendered wrist through a single missed observation.
    // Contact and the actual game input release on the first missing frame.
    missing = valid ? 0 : missing+dt
    if (!valid) state.touch = damp(state.touch,0,36,dt)
    if (valid || missing>.073) state.amount = damp(state.amount,valid?1:0,valid?21:11.5,dt)
    if (valid) {
      const x = finite(arm.lateral)*.416, y = finite(arm.lift)*.416
      const relaxed = smoothstep(-y,.18,.54)
      const estimate = Number.isFinite(arm.forward) ? .18 + .265*finite(arm.forward) : .352
      const distance = clamp(estimate,.196,.48)*(1-.69*relaxed)
      // The clavicle climbs when the arm rises and rolls forward as
      // the wrist passes the sternum. These offsets are torso-local.
      const lift = smoothstep(y,.045,.45)
      const wrap = smoothstep(-x*side,.065,.33)
      const extend = smoothstep(distance,.19,.405)
      anchor.set(-side*(.013*lift+.024*wrap),.048*lift+.008*extend,-.028*extend-.03*wrap)
      collar.lerp(anchor,alpha)
      reach.set(x,y,-distance)
      // Reach in front of the chin or vest when the wrists cross. Keep
      // relaxed sleeves outside the waist and cap extension short of lock.
      if (relaxed) reach.x += side*relaxed*.083
      if (Math.abs(shoulder.x+reach.x)<.224) reach.z = Math.min(reach.z,-.277)
      // The natural stance already leads with the left shoulder. Keep
      // that order through a crossing, even when depth briefly flickers.
      if (spacing) reach.z += ((side > 0 ? -.293 : -.432) - reach.z) * spacing
      reach.applyQuaternion(invSpine).clampLength(.135,.564)
      offset.lerp(reach,alpha)
      const measured = cue.elbow
      if (Number.isFinite(measured?.lateral) && Number.isFinite(measured?.lift)) {
        elbow.set(.254*finite(measured.lateral),.277*finite(measured.lift)-.237,.074)
      } else {
        elbow.set(.156*side,-.257,.084)
      }
      elbow.applyQuaternion(invSpine)
      elbow.x = side*Math.max(.045,side*elbow.x)
      bend.lerp(elbow,alpha)
      local.set(-.79*finite(cue.pitch),-.77*finite(cue.yaw),-finite(cue.roll),'ZXY')
      handRotation.setFromEuler(local).multiply(open)
      // Lowered wrists naturally hang palm-in. When individual fingers
      // disappear, the palm continues to follow the detected arm.
      const low = Math.max(relaxed, Number.isFinite(cue.roll)?0:.6)
      rotation.setFromEuler(local.set(-.66-.78*relaxed,side*.14,-side*.26,'YXZ'))
      handRotation.slerp(rotation,low).premultiply(invSpine)
      if (initial) orientation.copy(handRotation)
      else orientation.slerp(handRotation,alpha)
      state.digits.measure(cue,alpha)
      const curls = cue.curls
      const closed = curls?.length === 5 ? clamp((finite(curls[2])+finite(curls[3])+finite(curls[4]))/3,0,1) : .44
      const openPair = Number.isFinite(curls?.[1]) ? 1-clamp(curls[1],0,1) : .65
      state.spread += (1-closed-state.spread)*alpha
      state.pair += (openPair-state.pair)*alpha
      state.touch = damp(state.touch,cue.pinch?1:0,36,dt)
    }
    if (state.amount < .001) {
      reset()
      return
    }
    glove.quaternion.slerp(orientation,state.amount)
    anchor.set(side*.032,-.022,.038).applyQuaternion(orientation)
    // Absorb most of the motion in the elbow so that the wrist stays
    // close to the measured target as the shoulder rotates underneath.
    shoulder.addScaledVector(collar,state.amount)
    reach.copy(shoulder).add(offset).addScaledVector(collar,-.68*state.amount).sub(anchor)
    glove.position.lerp(reach,state.amount)
    // Interpolating two rotated hand anchors can stretch the sleeve while
    // switching between procedural carry and a near-fully extended reach.
    anchor.set(side*.032,-.022,.038).applyQuaternion(glove.quaternion)
    reach.copy(glove.position).add(anchor).sub(shoulder).clampLength(.106,.592)
    glove.position.copy(shoulder).add(reach).sub(anchor)
  }
  return state
}

// When a wrist drops below the camera during travel, let the arm carry
// through the opposite stride. Tracked poses blend over this relaxed base.
export function armSwing(glove, side, phase, moving, sprint, grounded) {
  const amount = grounded*smoothstep(moving,.035,.68)
  if (!amount) return 0
  const drive = side*Math.sin(phase-.24)
  const pull = .117+.051*sprint + (.213+.08*sprint)*drive
  const lift = .144*Math.max(0,drive) + .063*drive*drive + .075*sprint
  anchor.set(side*(.252+.029*sprint+.019*drive*drive),-.074+lift,-pull)
  rotation.setFromEuler(local.set(-1.25+.87*drive+.26*sprint,side*.11,-side*(.24+.18*sprint),'YXZ'))
  glove.position.lerp(anchor,amount)
  glove.quaternion.slerp(rotation,amount)
  return amount
}

export function crossing(motion) {
  const a = motion?.left?.reach, b = motion?.right?.reach
  if (!a || !b) return 0
  const gap = Math.hypot(1 + b.lateral - a.lateral, a.lift - b.lift)
  return Number.isFinite(gap) ? 1 - smoothstep(gap,.16,.54) : 0
}

// Move the module from the selected glove frame into mount space. The
// left-handed setting mirrors the hardware along the local thumb axis.
const contact = new Vector3(-.042,.059,-.056)
export function seatCoil(module, socket, glove, side, muzzle, touch) {
  muzzle.position.set(.021,.041,-.14).lerp(contact,touch)
  module.scale.x = side
  rotation.copy(socket.quaternion).invert()
  module.position.copy(glove.position).sub(socket.position).applyQuaternion(rotation)
  module.quaternion.copy(rotation).multiply(glove.quaternion)
}
