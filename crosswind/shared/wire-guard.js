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

// Set from sweeps of bot and newcomer matches (round2/leads/crosswind/rules/endings.mjs), so that on each
// night 25 to 40 of 100 of the attackers' won rounds are by the held wire and a round runs about 35 to 60 s.
export const NIGHTS = Object.freeze({
  last: { leash: 8, push: 1, mates: .5, dull: 14, fuse: 27 },
  wade: { leash: 15, noscout: true, push: 1.6, plant: true, mates: .5, fuse: 18, dull: 20 },
  cable: { leash: 18, push: 1.3, creep: 0, fuse: 19.4, dull: 14 },
  flare: { leash: 8, noscout: true, push: .2, creep: 20, carry: 30, mates: .65, fuse: 8, dull: 20 },
  crate: { leash: 12, push: 1.3, creep: 20, carry: 10, mates: .6, fuse: 24, dull: 20 },
  boys: { leash: 18, noscout: true, push: .2, carry: 14, mates: .5, fuse: 24, dull: 20 },
  clock: { leash: 18, push: .5, plant: true, mates: .4, fuse: 11 }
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
