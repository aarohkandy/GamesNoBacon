// The empty hands: click as their lamp arrives, keep holding, turn to one of them and let go.
let held = 0

export function drive({ playing, pose, crew, dt }) {
  if (!playing) return null
  const foes = crew.members().filter(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit')
    .sort((a, b) => Math.hypot(a.x - pose.x, a.z - pose.z) - Math.hypot(b.x - pose.x, b.z - pose.z))
  const foe = foes[0] && { x: foes[0].x, y: 1.2, z: foes[0].z }
  if (playing.loaded.right || playing.loaded.left) {
    held = (held + dt) % 1.5
    return { at: foe, fist: held < .7 }
  }
  if (playing.free) {
    held = (held + dt) % 1.6
    return { at: foe, fist: held < 1.1 }
  }
  held = 0
  const lamp = crew.lamps.flying()[0]
  if (!lamp) return { at: foe }
  return { at: { x: lamp.group.position.x, y: lamp.group.position.y, z: lamp.group.position.z }, fist: lamp.seconds - lamp.t < .25 }
}
