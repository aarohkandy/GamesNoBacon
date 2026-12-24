import { spawns, sites, callouts, activateMap } from './arena.js'
import { botInput, botRoute, loneStart } from './bots.js'
import { TURNS, AT, OPEN, BACK, startOf } from './starts.js'
import { GEAR, armorCost, recommendedKit, shotSpread, recoil } from './gear.js'
import { TRAM_DISTANCE, TRAM_HOLD, TRAM_SECONDS, tramState, tramControl } from './tram.js'
import { CHANGES, TRAM_BIT, holdAt } from './changes.js'
import { QUICK_LANDMARKS, lookFor } from './landmarks.js'
import { movePlayer, moveToContact, eyeHeight, traceShot, visible, displaceTram } from './physics.js'
import { deedStart, deedTick, deedHold, deedLamps, deedOut } from './night-rules.js'
import { eventReset, eventPick, eventTick } from './round-events.js'
import { wire } from './wire-guard.js'

export const RULES = Object.freeze({
  // The wait before a round: `buy` in a match's first, `rebuy` after. The stores then stay open `grace`
  // seconds into the round, within `reach` metres of where each man started (as in Counter-Strike).
  buy: 15, rebuy: 6, grace: 8, reach: 7, live: 95, end: 5, finished: 10, link: 3, unlink: 9.5,
  signal: 35, fuse: Object.freeze({ storm: 25, ridge: 45 }), wins: 5, startMoney: 800, maxMoney: 4500, teamSize: 5,
  winPay: 2600, lossPay: 2400, lossStep: 300, lossCap: 3000, killPay: 200, linkPay: 300
})
// What a night of the campaign can change, all of it off in a quick match.
// How long into a live round the bots leave the city alone.
export const QUIET = 20
export const NIGHT = Object.freeze({
  dark: 24, lit: 6, warn: 2, tramAt: 20, leave: 20, leaveReach: 4,
  // Fair play for the man in the seat: the least time from the first hit to his death and the
  // share of a bullet's harm he takes; how long nobody may be in sight before the night sends
  // a party, the least time between two, how many go and how long an order line stands.
  grace: 1.2, skin: .68, dull: 4, again: 5, party: 3, order: 8,
  // How far from our start two of the company already are when a round opens.
  picket: 28,
  // A guard he has not lately had in view (this long together, within `recall`) gives himself away
  // this long before he can hurt him.
  notice: .25, recall: 6, beat: .75,
  // When each sentence of the broadcast starts, as a share of the signal.
  sentences: [.04, .36, .68]
})
const names = ['Piper', 'Cove', 'Kite', 'Osei', 'Saffron', 'Juno', 'Ciro', 'Bay', 'Sora', 'Reef']
const zero = { forward: 0, strafe: 0, yaw: 0, pitch: 0 }
// The first night's lone man (option `lone`): he sets out this many seconds into round one, is seen
// within `seen` metres, plants himself at `stop`, shoots first `aim` seconds later and then every `gap`.
// Our own side leaves him to the player for `spare` seconds. After `hold` he is one more of the company.
export const LONE = Object.freeze({ at: 5, late: 12, latest: 35, shout: 20, seen: 15, stop: 10, aim: 2.2, gap: 1.4, spare: 10, hold: 18, breath: 20 })
// Count only the balance actually credited. Purchases and money carried
// from the previous round don't belong in the player's earnings.
function award(g, p, amount) {
  // Nobody is paid on a night with a fund to break open.
  if (g.fund) return
  credit(g, p, amount)
}
function credit(g, p, amount) {
  const credited = Math.max(0, Math.min(amount, RULES.maxMoney - p.money))
  p.money += credited
  p.roundStats.earned += credited
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
function random(g) {
  g.rng = (Math.imul(g.rng, 1664525) + 1013904223) >>> 0
  return g.rng / 4294967296
}

function event(g, details) {
  g.events.push({ n: ++g.eventId, time: g.time, ...details })
  if (g.events.length > 80) g.events.shift()
}

// What a squad calls out. One voice at a time, and only from the living.
const SAY = Object.freeze({
  down: 'Man down.', got: 'Got one.', reload: 'Reloading, cover me.', planting: 'Setting the wire.',
  set: 'Wire is set. Hold it.', cutting: 'Cutting it. Cover me.', cutter: 'They are on the wire!',
  together: 'All of us, together. Now.', save: 'Leave it. Keep your guns.'
})

export function say(g, p, key) {
  if (!p?.alive || !p.bot || g.time - (g.said?.[p.team] ?? -9) < 3) return
  g.said = { ...g.said, [p.team]: g.time }
  event(g, { type: 'say', id: p.id, team: p.team, line: key, text: SAY[key] })
}

const nearestMate = (g, p) => g.players.filter(q => q !== p && q.team === p.team && q.alive && q.bot)
  .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]

// Which way the blow was travelling, for the man it landed on.
function thrust(from, to) {
  const dx = to.x - (from?.x ?? to.x), dz = to.z - (from?.z ?? to.z), d = Math.hypot(dx, dz)
  return d ? { dx: dx / d, dz: dz / d } : { dx: 0, dz: 0 }
}

// Short of ammunition: one spare magazine and no more.
function supply(id, short) {
  const gear = GEAR[id]
  return { ammo: gear.mag, reserve: short ? gear.mag : gear.reserve, bloom: 0 }
}

function select(p, id) {
  if (p.gun && p.inventory[p.gun]) {
    Object.assign(p.inventory[p.gun], { ammo: p.ammo, reserve: p.reserve, bloom: p.bloom })
  }
  p.gun = id
  p.ammo = p.inventory[id].ammo
  p.reserve = p.inventory[id].reserve
  p.reload = 0
  p.burst = 0
  p.bloom = p.inventory[id].bloom
  p.cooldown = Math.max(p.cooldown, 0.2)
}

const emptyRound = () => ({ tags:0, assists:0, damage:0, earned:0 })
function resetProfile(p, money) {
  p.kills = p.deaths = p.assists = 0
  p.money = money
}

function resetPlayer(g, p, fresh) {
  const survivor = !fresh && p.alive
  if (fresh) resetProfile(p, g.money)
  if (!survivor) {
    p.primary = null
    p.armor = 0
  }
  // Option `issue`: the man in the seat never begins a round without this gun.
  if (g.issue && !p.bot) p.primary ||= g.issue
  // Option `floor`: nobody on either side begins a round with less than this gun, fallen or not.
  if (g.floor && !(GEAR[p.primary]?.price >= GEAR[g.floor].price)) p.primary = g.floor
  const gun = p.primary || 'pulse'
  const inventory = { pulse: supply('pulse', g.short) }
  if (p.primary) inventory[gun] = supply(gun, g.short)
  Object.assign(p, spawns[p.team][p.index], {
    y: 0, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, jumpHeld: false, walk: false,
    crouch: false, aim: false, hp: 100, alive: true, gun, inventory,
    ...inventory[gun], cooldown: 0, reload: 0, interact: 0, action: '',
    lastShot: -100, lastHurt: -100, bloom: 0, burst: 0, trigger: false, attackers: {},
    roundStats: emptyRound(), from: null, acted: false,
    eliminatedAt: -100, killBy: '', lastSeq: 0, as: null, taken: false, latch: false
  })
}

