// The resting picture of the player's own hands: cupped round a small ember, turned toward each other.
// Data for models.js. Camera space: x right, y up, -z ahead. sign > 0 is the left hand.
import * as THREE from 'three'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Where one hand of the cup sits. `narrow` pulls the two together on tall screens; `sway` follows the aim a little. */
export function cup(sign, narrow, sway = 0) {
  const x = -sign, left = sign > 0
  // Not a mirror: the right hand rides a touch higher and nearer, its fingers a shade looser.
  return {
    wrist: V((x * .156 + sway) * narrow, left ? -.276 : -.262, left ? -.428 : -.414),
    forward: V(-x * .5, left ? .36 : .42, -.78), palm: V(-x * .72, left ? .62 : .56, .3),
    elbow: V(-x * (left ? .66 : .6), .34, -.68),
    curls: left ? [.2, .3, .38, .48, .56] : [.16, .24, .33, .43, .52], splay: .05,
  }
}

/** A hand the camera sees resting keeps its own place and fingers; only the way the palm faces turns into the cup. */
export function restTurn(pose, sign, hand) {
  if (hand.charge || hand.shield || hand.joined || hand.fired || (hand.open ?? 1) < .85) return pose
  const rest = cup(sign, 1)
  pose.forward.lerp(rest.forward, .7)
  pose.palm.lerp(rest.palm, .8)
  pose.elbow.lerp(rest.elbow, .7)
  return pose
}
