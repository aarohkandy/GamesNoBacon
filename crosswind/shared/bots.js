// Crosswind's server-side players only know their own squad, the uplink state,
// and contacts acquired through sight, sound, or a delayed teammate report.
import { mapId, bounds, boxes, nav, sites, spawns, tramShift } from './arena.js'
import { clearPath, visible } from './physics.js'
import { CHANGES, changed, inZone, holdAt } from './changes.js'
import { RULES, QUIET, LONE, leader, say } from './game.js'
import { GEAR, recoil, shotSpread } from './gear.js'
import { FAIR_UP_TO } from './campaign.js'
import { deedBot, deedIgnores } from './night-rules.js'
import { PANELS, TRAM_DISTANCE, tramControl } from './tram.js'
import { startOf, spawnsFor } from './starts.js'
import { wire, placeName, guardCall } from './wire-guard.js'

// Each arena's lie of the land, evened out by how the squads use it (measured over thousands of bot
// rounds): where planters stand to watch the wire, and how long attackers gather before going in.
// A list of four is the value at levels 2, 4, 7 and 10, read in between.
export const TUNE = {
  // Sharp squads are hard to break on Blackwater: the whole attack goes in one way and its
  // defenders hold farther out.
  storm: { post: 8, push: [0, .5, 1.4, 1.5], lurk: [16, 8, 0, 0], deep: [.85, 1.3, 1.6, 1] },
  // Cape's defenders lost the middle one man at a time and left both sites bare: nobody scouts
  // forward alone, and all of them answer a sound (at level 7 that was too much).
  cape: { post: 6, push: .3, lurk: [16, 16, 8, 4], scout: 0, hold: [0, 0, 2, 0] },
  // Cliff Walk's east site falls too easily: its defenders sit deeper and both halves run to help.
  ridge: { post: 13, push: 1.5, rally: .7, hold: [2, 1, 2, 0], holdB: [[-4, -5], [3, -7], [-9, -2], [4, -1], [-2, -8]] }
}
function tuned(game, key, fallback) {
  const v = TUNE[game.map]?.[key] ?? fallback
  if (!Array.isArray(v)) return v
  const at = [2, 4, 7, 10], level = clamp(game.level, 2, 10)
  const i = Math.max(1, at.findIndex(l => l >= level))
  return v[i - 1] + (v[i] - v[i - 1]) * (level - at[i - 1]) / (at[i] - at[i - 1])
}

// A night can have one site only.
const spots = game => game.site ? sites.filter(s => s.id === game.site) : sites
const names = ['Rookie', 'Cadet', 'Patrol', 'Scout', 'Regular', 'Specialist', 'Veteran', 'Elite', 'Ace', 'Tempest']
// Small changes to individual ability compound across a five-player side.
// Levels 1-3 are slow and loose so a new player wins early; 7 and up are hard.
const ability = [0, .1, .18, .28, .42, .55, .7, .79, .88, 1]
export const BOT_LEVELS = names.map((name, i) => {
  const t = ability[i]
  return Object.freeze({
    name,
    // Seconds from seeing a man to the first shot at him: about .6 s at the bottom.
    reaction: .66 - .4 * t,
    scan: .12 - .07 * t,
    decision: .97 - .76 * t,
    memory: 1.25 + 4.25 * t,
    // The wobble that never goes away, in radians.
    error: .05 - .042 * t,
    // The first aim lands near the body, this many metres off, and settles on it.
    first: .95 - .65 * t,
    settle: .5,
    // The extra wait between two shots, and how far under the chest they aim.
    gap: .3 * (1 - t) ** 1.5,
    drop: .3 * (1 - t),
    // Seconds into a round that contested ground is still crept across.
    creep: 75 - 30 * t,
    // Attackers gather at their last waypoint until this second, then go in.
    push: 36 - 12 * t,
    turn: 3 + 4 * t,
    fov: (52 + 29 * t) * Math.PI / 180,
    teamwork: .22 + .75 * t,
    hearing: 12 + 20 * t,
    accuracy: t,
  })
})

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const trackState = () => tramShift === 0 ? 0 : tramShift < TRAM_DISTANCE ? 1 : 2
const open = (a, b, r = .45) => clearPath(a.x, a.z, b.x, b.z, r, trackState() === 1)

// Ground the server is burning right now. It is a wall to route around, set
// afresh for whichever room's bot is thinking. Heat reaches 2 m past the shop;
// routes keep a little further out than the line at which a bot turns and leaves.
let fires = []
const grow = (z, m) => ({ minX: z.minX - m, maxX: z.maxX + m, minZ: z.minZ - m, maxZ: z.maxZ + m })
const blaze = game => (game.city?.due || []).map(d => CHANGES[game.map][d.i]).filter(c => c.kind === 'open')
  .map(c => ({ heat: grow(c.zone, 2.05), wide: grow(c.zone, 2.3) }))
const burning = p => fires.some(f => inZone(f.heat, p))
// Does the walk from a to b enter the fire? A bot already inside has to be let out.
const scorches = (a, b) => fires.some(({ heat, wide }) => {
  if (inZone(heat, a)) return false
  const f = inZone(wide, a) ? heat : wide
  let near = 0, far = 1
  for (const [from, to, min, max] of [[a.x, b.x, f.minX, f.maxX], [a.z, b.z, f.minZ, f.maxZ]]) {
    const d = to - from
    if (Math.abs(d) < 1e-9) {
      if (from < min || from > max) return false
      continue
    }
    near = Math.max(near, Math.min((min - from) / d, (max - from) / d))
    far = Math.min(far, Math.max((min - from) / d, (max - from) / d))
  }
  return near <= far
})
const free = (a, b, r) => open(a, b, r) && !scorches(a, b)
const eye = p => (p.y || 0) + (p.crouch ? 1.02 : 1.55)
const point = ({ x, z }) => ({ x, z })

// Cache each map's graph. Blackwater has just three layouts. While the tram
// is in motion, exclude its entire path so all intermediate positions can
// share one graph even when two simultaneous rooms have different progress.
const graphs = new WeakMap()
function navigation() {
  const layout = trackState()
  const variants = graphs.get(boxes) || []
  if (variants[layout]) return variants[layout]
  const nodes = []
  function add(p) {
    if (open(p, p) && !nodes.some(n => Math.abs(n.x - p.x) < .25 && Math.abs(n.z - p.z) < .25)) {
      nodes.push({ ...point(p), id: nodes.length, links: [] })
    }
  }
  // The map's own starts, whichever turn it is: a graph does not depend on the round that built it.
  const home = spawnsFor(mapId)
  for (const p of [...nav, ...sites, ...home.a, ...home.b]) add(p)
  for (let x = bounds.minX + 1.5; x < bounds.maxX; x += 2.5) {
    for (let z = bounds.minZ + 1.5; z < bounds.maxZ; z += 2.5) add({ x, z })
  }
  for (const a of nodes) {
    for (let i = a.id + 1; i < nodes.length; i++) {
      const b = nodes[i]
      if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue
      const d = dist(a, b)
      if (d <= 6 && open(a, b)) {
        a.links.push({ to: b, d })
        b.links.push({ to: a, d })
      }
    }
  }
  variants[layout] = { nodes, anchors: nav.filter(n => open(n, n)) }
  graphs.set(boxes, variants)
  return variants[layout]
}

function nearest(p) {
  const { nodes } = navigation()
  let best = null, limit = Infinity
  for (const n of nodes) {
    const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2
    if (d < limit && n.links.length && free(p, n, .38)) {
      best = n
      limit = d
    }
  }
  // An actor pressed against a wall can have just .36m of clearance.
  if (!best) {
    for (const n of nodes) {
      const d = dist(p, n)
      if (d < limit && n.links.length && free(p, n, .35)) { best = n; limit = d }
    }
  }
  return best
}

// A* with line-of-sight string pulling. Waypoints are copied so a caller can
// safely retain the result while a tracked contact or an ally is moving.
export function botRoute(from, to) {
  if (free(from, to)) return [point(to)]
  const start = nearest(from), end = nearest(to)
  if (!start || !end) return []
  const open = [start], g = new Map([[start, 0]]), parent = new Map()
  const score = n => g.get(n) + dist(n, end)
  while (open.length) {
    let best = 0
    for (let i = 1; i < open.length; i++) if (score(open[i]) < score(open[best])) best = i
    const node = open.splice(best, 1)[0]
    if (node === end) {
      const path = [point(to)]
      for (let n = node; n; n = parent.get(n)) path.unshift(point(n))
      const result = []
      for (let i = 0; i < path.length;) {
        const prev = result.at(-1) || from
        let j = path.length - 1
        while (j > i && !free(prev, path[j])) j--
        result.push(path[j])
        i = j + 1
      }
      return result
    }
    for (const { to: next, d } of node.links) {
      const cost = g.get(node) + d
      if (cost >= (g.get(next) ?? Infinity) || scorches(node, next)) continue
      parent.set(next, node)
      g.set(next, cost)
      if (!open.includes(next)) open.push(next)
    }
  }
  return []
}

