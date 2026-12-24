// Every night its own game: one rule a night on the same streets, each changing how a man moves in
// the first twenty seconds. A night names its rule (campaign.js); a quick match has none.
//   game.js calls deedStart, deedTick, deedHold, deedLamps and deedOut.
//   bots.js calls deedBot and deedIgnores, so both sides play by it.
//   server/host.js sends deedView; the browser reads game.deed (line, marks and the rule's own state).
import { CHANGES } from './changes.js'
import { spawns, boxes } from './arena.js'
import { eyeHeight, visible } from './physics.js'
import { GEAR } from './gear.js'
import { eventBot } from './round-events.js'

export const DEEDS = Object.freeze(['wade', 'cable', 'flare', 'crate', 'boys', 'clock'])

// Thursday: the boat's red flares burst every few seconds and whichever striker moves under one is
// shot by her riflemen. Their own men run on, so a man who stands still has them coming at him.
export const FLARE = Object.freeze({ first: 2.5, every: 9, warn: 1.2, lit: 2.2, grace: .45, speed: 1.1, bite: 16, gap: .55, floor: 14 })
// Wednesday: the balloon lights the avenue until its cable is cut at the winch.
export const WINCH = Object.freeze({ x: 4.5, z: 9, reach: 1.9, seconds: 3, lit: 8, period: 20 })
// Wednesday again: a young soldier is in her basket, and whoever cuts decides what becomes of him.
// A strand parts at each of STRANDS seconds of hands on the cable and stays parted when they come
// off; the third is the cut. Hands off after he has shown himself lets him stay.
//   game.deed: boy (aboard this round), strands 0-3, strandAt, spared (time or null), cut (time or null)
//   events:    strand {part: 1-3} (not `n`, which numbers every event), spared, cable {boy}
//   the match: g.boyGone (cut loose) or g.boySpared (let stay). All times are game.time.
// BOY = false: an empty basket, the 3 s cut, bots that cut for him, and none of the above.
export const BOY = true
export const STRANDS = Object.freeze([1, 2, 5])
// Seconds off the cable that mean it: once he has asked, and (walking away) before that.
export const LET_GO = Object.freeze({ asked: .5, early: 3 })
// Seconds after he is cut loose in which neither side fires.
export const HUSH = 6
// Saturday: two boys who will not shoot first, until the whistle.
export const BOYS = Object.freeze({ at: [[10, -20], [13.5, -18]], reach: 2.8, seconds: 1.4, patience: 13, walk: 9 })

// Tuesday: the street is under water and a running step carries to the other side.
export const WADE = Object.freeze({ speed: 3.4, after: .5, ring: .34, hear: 34, hold: 3 })
// Friday: the crane lets a crate of guns down on the Plaza; the side that opens it takes them all.
export const CRATE = Object.freeze({ x: 0, z: 0, reach: 2, seconds: 1.5, lands: 6, drop: 14, gun: 'prism', patience: 8 })
// Sunday: the set only carries from one end, and the clock moves it.
export const CLOCK = Object.freeze({ every: 18, warn: 4 })

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const ours = g => g.foeTeam === 'a' ? 'b' : 'a'
const facing = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

function tell(g, details) {
  g.events.push({ n: ++g.eventId, time: g.time, ...details })
  if (g.events.length > 80) g.events.shift()
}
const speak = (g, p, line, text) => tell(g, { type: 'say', id: p?.id ?? null, ...(!p && { name: 'Radio' }), team: ours(g), line, text })

// Slow hands on a thing: the same rule as the wire. Returns true when the job is done.
function hands(p, input, dt, seconds, label) {
  p.action = label
  if (!input.interact || !p.grounded || Math.hypot(p.vx, p.vz) > 1.15) {
    p.interact = 0
    return false
  }
  p.reload = 0
  p.acted = true
  p.interact += dt / seconds
  if (p.interact < 1 - 1e-8) return false
  p.interact = 0
  p.action = ''
  return true
}

const supply = (id, short) => ({ ammo: GEAR[id].mag, reserve: short ? GEAR[id].mag : GEAR[id].reserve, bloom: 0 })

