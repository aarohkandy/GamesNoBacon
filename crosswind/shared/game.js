import { spawns, sites, activateMap } from './arena.js'
import { botInput } from './bots.js'
import { GEAR, armorCost, recommendedKit, shotSpread, shotRise } from './gear.js'
import { TRAM_DISTANCE, TRAM_HOLD, TRAM_SECONDS, tramState, tramControl } from './tram.js'
import { movePlayer, eyeHeight, traceShot, visible, displaceTram } from './physics.js'

export const RULES = Object.freeze({
  buy: 15, live: 95, end: 5, finished: 10, link: 3, unlink: 4,
  signal: 35, wins: 5, startMoney: 3200, maxMoney: 12000, teamSize: 5
})
const names = ['Piper', 'Cove', 'Kite', 'Osei', 'Saffron', 'Juno', 'Ciro', 'Bay', 'Sora', 'Reef']
const zero = { forward: 0, strafe: 0, yaw: 0, pitch: 0 }
// Count only the balance actually credited. Purchases and money carried
// from the previous round don't belong in the player's earnings.
function award(p, amount) {
  const credited = Math.min(amount, RULES.maxMoney - p.money)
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

function supply(id) {
  const gear = GEAR[id]
  return { ammo: gear.mag, reserve: gear.reserve, bloom: 0 }
}

function select(p, id) {
  if (p.gun && p.inventory[p.gun]) {
    Object.assign(p.inventory[p.gun], { ammo: p.ammo, reserve: p.reserve, bloom: p.bloom })
  }
  p.gun = id
  p.ammo = p.inventory[id].ammo
  p.reserve = p.inventory[id].reserve
  p.reload = 0
  p.bloom = p.inventory[id].bloom
  p.cooldown = Math.max(p.cooldown, 0.2)
}

const emptyRound = () => ({ tags:0, assists:0, damage:0, earned:0 })
function resetProfile(p) {
  p.kills = p.deaths = p.assists = 0
  p.money = RULES.startMoney
}

function resetPlayer(p, fresh) {
  const survivor = !fresh && p.alive
  if (fresh) resetProfile(p)
  if (!survivor) {
    p.primary = null
    p.armor = 0
  }
  const gun = p.primary || 'pulse'
  const inventory = { pulse: supply('pulse') }
  if (p.primary) inventory[gun] = supply(gun)
  Object.assign(p, spawns[p.team][p.index], {
    y: 0, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, jumpHeld: false, walk: false,
    crouch: false, aim: false, hp: 100, alive: true, gun, inventory,
    ...inventory[gun], cooldown: 0, reload: 0, interact: 0, action: '',
    lastShot: -100, lastHurt: -100, bloom: 0, trigger: false, attackers: {},
    roundStats: emptyRound(),
    eliminatedAt: -100, killBy: '', lastSeq: 0
  })
}

function beginRound(g, fresh = false) {
  activateMap(g.map)
  if (fresh && g.phase === 'finished') g.rematch++
  g.calls = {}
  g.tram = g.map === 'storm' ? tramState() : null
  g.phase = 'buy'
  g.remaining = RULES.buy
  g.device = null
  g.round = fresh ? 1 : g.round + 1
  if (fresh) g.score = { a: 0, b: 0 }
  g.winner = null
  g.reason = ''
  g.feed.length = 0
  for (const p of g.players) resetPlayer(p, fresh)
  event(g, { type: 'round', round: g.round })
}

export function createGame({ level = 4, mode = 'solo', seed = 1, map = 'cape' } = {}) {
  activateMap(map)
  const game = {
    mode, map, level: Math.max(1, Math.min(10, Math.round(Number(level) || 4))),
    time: 0, phase: 'buy', awaitPartner: false, remaining: RULES.buy, round: 1, rematch: 0,
    score: { a: 0, b: 0 }, calls: {}, tram: null, winner: null, reason: '', device: null,
    players: names.map((name, i) => ({
      name, id: i + 1, creditId: i + 1, team: i < RULES.teamSize ? 'a' : 'b',
      index: i % RULES.teamSize, bot: true
    })),
    feed: [], events: [], eventId: 0, seed: seed >>> 0, rng: seed >>> 0, ticks: 0, nextId: 11
  }
  beginRound(game, true)
  return game
}

function takeSlot(g, p, id, name) {
  Object.assign(p, { id, creditId: id, name, bot: false, waiting: false, trigger: false, lastSeq: 0, interact: 0 })
  event(g, { type: 'join', id, name, team: p.team })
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
  const p = available.find(p => p.alive) || available[0]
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
      kills: 0, deaths: 0, assists: 0, money: RULES.startMoney, action: '', interact: 0 }
  }
  if (g.mode === 'lan') {
    activateMap(g.map)
    resetPlayer(p, true)
  } else {
    // A direct solo substitution keeps the physical state. The new player
    // starts with an independent score and contribution record.
    resetProfile(p)
    p.roundStats = emptyRound()
  }
  return takeSlot(g, p, id, unique)
}

