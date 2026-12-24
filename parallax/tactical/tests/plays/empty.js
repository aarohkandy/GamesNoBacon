// The night market: put the hand on their lamp in the air and send light at it.
let t = 0

export function drive({ playing, pose, crew, dt }) {
  if (!playing) return null
  const near = crew.members().find(m => m.kind !== 'thrower' && m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' && Math.hypot(m.x - pose.x, m.z - pose.z) < 6)
  const lamp = crew.lamps.flying()[0]
  t = (t + dt) % .3
  if (near) return { at: { x: near.x, y: 1.2, z: near.z }, fist: t > .15 }
  if (!lamp) return null
  return { at: { x: lamp.group.position.x, y: lamp.group.position.y, z: lamp.group.position.z }, fist: t > .15 }
}