// Under a roof or an upper floor the flare does not see him.
const roofed = (g, p) => boxes.some(b => b.y > 1.8 && Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2)

export function flarePhase(g) {
  const t = g.time - g.liveAt - FLARE.first + FLARE.warn
  if (g.phase !== 'live' || t < 0) return { phase: 'dark', since: 0 }
  const k = t % FLARE.every
  if (k < FLARE.warn) return { phase: 'warn', since: k }
  return k < FLARE.warn + FLARE.lit ? { phase: 'lit', since: k - FLARE.warn } : { phase: 'dark', since: k - FLARE.warn - FLARE.lit }
}

const RULES = {
  wade: {
    start() {
      return { line: both('The water carries every running step. HOLD SHIFT to walk'), marks: [], rings: [], run: {}, rung: {}, heard: {} }
    },
    tick(g, d) {
      d.rings = d.rings.filter(r => g.time - r.at < 1.1)
      let me = false
      for (const p of g.players) {
        const loud = p.alive && p.grounded && !p.walk && !p.crouch && Math.hypot(p.vx, p.vz) > WADE.speed
        d.run[p.id] = loud ? Math.min(1.5, (d.run[p.id] ?? 0) + 1 / 60) : Math.max(0, (d.run[p.id] ?? 0) - 1 / 30)
        if (!loud) continue
        if (g.time - (d.rung[p.id] ?? -9) >= WADE.ring) {
          d.rung[p.id] = g.time
          d.rings.push({ x: p.x, z: p.z, at: g.time, team: p.team, id: p.id })
        }
        if (d.run[p.id] < WADE.after) continue
        d.heard[p.id] = { x: p.x, z: p.z, at: g.time, team: p.team }
        if (p.team === ours(g) && (!p.bot || p.level != null)) me = true
      }
      d.line = { a: null, b: null }
      d.line[ours(g)] = me ? 'THEY HEAR YOU SPLASHING. HOLD SHIFT' : g.time - g.liveAt < 20 ? 'Walk: hold Shift. Red rings are their men running' : null
    },
    bot(g, p, d) {
      // Ears first: go to where the other side was last heard splashing.
      let best = null
      for (const h of Object.values(d.heard)) {
        if (h.team === p.team || g.time - h.at > WADE.hold) continue
        const far = distance(p, h)
        if (far < WADE.hear && (!best || far < best.far)) best = { far, h }
      }
      if (!best) return null
      // Close in, men who know this water stop splashing.
      return { goal: { x: best.h.x, z: best.h.z }, soft: true, walk: best.far < 13 }
    }
  },

  crate: {
    start() {
      return { line: both('The crane is lowering a Signal Rifle for you onto the Plaza. GET THERE FIRST'), marks: [{ x: CRATE.x, y: 2.2, z: CRATE.z, tag: '!', label: 'Guns', kind: 'change' }], taken: null, height: CRATE.drop }
    },
    tick(g, d) {
      const t = g.time - g.liveAt
      d.height = CRATE.drop * Math.max(0, 1 - t / CRATE.lands)
      if (d.taken) {
        const mine = d.taken.team === ours(g)
        d.line = both(null)
        if (g.time - d.taken.at < 5) d.line[ours(g)] = mine ? 'THE CRATE IS OURS: A SIGNAL RIFLE AND A WAISTCOAT' : 'THEY HAVE THE CRATE. Hit them from cover'
        return
      }
      d.line = both(d.height > 0 ? 'Guns coming down on the Plaza. RUN FOR THEM' : t < 25 ? 'The guns are down on the Plaza: hold E at the crate' : null)
    },
    hold(g, p, d, input, dt) {
      if (d.taken || d.height > 0 || p.y > .08 || distance(p, CRATE) > CRATE.reach) return false
      if (!hands(p, input, dt, CRATE.seconds, 'Break open the crate')) return true
      d.taken = { team: p.team, at: g.time, by: p.id }
      d.marks = []
      // Every one of that side is made whole. The Signal Rifle is for people: in the bots' hands it
      // won the night without the man in the seat.
      for (const q of g.players) if (q.team === p.team && q.alive) arm(g, q, q.bot ? q.primary || 'vector' : CRATE.gun)
      tell(g, { type: 'crate', id: p.id, team: p.team })
      return true
    },
    // Two of their side run for it. Ours leave it to the man in the seat for a while, then go too
    // (p.level is the balance script playing him).
    bot(g, p, d) {
      const t = g.time - g.liveAt
      if (d.taken || t > 30) return null
      const bots = g.players.filter(q => q.alive && q.bot && q.team === p.team).sort((a, b) => distance(a, CRATE) - distance(b, CRATE))
      const at = bots.indexOf(p)
      if (p.level == null && (at < 0 || at > 1 || (p.team === ours(g) && t < CRATE.patience))) return null
      return { goal: CRATE, interact: d.height <= 0 && distance(p, CRATE) < CRATE.reach - .3 }
    }
  },

  clock: {
    start(g) {
      g.site = g.round % 2 ? 'A' : 'B'
      return { line: both('Only one end can send, and the clock moves it. RUN to Site ' + g.site), marks: [], left: CLOCK.every, moved: -99 }
    },
    tick(g, d) {
      if (g.device) {
        d.line = both(null)
        return
      }
      const t = g.time - g.liveAt
      d.left = CLOCK.every - t % CLOCK.every
      const turn = Math.floor(t / CLOCK.every)
      const site = (g.round + turn) % 2 ? 'A' : 'B'
      if (site !== g.site) {
        g.site = site
        d.moved = g.time
        g.calls = {}
        tell(g, { type: 'clock', site })
      }
      const next = site === 'A' ? 'B' : 'A'
      d.line = { a: g.time - d.moved < 5 ? 'THE CLOCK STRUCK: THE SET IS AT SITE ' + site + '. GO'
        : d.left < CLOCK.warn ? 'The set moves to Site ' + next + ' in ' + Math.ceil(d.left)
          : t < 14 ? 'Only Site ' + site + ' can send. RUN to the light' : null,
      b: g.time - d.moved < 5 ? 'THE SET MOVED TO SITE ' + site + '. GO' : d.left < CLOCK.warn ? 'The set moves to Site ' + next + ' in ' + Math.ceil(d.left) : null }
    },
    bot: () => null
  },

  flare: {
    start() {
      return { line: both("The boat's flares: when one bursts, STAND STILL"), marks: [], phase: 'dark', caught: {} }
    },
    tick(g, d) {
      const { phase, since } = flarePhase(g)
      if (phase !== d.phase) tell(g, { type: 'flare', phase })
      d.phase = phase
      d.line = both(phase === 'warn' ? 'FLARE GOING UP. GET STILL' : phase === 'lit' ? 'STAND STILL. THEY SHOOT WHOEVER MOVES'
        : g.time - g.liveAt < 20 ? 'Run between the flares. Stand still when one bursts' : null)
      if (phase !== 'lit' || since < FLARE.grace) return
      for (const p of g.players) {
        if (p.team !== ours(g) || !p.alive || Math.hypot(p.vx, p.vz) < FLARE.speed || g.time - (d.caught[p.id] ?? -9) < FLARE.gap || roofed(g, p)) continue
        d.caught[p.id] = g.time
        // The marksmen wound; they never finish a man, so nobody dies to a rule.
        const hurt = Math.min(FLARE.bite, p.hp - FLARE.floor)
        if (hurt <= 0) continue
        p.hp -= hurt
        p.lastHurt = g.time
        const speed = Math.hypot(p.vx, p.vz)
        tell(g, { type: 'hit', id: p.id, by: null, team: p.team, flare: true, dx: -p.vx / speed, dz: -p.vz / speed, strength: hurt / 100, head: false, kill: false, x: p.x, y: p.y, z: p.z })
      }
    },
    bot(g, p, d) {
      if (p.team !== ours(g) || d.phase === 'dark' || roofed(g, p)) return null
      // A moment to hear it, sharper men sooner.
      const { phase, since } = flarePhase(g)
      if (phase === 'warn' && since < .35 + (p.id % 4) * .12) return null
      return { stand: true }
    }
  },

  cable: {
    start(g) {
      // A rematch starts with him aboard again.
      if (g.round === 1) g.boyGone = g.boySpared = undefined
      return { line: { a: 'Their balloon lights the avenue. CUT ITS CABLE at the winch', b: 'The balloon is your light. Keep them off the winch' },
        marks: [{ x: WINCH.x, y: 1.9, z: WINCH.z, tag: '!', label: 'Cut the cable', kind: 'change' }], cut: null,
        // g.boy is for the tests only.
        ...((g.boy ?? BOY) && { boy: !g.boyGone, strands: 0, strandAt: null, spared: null }) }
    },
    tick(g, d) {
      if (d.cut != null) {
        // With him going up there is nothing to say.
        d.line = both(!d.boy && g.time - d.cut < 6 ? 'THE BALLOON IS AWAY. THE AVENUE IS DARK' : null)
        return
      }
      const hand = d.hand
      if (hand && g.time - hand.at > (d.strands > 1 ? LET_GO.asked : LET_GO.early)) {
        d.hand = null
        // A man who was shot off the cable chose nothing.
        const man = g.players.find(q => q.id === hand.id)
        if (man?.alive && d.spared == null) {
          d.spared = g.time
          g.boySpared = true
          tell(g, { type: 'spared', id: man.id, team: man.team })
        }
      }
      if (d.boy && d.strands) {
        d.line = both(null)
        return
      }
      const t = g.time - g.liveAt, lit = !!g.city.lamps?.lit
      d.line = { a: lit ? 'THE BALLOON IS LIGHTING YOU. CUT ITS CABLE at the winch' : t < 25 ? 'Cut the balloon\'s cable at the winch: hold E' : null,
        b: t < 20 ? 'The balloon is your light. Keep them off the winch' : null }
    },
    hold(g, p, d, input, dt) {
      if (d.cut != null || p.team !== 'a' || p.y > .08 || distance(p, WINCH) > WINCH.reach) return false
      const before = p.interact
      const seconds = d.boy ? STRANDS.at(-1) : WINCH.seconds
      // Parted strands stay parted: his hands start from the last one.
      if (d.strands && input.interact) p.interact = Math.max(p.interact, STRANDS[d.strands - 1] / seconds)
      const done = hands(p, input, dt, seconds, 'Cut the balloon cable')
      if (!before && p.interact && !d.strands) speak(g, p, 'cutting', 'Cutting it. Cover me.')
      if (d.boy) {
        const held = done ? seconds : p.interact * seconds
        while (d.strands < STRANDS.length && held >= STRANDS[d.strands] - 1e-6) {
          d.strandAt = g.time
          d.marks = []
          tell(g, { type: 'strand', part: ++d.strands, id: p.id, team: p.team })
        }
        if (d.strands && p.interact) d.hand = { id: p.id, at: g.time }
      }
      if (!done) return true
      d.cut = g.time
      d.hand = null
      d.marks = []
      if (d.boy) {
        g.boyGone = true
        g.boySpared = undefined
      }
      const dark = CHANGES[g.map].findIndex(c => c.kind === 'dark')
      g.city.mask |= 1 << dark
      g.city.lamps = { lit: false, soon: false }
      tell(g, { type: 'cable', id: p.id, team: p.team, ...(d.boy !== undefined && { boy: d.boy }) })
      tell(g, { type: 'lamps', lit: false })
      return true
    },
    // Their one man at the winch. Ours is sent to it if the man in the seat leaves it standing, but
    // never with him aboard: then only the balance script (p.level), who is that man, cuts.
    bot(g, p, d) {
      if (d.cut != null) return hushed(g, d) ? { wait: true } : null
      const bots = g.players.filter(q => q.alive && q.bot && q.team === p.team)
      if (p.team === 'b') return bots[0] === p ? { goal: { x: WINCH.x - 1, z: WINCH.z - 9 }, soft: true } : null
      if (d.boy && p.level == null) return null
      if (g.time - g.liveAt < 13 || g.players.some(q => q.alive && !q.bot && q.team === 'a' && distance(q, WINCH) < 9)) return null
      const hand = d.boy ? p : bots.reduce((a, b) => distance(a, WINCH) <= distance(b, WINCH) ? a : b, bots[0])
      return hand !== p ? null : { goal: WINCH, interact: distance(p, WINCH) < WINCH.reach - .3 }
    },
    // Both sides look up at him.
    ignores: (g, p, foe, d) => hushed(g, d)
  },

  boys: {
    start(g) {
      const home = spawns[ours(g)][0]
      const boys = g.players.filter(q => q.team === g.foeTeam && q.bot).slice(0, BOYS.at.length)
      boys.forEach((q, i) => {
        const [x, z] = BOYS.at[i]
        Object.assign(q, { x, z, y: 0, yaw: facing({ x, z }, home), pitch: -.5 })
      })
      return { line: both('Two of theirs will not shoot first. WALK UP and send them home'), marks: [],
        boys: boys.map(q => ({ id: q.id, state: 'waiting', at: 0 })) }
    },
    tick(g, d) {
      const t = g.time - g.liveAt
      const waiting = d.boys.filter(b => b.state === 'waiting')
      const man = id => g.players.find(q => q.id === id)
      // A shot at one of them, or the officer's whistle, and both fight.
      const shot = d.boys.some(b => man(b.id) && man(b.id).lastHurt > g.liveAt && b.state !== 'home')
      if (waiting.length && (shot || t >= BOYS.patience)) {
        for (const b of waiting) b.state = 'turned'
        speak(g, null, 'leaving', shot ? 'You shot at him. Now they fight!' : 'Their whistle. The boys are fighting!')
        tell(g, { type: 'whistle' })
      }
      for (const b of d.boys) {
        const q = man(b.id)
        if (b.state !== 'going' || !q) continue
        if (!q.alive) {
          b.state = 'shot'
          g.night.shot++
        } else if (g.time - b.at > BOYS.walk || distance(q, spawns[q.team][0]) < 4) {
          b.state = 'home'
          // He is out of the fight and out of the count, and nobody has died.
          q.alive = false
          q.eliminatedAt = g.time
          g.night.home++
        }
      }
      d.marks = d.boys.filter(b => b.state === 'waiting' && man(b.id)?.alive).map(b => {
        const q = man(b.id)
        return { x: q.x, y: 2.25, z: q.z, tag: '?', label: 'Send him home', kind: 'change' }
      })
      const left = d.marks.length
      const soon = BOYS.patience - t
      d.line = { a: null, b: !left ? (d.boys.some(b => b.state === 'going' && g.time - b.at < 5) ? 'HE IS GOING HOME. Let him walk' : null)
        : soon < 7 ? 'Their whistle in ' + Math.max(1, Math.ceil(soon)) + '. WALK UP and send him home'
          : (left > 1 ? 'Two boys will not shoot' : 'One boy will not shoot') + '. WALK UP, hold E, send him home' }
    },
    hold(g, p, d, input, dt) {
      if (p.team !== ours(g) || (input.fire)) return false
      const b = d.boys.find(b => {
        const q = b.state === 'waiting' && g.players.find(q => q.id === b.id)
        return q && q.alive && distance(p, q) <= BOYS.reach && visible(p.x, p.z, q.x, q.z, p.y + eyeHeight(p), q.y + 1.3)
      })
      if (!b) return false
      if (!hands(p, input, dt, BOYS.seconds, 'Tell him to go home')) return true
      Object.assign(b, { state: 'going', at: g.time })
      const q = g.players.find(q => q.id === b.id)
      speak(g, q, 'leaving', "Don't shoot. I'm going.")
      p.roundStats.assists++
      p.assists++
      return true
    },
    bot(g, p, d) {
      const mine = d.boys.find(b => b.id === p.id)
      if (mine?.state === 'waiting') return { wait: true }
      if (mine?.state === 'going') return { goal: spawns[p.team][0], leave: true }
      if (p.team !== ours(g) || g.time - g.liveAt < 4) return null
      // The first boy is the player's own; ours go only to the other, and only if he leaves him.
      // p.level is the balance script playing the man in the seat.
      const man = id => g.players.find(q => q.id === id)
      const open = d.boys.filter((b, i) => (i || p.level != null) && b.state === 'waiting' && man(b.id)?.alive &&
        !g.players.some(q => q.alive && !q.bot && q.team === p.team && distance(q, man(b.id)) < 9))
      for (const b of open) {
        const q = man(b.id)
        const bots = g.players.filter(a => a.alive && a.bot && a.team === p.team && (b === d.boys[0]) === (a.level != null))
        const near = bots.reduce((a, c) => distance(a, q) <= distance(c, q) ? a : c, bots[0])
        if (near === p) return { goal: q, interact: distance(p, q) < BOYS.reach - .4 }
      }
      return null
    },
    // Ours hold their fire on a boy who has not turned.
    ignores(g, p, foe, d) {
      return p.team === ours(g) && d.boys.some(b => b.id === foe.id && (b.state === 'waiting' || b.state === 'going'))
    },
    out: (g, p, d) => d.boys.some(b => b.id === p.id && (b.state === 'waiting' || b.state === 'going'))
  }
}

