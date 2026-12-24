// The resting picture of the player's own hands: cupped round a small ember, turned toward each other.
// Data for models.js. Camera space: x right, y up, -z ahead. sign > 0 is the left hand.
import * as THREE from 'three'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Where one hand of the cup sits. `narrow` pulls the two together on tall screens; `sway` follows the aim a little. */
export function cup(sign, narrow, sway = 0) {
  const x = -sign, left = sign > 0
  // Not a mirror: the right hand rides a touch higher and nearer, its fingers a shade looser.
  return {
    wrist: V((x * .112 + sway) * narrow, left ? -.232 : -.22, left ? -.375 : -.362),
    // fingers ahead and up, palms facing one another: the thumbs' side is what you see
    forward: V(-x * (left ? .24 : .18), left ? .46 : .5, -.84), palm: V(-x * .97, left ? .22 : .16, -.12),
    elbow: V(-x * (left ? .6 : .54), .4, -.7),
    curls: left ? [.62, .27, .33, .39, .46] : [.56, .23, .29, .36, .43], splay: -.75,
  }
}

/** A hand the camera sees resting keeps its own place and fingers; only the way the palm faces turns into the cup. */
export function restTurn(pose, sign, hand) {
  if (hand.charge || hand.shield || hand.joined || hand.fired || (hand.open ?? 1) < .85) return pose
  const rest = cup(sign, 1)
  pose.forward.lerp(rest.forward, .7)
  pose.palm.lerp(rest.palm, .8)
  pose.elbow.lerp(rest.elbow, .7)
  // the thumb is not read from the camera: keep it lying by the hand, not pointing at your eye
  pose.curls[0] = Math.max(pose.curls[0], .5)
  return pose
}
