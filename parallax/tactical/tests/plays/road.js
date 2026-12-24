// The road at Port Meridian: one fist stays shut (Space) and goes from lamp to lamp; the other hand stops and throws.
let gap = 0, click = 0

export function drive({ playing, pose, crew, dt }) {
  if (!playing || playing.done) return null
  // A spent fist has to open first.
  if (!playing.carry && (gap += dt) % 2.6 > 2) return {}
  if (playing.carry) gap = 0
  const next = playing.lamps.find(l => !l.lit)
  let at = next && { x: next.x, y: .4, z: next.z }, space = true, fist = false, shield = false
  const lamp = crew.lamps.flying()[0]
  const foe = crew.members().find(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' && Math.hypot(m.x - pose.x, m.z - pose.z) < 7)
  if (playing.carry && lamp && lamp.seconds - lamp.t < .7) {
    at = { x: lamp.group.position.x, y: lamp.group.position.y, z: lamp.group.position.z }
    shield = true
  } else if (playing.carry && foe) {
    at = { x: foe.x, y: 1.2, z: foe.z }
    click = (click + dt) % 1
    fist = click > .2 && click < .6
  } else if (playing.lamps.filter(l => l.lit).length === 2) shield = true
  return { at, space, fist, shield }
}