// A later start (starts.js): [yaw, pitch, seat] for the first place that sees towards the night's
// thing; the start's own way of facing when none does, never a wall.
function lookLater(id, seats) {
  const [x, z] = AT[id]
  for (const [i, p] of seats.entries()) {
    const yaw = Math.atan2(p.x - x, p.z - z), end = traceShot({ x: p.x, z: p.z }, [], yaw, 0)
    if (Math.hypot(end.x - p.x, end.z - p.z) >= OPEN) return [yaw, .09, i]
  }
  return [seats[0].yaw, 0, 0]
}

// People begin a round looking at what stands over the night; bots keep their own starts.
function showPlace(g, team) {
  const look = lookFor(g.landmarks, team, g.round)
  // Past round one a start marked `own` (starts.js) shows its own place: every seat keeps its facing.
  if (!look || (g.round > 1 && startOf(g, team)?.own)) return
  const [yaw, pitch, start = 0] = g.turn % TURNS ? lookLater(g.landmarks[0], spawns[team]) : look
  const squad = g.players.filter(p => p.team === team)
  const first = squad.find(p => p.index === 0)
  // The first seat changes places with the man whose start sees it.
  if (start && !first.bot) {
    Object.assign(squad.find(p => p.index === start), spawns[team][0])
    Object.assign(first, spawns[team][start])
  }
  for (const p of squad) if (!p.bot) Object.assign(p, { yaw, pitch })
}

// Every change of arena goes through here, so the city never forgets by accident.
// A burning shopfront or a falling load is already in the mask (it has
// happened) but stays out of the walls until it is over.
export function activate(g) {
  activateMap(g.map, g.tram?.shift, g.city.mask & ~g.city.pending, g.remembers, g.turn)
}

const BURN = 12, CREAK = .5, ROLL = 1.2
const under = (c, p) => p.alive && c.boxes.some(b => p.y < b.y + b.h &&
  Math.hypot(Math.max(Math.abs(p.x - b.x) - b.w / 2, 0), Math.max(Math.abs(p.z - b.z) - b.d / 2, 0)) < .36)
// One mark on the city per side per round.
const spent = (g, team) => g.ledger.some(e => e.round === g.round && e.team === team)

function change(g, i, p) {
  const c = CHANGES[g.map][i]
  const delay = c.kind === 'open' ? BURN : c.crush ? CREAK : c.boxes ? ROLL : 0
  g.city.mask |= 1 << i
  g.city.hp[i] = 0
  remember(g, p, c.id)
  if (delay) {
    g.city.pending |= 1 << i
    g.city.due.push({ i, at: g.time + delay, by: p.id })
  }
  event(g, { type: 'change', id: c.id, by: p.id, team: p.team })
  // The strike fund is behind the bonded store's door: once open, every striker takes his share.
  if (g.fund && c.id === 'bond' && p.team === ours(g)) {
    for (const q of g.players) if (q.team === p.team) credit(g, q, g.fund)
    event(g, { type: 'fund', id: p.id, team: p.team, amount: g.fund, text: 'THAT IS THE FUND. BUY WHAT YOU NEED' })
  }
  activate(g)
}

// A shot that passes through a brass tag wears its target down.
function strike(g, p, result, damage) {
  const x = p.x, y = p.y + eyeHeight(p), z = p.z
  const dx = result.x - x, dy = result.y - y, dz = result.z - z
  const length = dx * dx + dy * dy + dz * dz || 1
  for (const [i, c] of CHANGES[g.map].entries()) {
    const t = c.trigger.shoot
    // While the lamplighters work the avenue its fusebox is out of the fight.
    if (!t || g.city.mask & (1 << i) || (g.lamps && c.kind === 'dark')) continue
    // Nor does a stray bullet of theirs spend the city before anyone is near enough to care.
    if (p.bot && p.level == null && g.time - g.liveAt < QUIET) continue
    const u = Math.max(0, Math.min(1, ((t.x - x) * dx + (t.y - y) * dy + (t.z - z) * dz) / length))
    if (Math.hypot(x + dx * u - t.x, y + dy * u - t.y, z + dz * u - t.z) > t.r) continue
    if (spent(g, p.team)) { event(g, { type: 'refused', id: p.id }); continue }
    g.city.hp[i] = (g.city.hp[i] ?? t.hp) - damage
    event(g, { type: 'target', id: p.id, change: c.id, x: t.x, y: t.y, z: t.z })
    if (g.city.hp[i] <= 0) change(g, i, p)
  }
}

// Fires hurt while they burn; loads kill whoever is under them when they land.
function resolveCity(g, dt) {
  for (const due of [...g.city.due]) {
    const c = CHANGES[g.map][due.i]
    const actor = g.players.find(p => p.id === due.by)
    if (c.kind === 'open') {
      for (const p of g.players) {
        const near = Math.hypot(Math.max(c.zone.minX - p.x, p.x - c.zone.maxX, 0),
          Math.max(c.zone.minZ - p.z, p.z - c.zone.maxZ, 0)) <= 2
        if (!p.alive || !near || p.y > 3) continue
        p.burn = (p.burn || 0) + 22 * dt
        const damage = Math.floor(p.burn)
        p.burn -= damage
        p.hp = Math.max(0, p.hp - damage)
        if (damage) p.lastHurt = g.time
        if (!p.hp) down(g, p, actor, 'fire')
      }
    }
    // A shutter waits on whoever is under it; only falling loads kill.
    if (g.time < due.at || (c.boxes && !c.crush && g.players.some(p => under(c, p)))) continue
    g.city.due.splice(g.city.due.indexOf(due), 1)
    g.city.pending &= ~(1 << due.i)
    activate(g)
    if (!c.crush) continue
    for (const p of g.players) {
      if (!under(c, p)) continue
      p.hp = 0
      down(g, p, actor, 'load')
      const entry = g.ledger.findLast(e => e.change === c.id)
      if (entry) (entry.crushed ??= []).push(p.name)
      event(g, { type: 'crush', id: due.by, hit: p.id, kill: true, cause: 'load', tx: p.x, ty: p.y, tz: p.z })
    }
  }
}

// The side the man in the seat plays on a campaign night, and the man himself.
const ours = g => g.foeTeam === 'a' ? 'b' : 'a'
export const leader = g => g.foeTeam
  ? g.players.find(p => p.team !== g.foeTeam && (!p.bot || p.level != null)) : undefined

const darkBit = g => {
  const i = CHANGES[g.map].findIndex(c => c.kind === 'dark')
  return i < 0 ? 0 : 1 << i
}

