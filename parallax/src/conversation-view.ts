import { MathUtils, Vector3 } from 'three'
import type { Object3D } from 'three'
import type { Pos, World } from './world'

/** A cut to the speaker. Leave the player's location, look direction and gameplay lens intact. */
export function conversationView(world: Pick<World, 'obstruction'>, player: Pos, subject: Object3D,
  aspect: number, panelTop: number) {
  const { position, scale } = subject
  // The crew rig has its eyes 1.615 m up and about 10 cm forward of the root.
  const eye = new Vector3(position.x, position.y + 1.615 * scale.y, position.z)
  const facing = Math.atan2(player.x - position.x, player.z - position.z)
  const space = MathUtils.clamp(panelTop, .24, 1)
  const eyeLine = Math.min(.305, space * .5)
  // Reserve horizontal space for both sleeves on phones and enough height above
  // long replies for the crown, shoulders and upper chest to stay in frame.
  const span = Math.max(1.64 * scale.y, .98 * scale.y / space, .88 * scale.x / aspect)
  const desired = Math.min(2.38, .1 + span / (2 * Math.tan(MathUtils.degToRad(25))))
  const direction = new Vector3()
  let yaw = facing, distance = 0
  // Stay on the player's side of the speaker. In tight corners try a slight
  // three-quarter view before widening the lens against a wall.
  for (const angle of [0, .46, -.46, .91, -.91]) {
    const turn = facing + angle
    direction.set(Math.sin(turn), 0, Math.cos(turn))
    const room = world.obstruction(eye, direction, desired + .13) - .13
    if (room > distance) { yaw = turn; distance = room }
    if (distance >= Math.min(desired, 1.5)) break
  }
  distance = Math.max(.55, distance)
  const tangent = Math.min(1.48, span / (2 * (distance - .1)))
  return {
    subject,
    position: eye.addScaledVector(direction.set(Math.sin(yaw), 0, Math.cos(yaw)), distance),
    yaw,
    pitch: -Math.atan((1 - 2 * eyeLine) * tangent),
    fov: MathUtils.radToDeg(2 * Math.atan(tangent)),
  }
}