// Slots are stable even after a squadmate is eliminated. Each squad has an
// independent radio, so a sighting never leaks across teams.
const roles = ['runner', 'inside', 'flank', 'support', 'scout']
const matches = new WeakMap()
function squadFor(game, p) {
  let state = matches.get(game)
  const rematch = game.rematch ?? 0
  if (!state || state.round !== game.round || state.rematch !== rematch || state.nav !== nav || game.time < state.start) {
    // Derive one shared opening per round, independent of player update order
    // and the match RNG stream used by equipment and scoring.
    let plan = (game.seed ?? 1) ^ Math.imul(game.round, 0x9e3779b9)
    plan = Math.imul(plan ^ (plan >>> 16), 0x7feb352d)
    plan = Math.imul(plan ^ (plan >>> 15), 0x846ca68b)
    plan = (plan ^ (plan >>> 16)) >>> 0
    // An odd stride flips the lead site and varies roles on each rematch.
    // The initial plan and the equipment RNG stream are untouched.
    plan = (plan + Math.imul(rematch, 0x9e3779b9)) >>> 0
    state = {
      round: game.round, rematch, start: game.time, nav, minds: new WeakMap(), plan,
      a: { rotation: (plan >>> 2) % 5, main: spots(game)[plan % spots(game).length], switchRoll: (plan >>> 13) % 100, changeRoll: (plan >>> 5) % 100 },
      b: { rotation: (plan >>> 8) % 5, switchRoll: (plan >>> 20) % 100, changeRoll: (plan >>> 25) % 100 },
    }
    matches.set(game, state)
  }
  let b = state.minds.get(p)
  if (!b) {
    const order = game.players.filter(q => q.team === p.team).indexOf(p)
    const slot = (order + state[p.team].rotation) % 5
    let seed = state.plan ^ (173 * (slot + 1))
    for (const c of String(p.id)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
    b = {
      random, slot, scan: 0, think: 0, route: [], memory: new Map(),
      pause: 0, burst: 0, noiseAt: 0, dodgeAt: 0, dodge: 1, check: 0,
      buddy: random(), crouchBias: random(), role: roles[slot], entry: 0,
    }
    state.minds.set(p, b)
  }
  return [b, state[p.team], game.time - state.start]
}

const activeChanges = game => (CHANGES[game.map] || []).filter(c => changed(game.city?.mask ?? 0, game.map, c.id))

// Water and ice give walkers away. 'flood' also carries twice as far; null is dry.
export function loudGround(game, p) {
  return activeChanges(game).find(c => (c.kind === 'flood' || c.kind === 'ice') && inZone(c.zone, p))?.kind ?? null
}

const CALLS = {
  tram: ["they've moved the tram!", "tram's moving."],
  hydrant: ["they've broken the standpipe!", "standpipe's open. Street's flooding."],
  chandlery: ["they've opened the chandlery!", "chandlery's burned through."],
  crane: ["they've dropped the load! Dock Lane's shut.", "load's down. Dock Lane's shut."],
  fusebox: ["they've killed the avenue lights!", "avenue's dark."]
}
// The squad's radio line for a 'change' or 'tram' event, as heard by one team.
export function radioLine(game, e, team) {
  const id = e.type === 'tram' ? 'tram' : e.id
  const actor = e.type === 'tram' ? e.id : e.by
  const by = e.team ?? game.players.find(p => p.id === actor)?.team
  const speaker = game.players.find(p => p.team === team && p.alive && p.bot && p.id !== actor)
  const text = CALLS[id]?.[by === team ? 1 : 0] ?? CHANGES[game.map]?.find(c => c.id === id)?.line
  return speaker && text ? speaker.name + ': ' + text : ''
}

// Read only this squad's radio. Keep following the previous call until the
// next decision cycle, so a mid-round change doesn't turn the whole team at once.
function hearCall(game, p, b, skill, elapsed) {
  const call = game.calls?.[p.team]
  if (!call || game.device) {
    b.order = b.called = null
    return
  }
  if (game.time < b.think || game.time - call.at < skill.reaction * .75 ||
      (b.order === call && b.called?.id === call.site)) return
  const site = sites.find(s => s.id === call.site)
  if (!site) return
  b.order = call
  b.called = site
  // A late rotation shouldn't send someone back through their opening lane.
  if (elapsed > 4 && p.team === 'a') b.entry = entryRoute(game, b.role, site).length
}

function acknowledge(game, p, b) {
  if (b.order && b.order === game.calls?.[p.team] && !b.focus && !b.order.ack && p.name) {
    b.order.ack = p.name
  }
}

// The lone man is the player's to meet: his own side does not take him first.
const leftToHim = (game, p, foe) => {
  const v = game.visit
  return !!v && !v.done && foe.id === v.id && p !== leader(game) && (v.arrived == null || game.time - v.arrived < LONE.spare)
}

// The person a company bot owes a fair first contact, if `q` is one (story nights, Easy and Medium).
const owed = (game, p, q) => q && game.foeTeam && p.team === game.foeTeam && p.level == null &&
  game.level <= FAIR_UP_TO && (!q.bot || q.level != null) ? q : null
// Beyond 6 m nothing is fired at him around the end of the night's own grace (game.js, 1.2 s),
// so from the first hit to his fall is never under 1.5 s.
const wounded = new WeakMap()
function holding(man, d, now) {
  if (man.hp >= 100) wounded.delete(man)
  else if (!wounded.has(man)) wounded.set(man, now)
  const first = wounded.get(man)
  // Friday's crate makes him whole with the game's grace already spent: then all of it is held here.
  const spent = first != null && man.hitAt < first - .1 && now - first < 1.55
  return d > 6 && (spent || (now - man.hitAt >= 1.1 && now - man.hitAt < 1.55))
}

// This bot's first burst at a man nobody has hit for four seconds: {left} rounds still to go past him.
function warning(b, man, now, shots) {
  if (now - man.lastHurt < 4) return null
  let w = b.warn
  if (!w || w.id !== man.id || now - w.last > 4) w = b.warn = { id: man.id, left: shots, last: now }
  return w.left > 0 ? w : null
}

// Past him, on the side where the tracer crosses in front of his eyes and chips what is behind. No point
// of the line comes within a metre of his eye, so neither the tracer nor the chips are in his face.
function past(p, man, now) {
  const d = Math.max(.1, dist(p, man)), at = heading(p, man)
  const off = Math.asin(Math.min(1, 1.3 / d)) + shotSpread(p) + .012
  const kick = recoil({ gun: p.gun, bloom: p.bloom || 0, burst: now - p.lastShot > .35 ? 0 : p.burst })
  const front = yaw => (man.x - p.x + Math.sin(yaw) * d) * Math.sin(man.yaw) + (man.z - p.z + Math.cos(yaw) * d) * Math.cos(man.yaw)
  const yaw = front(at + off) >= front(at - off) ? at + off : at - off
  return { yaw: yaw - kick.yaw, pitch: Math.atan2((man.y || 0) + 1.4 - eye(p), d) - kick.pitch }
}

function perceive(game, p, b, radio, skill) {
  const now = game.time
  b.scan = now + skill.scan * (.8 + .4 * b.random())
  let best = null, bestScore = Infinity
  const sourceY = eye(p)
  for (const foe of game.players) {
    if (foe.team === p.team || !foe.alive || foe.id === game.leaving?.id || deedIgnores(game, p, foe) || leftToHim(game, p, foe)) continue
    const d = dist(p, foe)
    const previous = b.memory.get(foe.id)
    const recent = previous && now - previous.time < .55
    const heard = now - foe.lastShot < .35 && d < skill.hearing
    const ground = loudGround(game, foe)
    const footsteps = !foe.crouch && (ground || !foe.walk) && d < skill.hearing * (ground === 'flood' ? .64 : .32) &&
      Math.hypot(foe.vx, foe.vz) > (ground ? 1.5 : 3.4) && (!b.sound || now - b.sound.time > .38)
    if ((heard && (!b.sound || b.sound.time < foe.lastShot)) || footsteps) {
      // Hearing draws attention to a general direction, including around corners.
      b.sound = { x: foe.x + (b.random() - .5) * 4, z: foe.z + (b.random() - .5) * 4, time: now }
    }
    const halfArc = Math.min(Math.PI * .45, skill.fov + (recent ? .11 : 0))
    if (Math.abs(angle(heading(p, foe) - p.yaw)) > halfArc) continue
    // Rain, smoke and dusk: a quiet man far down the street is not picked out until he shoots or closes.
    if (d > (p.gun === 'prism' ? 40 : 21) && !recent && now - foe.lastShot > 1.2) continue
    if (d > 12 && activeChanges(game).some(c => c.kind === 'dark' && inZone(c.zone, foe))) continue
    const top = eye(foe)
    if (!visible(p.x, p.z, foe.x, foe.z, sourceY, top)) continue
    const chest = top - (foe.crouch ? .22 : .31)
    const height = visible(p.x, p.z, foe.x, foe.z, sourceY, chest) ? chest : top
    const elapsed = recent ? Math.max(.04, now - previous.time) : 1
    let ready = previous?.ready, off = previous?.off
    if (!recent) {
      // A held angle, a callout about this man and the sound of him cutting all sharpen the answer.
      const held = Math.abs(angle(heading(p, foe) - p.yaw)) < .12 ? .8 : 1
      const known = b.trade?.id === foe.id && now - b.trade.time < 3 ? .65 : 1
      const sharp = Math.min(held * known, cutting(foe) ? .55 : 1)
      ready = now + (skill.reaction * (.87 + .28 * b.random()) + Math.max(0, d - 14) * .012) * sharp
      const turn = b.random() * Math.PI * 2, far = skill.first * (.5 + .5 * b.random()) * sharp
      off = { x: Math.cos(turn) * far, y: Math.sin(turn) * far * .5 }
    }
    const record = {
      ...point(foe), height, top: top + .05, time: now, id: foe.id, ready, off,
      vx: recent ? clamp((foe.x - previous.x) / elapsed, -6, 6) : 0,
      vz: recent ? clamp((foe.z - previous.z) / elapsed, -6, 6) : 0,
    }
    b.memory.set(foe.id, record)
    const priority = d * (foe.id === b.focus?.id ? .72 : 1) * (heard ? .83 : 1)
    if (priority < bestScore) { bestScore = priority; best = record }
  }
  b.focus = best
  if (best) {
    b.contact = best
    if (now >= best.ready && (!radio.report || now - radio.report.time > .35)) {
      radio.report = { ...point(best), time: now, by: p.id }
    }
  }
  for (const [id, record] of b.memory) {
    if (now - record.time > skill.memory) b.memory.delete(id)
  }
}

// Holding E on the wire: it rattles, and the whole site hears it.
const cutting = p => p.interact > 0 && !!p.action?.startsWith('Unlink')

// A team mate shot a moment ago is a callout: where it came from, roughly.
function hearTrade(game, p, b, skill) {
  if (game.time < (b.tradeAt || 0)) return
  b.tradeAt = game.time + .2
  for (const ally of game.players) {
    if (ally.team !== p.team || !(game.time - ally.lastHurt < .45) || (ally !== p && dist(p, ally) > 18)) continue
    let by = null, last = -Infinity
    for (const [id, at] of Object.entries(ally.attackers || {})) if (at > last) { last = at; by = id }
    const foe = game.players.find(q => String(q.creditId) === by && q.alive)
    if (!foe || (b.trade?.id === foe.id && game.time - b.trade.time < 1.5)) continue
    const blur = ally === p ? 1.2 : 2.6
    b.trade = { x: foe.x + (b.random() - .5) * blur, z: foe.z + (b.random() - .5) * blur, time: game.time, id: foe.id,
      push: ally !== p && b.random() < skill.teamwork }
    return
  }
}

const nearestTo = (list, goal) => list.reduce((a, b) => dist(a, goal) < dist(b, goal) ? a : b)
const nearAnchor = (x, z) => nearestTo(navigation().anchors, { x, z })
// Locate lane entrances in the active map's own anchor set. The outer
// approaches line up with their site and the central route joins both bases.
function lane(depth, flank = null) {
  const from = spawns.a[0], to = spawns.b[0]
  const x = flank ? flank.x : from.x + (to.x - from.x) * depth
  return nearAnchor(x, from.z + (to.z - from.z) * depth)
}

// Which of a start's three ways in (starts.js) each man takes.
const WAY = { flank: 1, inside: 2, support: 2 }
function entryRoute(game, role, site) {
  const ways = startOf(game, 'a')?.ways
  if (ways) return ways[site.id][WAY[role] ?? 0].map(([x, z]) => ({ x, z }))
  switch (role) {
    case 'flank': return [nearAnchor(Math.sign(site.x) * 32, 12)]
    case 'inside': return [lane(.22), trackState() === 2 ? nearAnchor(0, -3.25) : nearAnchor(site.x * .3, -1)]
    case 'support': return [lane(.22), nearAnchor(site.x * .68, 9)]
    default: return [lane(.055, site), nearAnchor(site.x * .9, 9)]
  }
}

function holdPosition(site, slot, attacking, deep = 1, posts = null) {
  // A later start's defence waits where nobody waited last round.
  const post = posts?.[site.id][slot % 5]
  if (post) return nearAnchor(post[0], post[1])
  // Watch different approaches from the service alley, cargo and side arches.
  const direction = site.x < 0 ? -1 : 1
  const offsets = attacking
    ? [[5, -4], [-4, 3], [3, 2], [-8, 3], [0, -6]]
    : site.id === 'B' && site.x === 22 ? TUNE.ridge.holdB : [[4, -2], [-4, 3], [-9, 3], [3, -6], [-2, -4]]
  const [dx, dz] = offsets[slot % offsets.length]
  return nearAnchor(site.x + dx * deep * direction, site.z + dz * deep)
}

// The furthest point still in view along the enemy's way in: the corner to pre-aim.
function approach(p, from) {
  let seen = from
  const route = botRoute(p, from)
  for (const n of route) {
    if (!visible(p.x, p.z, n.x, n.z, 1.55, 1.55)) break
    seen = n
  }
  return seen
}

// Shift a hold a few steps so low cover hides the legs while the eyes still see in.
function coverPost(post, from) {
  const watch = approach(post, from)
  let best = post, limit = 4.5
  for (const n of navigation().nodes) {
    const d = dist(n, post)
    if (d < limit && !visible(watch.x, watch.z, n.x, n.z, 1.55, .7) &&
        visible(n.x, n.z, watch.x, watch.z) && free(post, n)) {
      best = n
      limit = d
    }
  }
  return best
}

// Pick a place that actually overlooks this placement, not just the site centre.
function watchPosition(device, preferred, previous, posts, far) {
  let post = preferred, best = Infinity
  for (const n of navigation().nodes) {
    const d = dist(n, device)
    if (d < 3 || d > far * 1.5 || (previous && dist(n, previous) < 4)) continue
    const crowded = posts.some(other => dist(n, other) < 2.4)
    // Close posts keep to their lane; distant ones look for the range first.
    const score = (far > 9 ? .2 * dist(n, preferred) + .6 * Math.abs(far - d) : dist(n, preferred) + .22 * Math.abs(far - d)) + (crowded ? 8 : 0)
    if (score < best && visible(n.x, n.z, device.x, device.z, 1.55, .44)) {
      best = score
      post = n
    }
  }
  return post
}

function findCover(p, target, reach = 8) {
  let best = null, limit = reach
  for (const n of navigation().nodes) {
    const d = dist(p, n)
    if (d < limit && free(p, n, .37) && !visible(n.x, n.z, target.x, target.z, 1.25, target.height)) {
      best = n
      limit = d
    }
  }
  return best
}

const spent = (game, team) => game.ledger?.some(e => e.round === game.round && e.team === team)

// The city is the player's game. Bots leave it alone while a round opens, spend it only where it
// helps them, and nearly always where a person will see or hear it.
// A man at the controls, or the seat a measurement stands him in.
const person = q => !q.bot || q.level != null
function witnessed(game, radio, at) {
  const near = game.players.filter(q => q.alive && person(q))
  // One squad in five does not care who is looking.
  return !near.length || radio.changeRoll % 5 === 0 ||
    near.some(q => dist(q, at) < 26 || (dist(q, at) < 40 && visible(q.x, q.z, at.x, at.z)))
}
// Night one: the first mark of the week is left to the player.
const untouched = game => !!game.escort && !game.ledger?.some(e => game.players.some(q => q.name === e.name && person(q)))
// An opening serves the push on a site behind it. Anything else wants an enemy on or by the ground.
function helps(game, b, radio, c) {
  const z = c.zone
  if (c.kind === 'open') return !!radio.main && dist(radio.main, { x: (z.minX + z.maxX) / 2, z: (z.minZ + z.maxZ) / 2 }) < 26
  return [b.sound, b.contact, radio.report].some(r => r && game.time - r.time < 5 &&
    r.x > z.minX - 9 && r.x < z.maxX + 9 && r.z > z.minZ - 9 && r.z < z.maxZ + 9)
}

function wantsTram(p, radio, skill) {
  const eastPressure = p.team === 'a' ? radio.main.id === 'B' : radio.report?.x > 0
  return radio.switchRoll < 16 + skill.teamwork * 23 + (eastPressure ? 12 : 0)
}

// Inside runners can open Clock Avenue. A defending scout can instead
// obstruct the Gallery approach. Leave human operators and allies on the
// track alone, and abandon the diversion when contact or an uplink takes priority.
function choosePanel(game, p, b, radio, skill, elapsed) {
  if (!game.tram || game.lastTram || game.tram.activatedBy != null || game.tram.moving || tramShift ||
      game.device || (b.called && !p.interact) || elapsed < QUIET || elapsed > 55 || game.remaining < 24 || untouched(game) ||
      b.focus || p.hp < 35 || !p.ammo || p.reload > 0 || game.time - p.lastHurt < 2 ||
      (b.contact && game.time - b.contact.time < 1.6) ||
      (radio.deploy && game.time - radio.deploy.time < 5)) return null
  const attack = p.team === 'a'
  if (b.role !== (attack ? 'inside' : 'scout')) return null
  if (radio.used || spent(game, p.team) || !wantsTram(p, radio, skill)) return null
  const panel = PANELS[attack ? 0 : 1]
  if (dist(p, panel) > 11 || !witnessed(game, radio, panel)) return null
  for (const q of game.players) {
    if (q === p || !q.alive) continue
    if (!q.bot && q.interact > 0 && tramControl(q)) return null
    if (q.team !== p.team) continue
    if (!q.bot && dist(q, panel) < 4) return null
    if (clearPath(q.x, q.z, q.x, q.z, .35) && !clearPath(q.x, q.z, q.x, q.z, .35, true)) return null
  }
  return panel
}

// One bot a side a round puts a mark on the city: attackers open and darken,
// defenders flood and shut. The crane also works as a trap on whoever is under it.
function chooseChange(game, p, b, radio, skill, elapsed) {
  const now = game.time
  if (elapsed < QUIET || untouched(game) || b.focus || !p.ammo || p.reload > 0 || p.hp < 30 || now - p.lastHurt < 1.5) return null
  const attack = p.team === 'a'
  const done = radio.used || spent(game, p.team)
  for (const c of CHANGES[game.map] || []) {
    if (changed(game.city?.mask ?? 0, game.map, c.id)) continue
    const t = c.trigger.shoot || c.trigger.hold
    if (!witnessed(game, radio, t)) continue
    const d = dist(p, t)
    const sees = () => !c.trigger.shoot || (d < 30 && visible(p.x, p.z,
      t.x + (p.x - t.x) * .7 / Math.max(d, 1), t.z + (p.z - t.z) * .7 / Math.max(d, 1), eye(p), t.y))
    if (game.level >= 5 && c.kind === 'close' && c.trigger.shoot) {
      const under = [b.sound, radio.report].some(r => r && now - r.time < 1.5 && inZone(c.zone, r))
      if (under && !game.players.some(q => q.alive && q.team === p.team && inZone(c.zone, q)) && sees()) return c
    }
    if (game.lamps && c.kind === 'dark') continue
    // The fund is behind this door: whoever reaches it from round two on breaks it, whatever else is planned.
    const prize = fetches(game, p, c)
    if (prize && d <= 18 && !radio.claim && sees()) radio.claim = { id: c.id, by: p.id, until: now + 6 }
    if (radio.claim && now < radio.claim.until) {
      if (radio.claim.by === p.id && radio.claim.id === c.id && sees()) return c
      continue
    }
    if (done || game.device || b.called || game.remaining < 15 || (b.contact && now - b.contact.time < 1.6) ||
        attack !== (c.kind === 'open' || c.kind === 'dark') || d > (c.trigger.shoot ? 18 : 11) ||
        radio.changeRoll >= 55 + skill.teamwork * 22 || !helps(game, b, radio, c) || !sees()) continue
    radio.claim = { id: c.id, by: p.id, until: now + (c.trigger.shoot ? 4 : 7) }
    radio.used = true
    return c
  }
  return null
}

// Tap the brass tag (or walk up and hold the wheel). Slow taps need no recoil control.
function work(p, b, skill, change, u, dt, now) {
  const t = change.trigger.shoot || change.trigger.hold
  const d = Math.max(.3, dist(p, t))
  const turn = skill.turn * dt
  const yaw = heading(p, t)
  u.yaw = p.yaw + clamp(angle(yaw - p.yaw), -turn, turn)
  if (change.trigger.hold) {
    if (d < 1.2) u.interact = true
    else return false
    return true
  }
  const pitch = Math.atan2(t.y - eye(p), d)
  u.pitch = p.pitch + clamp(pitch - p.pitch, -turn, turn)
  if (now >= b.pause && p.cooldown <= 0 && Math.abs(angle(yaw - u.yaw)) < .2 / d && Math.abs(pitch - u.pitch) < .2 / d) {
    u.fire = true
    b.pause = now + .42
  }
  return true
}

// The strike fund is still locked up and this side may break its door this round.
const fetches = (game, p, c) => !!game.fund && c.id === 'bond' && !!game.foeTeam && p.team !== game.foeTeam &&
  game.round > 1 && !changed(game.city?.mask ?? 0, game.map, c.id) && !spent(game, p.team)

// Night one: the others stay with the man in the seat, cover him, and leave the wire to him.
function following(game, p) {
  const lead = game.escort ? leader(game) : null
  return lead?.alive && lead !== p && lead.team === p.team ? lead : null
}
const STATIONS = [[-2.4, 1.4], [2.4, 1.4], [-3.4, -1.8], [3.4, -1.8], [0, 3.2]]
function station(game, b, lead) {
  const site = spots(game).find(s => dist(lead, s) < s.r + 5)
  if (site) return holdPosition(site, b.slot, true)
  if (b.goal && dist(b.goal, lead) < 6 && open(lead, b.goal)) return b.goal
  const [dx, dz] = STATIONS[b.slot]
  const at = nearestTo(navigation().nodes, { x: lead.x + dx, z: lead.z + dz })
  return open(lead, at) ? at : point(lead)
}

// How far a bot is from its own start towards the enemy's, 0 to 1.
const CONTESTED = .2
function advanced(p) {
  const home = spawns[p.team][0], away = spawns[p.team === 'a' ? 'b' : 'a'][0]
  return ((p.x - home.x) * (away.x - home.x) + (p.z - home.z) * (away.z - home.z)) / dist(home, away) ** 2
}

const onObjective = (game, q) => q.alive && q.interact > 0 && !(game.tram && tramControl(q)) &&
  holdAt(game.map, game.city?.mask ?? 0, q) < 0
const holdSeconds = game => game.device ? RULES.unlink : RULES.link

// Where the defence forms up: a little way short of the wire, on their own way to it.
function rallyPoint(device, team) {
  const middle = { x: 0, z: 0 }
  for (const q of team) {
    middle.x += q.x / team.length
    middle.z += q.z / team.length
  }
  let at = point(device), left = RALLY
  for (const n of botRoute(device, nearestTo(team, middle))) {
    const d = dist(at, n)
    if (d >= left) return nearAnchor(at.x + (n.x - at.x) * left / d, at.z + (n.z - at.z) * left / d)
    left -= d
    at = n
  }
  return point(at)
}

// After the plant the defence makes one call together: take the wire back, or keep their guns.
const RALLY = 12
function defence(game, radio) {
  const device = game.device
  let r = radio.after
  if (r?.device !== device) r = radio.after = { device, save: false, go: false, rally: null, at: -1 }
  if (r.at === game.time) return r
  r.at = game.time
  const us = game.players.filter(q => q.team === 'b' && q.alive)
  if (!us.length) return r
  const them = game.players.filter(q => q.team === 'a' && q.alive).length
  // A person going for it is never left alone.
  const human = us.some(q => !q.bot && (q.interact > 0 || dist(q, device) < 18))
  const cutter = us.some(q => cutting(q) && q.interact > .4)
  const near = Math.min(...us.map(q => dist(q, device)))
  const late = device.remaining < RULES.unlink + Math.max(0, near - 2.3) / 5.8
  const odds = them - us.length
  // Alone and three down he keeps the gun; two down he mostly still goes for it, or wires run out too
  // often with no one near them. Together they nearly always go.
  const chance = us.length === 1 ? (odds >= 3 ? 100 : 20) : 6
  const save = !human && !cutter && them > 0 &&
    (late || (odds >= 2 && (radio.switchRoll * 37 + radio.changeRoll) % 100 < chance) || (r.save && odds >= 2))
  if (save && !r.save) say(game, us.find(q => q.bot), 'save')
  r.save = save
  if (save || r.go) return r
  const bots = us.filter(q => q.bot)
  if (!bots.length) return r
  r.rally ??= rallyPoint(device, bots)
  r.go = human || !them || near < 7 || device.remaining < RULES.unlink + RALLY / 5 + 4 ||
    bots.every(q => dist(q, r.rally) < 5 || dist(q, device) < RALLY - 2)
  if (r.go && bots.length > 1) say(game, bots[0], 'together')
  return r
}

// Somewhere out of sight of the wire to sit a lost round out with the gun.
function refuge(p, device) {
  let best = point(p), score = -Infinity
  for (const n of navigation().anchors) {
    if (visible(device.x, device.z, n.x, n.z)) continue
    const value = Math.min(34, dist(n, device)) - .6 * dist(n, p)
    if (value > score) {
      best = n
      score = value
    }
  }
  return best
}

function deadlineTarget(game, p, called, saving) {
  const remaining = game.device?.remaining ?? game.remaining
  if ((p.team === 'b') !== !!game.device || remaining > 20) return null
  if (p.team === 'a' && following(game, p)) return null
  const target = game.device || nearestTo(spots(game), p)
  if (p.team === 'b' && remaining < RULES.unlink * (1 - (p.interact || 0)) + Math.max(0, dist(p, target) - 2.3) / 5.8) return null
  if (p.team === 'b' && saving) return null
  // Budget for the hold, a run at slightly below top speed and time to brake.
  const needed = holdSeconds(game) + dist(p, called || target) / 5 + 1.5
  if (remaining > Math.max(game.device ? 9 : 6, needed)) return null
  if (game.players.some(q => q !== p && q.team === p.team && onObjective(game, q))) return null
  return target
}

// Sent after the man in the seat on a story night (game.js, watch).
const hunting = (game, p) => !!game.hunt && game.time < game.hunt.until && game.hunt.ids.includes(p.id)

function decide(game, p, b, radio, skill, elapsed) {
  const now = game.time
  b.think = now + skill.decision * (.78 + .48 * b.random())
  b.retreat = null
  if (!hunting(game, p) && b.focus && (p.reload > 0 || !p.ammo || p.hp < 30) && b.random() < .45 + skill.accuracy * .55) {
    b.retreat = findCover(p, b.focus)
    if (b.retreat) return b.retreat
  }
  if (hunting(game, p)) return point(game.hunt)
  const allies = game.players.filter(q => q.team === p.team && q.alive)
  if (p.team === 'b' && game.device) {
    const r = defence(game, radio)
    if (r.save) return b.refuge ??= refuge(p, game.device)
    if (!r.go && r.rally) return r.rally
  }
  const lead = !game.device && following(game, p)
  if (lead) return station(game, b, lead)
  // The boat's horn: everyone still on the street goes in at once.
  if (game.horned && !game.device && p.team === 'a') return b.called || radio.main
  const errand = game.fund && !game.device && elapsed < 40 && CHANGES[game.map].find(c => fetches(game, p, c))
  if (errand && allies.find(q => q.bot && q !== leader(game)) === p) {
    const t = errand.trigger.shoot
    return nearAnchor(t.x - .8, t.z + 3)
  }
  const helping = allies.find(q => !q.bot && onObjective(game, q))
  if (helping && !game.device) {
    radio.deploy = { site: nearestTo(spots(game), helping), time: now, by: helping.id }
  }
  const night = wire(game)
  // Before the wire is set a night's defenders do not follow a sound far from their own site.
  const strays = at => night.leash && p.team === 'b' && !game.device && dist(at, p) > 3 &&
    dist(at, spots(game)[(b.slot + (game.round % 2)) % spots(game).length]) > night.leash
  // The wire is set: our men stand round it and let the others come.
  const sentry = !!game.foeTeam && !!game.device && p.team === 'a'
  if (!sentry && !b.focus && b.role === 'support' && !helping && game.remaining > 12) {
    const injured = allies.find(q => q !== p && now - q.lastHurt > skill.scan &&
      now - q.lastHurt < skill.memory && dist(p, q) > 4 && dist(p, q) < 28 &&
      (!game.device || dist(q, game.device) < 10))
    if (injured) return nearAnchor(injured.x, injured.z)
  }
  // Go after the man who just hit a friend.
  if (!sentry && !b.focus && b.trade?.push && !strays(b.trade) && now - b.trade.time < 2.5 && dist(p, b.trade) > 4 && dist(p, b.trade) < 18 &&
      !(game.device && dist(b.trade, game.device) > 9)) return b.trade
  const report = radio.report
  const help = report && report.by !== p.id && b.buddy < skill.teamwork + (p.team === 'b' ? tuned(game, 'rally', 0) : 0) &&
    now - report.time < skill.memory && now - report.time > skill.scan
  if (game.device) {
    const site = sites.find(s => s.id === game.device.site) || nearestTo(sites, game.device)
    if (p.team === 'b' && !helping) {
      // A nearby human might be covering the approach, not unlinking.
      const closest = nearestTo(allies.filter(q => q.bot), game.device)
      const taken = allies.some(q => q !== p && cutting(q))
      if (!taken && (closest === p || game.device.remaining < RULES.unlink + 4 || dist(closest, game.device) > 7)) return game.device
    }
    if (!sentry && help && dist(report, site) < 11 && dist(report, p) > 5) return report
    const guard = holdPosition(site, b.slot, p.team === 'a')
    if (p.team === 'b') return guard
    // Hold the central sightlines. Mobile roles periodically change angle,
    // leaving a gap between occupied posts and keeping the signal in view.
    const mobile = !sentry && (b.role === 'scout' || (b.role === 'flank' && skill.accuracy > .3))
    if (!b.post || (mobile && now >= b.rotateAt && !b.focus && game.device.remaining > 6)) {
      radio.posts ??= new Map()
      radio.posts.delete(p.id)
      b.post = watchPosition(game.device, guard, b.post, [...radio.posts.values()], tuned(game, 'post', 6))
      radio.posts.set(p.id, b.post)
      // He faces the way they will come to it, each man another way where there is one.
      b.eyes = approach(b.post, spawns.b[b.slot % spawns.b.length])
      b.rotateAt = now + (b.role === 'scout' ? 6 : 9) + b.random()
    }
    return b.post
  }
  if (p.team === 'b') {
    const places = spots(game)
    let assigned = places[(b.slot + (game.round % 2)) % places.length]
    if (b.called) {
      const bots = allies.filter(q => q.bot)
      const spotter = bots.find(q => (q.index + radio.rotation) % 5 === 4) || bots.at(-1)
      assigned = bots.length > 1 && spotter === p ? places.find(s => s !== b.called) ?? b.called : b.called
    }
    const last = b.contact && now - b.contact.time < skill.memory ? b.contact : help ? report : null
    if (last && !strays(last) && dist(p, last) > 4 && (b.slot >= tuned(game, 'hold', 2) || dist(last, assigned) < 15 || allies.length < 3)) return last
    const posts = startOf(game, 'b')?.posts
    if (b.called) {
      if (assigned === b.called) acknowledge(game, p, b)
      return holdPosition(assigned, b.slot, false, tuned(game, 'deep', 1), posts)
    }
    if (b.role === 'scout' && elapsed < 17 && tuned(game, 'scout', 1) && !night.noscout) return lane(.64)
    if (allies.length === 1 && elapsed > 25) return holdPosition(places[Math.floor(elapsed / 12) % places.length], 0, false, 1, posts)
    // Two to a post across two sites; one each when there is only one.
    const post = holdPosition(assigned, places.length > 1 ? Math.floor(b.slot / 2) : b.slot, false, tuned(game, 'deep', 1), posts)
    return skill.accuracy > .25 ? coverPost(post, spawns.a[0]) : post
  }

  // Two or three down and the push has stalled: a sharp squad switches sites once.
  radio.peak = Math.max(radio.peak ?? 0, allies.length)
  if (!radio.rotated && radio.peak >= 4 && allies.length <= 3 && elapsed > 18 && radio.switchRoll < skill.teamwork * 50) {
    radio.rotated = true
    radio.main = spots(game).find(s => s !== radio.main) ?? radio.main
  }
  const main = b.called || radio.main
  // The outer pair advances along the quay, two use the centre and one
  // pressures the other site. An ally entering a site calls the rest in.
  const regroup = radio.deploy && now - radio.deploy.time < 6 &&
    (!b.called || radio.deploy.site === b.called || allies.some(q => q.id === radio.deploy.by && onObjective(game, q)))
  const site = regroup ? radio.deploy.site :
    (b.role === 'scout' && allies.length > 2 && elapsed < tuned(game, 'lurk', 16) ? spots(game).find(s => s !== main) ?? main : main)
  if (site === b.called) acknowledge(game, p, b)
  if (!regroup && elapsed < 14 && game.remaining > 16) {
    const entry = entryRoute(game, b.role, site)
    while (b.entry < entry.length && (dist(p, entry[b.entry]) < 2.5 || burning(entry[b.entry]))) b.entry++
    if (b.entry < entry.length) return entry[b.entry]
  }
  // Stage at the last waypoint so the push goes in together.
  const wait = skill.push * tuned(game, 'push', 1) * (night.push ?? 1)
  // With a tide to wait for, the hired men hold at their last corner until the horn.
  const early = game.horn ? !game.horned : !radio.go && allies.length > 1 && elapsed < wait && game.remaining > 30
  if (!regroup && !b.called && early) {
    const stage = entryRoute(game, b.role, site).at(-1)
    radio.staged ??= new Set()
    if (dist(p, stage) < 3 || burning(stage)) radio.staged.add(p.id)
    radio.go = !game.horn && elapsed > wait / 2 && allies.every(q => !q.bot || q === p || radio.staged.has(q.id))
    if (!radio.go && !burning(stage)) return stage
  }
  if (regroup && radio.deploy.by !== p.id && dist(p, site) < 8 &&
      allies.some(q => q.id === radio.deploy.by && onObjective(game, q))) return holdPosition(site, b.slot, true)
  if (help && dist(report, site) < 10 && dist(p, report) > 9 && b.role === 'support') return report
  return site
}

function operate(game, p, b, radio) {
  if (p.team === 'a' && !game.device && following(game, p)) return false
  const site = p.team === 'a'
    ? !game.device && spots(game).find(s => dist(p, s) < s.r - .25)
    : game.device && dist(p, game.device) < 2.28 &&
      visible(p.x, p.z, game.device.x, game.device.z, eye(p), .44) && game.device
  // Clear the guns off the wire before kneeling at it, while there is still time to.
  if (p.team === 'b' && site && !p.interact && site.remaining > RULES.unlink + 2.5 &&
      (game.time - p.lastHurt < 1 || (radio.report && game.time - radio.report.time < 1.2 && dist(radio.report, site) < 16))) {
    b.working = null
    return false
  }
  const rotate = b.called && site !== b.called && (!p.interact || p.interact < .5) &&
    game.remaining > holdSeconds(game) + dist(p, b.called) / 5 + 1.5
  if (!site || rotate || p.y > .08 || p.grounded === false) {
    b.working = null
    return false
  }
  const now = game.time
  // Yield to human teammates unless dropping our progress would lose the round.
  if (!p.interact && radio.deploy && radio.deploy.by !== p.id && now - radio.deploy.time < .15) return false
  if (p.team === 'b' && site.remaining < RULES.unlink * (1 - (p.interact || 0))) return false
  const human = game.players.find(q => q !== p && !q.bot && q.team === p.team && onObjective(game, q))
  const remaining = game.device?.remaining ?? game.remaining
  const mustFinish = human && p.interact > human.interact &&
    remaining <= (1 - human.interact) * holdSeconds(game) + .2
  if (human && !mustFinish) {
    b.working = null
    return false
  }
  const urgent = p.team === 'a' ? game.remaining < 6 : game.device.remaining < RULES.unlink + 1.5
  if (b.focus && !urgent && (p.team === 'b' ? p.interact < .7 : !wire(game).plant && (b.working == null || now - b.working < .8))) {
    b.working = null
    return false
  }
  if (site === b.called) acknowledge(game, p, b)
  b.working ??= now
  radio.deploy = { site, time: now, by: p.id }
  return true
}

// A player on the track at activation must leave it using live collision,
// before the cached graph's full swept-area exclusion can apply.
function leaveTrack(p, u) {
  if (free(p, p, .35) || !clearPath(p.x, p.z, p.x, p.z, .35)) return false
  let exit, limit = Infinity
  for (const n of navigation().nodes) {
    const d = dist(n, p)
    if (d < limit && clearPath(p.x, p.z, n.x, n.z, .35)) { limit = d; exit = n }
  }
  if (!exit) return false
  const turn = heading(p, exit) - p.yaw
  u.forward = Math.cos(turn)
  u.strafe = -Math.sin(turn)
  return true
}

// Caught in it: straight to the nearest node outside that no wall is in the way of.
function leaveFire(p, u) {
  let exit, limit = Infinity
  for (const n of navigation().nodes) {
    const d = dist(n, p)
    if (d < limit && !fires.some(f => inZone(f.wide, n)) && open(p, n, .36)) { limit = d; exit = n }
  }
  if (!exit) return false
  const turn = heading(p, exit) - u.yaw
  u.forward = Math.cos(turn)
  u.strafe = -Math.sin(turn)
  u.crouch = u.walk = false
  return true
}

export function nextStep(b, p, now, goal) {
  if (!goal || dist(goal, p) < .6) return null
  if (now >= b.check) {
    const stuck = b.last && b.moving && dist(p, b.last) < .33
    b.jams = stuck ? (b.jams || 0) + 1 : 0
    if (stuck) {
      const failed = b.route[0]
      b.route = []
      // Stuck twice running: the step he keeps choosing catches a corner. Go by another point first.
      const ways = b.jams > 1 && failed ? navigation().nodes.filter(n =>
        dist(n, p) > .6 && dist(n, failed) > .6 && open(p, n, .35)) : []
      if (ways.length) {
        const aside = nearestTo(ways, p)
        b.route = [point(aside), ...botRoute(aside, goal)]
      }
    }
    b.last = point(p)
    b.check = now + .72 + b.random() * .14
  }
  // A way planned before the fire, or from inside it, may run back through it.
  if (b.route.length && scorches(p, b.route[0])) b.route = []
  // The last leg goes to where he means to be now. A goal that has moved a little since the route was
  // planned would sit just out of reach while he rocked on the old end of it.
  if (b.route.length === 1 && dist(b.route[0], goal) > .01) {
    if (burning(goal)) {
      if (dist(p, b.route[0]) < .5) { b.waiting = true; return null }
    } else if (free(p, goal)) b.route[0] = point(goal)
    else if (dist(p, b.route[0]) < .3) b.route = []
  }
  if (!b.route.length || (dist(b.route.at(-1), goal) > .85 && !burning(goal))) {
    if (now < b.retryAt) return null
    // A place on fire is waited for from as near as the heat allows, not from wherever he stood.
    b.route = botRoute(p, burning(goal) ? nearestTo(navigation().anchors.filter(n => !fires.some(f => inZone(f.wide, n))), goal) : goal)
    // A contact may be on a raised prop or otherwise unreachable. Avoid
    // re-running A* at tick rate while waiting for the next observation.
    if (!b.route.length) b.retryAt = now + .25
  }
  while (b.route.length > 1 && free(p, b.route[1], .425)) b.route.shift()
  if (b.route.length > 1 && dist(p, b.route[0]) < .24 && free(p, b.route[1], .37)) b.route.shift()
  return b.route[0]
}

function aim(game, p, b, skill, waypoint, u, dt) {
  const now = game.time
  const focus = b.focus
  const memory = b.contact && now - b.contact.time < Math.min(skill.memory, 1.7) && b.contact
  const sound = b.sound && now - b.sound.time < 1.1 && b.sound
  let yaw = p.yaw, pitch = -.01, exact = null
  if (focus && now >= focus.ready - skill.reaction * .55) {
    // Use a sampled track and independent drift, never an unseen live position.
    const elapsed = (now - focus.time) * skill.accuracy
    const tracked = { x: focus.x + focus.vx * elapsed, z: focus.z + focus.vz * elapsed }
    const range = Math.max(.2, dist(p, tracked))
    if (now >= b.noiseAt) {
      b.noiseAt = now + .16 + b.random() * .22
      const wild = skill.error
      b.noiseX = (b.random() * 2 - 1) * wild
      b.noiseY = (b.random() * 2 - 1) * wild * .67
    }
    // The offset the server will add to the next bullet. Better bots pull against more of it.
    const kick = recoil({ gun: p.gun, bloom: p.bloom || 0, burst: now - p.lastShot > .35 ? 0 : p.burst })
    const loose = clamp(1 - (now - focus.ready) / skill.settle, 0, 1)
    yaw = heading(p, tracked) + b.noiseX - kick.yaw * skill.accuracy + (focus.off?.x || 0) * loose / range
    pitch = Math.atan2((b.head ? focus.top : focus.height - skill.drop) - eye(p), range) + b.noiseY - kick.pitch * skill.accuracy +
      (focus.off?.y || 0) * loose / range
    const man = owed(game, p, game.players.find(q => q.id === focus.id))
    const warn = man && warning(b, man, now, p.gun === 'coach' || p.gun === 'prism' ? 1 : 3)
    const wide = warn && past(p, man, now)
    if (wide) ({ yaw, pitch } = wide)
    if (now >= focus.ready && !(man && holding(man, range, now)) && p.ammo > 0 && !p.reload && p.cooldown <= 0 &&
        now >= b.pause && Math.abs(angle(yaw - p.yaw)) < .012 + .3 / range &&
        Math.abs(pitch - p.pitch) < .022 + .31 / range &&
        visible(p.x, p.z, tracked.x, tracked.z, eye(p), focus.height)) {
      if (b.burst <= 0) {
        // Only the sharp tiers go for the one-tap head.
        b.head = b.random() < (skill.accuracy - .45) * .8
        // Short bursts: longer only when he fills the sights.
        b.burst = range < 7 ? 5 + Math.floor(b.random() * 3) : range < 18 ? 3 + Math.floor(b.random() * 2) : 2
      }
      u.fire = true
      // A warning round goes exactly where it is meant to, not wherever the muzzle has got to.
      exact = wide
      b.burst--
      b.pause = now + skill.gap
      // Still shooting at him: no new warning until this man has left him alone for four seconds.
      if (man && b.warn?.id === man.id) b.warn.last = now
      if (warn) {
        // A beat after the warning, for him to answer it.
        if (!--warn.left) { b.burst = 0; b.pause = now + .6 }
      }
      if (!b.burst && !warn) {
        b.pause = now + .42 - .2 * skill.accuracy + .2 * b.random() + skill.gap
        // Peek: duck back behind near cover between bursts, then swing out again.
        if (skill.accuracy > .4 && range > 8 && b.random() < skill.accuracy * .7) {
          b.hide = findCover(p, focus, 2.6)
          b.peek = b.hide && point(p)
          b.hideUntil = b.pause
        }
      }
    }
  } else if (!focus && b.trade && now - b.trade.time < 1.8) {
    yaw = heading(p, b.trade)
  } else if (!focus && b.cutAt && now - b.cutAt < .5) {
    // He is at the wire: every gun swings onto it.
    yaw = heading(p, game.device)
    pitch = Math.atan2(.8 - eye(p), Math.max(1, dist(p, game.device)))
  } else if (memory && !focus) {
    yaw = heading(p, memory)
  } else if (sound && !focus) {
    yaw = heading(p, sound)
  } else if (waypoint && !focus) {
    yaw = heading(p, waypoint)
  } else if (!focus) {
    // Settled: hold one angle on the way in, with a slow check either side.
    if (!b.watch || dist(p, b.watch.from) > 1.5) {
      b.watch = { from: point(p), at: approach(p, spawns[p.team === 'a' ? 'b' : 'a'][0]) }
    }
    const guard = game.device && p.team === 'a' ? (game.foeTeam && b.eyes) || game.device : b.watch.at
    yaw = heading(p, guard) + Math.sin(now * .88 + b.slot) * (.62 - .4 * skill.accuracy)
  }
  const maxTurn = Math.max(0, dt) * skill.turn
  u.yaw = p.yaw + clamp(angle(yaw - p.yaw) * Math.min(1, dt * (7 + 13 * skill.accuracy)), -maxTurn, maxTurn)
  u.pitch = p.pitch + clamp((pitch - p.pitch) * Math.min(1, dt * 15), -maxTurn, maxTurn)
  if (exact) Object.assign(u, exact)
}

// Which way a man steps to get 1.6 m out of a person's view of the street ahead: a comrade there
// fills the screen. Null when he is clear of it, or no step is open to him.
function outOfView(game, p) {
  for (const q of game.players) {
    if (q === p || !q.alive || q.team !== p.team || (q.bot && q.level == null) || Math.abs(q.y - p.y) > 2) continue
    const x = p.x - q.x, z = p.z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw)
    const ahead = x * fx + z * fz, side = x * -fz + z * fx
    if (ahead < -.3 || ahead > 7 || Math.abs(side) >= 1.6) continue
    for (const way of side < 0 ? [-1, 1] : [1, -1]) {
      if (free(p, { x: p.x - fz * way * .6, z: p.z + fx * way * .6 }, .36)) return { x: -fz * way, z: fx * way }
    }
  }
  return null
}