// Abel's round: the avenue is dark, then lit for a few seconds, and he calls before it comes up.
function lamps(g) {
  const bit = darkBit(g)
  if (!g.lamps || !bit) return
  const period = NIGHT.dark + NIGHT.lit
  const t = (g.time - g.liveAt) % period
  // The balloon's night keeps its own hours (night-rules.js).
  const own = deedLamps(g)
  const lit = own ? own.lit : t >= NIGHT.dark, soon = own ? own.soon : lit || t >= NIGHT.dark - NIGHT.warn
  const turn = own ? own.turn : Math.floor((g.time - g.liveAt) / period)
  if (soon && g.warned !== turn) {
    g.warned = turn
    event(g, { type: 'say', id: null, name: 'Abel', team: ours(g), line: 'lamp', text: 'Lamps coming up.' })
  }
  if (!!g.city.lamps?.lit !== lit) {
    event(g, { type: 'lamps', lit })
    g.city.mask = lit ? g.city.mask & ~bit : g.city.mask | bit
  }
  g.city.lamps = { lit, soon }
}

// Tram 17 pulls out by the clock: in the first round either side can win the night.
function lastTram(g) {
  if (!g.lastTram || !g.tram || g.tram.activatedBy != null || g.time - g.liveAt < NIGHT.tramAt ||
      Math.max(g.score.a, g.score.b) < g.wins - 1) return
  Object.assign(g.tram, { activatedBy: -1, moving: true, aboard: true })
  event(g, { type: 'tram', id: null, scripted: true })
}

// The wireless carries the week in three sentences while the signal runs.
function broadcast(g, all = false) {
  if (!g.broadcast || !g.device) return
  const { total, remaining } = g.device
  while (g.aired < g.broadcast.length && (all || total - remaining >= total * NIGHT.sentences[g.aired])) {
    const n = ++g.aired
    // `n` is taken: it numbers every event.
    event(g, { type: 'broadcast', part: n, text: g.broadcast[n - 1], seconds: total * .28 })
    g.night.air = Math.max(g.night.air, n)
  }
}

// Saturday: the last soldier against three or more asks to go home, and walks.
function surrender(g) {
  if (!g.surrender || !g.foeTeam || g.device || g.leaving) return
  const left = g.players.filter(p => p.team === g.foeTeam && p.alive)
  if (left.length !== 1 || !left[0].bot || g.players.filter(p => p.team === ours(g) && p.alive).length < 3) return
  const man = left[0]
  g.leaving = { id: man.id, until: g.time + NIGHT.leave }
  man.interact = 0
  // Sent to the listeners' radio, so the server passes it on to them.
  event(g, { type: 'say', id: man.id, team: ours(g), line: 'leaving', text: "Don't shoot. I'm going." })
}

function gone(g) {
  if (!g.leaving) return false
  const man = g.players.find(p => p.id === g.leaving.id)
  if (!man?.alive) return false
  if (g.time < g.leaving.until && g.remaining > 1e-8 && distance(man, spawns[man.team][0]) > NIGHT.leaveReach) return false
  g.night.home++
  finish(g, ours(g), 'They went home')
  return true
}

// Strike Night only, from here to answer(): a quick match has no company side and no leader.
const turned = a => Math.atan2(Math.sin(a), Math.cos(a))
const bearing = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)
const clear = (a, b) => visible(a.x, a.z, b.x, b.z, a.y + eyeHeight(a), b.y + eyeHeight(b))

// What the man in the seat can see: ahead of him, in range and not behind a wall.
export const inView = (man, q) => distance(man, q) < 40 && Math.abs(turned(bearing(man, q) - man.yaw)) < .9 && clear(man, q)

// No man is hurt out of nowhere. When a guard he has not lately had in view would hit him, the
// guard shouts from where he stands and the round goes past instead (tracer, flash, chips, the report
// from that side), and nothing of that man's can touch him until `beat` later.
function wide(g, p, struck) {
  const man = g.foeTeam && p.team === g.foeTeam ? leader(g) : null
  if (!man || !struck.has(man) || g.time - (g.fair.seen[p.id] ?? -Infinity) < NIGHT.recall) return null
  let warning = g.fair.warned[p.id]
  if (!warning || g.time - warning.last > NIGHT.recall) {
    warning = g.fair.warned[p.id] = { at: g.time }
    event(g, { type: 'say', id: p.id, team: p.team, line: 'together', text: SAY.together, shout: true })
  }
  warning.last = g.time
  if (g.time - warning.at >= NIGHT.beat - 1e-6) return null
  // Past him on whichever side the tracer crosses in front of his eyes.
  const d = Math.max(1, distance(p, man)), at = bearing(p, man), off = Math.atan2(1.2, d)
  const front = yaw => (man.x - p.x + Math.sin(yaw) * d) * Math.sin(man.yaw) + (man.z - p.z + Math.cos(yaw) * d) * Math.cos(man.yaw)
  return { yaw: front(at + off) >= front(at - off) ? at + off : at - off, pitch: Math.atan2(man.y + 1.5 - p.y - eyeHeight(p), d) }
}

// No dull stretch: with nobody in his sight for a while, a mate calls it and a party of the
// company comes that way. On the boat night they are saving themselves for the horn: one comes.
function watch(g) {
  const man = leader(g)
  if (!man?.alive) {
    g.order = g.hunt = null
    return
  }
  let contact = g.time - man.lastHurt < 1
  for (const q of g.players) {
    if (q.team !== g.foeTeam || !q.alive || !inView(man, q)) {
      delete g.fair.look[q.id]
      continue
    }
    g.fair.look[q.id] ??= g.time
    if (g.time - g.fair.look[q.id] >= NIGHT.notice) g.fair.seen[q.id] = g.time
    contact = true
  }
  // They keep coming to where he is now, not to where he was.
  if (g.hunt) Object.assign(g.hunt, { x: man.x, z: man.z })
  if (contact) g.fair.quiet = Math.max(g.fair.quiet, g.time)
  // A seat nobody has stirred from is left to itself: guards sent to it would walk into the
  // squad's guns and win the night for him.
  else if (g.visit && !g.visit.done) return
  else if (man.acted && g.time - g.fair.quiet >= (wire(g).dull ?? NIGHT.dull) && g.time - (g.hunt?.at ?? -NIGHT.again) >= NIGHT.again) send(g, man)
}

