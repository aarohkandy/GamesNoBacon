// Every round one thing happens in the street that is its own, never the same twice in a match.
// Nearly all of it is what the game already has: a change to the city (changes.js) lent for one
// round, Tram 17, the boat's flare, the crane's crate, the clock's "only one end can send".
// The server owns it all, in g.city (which the snapshot already carries):
//   g.city.round = { id, phase: 'wait'|'warn'|'on'|'done', since (g.time), x?, z?, taken?, site? }
//   g.city.used  = ids already seen this match
//   g.city.lent  = mask bits (TRAM_BIT for the tram) borrowed for this round only: given back at the
//                  next round and never written into a campaign save.
// g.events gets { type: 'happening', what, text, change? } once, when it is announced.
import { CHANGES, TRAM_BIT } from './changes.js'
import { boxes, nav, sites, spawns } from './arena.js'
import { tramState } from './tram.js'
import { arm } from './night-rules.js'

// `at`: seconds into the live round when the line is said; `lead`: from the line to the thing itself.
export const FLARE_SECONDS = 8
export const CRATE_FALL = 5
export const CRATE_DROP = 14
const CRATE_REACH = 1.6

const lend = id => ({
  can: g => {
    const i = CHANGES[g.map].findIndex(c => c.id === id), c = CHANGES[g.map][i]
    return i >= 0 && !(g.city.mask & (1 << i)) && !(c.kind === 'dark' && g.lamps) && !(id === 'bond' && g.fund)
  },
  fire(g) {
    const i = CHANGES[g.map].findIndex(c => c.id === id), c = CHANGES[g.map][i], bit = 1 << i
    // The same waits a shot would give it (game.js change): a fire burns, a load creaks, a shutter rolls.
    const delay = c.kind === 'open' ? 12 : c.crush ? .5 : c.boxes ? 1.2 : 0
    g.city.mask |= bit
    g.city.lent |= bit
    if (delay) {
      g.city.pending |= bit
      g.city.due.push({ i, at: g.time + delay, by: null })
    }
  }
})
const change = (id, at, lead, text) => ({ at, lead, text, change: id, ...lend(id) })

export const EVENTS = {
  storm: {
    tram: {
      at: 9, lead: 2, text: 'TRAM 17 HAS SLIPPED ITS BRAKE. It is rolling east: walk behind it',
      can: g => !!g.tram && g.tram.activatedBy == null && !g.lastTram,
      fire(g) {
        Object.assign(g.tram, { activatedBy: -1, moving: true })
        g.city.lent |= TRAM_BIT
      }
    },
    hydrant: change('hydrant', 10, 0, 'THE STANDPIPE HAS BURST. The avenue is flooding: running carries'),
    crane: change('crane', 9, 3, 'THE CRANE LOAD IS SLIPPING. Get out of Dock Lane'),
    chandlery: change('chandlery', 10, 0, 'THE CHANDLERY IS ON FIRE. It is burning a way through'),
    fusebox: change('fusebox', 10, 0, 'THE FUSES HAVE BLOWN. The avenue lamps are out')
  },
  ridge: {
    shutter: change('shutter', 9, 2, 'THE GALLERY SHUTTER IS COMING DOWN'),
    column: change('column', 10, 0, 'THE WATER COLUMN HAS BURST. The yard is ice'),
    drift: change('drift', 9, 3, 'SNOW IS MOVING ON THE LEDGE. Get off Cliff Walk')
  },
  cape: {
    net: change('net', 9, 3, 'THE CARGO NET IS PARTING. Get out of the Portico'),
    sluice: change('sluice', 10, 0, 'THE SLUICE HAS GIVEN WAY. The yard is flooding: running carries'),
    bond: change('bond', 10, 0, 'THE BONDED STORE IS ON FIRE. It is burning a way through')
  }
}
// The ones that can happen in any of the streets. `late` ones are only drawn when the rest are spent
// (a long match, or a story night that has ruled several out).
const ANYWHERE = {
  flare: {
    at: 12, lead: 1.2, text: 'A FLARE IS GOING UP. Get under a roof or they see you on the radar',
    can: g => g.deed?.rule !== 'flare',
    fire() {}
  },
  crate: {
    at: 1, lead: 0, text: 'A CRATE OF GUNS IS COMING DOWN. First man to it arms his side',
    // Not where the story has its own crate, hands one man his gun, or keeps the Vector off the shelf.
    can: g => g.deed?.rule !== 'crate' && !g.issue && !g.floor && g.gear.includes('vector'),
    fire() {}
  },
  dressings: {
    at: 1, lead: 0, late: true, text: 'THE CRANE HAS DRESSINGS AND PLATES. First man to it patches up his side',
    can: g => g.deed?.rule !== 'crate',
    fire() {}
  },
  early: {
    at: 6, lead: 0, late: true, text: 'LAST BELL. 15 seconds are gone from the clock',
    can: g => !g.device,
    fire(g) { if (!g.device) g.remaining -= 15 }
  },
  late: {
    at: 6, lead: 0, late: true, text: 'THE CURFEW BELL IS LATE. 20 more seconds on the clock',
    can: g => !g.device,
    fire(g) { if (!g.device) g.remaining += 20 }
  },
  post: {
    at: 1, lead: 0, text: null,
    can: g => !g.site && g.deed?.rule !== 'clock',
    fire() {}
  }
}
for (const map of Object.keys(EVENTS)) Object.assign(EVENTS[map], ANYWHERE)