// The distance each gun wants to fight at.
const RANGE = { coach: 5, gust: 8, pulse: 11, vector: 14, prism: 22 }
function steer(game, p, b, skill, waypoint, u, urgent) {
  const now = game.time
  let dx = 0, dz = 0
  if (waypoint) {
    const d = Math.max(.01, dist(waypoint, p))
    dx = (waypoint.x - p.x) / d
    dz = (waypoint.z - p.z) / d
    // Give runners room in lanes. Do not sidestep into a wall.
    let sx = dx, sz = dz
    for (const ally of game.players) {
      if (ally === p || !ally.alive || ally.team !== p.team) continue
      const distance = dist(p, ally)
      if (distance > 0 && distance < 1.6) {
        const w = (1.6 - distance) * .48 / distance
        sx += (p.x - ally.x) * w
        sz += (p.z - ally.z) * w
      }
    }
    if (free(p, { x: p.x + sx * .55, z: p.z + sz * .55 }, .41)) {
      dx = sx
      dz = sz
    }
  }
  const duck = !urgent && b.hide && now < b.hideUntil ? b.hide
    : !urgent && b.peek && now - b.hideUntil < .7 ? b.peek : null
  if (duck) {
    // Arrived means stay: handing back to the route here would rock on the spot.
    const d = dist(p, duck)
    dx = d > .3 ? (duck.x - p.x) / d : 0
    dz = d > .3 ? (duck.z - p.z) / d : 0
  } else if (b.focus && now >= b.focus.ready - .2 && !b.retreat && !urgent &&
      // `carry`: this near his site an attacker runs for it and shoots as he goes.
      !(wire(game).carry && p.team === 'a' && !game.device && dist(p, nearestTo(spots(game), p)) < wire(game).carry)) {
    if (now >= b.dodgeAt) {
      b.dodge = b.random() < .5 ? -1 : 1
      b.dodgeAt = now + .35 + b.random() * .45
    }
    const d = dist(b.focus, p)
    // Feet planted while the burst goes out, moving between bursts, and never planted at arm's length.
    const planted = (b.burst > 0 || now >= b.pause - .12) && d > 5.5
    const side = planted ? 0 : b.dodge
    const want = RANGE[p.gun] ?? 12
    const close = d < 4 ? -1 : d < want * .55 ? -.6 : d > want * 1.7 ? .45 : 0
    dx = Math.cos(u.yaw) * side - Math.sin(u.yaw) * close
    dz = -Math.sin(u.yaw) * side - Math.cos(u.yaw) * close
    if ((side || close) && !free(p, { x: p.x + dx * .64, z: p.z + dz * .64 }, .36)) {
      b.dodge *= -1
      dx = -Math.sin(u.yaw) * close
      dz = -Math.cos(u.yaw) * close
    }
    if (planted) { dx = dz = 0 }
    u.crouch = planted && d > 13 && skill.accuracy > .3 && b.crouchBias > .5
    u.walk = !planted && d > 14
  } else if (!waypoint && p.team === 'b' && skill.accuracy > .4) {
    u.crouch = b.crouchBias > .5
  }
  const aside = !urgent && outOfView(game, p)
  if (aside) {
    dx += aside.x * 1.5
    dz += aside.z * 1.5
  }
  // Near a known enemy, cross water and ice without a sound.
  if (game.level >= 5 && !urgent && !b.focus && b.contact && now - b.contact.time < 4 &&
      dist(p, b.contact) < 20 && loudGround(game, p)) u.crouch = true
  const n = Math.max(1, Math.hypot(dx, dz))
  u.forward = (-Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz) / n
  u.strafe = (Math.cos(u.yaw) * dx - Math.sin(u.yaw) * dz) / n
  b.moving = Math.abs(u.forward) + Math.abs(u.strafe) > .25
}