export function resumeGame(g, owner) {
  if (owner.waiting && g.phase !== 'buy') return owner
  const p = g.players.find(candidate => sameSlot(candidate, owner))
  if (!p?.bot) return null
  if (owner.waiting) {
    // This is the player's first round. Never grant a bot's previous earnings.
    activateMap(g.map)
    resetPlayer(p, true)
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
  g.players[index] = { ...p, bot: true, name: names[index], id: index + 1, interact: 0, trigger: false }
}

// Site calls carry only the caller and a public objective label. The network
// serializes the receiving team's order separately from shared match events.
export function callSite(g, p, site) {
  if (!p?.alive || p.bot || p.waiting || !g.players.includes(p) || g.device ||
      !['buy', 'live'].includes(g.phase) || !['A', 'B'].includes(site)) return false
  const last = g.calls[p.team]
  if (last && (last.site === site || (!g.awaitPartner && g.time - last.at < 2))) return false
  g.calls[p.team] = { site, by: p.name, at: g.time }
  return true
}

export function buy(g, p, id) {
  if (!p?.alive || g.phase !== 'buy' || !g.players.includes(p)) return false
  if (id === 'kit') {
    const kit = recommendedKit(p)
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
  if (!Object.hasOwn(GEAR, id) || id === 'pulse' || id === p.primary) return false
  const gear = GEAR[id]
  if (p.money < gear.price) return false
  p.money -= gear.price
  if (p.primary) delete p.inventory[p.primary]
  p.primary = id
  p.inventory[id] = supply(id)
  select(p, id)
  return true
}

function buyForBots(g) {
  for (const p of g.players) {
    if (!p.bot) continue
    if (!p.primary) {
      const roll = random(g)
      const budget = p.money - armorCost(p.armor)
      if (roll < 0.14 && budget >= GEAR.prism.price) buy(g, p, 'prism')
      else if (roll < 0.68 && budget >= GEAR.vector.price) buy(g, p, 'vector')
      else buy(g, p, 'gust')
    }
    buy(g, p, 'armor')
  }
}

function finish(g, winner, reason) {
  g.calls = {}
  ++g.score[winner]
  g.winner = winner
  g.reason = reason
  g.phase = g.score[winner] >= RULES.wins ? 'finished' : 'end'
  g.remaining = RULES[g.phase]
  for (const p of g.players) {
    award(p, p.team === winner ? 2800 : 1950)
    p.interact = 0
    p.action = ''
    p.vx = p.vz = 0
    p.reload = 0
  }
  event(g, { type: 'result', winner, reason })
}

function tag(g, p, target, head) {
  const damage = Math.round(GEAR[p.gun].damage * (head ? 2.1 : 1))
  const shield = Math.min(target.armor, Math.ceil(damage * 0.28))
  target.armor -= shield
  const removed = Math.min(target.hp, damage - shield)
  p.roundStats.damage += removed
  target.hp -= removed
  target.lastHurt = g.time
  // A substitute bot inherits the current owner's scoring identity. A new
  // occupant gets a distinct identity even when joining the same slot.
  target.attackers[p.creditId] = g.time
  if (target.hp > 0) return false
  target.alive = false
  target.deaths++
  target.eliminatedAt = g.time
  target.killBy = p.name
  target.interact = 0
  target.action = ''
  target.vx = target.vz = 0
  p.kills++
  p.roundStats.tags++
  award(p, 300)
  for (const ally of g.players) {
    if (ally !== p && ally.team === p.team && g.time - target.attackers[ally.creditId] < 8) {
      ally.assists++
      ally.roundStats.assists++
      award(ally, 100)
    }
  }
  g.feed.push({ time: g.time, killer: p.name, victim: target.name, team: p.team, gun: p.gun, head })
  if (g.feed.length > 5) g.feed.shift()
  return true
}

function shoot(g, p) {
  const gear = GEAR[p.gun]
  --p.ammo
  p.cooldown = gear.interval
  p.lastShot = g.time
  const offset = Math.sqrt(random(g)) * shotSpread(p)
  const theta = random(g) * 2 * Math.PI
  const result = traceShot(p, g.players, p.yaw + Math.sin(theta) * offset,
    p.pitch + Math.cos(theta) * offset + shotRise(p.bloom))
  p.bloom = Math.min(0.036, p.bloom + gear.kick * 0.56)
  const kill = result.hit ? tag(g, p, result.hit, result.head) : false
  event(g, {
    type: 'shot', id: p.id, team: p.team, gun: p.gun,
    x: p.x, y: p.y + eyeHeight(p), z: p.z, tx: result.x, ty: result.y, tz: result.z,
    hit: result.hit?.id || null, kill, head: Boolean(result.head)
  })
}

function load(g, p) {
  const gear = GEAR[p.gun]
  if (p.reload > 0 || p.ammo >= gear.mag || p.reserve <= 0) return
  p.reload = gear.reload
  event(g, { type: 'reload', id: p.id, gun: p.gun })
}

function equipment(g, p, input, dt) {
  p.cooldown = Math.max(0, p.cooldown - dt)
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
  const s = p.team === 'a' && p.y <= 0.02 && !g.device && sites.find(site => distance(p, site) <= site.r)
  const canUnlink = p.team === 'b' && g.device && distance(p, g.device) <= 2.5 &&
    visible(p.x, p.z, g.device.x, g.device.z, p.y + eyeHeight(p), 0.44)
  const panel = g.tram && !g.tram.activatedBy && tramControl(p)
  p.action = s ? 'Link ' + s.id : canUnlink ? 'Unlink ' + g.device.site : panel ? 'Move tram east' : ''
  if (!p.action || !p.grounded || !input.interact || Math.hypot(p.vx, p.vz) > 1.15) {
    p.interact = 0
    return
  }
  p.reload = 0
  p.interact += dt / (panel ? TRAM_HOLD : s ? RULES.link : RULES.unlink)
  if (p.interact < 1 - 1e-8) return
  p.interact = 0
  p.action = ''
  if (panel) {
    g.tram.activatedBy = p.id
    g.tram.moving = true
    event(g, { type: 'tram', id: p.id })
    return
  }
  award(p, 400)
  if (s) {
    g.calls = {}
    g.device = { x: p.x, z: p.z, site: s.id, remaining: RULES.signal }
    g.remaining = RULES.signal
    event(g, { type: 'link', id: p.id, site: s.id })
  } else {
    event(g, { type: 'unlink', id: p.id, site: g.device.site })
    g.device = null
    finish(g, 'b', 'Signal unlinked')
  }
}

function tickPlayer(g, p, input, dt) {
  if (!p.alive) return
  p.aim = Boolean(input.aim)
  if (g.phase === 'live') {
    movePlayer(p, input, dt)
    objective(g, p, input, dt)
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
  activateMap(g.map, tram.shift)
  for (const p of g.players) if (p.alive) displaceTram(p, previous, tram.shift)
  if (u === 1) {
    tram.moving = false
    event(g, { type: 'avenue' })
  }
}

export function step(g, inputs = new Map(), dt = 1 / 60) {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) throw new RangeError('Expected a 0–100 ms step')
  activateMap(g.map, g.tram?.shift)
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
    g.remaining = RULES.live
    event(g, { type: 'start' })
  }
  if (g.phase === 'live') moveTram(g, dt)
  if (g.device) g.device.remaining = Math.max(0, g.remaining)
  // Rotate the first update so neither team consistently wins same-tick contacts.
  for (let i = 0; i < g.players.length; ++i) {
    const p = g.players[(i + g.ticks) % g.players.length]
    if (!p.alive) continue
    let input = p.bot && g.phase === 'live' ? botInput(g, p, dt) : inputs.get(p.id)
    if (!input) input = { ...zero, yaw: p.yaw, pitch: p.pitch }
    tickPlayer(g, p, input, dt)
    if (g.phase === 'end' || g.phase === 'finished') return
  }
  if (g.phase !== 'live') return
  if (!g.players.some(p => p.team === 'b' && p.alive)) finish(g, 'a', 'Tide eliminated')
  else if (!g.device && !g.players.some(p => p.team === 'a' && p.alive)) finish(g, 'b', 'Ember eliminated')
  else if (g.remaining <= 1e-8) {
    if (g.device) finish(g, 'a', 'Uplink complete')
    else finish(g, 'b', 'Time expired')
  }
}