function send(g, man) {
  const party = g.players.filter(q => q.team === g.foeTeam && q.alive && q.bot && q.id !== g.leaving?.id && !deedOut(g, q))
    .sort((a, b) => distance(a, man) - distance(b, man)).slice(0, g.horn && g.deed?.rule !== 'flare' ? 1 : NIGHT.party)
  if (!party.length) return
  const at = turned(bearing(man, party[0]) - man.yaw)
  const side = Math.abs(at) < .8 ? 'ahead of you' : Math.abs(at) > 2.35 ? 'behind you' : at > 0 ? 'on your left' : 'on your right'
  const nearest = (list, p) => list.reduce((a, b) => distance(a, p) <= distance(b, p) ? a : b)
  const from = nearest(callouts, party[0]).name
  const site = g.device?.site ?? g.site ?? nearest(sites, man).id
  const why = man.team === 'b' ? (g.device ? 'break through to the wire at Site ' + site : 'stop them wiring Site ' + site)
    : g.device ? 'hold them off the wire at Site ' + site : 'clear them, then wire Site ' + site
  g.hunt = { ids: party.map(q => q.id), x: man.x, z: man.z, at: g.time, until: g.time + NIGHT.order + 4 }
  g.order = { team: man.team, until: g.time + NIGHT.order, text: ['One', 'Two', 'Three'][party.length - 1] + ' coming ' + side + ' from ' + from + ': ' + why }
  const mate = nearestMate(g, man)
  g.said = { ...g.said, [man.team]: g.time }
  event(g, { type: 'say', id: mate?.id ?? null, ...(!mate && { name: 'Radio' }), team: man.team, line: 'party', text: 'Company ' + side + ', by ' + from + '!' })
}

// The lone man: put out of sight ahead of him, then walked in by bots.js. No party is sent meanwhile,
// nor for `breath` seconds after, on top of the usual hush.
function comeAlone(g) {
  const v = g.visit, man = leader(g)
  if (!v || v.done) return
  const foe = g.players.find(p => p.id === v.id)
  const over = () => { v.done = true; g.fair.quiet = g.time + LONE.breath }
  if (!man?.alive || (v.id && !foe?.alive)) return over()
  const since = g.time - g.liveAt
  if (!v.id) {
    if (since < LONE.at || g.ticks % 15) return
    // Somebody nobody is looking at, so that no man vanishes.
    const who = g.players.filter(q => q.team === g.foeTeam && q.bot && q.alive && !inView(man, q)).at(-1)
    const from = who && loneStart(man, since > LONE.late)
    // Nose to a wall there is no ahead: wait for him to turn.
    if (!from && since > LONE.latest) over()
    if (!from) return
    Object.assign(who, { x: from.x, y: 0, z: from.z, vx: 0, vy: 0, vz: 0, yaw: bearing(from, man), armor: 0 })
    Object.assign(v, { id: who.id, set: g.time, shift: 0, side: 1 })
    return
  }
  const d = distance(man, foe)
  if (!v.shouted && d <= LONE.shout && clear(man, foe)) {
    v.shouted = true
    g.said = { ...g.said, [foe.team]: g.time }
    event(g, { type: 'say', id: foe.id, team: foe.team, line: 'together', text: SAY.together, shout: true })
  }
  if (v.arrived == null) {
    if (d <= LONE.seen && clear(man, foe)) Object.assign(v, { arrived: g.time, next: g.time + LONE.aim })
    else if (g.time - v.set > 14) over()
  } else if (g.time - v.arrived > LONE.hold) over()
}

// Two of the company are already out in the street when a round opens, out of sight of our start,
// wherever their way to us has such a place (Friday's has none).
function picket(g) {
  const ours = spawns[g.foeTeam === 'a' ? 'b' : 'a'][0]
  const out = g.players.filter(q => q.team === g.foeTeam && q.bot)
  for (let i = 0; i < 2 && i < out.length; i++) {
    const route = botRoute(ours, spawns[g.foeTeam][i])
    const at = route.find(n => distance(ours, n) >= NIGHT.picket + 3 * i + (startOf(g, g.foeTeam === 'a' ? 'b' : 'a')?.back ?? (g.turn % TURNS ? BACK : 0)) && !visible(ours.x, ours.z, n.x, n.z))
    if (at) Object.assign(out[i], { x: at.x, z: at.z, yaw: bearing(at, ours) })
  }
}

// Strike Night only (a match with a company side): the company answers the man in the seat
// round by round, so even the first night, with nothing known about him, finds its level.
function answer(g) {
  const me = g.foeTeam && g.players.find(p => p.team !== g.foeTeam && (!p.bot || p.level != null))
  if (!me) return
  const rounds = g.score.a + g.score.b
  const lead = g.score[me.team] - g.score[g.foeTeam]
  const shift = .45 * lead + (rounds ? .8 * (me.kills / rounds - 1) : 0)
  const level = Math.max(1, Math.min(10, g.foeBase + Math.max(-2, Math.min(3, shift))))
  // Mercy is for someone who tries: it only eases after a round he took part in and still lost.
  g.foeLevel = me.acted && g.winner === g.foeTeam ? level : Math.max(g.foeLevel, level)
}

function beginRound(g, fresh = false) {
  if (fresh && g.phase === 'finished') g.rematch++
  // Each round opens on the next of the side's starts (starts.js), over a rematch too.
  g.turn++
  g.calls = {}
  if (fresh) {
    g.city = { mask: g.startMask, hp: [], pending: 0, due: [] }
    g.ledger = []
    g.streak = { a: 0, b: 0 }
    g.tram = g.map === 'storm' ? tramState() : null
    if (g.tram && (g.startTram || g.startMask & TRAM_BIT)) g.tram.activatedBy = -1
  }
  // Whatever was still burning or falling has finished overnight.
  Object.assign(g.city, { pending: 0, due: [] })
  eventReset(g)
  if (g.lamps) {
    g.city.mask |= darkBit(g)
    g.city.lamps = { lit: false, soon: false }
  }
  Object.assign(g, { leaving: null, horned: false, aired: 0, warned: -1, liveAt: g.time, order: null, hunt: null })
  g.fair = { look: {}, seen: {}, warned: {}, quiet: 0 }
  g.visit = g.lone && g.foeTeam && g.round === 1 ? {} : null
  // A tram that was sent east stays east.
  if (g.tram?.activatedBy != null) {
    Object.assign(g.tram, { shift: TRAM_DISTANCE, transition: 1, moving: false })
    if (g.tram.aboard) g.tram.aboard = false
  }
  activate(g)
  g.phase = 'buy'
  g.remaining = fresh ? RULES.buy : RULES.rebuy
  g.device = null
  g.round = fresh ? 1 : g.round + 1
  if (fresh) {
    g.score = { a: 0, b: 0 }
    g.foeLevel = g.foeBase
    // What the night's letter needs to know, counted as it happens.
    g.night = { wire: 0, cut: 0, cleared: 0, time: 0, home: 0, shot: 0, air: 0, tried: false }
  } else answer(g)
  g.winner = null
  g.reason = ''
  g.feed.length = 0
  for (const p of g.players) resetPlayer(g, p, fresh)
  if (g.foeTeam) picket(g)
  // After the picket: a night's rule may set its own men down.
  deedStart(g)
  eventPick(g)
  for (const team of ['a', 'b']) showPlace(g, team)
  event(g, { type: 'round', round: g.round })
}