// Whether this bot asked to move on its last tick; the match check looks for stuck ones.
export const botMoving = (game, p) => !!matches.get(game)?.minds.get(p)?.moving

// Standing with no fight and short of where it means to be, or with nowhere to be.
export function botIdle(game, p) {
  const b = matches.get(game)?.minds.get(p)
  if (!b || b.focus || b.waiting) return null
  return !b.goal ? 'nogoal' : dist(p, b.goal) > 1.2 ? 'short' : null
}

// Where the lone man of the first night may set out from: out of sight, with a way to the one in the
// seat that comes into view ahead of him and far enough off to be watched coming. `any` loosens it.
export function loneStart(man, any = false) {
  const eyes = eye(man), seen = q => visible(man.x, man.z, q.x, q.z, eyes, 1.55)
  const off = q => Math.abs(angle(heading(man, q) - man.yaw))
  const [wide, near, far, unseen] = any ? [.85, 9, 26, 22] : [.55, 12, 21, 8]
  let best = null, score = Infinity
  for (const n of navigation().nodes) {
    const d = dist(man, n)
    if (d < 10 || d > 32 || off(n) > 1.2 || seen(n) || visible(man.x, man.z, n.x, n.z, eyes, 1.75)) continue
    let from = n, hidden = 0
    search: for (const to of botRoute(n, man)) {
      const length = dist(from, to)
      for (let s = .5; s < length; s += .5) {
        const q = { x: from.x + (to.x - from.x) * s / length, z: from.z + (to.z - from.z) * s / length }
        if (!seen(q)) { hidden += .5; continue }
        // A few metres unseen first, so that boots come before the man, and far enough to be watched in.
        const range = dist(man, q), side = off(q), cost = Math.abs(hidden - 3) * .5 + side * 5 + Math.abs(range - 17) * .35
        if (side <= wide && range >= near && range <= far && hidden <= unseen && cost < score) { score = cost; best = n }
        break search
      }
      from = to
    }
  }
  return best && point(best)
}

