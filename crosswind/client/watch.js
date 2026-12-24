// The watching camera: whom a dead player is shown first, and never a picture that is mostly wall.
import { eyeHeight, visible } from '../shared/physics.js'

// Half the width of the picture, as an angle (a 16:9 screen at the usual field of view).
const HALF = .9
// A wall this near fills the picture from top to bottom. More than this share of the width is too much.
const NEAR = 2.6, MOST = .4
const turns = [.35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.4, -2.4, Math.PI]

/** The share of the picture's width that a near wall covers, looking `yaw` from where p stands. */
export function wallShare(p, yaw = p.yaw) {
  const eye = p.y + eyeHeight(p)
  let walled = 0
  for (let i = -5; i <= 5; i++) {
    const a = yaw + Math.atan(i / 5 * Math.tan(HALF))
    if (!visible(p.x, p.z, p.x - Math.sin(a) * NEAR, p.z - Math.cos(a) * NEAR, eye, eye)) walled++
  }
  return walled / 11
}

/** An enemy is in p's picture. */
export const seesEnemy = (p, players) => players.some(q => {
  if (q.team === p.team || !q.alive || q.hidden || q.x == null) return false
  const d = Math.hypot(q.x - p.x, q.z - p.z)
  const turn = Math.atan2(p.x - q.x, p.z - q.z) - p.yaw
  return d < 45 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < HALF &&
    visible(p.x, p.z, q.x, q.z, p.y + eyeHeight(p), q.y + eyeHeight(q))
})

/** The team-mate to show first: one who sees an enemy, then one with a clear view, then the nearest. */
export function bestMate(me, players) {
  const worth = p => (seesEnemy(p, players) ? 8 : 0) + (wallShare(p) <= MOST ? 4 : 0) + (p.bot ? 2 : 0) -
    Math.min(1, Math.hypot(p.x - me.x, p.z - me.z) / 100)
  return players.filter(p => p.team === me.team && p.alive && p.id !== me.id)
    .map(p => [worth(p), p]).sort((a, b) => b[0] - a[0])[0]?.[1]
}

// How far the eye is turned from the man's own facing, so that a wall never takes half the picture.
let held = { id: null, turn: 0, at: 0 }
export function watchEye(p, now) {
  const fresh = held.id !== p.id
  let goal = 0
  if (wallShare(p) > MOST) {
    // Stay with the turn already made while it still looks out.
    goal = !fresh && held.turn && wallShare(p, p.yaw + held.turn) <= MOST ? held.turn
      : turns.find(t => wallShare(p, p.yaw + t) <= MOST) ??
        turns.reduce((a, b) => wallShare(p, p.yaw + a) <= wallShare(p, p.yaw + b) ? a : b)
  }
  const step = fresh ? 1 : Math.min(1, (now - held.at) / 120)
  held = { id: p.id, turn: fresh ? goal : held.turn + (goal - held.turn) * step, at: now }
  return Math.abs(held.turn) < .005 ? p : { ...p, yaw: p.yaw + held.turn, pitch: 0 }
}
