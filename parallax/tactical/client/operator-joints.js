import { MathUtils, Quaternion } from 'three'
import { FABRIC, RUBBER } from './operator-mesh.js'

const neutral = new Quaternion()

// The bind pose uses joint-local coordinates. Each secondary pivot shares
// the moving origin of the segment whose cloth it deforms, so a flexing
// seam follows the adjacent joint without translating the cuff.
export function skinSeams(geometry, limbs) {
  const { skinWeight, skinIndex, position, uv } = geometry.attributes
  const zones = new Map()
  for (const limb of limbs) {
    const bind = (part, seam, start, end, all = false, guard = 0) =>
      zones.set(part.userData.paletteIndex, { index: seam.userData.paletteIndex, start, end, all, guard })
    bind(limb.foot, limb.ankle, .018, .126, true)
    bind(limb.shin, limb.knee, -.101, .025)
    bind(limb.upper, limb.shoulder, -.117, .056, false, limb.side)
    bind(limb.lower, limb.elbow, -.096, .022)
  }
  for (let i = 0; i < skinWeight.count; i++) {
    const zone = zones.get(skinIndex.getX(i))
    if (!zone) continue
    const tile = Math.floor(uv.getX(i) * 2) + 2 * Math.floor(uv.getY(i) * 4)
    if (!zone.all && tile !== FABRIC && tile !== RUBBER) continue
    // Fabric under the rigid outer guard moves with the upper arm.
    // Keep the flexible collar at the neck and across the armpit.
    const outer = zone.guard ? MathUtils.smoothstep(position.getX(i)*zone.guard,.003,.062) : 0
    const weight = (1-outer)*MathUtils.smoothstep(position.getY(i), zone.start, zone.end)
    if (weight === 0) continue
    skinIndex.setY(i, zone.index)
    skinWeight.setXY(i, 1 - weight, weight)
  }
  return geometry
}

// Split a sharp bend around an intermediate angle to retain volume in a
// deep crouch. The hem around each boot takes the full calf orientation.
export function bendSeams(limbs) {
  for (const { ankle, knee, shoulder, elbow, foot, shin, thigh, upper, lower } of limbs) {
    ankle.position.copy(foot.position)
    ankle.quaternion.copy(shin.quaternion)
    ankle.scale.copy(shin.scale)
    knee.position.copy(shin.position)
    knee.quaternion.slerpQuaternions(shin.quaternion, thigh.quaternion, .49)
    elbow.position.copy(lower.position)
    elbow.quaternion.slerpQuaternions(lower.quaternion, upper.quaternion, .52)
    shoulder.position.copy(upper.position)
    shoulder.quaternion.slerpQuaternions(upper.quaternion, neutral, .54)
  }
}