// He runs while he is out of sight (that is the footfall), walks once he is close, stops, takes his
// time over each shot and shifts his feet after it, and when he is hit he is put off his aim.
function comeAt(game, p, b, u, dt) {
  const v = game.visit, man = leader(game), now = game.time
  const d = dist(p, man), seen = visible(p.x, p.z, man.x, man.z, eye(p), eye(man) - .2)
  const hurt = now - p.lastHurt < .5
  const way = seen && d <= LONE.stop ? null : nextStep(b, p, now, man)
  const turn = 5 * dt
  u.yaw = p.yaw + clamp(angle(heading(p, seen || !way ? man : way) - p.yaw), -turn, turn)
  u.pitch = p.pitch + clamp(Math.atan2(eye(man) - .45 - eye(p), Math.max(1, d)) - p.pitch, -turn, turn)
  let dx = 0, dz = 0
  if (way) {
    const length = Math.max(.01, dist(p, way))
    dx = (way.x - p.x) / length
    dz = (way.z - p.z) / length
    u.walk = seen && d < 14
  } else if (now < v.shift || hurt) {
    dx = Math.cos(u.yaw) * v.side
    dz = -Math.sin(u.yaw) * v.side
    if (!free(p, { x: p.x + dx * .6, z: p.z + dz * .6 }, .4)) { v.side = -v.side; dx = dz = 0 }
  }
  u.forward = -Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz
  u.strafe = Math.cos(u.yaw) * dx - Math.sin(u.yaw) * dz
  b.moving = !!(dx || dz)
  b.focus = null
  b.goal = point(man)
  if (hurt) v.next = Math.max(v.next ?? 0, now + .5)
  else if (v.arrived != null && seen && now >= v.next && now >= v.shift + .25 &&
      Math.abs(angle(heading(p, man) - u.yaw)) < .08) {
    u.yaw += (b.random() - .5) * .07
    u.pitch += (b.random() - .5) * .05
    const owes = owed(game, p, man), warn = owes && warning(b, man, now, 1)
    if (warn) {
      Object.assign(u, past(p, man, now))
      warn.left--
    }
    if (owes && b.warn?.id === man.id) b.warn.last = now
    u.fire = !(owes && holding(man, d, now))
    Object.assign(v, { next: now + LONE.gap, shift: now + .45, side: b.random() < .5 ? -1 : 1 })
  }
  return u
}