const isCrate = r => r?.id === 'crate' || r?.id === 'dressings'
const roofed = p => boxes.some(b => b.y > 1.8 && Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2)
/** While the flare burns, is this man out under the sky? Both radars show him (radar.js, host.js). */
export const flareLit = (g, p) => g.city?.round?.id === 'flare' && g.city.round.phase === 'on' && p.alive && !roofed(p)

// The open spot nearest half way between the two starts: clear of walls, roofs and the tram's road.
export function cratePlace(map) {
  const mid = { x: (spawns.a[0].x + spawns.b[0].x) / 2, z: (spawns.a[0].z + spawns.b[0].z) / 2 }
  const clear = n => !(map === 'storm' && Math.abs(n.z) < 3) && !boxes.some(b => Math.abs(n.x - b.x) < b.w / 2 + 1.1 && Math.abs(n.z - b.z) < b.d / 2 + 1.1)
  const far = n => Math.hypot(n.x - mid.x, n.z - mid.z)
  const n = nav.filter(clear).sort((a, b) => far(a) - far(b))[0] ?? mid
  return { x: n.x, z: n.z }
}

const hash = s => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ h >>> 15, 2246822519)
  return (h ^ h >>> 13) >>> 0
}
// Its own order for every match, drawn without touching the match's dice (the balance rides on those).
function pick(g) {
  const list = EVENTS[g.map], key = id => hash(g.seed + ':' + g.rematch + ':' + id) + (list[id].late ? 2 ** 32 : 0)
  return Object.keys(list).filter(id => !g.city.used.includes(id) && list[id].can(g)).sort((a, b) => key(a) - key(b))[0] ?? null
}

/** Before a new round is laid out: give back what the last one borrowed. */
export function eventReset(g) {
  const city = g.city
  // Flagged on the match, not the round: a rematch starts with a new city.
  if (g.posted) g.site = null
  g.posted = false
  city.round = null
  city.used ??= []
  const lent = city.lent ?? 0
  city.lent = 0
  city.mask &= ~(lent & ~TRAM_BIT)
  if (lent & TRAM_BIT && g.tram) g.tram = tramState()
}

/** Once the round is laid out (after the night's own rule): choose what will happen in it. */
export function eventPick(g) {
  if (!g.happenings) return
  const id = pick(g)
  if (!id) return
  g.city.round = { id, phase: 'wait', since: 0 }
  // The wire's one end is known before anybody plans a way to it.
  if (id === 'post') {
    const site = sites[hash(g.seed + ':' + g.round) % sites.length].id
    g.site = g.city.round.site = site
    g.posted = true
  }
}

const say = (g, what, text, details = {}) => {
  g.events.push({ n: ++g.eventId, time: g.time, type: 'happening', what, text, ...details })
  if (g.events.length > 80) g.events.shift()
}

/** Every live tick. */
export function eventTick(g) {
  let r = g.city.round
  if (!r || r.phase === 'done') return
  let e = EVENTS[g.map][r.id]
  const t = g.time - g.liveAt
  if (r.phase === 'wait') {
    if (t < e.at) return
    // Somebody has already done it by hand this round: something else happens instead.
    if (!e.can(g) && r.id !== 'post') {
      const id = pick(g)
      if (!id || id === 'post') return void (g.city.round = null)
      r = g.city.round = { id, phase: 'wait', since: 0 }
      e = EVENTS[g.map][id]
      if (t < e.at) return
    }
    g.city.used.push(r.id)
    Object.assign(r, { phase: 'warn', since: g.time })
    if (isCrate(r)) Object.assign(r, cratePlace(g.map))
    const text = r.id === 'post' ? `ONLY SITE ${r.site} CAN SEND THIS ROUND. The other line is down` : e.text
    say(g, r.id, text, e.change ? { change: e.change } : {})
  }
  if (r.phase === 'warn' && g.time - r.since >= e.lead) {
    Object.assign(r, { phase: 'on', since: g.time })
    e.fire(g)
  }
  if (r.phase !== 'on') return
  if (r.id === 'flare' && g.time - r.since >= FLARE_SECONDS) r.phase = 'done'
  if (isCrate(r) && g.time - r.since >= CRATE_FALL && !r.taken) {
    const p = g.players.find(p => p.alive && p.y < .1 && Math.hypot(p.x - r.x, p.z - r.z) < CRATE_REACH)
    if (!p) return
    r.taken = p.team
    const guns = r.id === 'crate'
    for (const q of g.players) if (q.team === p.team && q.alive) guns ? arm(g, q, 'vector') : Object.assign(q, { hp: 100, armor: 100 })
    say(g, 'taken', `${p.name.toUpperCase()} HAS BROKEN THE CRATE. ${guns ? 'That side has Vectors now' : 'That side is patched up and plated'}`)
  }
}

/** Two of each side go for the crate while it is worth going for (night-rules.js deedBot). */
export function eventBot(g, p) {
  const r = g.city?.round
  if (!isCrate(r) || r.phase !== 'on' || r.taken || g.time - r.since > 30) return null
  const far = q => Math.hypot(q.x - r.x, q.z - r.z)
  const near = g.players.filter(q => q.alive && q.bot && q.team === p.team).sort((a, b) => far(a) - far(b))
  const at = near.indexOf(p)
  return at < 0 || at > 1 ? null : { goal: { x: r.x, z: r.z } }
}
