// Every night its own game: one rule a night on the same streets, each changing how a man moves in
// the first twenty seconds. A night names its rule (campaign.js); a quick match has none.
//   game.js calls deedStart, deedTick, deedHold, deedLamps and deedOut.
//   bots.js calls deedBot and deedIgnores, so both sides play by it.
//   server/host.js sends deedView; the browser reads game.deed (line, marks and the rule's own state).
import { CHANGES, inZone } from './changes.js'
import { spawns, boxes } from './arena.js'
import { eyeHeight, visible } from './physics.js'
import { say } from './game.js'

export const DEEDS = Object.freeze(['flare', 'cable', 'boys'])

// Thursday: the boat's red flares burst every few seconds and whichever striker moves under one is
// shot by her riflemen. Their own men run on, so a man who stands still has them coming at him.
export const FLARE = Object.freeze({ first: 2.5, every: 9, warn: 1.2, lit: 2.2, grace: .45, speed: 1.1, bite: 16, gap: .55, floor: 14 })
// Wednesday: the balloon lights the avenue until its cable is cut at the winch.
export const WINCH = Object.freeze({ x: 4.5, z: 9, reach: 1.9, seconds: 3, lit: 8, period: 20 })
// Saturday: two boys who will not shoot first, until the whistle.
export const BOYS = Object.freeze({ at: [[12, -16], [7.5, -19]], reach: 2.8, seconds: 1.4, patience: 13, walk: 9 })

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
  flare: {
    start(g) {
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
      return { line: { a: 'Their balloon lights the avenue. CUT ITS CABLE at the winch', b: 'The balloon is your light. Keep them off the winch' },
        marks: [{ x: WINCH.x, y: 1.9, z: WINCH.z, tag: '!', label: 'Cut the cable', kind: 'change' }], cut: null }
    },
    tick(g, d) {
      if (d.cut != null) {
        d.line = both(g.time - d.cut < 6 ? 'THE BALLOON IS AWAY. THE AVENUE IS DARK' : null)
        return
      }
      const t = g.time - g.liveAt, lit = !!g.city.lamps?.lit
      d.line = { a: lit ? 'THE BALLOON IS LIGHTING YOU. CUT ITS CABLE at the winch' : t < 25 ? 'Cut the balloon\'s cable at the winch: hold E' : null,
        b: t < 20 ? 'The balloon is your light. Keep them off the winch' : null }
    },
    hold(g, p, d, input, dt) {
      if (d.cut != null || p.team !== 'a' || p.y > .08 || distance(p, WINCH) > WINCH.reach) return false
      const before = p.interact
      if (!hands(p, input, dt, WINCH.seconds, 'Cut the balloon cable')) {
        if (!before && p.interact) speak(g, p, 'cutting', 'Cutting it. Cover me.')
        return true
      }
      d.cut = g.time
      d.marks = []
      const dark = CHANGES[g.map].findIndex(c => c.kind === 'dark')
      g.city.mask |= 1 << dark
      g.city.lamps = { lit: false, soon: false }
      tell(g, { type: 'cable', id: p.id, team: p.team })
      tell(g, { type: 'lamps', lit: false })
      return true
    },
    // Their one man at the winch, and ours sent to it if the man in the seat leaves it standing.
    bot(g, p, d) {
      if (d.cut != null) return null
      const bots = g.players.filter(q => q.alive && q.bot && q.team === p.team)
      if (p.team === 'b') return bots[0] === p ? { goal: { x: WINCH.x - 1, z: WINCH.z - 9 }, soft: true } : null
      if (g.time - g.liveAt < 13 || g.players.some(q => q.alive && !q.bot && q.team === 'a' && distance(q, WINCH) < 9)) return null
      const hand = bots.reduce((a, b) => distance(a, WINCH) <= distance(b, WINCH) ? a : b, bots[0])
      return hand !== p ? null : { goal: WINCH, interact: distance(p, WINCH) < WINCH.reach - .3 }
    }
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
        : soon < 10 ? 'Their whistle in ' + Math.max(1, Math.ceil(soon)) + '. WALK UP and send him home'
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
export const deedBot = (g, p) => g.deed ? RULES[g.deed.rule].bot(g, p, g.deed) : null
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
  return { ...d, caught: undefined, line: d.line?.[team] ?? null, marks: team === ours(g) ? d.marks : [] }
}