// Gun down, straight back the way he came.
function walkHome(game, p, b, u, dt) {
  const waypoint = nextStep(b, p, game.time, spawns[p.team][0])
  b.goal = spawns[p.team][0]
  b.focus = null
  b.moving = !!waypoint
  if (!waypoint) return u
  const turn = BOT_LEVELS[4].turn * dt
  u.yaw = p.yaw + clamp(angle(heading(p, waypoint) - p.yaw), -turn, turn)
  u.pitch = p.pitch + clamp(-.3 - p.pitch, -turn, turn)
  const d = Math.max(.01, dist(p, waypoint)), dx = (waypoint.x - p.x) / d, dz = (waypoint.z - p.z) / d
  u.forward = -Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz
  u.strafe = Math.cos(u.yaw) * dx - Math.sin(u.yaw) * dz
  u.walk = true
  return u
}

// The avenue while the lamps are up or about to be: nobody wants to be standing in it.
const litGround = game => game.city?.lamps?.soon ? CHANGES[game.map].find(c => c.kind === 'dark')?.zone : null

// From round a set wire the men say who comes, and where each of them has taken post.
function callOut(game, p, b, radio) {
  if (radio.wire !== game.device) Object.assign(radio, { wire: game.device, seen: new Set(), manned: new Set() })
  const foe = b.focus && game.players.find(q => q.id === b.focus.id)
  if (foe && !radio.seen.has(foe.id)) {
    const name = placeName(foe)
    if (guardCall(game, p, radio.seen.size % 2 ? 'Another one, by ' + name + '!' : 'They are coming by ' + name + '!')) radio.seen.add(foe.id)
  } else if (!foe && b.post && b.eyes && dist(p, b.post) < 1.6) {
    const name = placeName(b.eyes)
    if (!radio.manned.has(name) && !radio.manned.has(p.id) && guardCall(game, p, 'I have the ' + name + ' side.')) radio.manned.add(name).add(p.id)
  }
}