export function createGame({ level = 4, mode = 'solo', seed = 1, map = 'cape', mask = 0,
  tram = false, botWait = 0, wins = RULES.wins, money = RULES.startMoney, gear = Object.keys(GEAR), live = RULES.live,
  foeTeam = null, foeLevel = level,
  // Campaign nights. Every one is off unless the night asks for it.
  lastTram = false, escort = false, mate = null, lamps = false, site = null, horn = 0,
  fund = 0, surrender = false, short = false, broadcast = null, rule = null, issue = null, lone = false, floor = null,
  // Scenery only: what stands in the street. A night names its own.
  landmarks = QUICK_LANDMARKS[map] ?? [],
  // What last night left by the start, solid where remembered.js says.
  remembers = null, happenings = false } = {}) {
  activateMap(map)
  // The stores sell nothing below the floor, and never hide the floor itself.
  const sold = floor ? [floor, ...gear].filter(id => GEAR[id].price >= GEAR[floor].price) : gear
  const game = {
    startMask: mask, startTram: !!tram, botWait, wins, money, gear: [...new Set(['pulse', ...sold])], floor, live,
    lastTram, escort, lamps, site, horn, fund, surrender, short, broadcast, rule, issue, lone, happenings, landmarks: [...landmarks], remembers,
    mode, map, level: Math.max(1, Math.min(10, Math.round(Number(level) || 4))), foeTeam, foeLevel, foeBase: foeLevel,
    time: 0, turn: -1, phase: 'buy', awaitPartner: false, remaining: RULES.buy, round: 1, rematch: 0,
    score: { a: 0, b: 0 }, calls: {}, tram: null, winner: null, reason: '', device: null,
    players: names.map((name, i) => ({
      name, id: i + 1, creditId: i + 1, team: i < RULES.teamSize ? 'a' : 'b',
      index: i % RULES.teamSize, bot: true
    })),
    feed: [], events: [], eventId: 0, seed: seed >>> 0, rng: seed >>> 0, ticks: 0, nextId: 11
  }
  // A named man from the letters stands second in our squad, so the player never takes his place.
  if (mate) Object.assign(game.players.find(p => p.team === ours(game) && p.index === 1), { name: mate, mate: true })
  beginRound(game, true)
  return game
}

function takeSlot(g, p, id, name) {
  Object.assign(p, { id, creditId: id, name, bot: false, waiting: false, trigger: false, lastSeq: 0, interact: 0, from: null, acted: false })
  event(g, { type: 'join', id, name, team: p.team })
  if (g.phase === 'buy') {
    activate(g)
    showPlace(g, p.team)
  }
  return p
}

function sameSlot(a, b) {
  return a.team === b.team && a.index === b.index
}

export function joinGame(g, { team = 'auto', name = '' } = {}, reserved = []) {
  const open = g.players.filter(p => p.bot && !reserved.some(q => sameSlot(p, q)))
  const a = open.filter(p => p.team === 'a')
  const b = open.filter(p => p.team === 'b')
  const available = team === 'a' ? a : team === 'b' ? b : a.length >= b.length ? a : b
  const p = available.find(p => p.alive && !p.mate) || available.find(p => !p.mate) || available[0]
  if (!p) return null
  const base = String(name).replace(/[\p{Cc}<>]/gu, '').trim().slice(0, 18) || 'Rookie'
  let unique = base
  const claimed = [...g.players, ...reserved]
  for (let i = 2; names.includes(unique) || claimed.some(other => other.name === unique); ++i) {
    unique = base.slice(0, 14) + ' ' + i
  }
  const id = g.nextId++
  // Don't remove a live teammate or let a rejoin grant another life. The bot
  // finishes its round, while its incoming owner has a separate spectator view.
  if (g.mode === 'lan' && g.phase !== 'buy') {
    return { ...p, name: unique, id, bot: false, alive: false, waiting: true, hp: 0,
      kills: 0, deaths: 0, assists: 0, money: g.money, action: '', interact: 0 }
  }
  if (g.mode === 'lan') {
    activate(g)
    resetPlayer(g, p, true)
  } else {
    // A direct solo substitution keeps the physical state. The new player
    // starts with an independent score and contribution record.
    resetProfile(p, g.money)
    p.roundStats = emptyRound()
  }
  takeSlot(g, p, id, unique)
  if (g.issue && g.round === 1 && g.phase === 'buy') {
    p.primary = g.issue
    p.inventory[g.issue] = supply(g.issue, g.short)
    select(p, g.issue)
  }
  return p
}

export function resumeGame(g, owner) {
  if (owner.waiting && g.phase !== 'buy') return owner
  const p = g.players.find(candidate => sameSlot(candidate, owner))
  if (!p?.bot) return null
  if (owner.waiting) {
    // This is the player's first round. Never grant a bot's previous earnings.
    activate(g)
    resetPlayer(g, p, true)
  }
  // A disconnected player takes back the exact slot the substitute played,
  // including any damage, elimination, spending or progress since the drop.
  return takeSlot(g, p, owner.id, owner.name)
}

export function leaveGame(g, id) {
  const p = g.players.find(player => player.id === id)
  if (!p || p.bot) return
  event(g, { type: 'leave', id: p.id, name: p.name, team: p.team })
  const index = g.players.indexOf(p)
  g.players[index] = { ...p, bot: true, mate: false, name: names[index], id: index + 1, interact: 0, trigger: false, as: null, latch: false }
}

// What a person is owed when he is nearly done for: a man he takes over has at least `takeHp` health;
// below `low` and not hit for `calm` seconds he gets his breath back to `back`.
export const SECOND_CHANCE = Object.freeze({ takeHp: 70, low: 25, calm: 5, back: 40 })

// A dead player goes on as a living team-mate's bot, as in Counter-Strike. The two bodies change
// places: the seat (id, name, money, score) stays the player's, so joining, leaving and the next
// round need know nothing of it. A bot with his hands on a job is not for taking, so no half-set
// or half-cut wire is ever lost.
const BODY = ['x', 'y', 'z', 'yaw', 'pitch', 'vx', 'vy', 'vz', 'grounded', 'jumpHeld', 'walk', 'crouch', 'aim',
  'alive', 'hp', 'armor', 'gun', 'primary', 'inventory', 'ammo', 'reserve', 'bloom', 'burst', 'reload', 'cooldown',
  'lastShot', 'lastHurt', 'burn', 'attackers']
export const canTake = (p, q) => !!(p && !p.alive && !p.waiting && !p.bot && q?.bot && q.alive && q.team === p.team && !q.interact)
export function takeOver(g, p, id) {
  const q = g.players.find(player => player.id === id)
  if (g.phase !== 'live' || !g.players.includes(p) || !canTake(p, q)) return false
  const fallen = Object.fromEntries(BODY.map(key => [key, p[key]]))
  for (const key of BODY) p[key] = q[key]
  // The bot is gone from the roll until the next round.
  Object.assign(q, fallen, { taken: true, interact: 0, action: '', eliminatedAt: -100 })
  // `life` tells the host which inputs were aimed from the old body; `latch` holds the use key
  // until it is let go, so the press that took him starts nothing.
  Object.assign(p, { as: q.name, life: (p.life || 0) + 1, latch: true, eliminatedAt: -100, killBy: '',
    interact: 0, action: '', from: null, trigger: false })
  // A second chance: never a dying man, never an empty gun, and his long gun if he carries one.
  p.hp = Math.max(p.hp, SECOND_CHANCE.takeHp)
  if (p.primary && p.gun !== p.primary) select(p, p.primary)
  p.ammo = GEAR[p.gun].mag
  p.reload = 0
  event(g, { type: 'takeover', id: p.id, team: p.team, name: q.name })
  return true
}