// A long gun, a waistcoat and full pockets, out of the crate.
export function arm(g, p, id) {
  if (p.primary !== id) {
    if (p.primary) delete p.inventory[p.primary]
    p.primary = id
    p.inventory[id] = supply(id, g.short)
  } else Object.assign(p.inventory[id], supply(id, g.short))
  if (p.gun === 'pulse') Object.assign(p.inventory.pulse, { ammo: p.ammo, reserve: p.reserve, bloom: p.bloom })
  p.gun = id
  Object.assign(p, p.inventory[id])
  p.reload = 0
  p.armor = 100
  p.hp = Math.max(p.hp, 100)
}

const hushed = (g, d) => !!d.boy && d.cut != null && g.time - d.cut < HUSH

function both(text) {
  return { a: text, b: text }
}

export function deedStart(g) {
  g.deed = null
  const rule = g.foeTeam && RULES[g.rule]
  if (!rule) return
  g.deed = { rule: g.rule, ...rule.start(g) }
}
export const deedTick = g => g.deed && RULES[g.deed.rule].tick(g, g.deed)
export const deedHold = (g, p, input, dt) => !!(g.deed && RULES[g.deed.rule].hold?.(g, p, g.deed, input, dt))
export const deedBot = (g, p) => (g.deed ? RULES[g.deed.rule].bot(g, p, g.deed) : null) ?? eventBot(g, p)
export const deedIgnores = (g, p, foe) => !!(g.deed && RULES[g.deed.rule].ignores?.(g, p, foe, g.deed))
// A man the rule has taken out of the fight is not sent after anyone.
export const deedOut = (g, p) => !!(g.deed && RULES[g.deed.rule].out?.(g, p, g.deed))

/** The avenue lamps on the balloon's night: lit first, and never once its cable is cut. Null otherwise. */
export function deedLamps(g) {
  if (g.deed?.rule !== 'cable') return null
  if (g.deed.cut != null) return { lit: false, soon: false, turn: 0 }
  const s = g.time - g.liveAt, t = s % WINCH.period, lit = t < WINCH.lit
  return { lit, soon: lit || t >= WINCH.period - 2, turn: Math.floor((s + 2) / WINCH.period) }
}

/** What one side is told. */
export function deedView(g, team) {
  const d = g.deed
  if (!d) return undefined
  const own = p => p.team === team
  // What he may hear: his own rings and theirs; who heard whom stays with the server.
  return { ...d, caught: undefined, run: undefined, rung: undefined, heard: undefined, hand: undefined,
    rings: d.rings?.map(r => ({ x: r.x, z: r.z, at: r.at, mine: own(r) })), line: d.line?.[team] ?? null, marks: team === ours(g) ? d.marks : [] }
}