export function botInput(game, p, dt) {
  const u = {
    forward: 0, strafe: 0, yaw: p.yaw, pitch: p.pitch,
    fire: false, reload: false, interact: false, crouch: false, walk: false, slot: 0,
  }
  if (!p.alive || game.phase !== 'live') return u
  // p.level is for the balance script, which plays the human's seat at a fixed skill.
  // A level between two steps is a squad with some of each.
  const level = p.level ?? (p.team === game.foeTeam ? game.foeLevel : game.level), under = Math.floor(level)
  const skill = BOT_LEVELS[clamp(under + ((p.index ?? 0) < Math.round((level - under) * 5) ? 1 : 0) - 1, 0, 9)]
  const [b, radio, elapsed] = squadFor(game, p)
  const now = game.time
  // The clock moves the one site that can send: the plan moves with it.
  if (game.deed?.rule === 'clock' && radio.main && radio.main.id !== game.site) {
    radio.main = spots(game)[0]
    radio.deploy = null
    b.think = 0
  }
  const layout = trackState()
  fires = blaze(game)
  if (b.layout !== layout || b.boxes !== boxes || b.fires !== fires.length) {
    b.layout = layout
    b.boxes = boxes
    b.fires = fires.length
    b.route = []
    b.post = b.watch = b.hide = b.peek = null
    b.think = b.retryAt = 0
  }
  if (layout === 1 && leaveTrack(p, u)) return u
  b.waiting = false
  if (game.visit && !game.visit.done && game.visit.id === p.id && leader(game)?.alive) return comeAt(game, p, b, u, dt)
  if (game.leaving) {
    if (game.leaving.id === p.id) return walkHome(game, p, b, u, dt)
    // Nobody shoots him for him: that is the player's to decide.
    if (b.focus?.id === game.leaving.id) b.focus = null
    if (b.contact?.id === game.leaving.id) b.contact = null
  }
  // The night's own rule (night-rules.js): what both sides do about it.
  const deed = deedBot(game, p)
  if (deed?.leave) return walkHome(game, p, b, u, dt)
  if (deed?.wait) {
    // Gun down, watching them come.
    b.moving = false
    b.focus = null
    u.pitch = p.pitch + clamp(-.5 - p.pitch, -dt * 3, dt * 3)
    return u
  }
  if (deed?.interact) {
    b.moving = false
    u.interact = true
    return u
  }
  if (game.horned && !b.horned) {
    b.horned = true
    b.think = 0
  }
  hearTrade(game, p, b, skill)
  if (now >= b.scan) perceive(game, p, b, radio, skill)
  if (p.team === 'a' && game.device && dist(p, game.device) < 45 &&
      game.players.some(q => q.team === 'b' && q.alive && cutting(q) && q.interact > .04)) {
    if (!b.cutAt || now - b.cutAt > 1) b.think = 0
    b.cutAt = now
  }
  hearCall(game, p, b, skill, elapsed)
  const sent = hunting(game, p)
  if (sent && b.sent !== game.hunt.at) {
    b.sent = game.hunt.at
    b.think = 0
  }
  if (operate(game, p, b, radio)) {
    b.moving = false
    u.interact = true
    return u
  }
  const urgent = deadlineTarget(game, p, b.called, p.team === 'b' && !!game.device && defence(game, radio).save)
  // Shot from somewhere unseen: get behind something instead of standing there.
  if (!b.focus && !urgent && !sent && skill.accuracy > .2 && now - p.lastHurt < .1 && b.sound && now - b.sound.time < .5 &&
      !(b.hide && now < b.hideUntil)) {
    b.hide = findCover(p, { ...b.sound, height: 1.4 }, 5)
    b.peek = null
    b.hideUntil = now + 1.3
  }
  const change = !urgent && !sent && chooseChange(game, p, b, radio, skill, elapsed)
  if (change && work(p, b, skill, change, u, dt, now)) {
    b.moving = false
    return u
  }
  const panel = sent ? null : choosePanel(game, p, b, radio, skill, elapsed)
  if (panel !== b.panel) {
    b.panel = panel
    b.think = 0
    b.route = []
  }
  if (urgent) {
    b.retreat = null
    b.goal = urgent
    b.think = 0
  } else if (change) {
    // A wheel or lever: walk up to it first.
    b.goal = point(change.trigger.hold)
  } else if (panel) {
    b.goal = { x: panel.x, z: panel.z + panel.side }
    b.entry = Math.max(1, b.entry)
    if (tramControl(p) === panel) {
      const turn = skill.turn * dt
      u.yaw += clamp(angle(heading(p, panel) - p.yaw), -turn, turn)
      u.pitch += clamp(-.21 - p.pitch, -turn, turn)
      b.moving = false
      u.interact = true
      return u
    }
  } else if (now >= b.think || !!game.device !== b.planted) {
    b.planted = !!game.device
    const next = decide(game, p, b, radio, skill, elapsed)
    // Two calls pulling opposite ways would rock him on the spot: having turned, he carries on a while.
    if (next === game.device || !(b.was && dist(next, b.was) < 2 && now - b.turned < 2)) {
      if (b.goal && dist(next, b.goal) > 2) {
        b.was = point(b.goal)
        b.turned = now
      }
      b.goal = next
    }
    // A blurred report or a sound can fall inside a wall, and no route ends there: go as near as one can.
    if (!free(b.goal, b.goal, .35)) b.goal = nearAnchor(b.goal.x, b.goal.z)
  }
  // The wire is being cut and this post cannot see it: go and look.
  if (b.cutAt && now - b.cutAt < .5 && !b.focus && game.device &&
      !visible(p.x, p.z, game.device.x, game.device.z, eye(p), .44)) b.goal = point(game.device)
  if (deed?.goal && !urgent && !(deed.soft && b.focus)) b.goal = point(deed.goal)
  // Lamps: get off the avenue if caught on it, otherwise wait at its edge for the dark.
  const lit = !urgent && !sent && !deed?.goal && !b.focus && !(game.device && p.team === 'b') && litGround(game)
  if (lit && inZone(lit, p)) {
    b.shelter ??= nearestTo(navigation().anchors.filter(n => !inZone(lit, n)), p)
    b.goal = b.shelter
  } else b.shelter = null
  let waypoint = nextStep(b, p, now, b.goal)
  if (lit && waypoint && !inZone(lit, p)) {
    const step = Math.min(1, 1.5 / Math.max(.01, dist(p, waypoint)))
    if (inZone(lit, { x: p.x + (waypoint.x - p.x) * step, z: p.z + (waypoint.z - p.z) * step })) {
      waypoint = null
      b.waiting = true
    }
  }
  if (game.foeTeam && game.device && p.team === 'a') callOut(game, p, b, radio)
  aim(game, p, b, skill, waypoint, u, dt)
  // The seat's stand-in has a job of the night to do: he walks to it, shooting as he goes, as a person would.
  steer(game, p, b, skill, waypoint, u, urgent || (p.level != null && !!deed?.goal && !deed.soft))
  // Run out of the start, then creep once into contested ground. A radio call is urgent.
  if (!urgent && !sent && !b.focus && !b.called && !game.device && !game.horned && elapsed < (wire(game).creep ?? skill.creep) && advanced(p) > CONTESTED &&
      !following(game, p)) u.walk = true
  if (burning(p)) b.moving = leaveFire(p, u)
  if (deed?.walk && !urgent && !sent) u.walk = true
  if (!burning(p) && deed?.stand && !urgent) {
    u.forward = u.strafe = 0
    b.moving = false
  }
  const backup = p.inventory?.pulse
  if (p.gun !== 'pulse' && !p.ammo && !p.reserve && (backup?.ammo || backup?.reserve)) u.slot = 2
  const low = p.ammo <= GEAR[p.gun].mag * .34
  const safe = !b.focus && (!b.contact || now - b.contact.time > 1.2)
  u.reload = !p.reload && p.reserve > 0 && (!p.ammo || (low && safe))
  return u
}