// Site calls carry only the caller and a public objective label. The network
// serializes the receiving team's order separately from shared match events.
export function callSite(g, p, site) {
  if (!p?.alive || p.bot || p.waiting || !g.players.includes(p) || g.device ||
      !['buy', 'live'].includes(g.phase) || !['A', 'B'].includes(site) || (g.site && site !== g.site)) return false
  const last = g.calls[p.team]
  if (last && (last.site === site || (!g.awaitPartner && g.time - last.at < 2))) return false
  g.calls[p.team] = { site, by: p.name, at: g.time }
  return true
}

// How many seconds of a live round the stores stay open.
export const openingLeft = g => g.phase === 'live' ? Math.max(0, RULES.grace - (g.time - g.liveAt)) : 0
export const storesOpen = (g, p) => !!p?.alive && (g.phase === 'buy' ||
  (openingLeft(g) > 0 && !!p.home && distance(p, p.home) <= RULES.reach))

export function buy(g, p, id) {
  if (!storesOpen(g, p) || !g.players.includes(p)) return false
  if (id === 'kit') {
    const kit = recommendedKit(p, g.gear)
    if (!kit) return false
    if (kit.primary && !buy(g, p, kit.primary)) return false
    return !kit.armor || buy(g, p, 'armor')
  }
  if (id === 'armor') {
    const cost = armorCost(p.armor)
    if (!cost || p.money < cost) return false
    p.armor = 100
    p.money -= cost
    return true
  }
  if (!Object.hasOwn(GEAR, id) || !g.gear.includes(id) || id === 'pulse' || id === p.primary) return false
  const gear = GEAR[id]
  if (p.money < gear.price) return false
  p.money -= gear.price
  if (p.primary) delete p.inventory[p.primary]
  p.primary = id
  p.inventory[id] = supply(id, g.short)
  select(p, id)
  return true
}

function buyForBots(g) {
  for (const p of g.players) {
    if (!p.bot) continue
    // Short of a coach gun, save: armour only.
    if (!p.primary && p.money >= GEAR.coach.price) {
      const roll = random(g)
      const budget = p.money - armorCost(p.armor)
      // Now and then a thin purse buys two barrels instead.
      if (roll < 0.15 && p.money < GEAR.vector.price && buy(g, p, 'coach')) {
        // bought
      } else if (roll < 0.14 && budget >= GEAR.prism.price) buy(g, p, 'prism')
      else if (roll < 0.68 && budget >= GEAR.vector.price) buy(g, p, 'vector')
      // buy() refuses whatever this match doesn't issue.
      if (!p.primary && !buy(g, p, 'gust') && budget >= GEAR.prism.price) buy(g, p, 'prism')
    }
    buy(g, p, 'armor')
  }
}

function finish(g, winner, reason) {
  g.calls = {}
  ++g.score[winner]
  g.winner = winner
  g.reason = reason
  g.phase = g.score[winner] >= g.wins ? 'finished' : 'end'
  g.remaining = RULES[g.phase]
  if (leader(g)?.acted) g.night.tried = true
  if (g.foeTeam && winner === ours(g)) {
    // How the night was won: with our wire up, by cutting theirs, or by clearing the street.
    const key = reason === 'Signal unlinked' ? 'cut' : winner === 'a' && g.device ? 'wire'
      : reason === 'Time expired' ? 'time' : reason === 'They went home' ? null : 'cleared'
    if (key) g.night[key]++
  }
  // A wire that wins the round has had its say.
  if (winner === 'a') broadcast(g, true)
  // The night ends as it began: dark.
  if (g.lamps) g.city.mask |= darkBit(g)
  const loser = winner === 'a' ? 'b' : 'a'
  g.streak[winner] = 0
  const lossPay = Math.min(RULES.lossCap, RULES.lossPay + RULES.lossStep * g.streak[loser]++)
  for (const p of g.players) {
    award(g, p, p.team === winner ? RULES.winPay : lossPay)
    p.interact = 0
    p.action = ''
    p.vx = p.vz = 0
    p.reload = 0
  }
  event(g, { type: 'result', winner, reason })
}

// Who did what to the city, and when. The match report reads this back.
function remember(g, p, change) {
  g.ledger.push({ round: g.round, name: p.name, team: p.team, change })
}

function tag(g, p, target, head, pellets = 1) {
  // The lone man is slow and no marksman: never the one-tap.
  if (g.visit && !g.visit.done && p.id === g.visit.id) head = false
  const damage = Math.round(GEAR[p.gun].damage * pellets * (head ? GEAR[p.gun].head : 1))
  // A waistcoat does nothing for a head.
  const shield = head ? 0 : Math.min(target.armor, Math.ceil(damage * 0.28))
  target.armor -= shield
  let removed = Math.min(target.hp, damage - shield)
  // On a story night the man in the seat is never killed from full health by a body shot,
  // nor within a moment of the first hit.
  if (g.foeTeam && target === leader(g)) {
    // Night one, the lesson, is already gentle: he takes it whole.
    if (!g.escort) removed = Math.min(target.hp, Math.round((damage - shield) * NIGHT.skin))
    if (g.time - target.lastHurt > 3) target.hitAt = g.time
    if ((!head && target.hp >= 100) || g.time - target.hitAt < NIGHT.grace) removed = Math.min(removed, target.hp - 1)
  }
  // The squads' own men hurt each other less than the man in the seat does or is hurt: their fight lasts.
  if (g.foeTeam && p.bot && p.level == null && target.bot && target.level == null) removed = Math.round(removed * (wire(g).mates ?? 1))
  p.roundStats.damage += removed
  target.hp -= removed
  target.lastHurt = g.time
  // A substitute bot inherits the current owner's scoring identity. A new
  // occupant gets a distinct identity even when joining the same slot.
  target.attackers[p.creditId] = g.time
  const kill = target.hp <= 0
  event(g, { type: 'hit', id: target.id, by: p.id, team: target.team, ...thrust(p, target), strength: removed / 100, head, kill })
  if (kill) down(g, target, p, undefined, head)
  return kill
}

