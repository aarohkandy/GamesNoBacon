// The wire on a story night. How long each night keeps the two sides apart, so that the wire gets set
// with men left to hold it, and the guard that stands round it once it is. A quick match has none of this.
//   leash    metres from his site that a defender will go after a sound or a report before the wire is set
//   noscout  no lone defender walks out ahead
//   push     share of the usual wait before the attackers go in; creep: seconds they cross at a walk
//   plant    an attacker on the site kneels though he sees somebody
//   carry    metres from his site inside which an attacker stops dodging and runs for it
//   mates    share of a bullet's harm that one of the squads' own men does another (game.js)
//   fuse     seconds the wire takes to send; dull: quiet seconds before a party is sent after you
import { callouts } from './arena.js'

export const NIGHTS = Object.freeze({
  last: {}, wade: {}, cable: {}, flare: {}, crate: {}, boys: {}, clock: {}
})
const NONE = Object.freeze({})
export const wire = g => (g.foeTeam && NIGHTS[g.rule ?? (g.escort ? 'last' : '')]) || NONE

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const placeName = at => callouts.reduce((a, b) => far(a, at) <= far(b, at) ? a : b).name

// A guard's voice: what he watches when he takes his post, and who comes. One voice at a time.
export function guardCall(g, p, text) {
  if (!p.alive || !p.bot || g.time - (g.said?.[p.team] ?? -9) < 2.5) return false
  g.said = { ...g.said, [p.team]: g.time }
  g.events.push({ n: ++g.eventId, time: g.time, type: 'say', id: p.id, team: p.team, line: 'guard', text })
  if (g.events.length > 80) g.events.shift()
  return true
}
