// The watching camera: whom a dead player is shown first, and never a picture that is mostly wall.
import { eyeHeight, visible } from '../shared/physics.js'

// Half the width of the picture, as an angle (a 16:9 screen at the usual field of view).
const HALF = .9
// A wall this near fills the picture from top to bottom. More than this share of the width is too much.
const NEAR = 2.6, MOST = .4
// Ways to look from the man's place, his own first, then by how far the eye has to turn.
const turns = [0, ...Array.from({ length: 18 }, (_, i) => (i + 1) * .175).flatMap(t => [t, -t])]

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
// In a passage with wall on both sides it takes the way that shows least of it.
let held = { id: null, goal: 0, turn: 0, at: 0 }
export function watchEye(p, now) {
  const fresh = held.id !== p.id
  const before = fresh ? 0 : held.goal
  let goal = 0
  // Once turned, it goes back only when his own view is clearly open, so that it does not rock.
  if (wallShare(p) > (before ? .3 : MOST)) {
    const share = t => wallShare(p, p.yaw + t)
    const seen = turns.map(share), good = Math.max(MOST, Math.min(...seen))
    goal = before && share(before) <= good ? before : turns[seen.findIndex(s => s <= good)]
  }
  const step = fresh ? 1 : Math.min(1, (now - held.at) / 120)
  held = { id: p.id, goal, turn: fresh ? goal : held.turn + (goal - held.turn) * step, at: now }
  return Math.abs(held.turn) < .005 ? p : { ...p, yaw: p.yaw + held.turn, pitch: 0 }
}