// Every death goes through here. A load or a fire only pays for enemies.
function down(g, target, p, cause, head = false) {
  target.alive = false
  target.deaths++
  target.eliminatedAt = g.time
  target.killBy = p?.name || ''
  target.interact = 0
  target.action = ''
  target.vx = target.vz = 0
  if (g.leaving?.id === target.id) g.night.shot++
  if (p && p.team !== target.team) {
    p.kills++
    p.roundStats.tags++
    award(g, p, RULES.killPay)
    for (const ally of g.players) {
      if (ally !== p && ally.team === p.team && g.time - target.attackers[ally.creditId] < 8) {
        ally.assists++
        ally.roundStats.assists++
        award(g, ally, 100)
      }
    }
  }
  g.feed.push({ time: g.time, killer: p?.name || '', victim: target.name, team: p?.team || target.team, gun: p?.gun || 'pulse', head, cause })
  if (g.feed.length > 5) g.feed.shift()
  event(g, { type: 'death', id: target.id, by: p?.id ?? null, team: target.team, ...thrust(p, target), cause: cause ?? 'shot', head })
  say(g, nearestMate(g, target), 'down')
  if (p && p.team !== target.team) say(g, p, 'got')
}

// One pull: one round, or a cone of pellets that each count for themselves.
function shoot(g, p) {
  const gear = GEAR[p.gun]
  --p.ammo
  p.acted = true
  p.cooldown = gear.interval
  p.lastShot = g.time
  const kick = recoil(p), spread = shotSpread(p)
  let yaw = p.yaw + kick.yaw, pitch = p.pitch + kick.pitch
  const eye = p.y + eyeHeight(p)
  const reaches = r => !gear.range || Math.hypot(r.x - p.x, r.y - eye, r.z - p.z) <= gear.range
  ++p.burst
  const struck = new Map()
  let result
  const cast = spread => {
    struck.clear()
    result = undefined
    for (let n = 0; n < (gear.pellets || 1); n++) {
      const offset = Math.sqrt(random(g)) * spread
      const theta = random(g) * 2 * Math.PI
      const trace = traceShot(p, g.players, yaw + Math.sin(theta) * offset, pitch + Math.cos(theta) * offset)
      result ??= trace
      if (!trace.hit || !reaches(trace)) continue
      const entry = struck.get(trace.hit) || { pellets: 0, trace }
      entry.pellets++
      struck.set(trace.hit, entry)
    }
  }
  cast(spread)
  const miss = wide(g, p, struck)
  if (miss) {
    ;({ yaw, pitch } = miss)
    cast(0)
    // A beat after the warning, for him to answer it.
    p.cooldown = Math.max(p.cooldown, NIGHT.beat)
  }
  p.bloom = Math.min(0.036, p.bloom + gear.kick * 0.56)
  // ponytail: the shot event names only the worst hit; a second man caught by
  // the same blast still takes damage and still reaches the feed.
  let hit = null, kill = false, head = false, most = 0
  for (const [target, { pellets, trace }] of struck) {
    const isHead = !gear.pellets && trace.head
    const killed = tag(g, p, target, isHead, pellets)
    if (pellets > most) {
      most = pellets
      hit = target
      kill = killed
      head = isHead
      result = trace
    }
  }
  if (!hit) {
    // Buckshot breaks a brass tag as one blow down the middle of the cone.
    const aim = gear.pellets ? traceShot(p, g.players, yaw, pitch) : result
    if (!aim.hit && reaches(aim)) strike(g, p, aim, gear.damage * (gear.pellets || 1))
    // Spent pellets stop in the air, and so does the tracer.
    if (!reaches(result)) {
      const short = gear.range / Math.hypot(result.x - p.x, result.y - eye, result.z - p.z)
      result = { x: p.x + (result.x - p.x) * short, y: eye + (result.y - eye) * short, z: p.z + (result.z - p.z) * short }
    }
  }
  event(g, {
    type: 'shot', id: p.id, team: p.team, gun: p.gun,
    x: p.x, y: eye, z: p.z, tx: result.x, ty: result.y, tz: result.z,
    hit: hit?.id || null, kill, head, ...(miss && { warn: true })
  })
}

function load(g, p) {
  const gear = GEAR[p.gun]
  if (p.reload > 0 || p.ammo >= gear.mag || p.reserve <= 0) return
  p.reload = gear.reload
  p.burst = 0
  event(g, { type: 'reload', id: p.id, gun: p.gun })
  if (g.players.some(q => q.team !== p.team && q.alive && Math.hypot(q.x - p.x, q.z - p.z) < 25)) say(g, p, 'reload')
}

function equipment(g, p, input, dt) {
  p.cooldown = Math.max(0, p.cooldown - dt)
  if (g.time - p.lastShot > 0.35) p.burst = 0
  // Each tagger settles on its own clock, including while holstered.
  const recovery = dt * 0.046
  p.bloom = Math.max(0, p.bloom - recovery)
  const other = p.inventory[p.gun === 'pulse' ? p.primary : 'pulse']
  if (other?.bloom) other.bloom = Math.max(0, other.bloom - recovery)
  const slot = input.slot === 1 ? p.primary : input.slot === 2 ? 'pulse' : null
  if (slot && slot !== p.gun) {
    select(p, slot)
    event(g, { type: 'swap', id: p.id, gun: p.gun })
  }
  if (p.reload > 0) {
    p.reload = Math.max(0, p.reload - dt)
    if (!p.reload) {
      const count = Math.min(GEAR[p.gun].mag - p.ammo, p.reserve)
      p.ammo += count
      p.reserve -= count
    }
  }
  if (g.phase !== 'live' || p.interact > 0) return
  if (input.reload || p.ammo === 0) load(g, p)
  const tap = input.firePressed && input.seq > p.lastSeq
  const pressed = tap || (input.fire && (GEAR[p.gun].auto || p.bot || !p.trigger))
  if (pressed && p.reload <= 0 && p.cooldown <= 0 && p.ammo > 0) shoot(g, p)
  p.trigger = Boolean(input.fire)
}

