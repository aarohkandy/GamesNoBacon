import { traceShot } from '../shared/physics.js'

// This is a scalar on the player's own wrist displacement. Never add an
// angular correction, store a target, predict motion or generate an action.
export function wristGain(game, view, hands, steer, dt) {
  if (game?.mode !== 'solo' || game.phase !== 'live' || !view?.alive ||
      view.waiting || view.reload || !hands?.webcam || !hands.sighting ||
      !hands.triggerReady || hands.firing || !(dt > 0)) return 1
  const speed = Math.hypot(steer.yaw, steer.pitch) / dt
  if (speed >= 1.35) return 1
  // Read only visible silhouettes. Include allies as blockers even though
  // projectiles in this game pass through your own side.
  const visible = game.players.filter(p => p.id !== view.id && !p.hidden &&
    !p.waiting && p.alive && Number.isFinite(p.x) && Number.isFinite(p.z))
  const { hit } = traceShot({ ...view, team: null }, visible)
  if (!hit?.bot || hit.team === view.team) return 1
  // Fade smoothly back to free turning at the outside of the hand sweep.
  const a = Math.max(0, (speed - .38) / .97)
  return .51 + .49 * a * a * (3 - 2*a)
}

export function createPrecisionCue(center) {
  let on = false
  return function adjust(game,view,hands,steer,dt) {
    const gain = wristGain(game,view,hands,steer,dt)
    const ready = gain < .96
    if (ready !== on) {
      center.style.color = ready ? '#ffdc86' : ''
      center.style.setProperty('--length', ready ? '10px' : '')
      on = ready
    }
    if (gain === 1) return steer
    return { yaw:steer.yaw*gain, pitch:steer.pitch*gain }
  }
}
