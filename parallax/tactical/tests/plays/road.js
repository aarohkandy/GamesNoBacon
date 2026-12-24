// The road at Port Meridian: light on one lamp until it takes, block what is thrown, send off who comes.
let t = 0

export function drive({ playing, pose, crew, dt }) {
  if (!playing || playing.done) return null
  t = (t + dt) % .4
  const next = playing.lamps.find(l => !l.lit)
  const lamp = crew.lamps.flying()[0]
  if (lamp && lamp.seconds - lamp.t < .7) return { at: { x: lamp.group.position.x, y: lamp.group.position.y, z: lamp.group.position.z }, shield: true }
  const foe = crew.members().find(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' && Math.hypot(m.x - pose.x, m.z - pose.z) < 7)
  const who = foe ? { x: foe.x, y: 1.2, z: foe.z } : next && { x: next.x, y: .4, z: next.z }
  return who ? { at: who, fist: t > .2 } : null
}