function objective(g, p, input, dt) {
  if (deedHold(g, p, input, dt)) return
  const s = p.team === 'a' && p.y <= 0.02 && !g.device &&
    sites.find(site => (!g.site || site.id === g.site) && distance(p, site) <= site.r)
  const canUnlink = p.team === 'b' && g.device && distance(p, g.device) <= 2.5 &&
    visible(p.x, p.z, g.device.x, g.device.z, p.y + eyeHeight(p), 0.44)
  // On the last-tram night the driver has the key.
  const panel = g.tram && !g.lastTram && g.tram.activatedBy == null && tramControl(p)
  // A wheel or winch that changes the city when held.
  const i = !s && !canUnlink && !panel ? holdAt(g.map, g.city.mask, p) : -1
  const wheel = CHANGES[g.map][i]
  if ((panel || wheel) && spent(g, p.team)) {
    p.action = 'The city has had enough from you tonight'
    p.interact = 0
    return
  }
  p.action = s ? 'Link ' + s.id : canUnlink ? 'Unlink ' + g.device.site : panel ? 'Move tram east' : wheel?.prompt ?? ''
  if (!p.action || !p.grounded || !input.interact || Math.hypot(p.vx, p.vz) > 1.15) {
    p.interact = 0
    return
  }
  p.reload = 0
  const hold = panel ? TRAM_HOLD : wheel ? wheel.trigger.hold.seconds : s ? RULES.link : RULES.unlink
  const before = p.interact
  p.interact += dt / hold
  p.acted = true
  if (p.interact < 1 - 1e-8) {
    // The wire is heard: once as hands go to it, then every second.
    if ((s || canUnlink) && (!before || Math.floor(before * hold) !== Math.floor(p.interact * hold))) {
      event(g, { type: s ? 'planting' : 'cutting', id: p.id, team: p.team, site: s ? s.id : g.device.site, x: p.x, z: p.z, left: hold * (1 - p.interact) })
      if (!before) {
        say(g, p, s ? 'planting' : 'cutting')
        if (!s) say(g, nearestMate(g, { team: 'a', x: p.x, z: p.z }), 'cutter')
      }
    }
    return
  }
  p.interact = 0
  p.action = ''
  if (panel) {
    g.tram.activatedBy = p.id
    g.tram.moving = true
    remember(g, p, 'tram')
    event(g, { type: 'tram', id: p.id })
    return
  }
  if (wheel) return change(g, i, p)
  award(g, p, RULES.linkPay)
  if (s) {
    g.calls = {}
    g.aired = 0
    const fuse = wire(g).fuse ?? RULES.fuse[g.map] ?? RULES.signal
    g.device = { x: p.x, z: p.z, site: s.id, remaining: fuse, total: fuse }
    g.remaining = fuse
    event(g, { type: 'link', id: p.id, site: s.id })
    say(g, nearestMate(g, p) ?? p, 'set')
  } else {
    event(g, { type: 'unlink', id: p.id, site: g.device.site })
    // Cut off in the middle of a sentence.
    if (g.broadcast) event(g, { type: 'broadcast', cut: true, part: g.aired })
    g.device = null
    finish(g, 'b', 'Signal unlinked')
  }
}

function tickPlayer(g, p, input, dt) {
  if (!p.alive) return
  if (p.latch) {
    if (input.interact) input = { ...input, interact: false }
    else p.latch = false
  }
  p.aim = Boolean(input.aim)
  if (g.phase === 'live') {
    p.from ??= { x: p.x, z: p.z }
    movePlayer(p, input, dt)
    // Off the start on his own feet; a shove from a mate does not count.
    if ((input.forward || input.strafe) && distance(p, p.from) > 1.5) p.acted = true
    objective(g, p, input, dt)
    // The man walking home has lowered his gun.
    if (g.leaving?.id === p.id) p.action = 'Going home'
  } else {
    p.yaw = input.yaw ?? p.yaw
    p.pitch = input.pitch ?? p.pitch
  }
  equipment(g, p, input, dt)
  if (input.seq != null) p.lastSeq = input.seq
}

function moveTram(g, dt) {
  const tram = g.tram
  if (!tram?.moving) return
  const previous = tram.shift
  tram.transition = Math.min(1, tram.transition + dt / TRAM_SECONDS)
  // Smooth acceleration, then a short, controlled stop at the east platform.
  const u = tram.transition
  tram.shift = TRAM_DISTANCE * u * u * (3 - 2 * u)
  activate(g)
  for (const p of g.players) if (p.alive) displaceTram(p, previous, tram.shift)
  if (u === 1) {
    tram.moving = false
    event(g, { type: 'avenue' })
  }
}

// Bodies are soft circles: overlapping players ease apart along the floor. moveToContact
// keeps the push out of walls, and the cap is a quarter of running speed, so nobody can
// hold a doorway shut. Team mates give way half as hard, to slide past each other.
function separate(g, dt) {
  const alive = g.players.filter(p => p.alive)
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j]
    if (Math.abs(a.y - b.y) > 1) continue
    let dx = b.x - a.x, dz = b.z - a.z
    const d = Math.hypot(dx, dz)
    if (d >= .7) continue
    if (d < 1e-4) { dx = 1; dz = 0 } else { dx /= d; dz /= d }
    const push = Math.min((.7 - d) / 2, 1.5 * dt) * (a.team === b.team ? .5 : 1)
    moveToContact(a, a.x - dx * push, a.y, a.z - dz * push)
    moveToContact(b, b.x + dx * push, b.y, b.z + dz * push)
  }
}

export function step(g, inputs = new Map(), dt = 1 / 60) {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) throw new RangeError('Expected a 0–100 ms step')
  activate(g)
  g.time += dt
  g.ticks++
  g.remaining -= dt
  if (g.phase === 'end' || g.phase === 'finished') {
    if (g.remaining <= 1e-8) beginRound(g, g.phase === 'finished')
    return
  }
  if (g.phase === 'buy' && g.remaining <= 1e-8) {
    buyForBots(g)
    g.phase = 'live'
    g.remaining = g.live
    g.liveAt = g.time
    for (const p of g.players) p.home = { x: p.x, z: p.z }
    // Night one's opening hush is not a dull stretch.
    g.fair.quiet = g.time - NIGHT.dull + (g.round === 1 ? g.botWait : 0)
    event(g, { type: 'start' })
  }
  if (g.phase === 'live') {
    lamps(g)
    lastTram(g)
    moveTram(g, dt)
    eventTick(g)
    resolveCity(g, dt)
    deedTick(g)
    comeAlone(g)
    if (g.horn && !g.horned && !g.device && g.remaining <= g.horn) {
      g.horned = true
      event(g, { type: 'horn' })
    }
  }
  if (g.device) g.device.remaining = Math.max(0, g.remaining)
  if (g.phase === 'live') broadcast(g)
  // Rotate the first update so neither team consistently wins same-tick contacts.
  for (let i = 0; i < g.players.length; ++i) {
    const p = g.players[(i + g.ticks) % g.players.length]
    if (!p.alive) continue
    if (!p.bot && p.hp < SECOND_CHANCE.low && g.time - p.lastHurt >= SECOND_CHANCE.calm) p.hp = SECOND_CHANCE.back
    // A first lesson: round one's bots can be told to hold their breath.
    const waiting = g.round === 1 && g.live - g.remaining < g.botWait
    let input = p.bot && g.phase === 'live' ? (waiting ? null : botInput(g, p, dt)) : inputs.get(p.id)
    if (!input) input = { ...zero, yaw: p.yaw, pitch: p.pitch }
    tickPlayer(g, p, input, dt)
    if (g.phase === 'end' || g.phase === 'finished') return
  }
  separate(g, dt)
  if (g.phase !== 'live') return
  if (g.foeTeam) watch(g)
  surrender(g)
  if (gone(g)) return
  if (!g.players.some(p => p.team === 'b' && p.alive)) finish(g, 'a', 'Tide eliminated')
  else if (!g.device && !g.players.some(p => p.team === 'a' && p.alive)) finish(g, 'b', 'Ember eliminated')
  else if (g.remaining <= 1e-8) {
    if (g.device) finish(g, 'a', 'Uplink complete')
    else finish(g, 'b', 'Time expired')
  }
}
