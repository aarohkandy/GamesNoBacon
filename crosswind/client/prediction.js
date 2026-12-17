import { displaceTram, movePlayer, moveToContact } from '../shared/physics.js'

// Integrate local motion between 30 Hz snapshots, then gently converge on
// the server pose. A teleport or phase change takes precedence over smoothing.
export function predictMotion(p, me, control, dt, age, active, shift = 0) {
  if (!p || !active || !me.alive || Math.hypot(me.x - p.x, me.z - p.z) > 1.25) {
    return { ...me, tramShift: shift }
  }
  // A frame may span several snapshots. Sweep the complete change in tram
  // position before running player movement, as on the authoritative server.
  if (shift !== p.tramShift) {
    displaceTram(p, p.tramShift, shift)
    p.tramShift = shift
  }
  movePlayer(p, control, dt)
  const correction = 1 - Math.exp(-18 * dt)
  const ahead = Math.min(.06, age + .012)
  const x = p.x + (me.x + me.vx * ahead - p.x) * correction
  const z = p.z + (me.z + me.vz * ahead - p.z) * correction
  let y = p.y + (me.y + me.vy * ahead - p.y) * correction
  if (me.grounded && Math.abs(y - me.y) < .015 && p.vy <= 0) y = me.y
  moveToContact(p, x, y, z)
  return p
}
