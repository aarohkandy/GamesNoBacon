// Parallax's server-side players only know their own squad, the uplink state,
// and contacts acquired through sight, sound, or a delayed teammate report.
import { bounds, mapId, nav, relayShutter, sites, spawns } from './arena.js'
import { clearPath, visible } from './physics.js'
import { GEAR } from './gear.js'
import { canActivatePower, inPowerField, jumpBoost, powerSites } from './power.js'

const names = ['Rookie', 'Cadet', 'Patrol', 'Scout', 'Regular', 'Specialist', 'Veteran', 'Elite', 'Ace', 'Tempest']
// Small changes to individual ability compound across a five-player side.
// Narrow the spacing around Regular so adjacent tiers stay competitive.
const ability = [0, .217, .288, .349, 4 / 9, .49, .533, .591, .645, 1]
export const BOT_LEVELS = names.map((name, i) => {
  const t = ability[i]
  return Object.freeze({
    name,
    reaction: .78 - .595 * t,
    scan: .25 - .184 * t,
    decision: .97 - .76 * t,
    memory: 1.25 + 4.25 * t,
    error: .073 - .065 * t,
    turn: 2.15 + 4.45 * t,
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
const free = (a, b, r = .45) => clearPath(a.x, a.z, b.x, b.z, r)
const eye = p => (p.y || 0) + (p.crouch ? 1.02 : 1.55)
const point = ({ x, z }) => ({ x, z })

// Build once per layout. Designer anchors preserve narrow doorways. The grid
// supplies cover positions and short detours when someone leaves the main lane.
const graphs = new WeakMap()
function navigation() {
  if (graphs.has(nav)) return graphs.get(nav)
  const nodes = []
  function add(p) {
    if (free(p, p) && !nodes.some(n => Math.abs(n.x - p.x) < .25 && Math.abs(n.z - p.z) < .25)) {
      nodes.push({ ...point(p), id: nodes.length, links: [] })
    }
  }
  for (const p of [...nav, ...sites, ...spawns.a, ...spawns.b]) add(p)
  // A support pier pinches the east alley. The regular grid falls just
  // outside its walkable centre, leaving the club's north landing isolated.
  if (mapId === 'ridge') add({ x: 31.2, z: -10.2 })
  for (let x = bounds.minX + 1.5; x < bounds.maxX; x += 2.5) {
    for (let z = bounds.minZ + 1.5; z < bounds.maxZ; z += 2.5) add({ x, z })
  }
  for (const a of nodes) {
    for (let i = a.id + 1; i < nodes.length; i++) {
      const b = nodes[i]
      if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue
      const d = dist(a, b)
      if (d <= 6 && free(a, b)) {
        a.links.push({ to: b, d })
        b.links.push({ to: a, d })
      }
    }
  }
  graphs.set(nav, nodes)
  return nodes
}

function nearest(p) {
  const nodes = navigation()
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
      if (cost >= (g.get(next) ?? Infinity)) continue
      parent.set(next, node)
      g.set(next, cost)
      if (!open.includes(next)) open.push(next)
    }
  }
  return []
}

// Each route joins the normal street graph at both ends. Only the two turns
// and the stair centreline are authored. Aim midway between the first riser
// and the end wall so the bot can approach from either angle.
const upperRoutes = {
  cape: {
    site: 'A', top: 3.04, overlook: { x: -31.12, y: 4.44, z: 4.1 },
    cover: { b: { x: -29.5, z: -23 } }, path: [
      { x: -32.65, z: 17.61 }, { x: -34.8, z: 17.61 },
      { x: -34.8, z: -6.58 }, { x: -32.45, z: -6.58 },
    ],
  },
  ridge: {
    site: 'B', top: 2.73, overlook: { x: 26.82, y: 4.13, z: -4.52 },
    cover: { a: { x: 22, z: 26.8 } }, path: [
      { x: 32, z: 2.725 }, { x: 34.66, z: 2.725 },
      { x: 34.66, z: -16.29 }, { x: 32, z: -16.29 },
    ],
  },
}

function upperPlan(p, time, towardSouth, joining = false) {
  const path = upperRoutes[mapId].path.slice()
  if (towardSouth) path.reverse()
  const cover = upperRoutes[mapId].cover[p.team]
  return { path, cover, index: joining ? 2 : 0, check: time + 1, last: point(p), leaving: joining }
}

// Slots are stable even after a squadmate is eliminated. Each squad has an
// independent radio, so a sighting never leaks across teams.
const roles = ['runner', 'inside', 'flank', 'support', 'scout']
const matches = new WeakMap()
function squadFor(game, p) {
  let state = matches.get(game)
  if (!state || state.round !== game.round || state.map !== mapId || game.time < state.start) {
    // Derive one shared opening per round, independent of player update order
    // and the match RNG stream used by equipment and scoring.
    let plan = (game.seed ?? 1) ^ Math.imul(game.round, 0x9e3779b9)
    plan = Math.imul(plan ^ (plan >>> 16), 0x7feb352d)
    plan = Math.imul(plan ^ (plan >>> 15), 0x846ca68b)
    plan = (plan ^ (plan >>> 16)) >>> 0
    state = {
      round: game.round, start: game.time, map: mapId, minds: new WeakMap(), plan,
      a: { rotation: (plan >>> 2) % 5, main: sites[plan % sites.length] },
      b: { rotation: (plan >>> 8) % 5 },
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
      random, slot, nav, scan: 0, think: 0, route: [], memory: new Map(),
      pause: 0, burst: 0, noiseAt: 0, dodgeAt: 0, dodge: 1, check: 0,
      buddy: random(), crouchBias: random(), role: roles[slot], entry: 0,
    }
    // Use the same squad assignment as the main planner. No extra random
    // draw, and never divert a replacement bot joining away from spawn.
    if (b.role === 'flank' && !game.device && game.time - state.start < 1 && dist(p, spawns[p.team][0]) < 9) {
      const assigned = p.team === 'a' ? state.a.main : sites[(slot + game.round) % sites.length]
      if (upperRoutes[mapId].site === assigned.id) {
        b.flank = upperPlan(p, game.time, p.team === 'b')
        // Rotate the exposed lift approach with the covered stair climb.
        if (mapId === 'cape' && p.team === 'a' && (state.plan & 0x2000) && game.power) {
          b.flank.pad = powerSites.cape
        }
      }
    }
    state.minds.set(p, b)
  } else if (b.nav !== nav) {
    // The Relay changes routes and cover mid-round. Keep contacts, squad
    // assignments and stair progress, but replan on this bot's next tick.
    b.nav = nav
    b.route = []
    b.last = b.goal = b.post = b.retreat = null
    b.check = b.retryAt = b.think = 0
    state[p.team].posts?.delete(p.id)
  }
  return [b, state[p.team], game.time - state.start]
}

function perceive(game, p, b, radio, skill) {
  const now = game.time
  b.scan = now + skill.scan * (.8 + .4 * b.random())
  let best = null, bestScore = Infinity
  const sourceY = eye(p)
  for (const foe of game.players) {
    if (foe.team === p.team || !foe.alive) continue
    const d = dist(p, foe)
    const previous = b.memory.get(foe.id)
    const recent = previous && now - previous.time < .55
    const heard = now - foe.lastShot < .35 && d < skill.hearing
    const footsteps = !foe.walk && !foe.crouch && d < skill.hearing * .32 &&
      Math.hypot(foe.vx, foe.vz) > 3.4 && (!b.sound || now - b.sound.time > .38)
    if ((heard && (!b.sound || b.sound.time < foe.lastShot)) || footsteps) {
      // Hearing draws attention to a general direction, including around corners.
      b.sound = { x: foe.x + (b.random() - .5) * 4, z: foe.z + (b.random() - .5) * 4, time: now }
    }
    const halfArc = Math.min(Math.PI * .45, skill.fov + (recent ? .11 : 0))
    if (Math.abs(angle(heading(p, foe) - p.yaw)) > halfArc) continue
    const top = eye(foe)
    if (!visible(p.x, p.z, foe.x, foe.z, sourceY, top)) continue
    const chest = top - (foe.crouch ? .22 : .31)
    const height = visible(p.x, p.z, foe.x, foe.z, sourceY, chest) ? chest : top
    const elapsed = recent ? Math.max(.04, now - previous.time) : 1
    const record = {
      ...point(foe), height, time: now, id: foe.id,
      ready: recent ? previous.ready : now + skill.reaction * (.87 + .28 * b.random()),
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

const nearestTo = (list, goal) => list.reduce((a, b) => dist(a, goal) < dist(b, goal) ? a : b)
const nearAnchor = (x, z) => nearestTo(nav, { x, z })
// Locate lane entrances in the active map's own anchor set. The outer
// approaches line up with their site and the central route joins both bases.
function lane(depth, flank = null) {
  const from = spawns.a[0], to = spawns.b[0]
  const x = flank ? flank.x : from.x + (to.x - from.x) * depth
  return nearAnchor(x, from.z + (to.z - from.z) * depth)
}

function entryRoute(role, site) {
  switch (role) {
    case 'flank': return [nearAnchor(Math.sign(site.x) * 32, 12)]
    case 'inside': return [lane(.22), nearAnchor(site.x * .3, -1)]
    case 'support': return [lane(.22), nearAnchor(site.x * .68, 9)]
    default: return [lane(.055, site)]
  }
}

function holdPosition(site, slot, attacking) {
  // Watch different approaches from the service alley, cargo and side arches.
  const direction = site.x < 0 ? -1 : 1
  const offsets = attacking
    ? [[5, -4], [-4, 3], [3, 2], [-8, 3], [0, -6]]
    : [[4, -2], [-4, 3], [-9, 3], [3, -6], [-2, -4]]
  const [dx, dz] = offsets[slot % offsets.length]
  return nearAnchor(site.x + dx * direction, site.z + dz)
}

// Pick a place that actually overlooks this placement, not just the site centre.
function watchPosition(device, preferred, previous, posts) {
  let post = preferred, best = Infinity
  for (const n of navigation()) {
    const d = dist(n, device)
    if (d < 3 || d > 10 || (previous && dist(n, previous) < 4)) continue
    const crowded = posts.some(other => dist(n, other) < 2.4)
    const score = dist(n, preferred) + .22 * Math.abs(6 - d) + (crowded ? 8 : 0)
    if (score < best && visible(n.x, n.z, device.x, device.z, 1.55, .44)) {
      best = score
      post = n
    }
  }
  return post
}

function findCover(p, target) {
  let best = null, limit = 8
  for (const n of navigation()) {
    const d = dist(p, n)
    if (d < limit && free(p, n, .37) && !visible(n.x, n.z, target.x, target.z, 1.25, target.height)) {
      best = n
      limit = d
    }
  }
  return best
}

function decide(game, p, b, radio, skill, elapsed) {
  const now = game.time
  b.think = now + skill.decision * (.78 + .48 * b.random())
  b.retreat = null
  if (b.focus && (p.reload > 0 || !p.ammo || p.hp < 30) && b.random() < .45 + skill.accuracy * .55) {
    b.retreat = findCover(p, b.focus)
    if (b.retreat) return b.retreat
  }
  const allies = game.players.filter(q => q.team === p.team && q.alive)
  const helping = allies.find(q => !q.bot && q.interact > 0 && q.action !== 'power')
  if (helping && !game.device) {
    radio.deploy = { site: nearestTo(sites, helping), time: now, by: helping.id }
  }
  if (!b.focus && b.role === 'support' && !helping && game.remaining > 12) {
    const injured = allies.find(q => q !== p && now - q.lastHurt > skill.scan &&
      now - q.lastHurt < skill.memory && dist(p, q) > 4 && dist(p, q) < 28 &&
      (!game.device || dist(q, game.device) < 10))
    if (injured) return nearAnchor(injured.x, injured.z)
  }
  const report = radio.report
  const help = report && report.by !== p.id && b.buddy < skill.teamwork &&
    now - report.time < skill.memory && now - report.time > skill.scan
  if (game.device) {
    const site = sites.find(s => s.id === game.device.site) || nearestTo(sites, game.device)
    if (p.team === 'b' && !helping) {
      // A nearby human might be covering the approach, not unlinking.
      const closest = nearestTo(allies.filter(q => q.bot), game.device)
      if (closest === p || game.device.remaining < 10 || dist(closest, game.device) > 7) return game.device
    }
    if (help && dist(report, site) < 11 && dist(report, p) > 5) return report
    const guard = holdPosition(site, b.slot, p.team === 'a')
    if (p.team === 'b') return guard
    // Hold the central sightlines. Mobile roles periodically change angle,
    // leaving a gap between occupied posts and keeping the signal in view.
    const mobile = b.role === 'scout' || (b.role === 'flank' && skill.accuracy > .3)
    if (!b.post || (mobile && now >= b.rotateAt && !b.focus && game.device.remaining > 6)) {
      radio.posts ??= new Map()
      radio.posts.delete(p.id)
      b.post = watchPosition(game.device, guard, b.post, [...radio.posts.values()])
      radio.posts.set(p.id, b.post)
      b.rotateAt = now + (b.role === 'scout' ? 6 : 9) + b.random()
    }
    return b.post
  }
  if (p.team === 'b') {
    const assigned = sites[(b.slot + (game.round % 2)) % sites.length]
    const last = b.contact && now - b.contact.time < skill.memory ? b.contact : help ? report : null
    if (last && dist(p, last) > 4 && (b.slot >= 2 || dist(last, assigned) < 15 || allies.length < 3)) return last
    if (b.role === 'scout' && elapsed < 17) return lane(.64)
    if (allies.length === 1 && elapsed > 25) return holdPosition(sites[Math.floor(elapsed / 12) % 2], 0, false)
    return holdPosition(assigned, Math.floor(b.slot / 2), false)
  }

  const main = radio.main
  // The outer pair advances along the quay, two use the centre and one
  // pressures the other site. An ally entering a site calls the rest in.
  const regroup = radio.deploy && now - radio.deploy.time < 6
  const site = regroup ? radio.deploy.site :
    (b.role === 'scout' && allies.length > 2 && elapsed < 16 ? sites.find(s => s !== main) : main)
  if (!regroup && elapsed < 14 && game.remaining > 16) {
    const entry = entryRoute(b.role, site)
    while (b.entry < entry.length && dist(p, entry[b.entry]) < 2.5) b.entry++
    if (b.entry < entry.length) return entry[b.entry]
  }
  if (regroup && radio.deploy.by !== p.id && dist(p, site) < 8) return holdPosition(site, b.slot, true)
  if (help && dist(report, site) < 10 && dist(p, report) > 9 && b.role === 'support') return report
  return site
}

function operate(game, p, b, radio) {
  const site = p.team === 'a'
    ? !game.device && sites.find(s => dist(p, s) < s.r - .25)
    : game.device && dist(p, game.device) < 2.28 &&
      visible(p.x, p.z, game.device.x, game.device.z, eye(p), .44) && game.device
  if (!site || p.y > .08 || p.grounded === false) {
    b.working = null
    return false
  }
  const now = game.time
  // Only one teammate works a terminal. Others provide cover instead.
  if (radio.deploy && radio.deploy.by !== p.id && now - radio.deploy.time < .15) return false
  if (game.players.some(q => !q.bot && q.alive && q.team === p.team && q.interact > 0 && q.action !== 'power')) {
    b.working = null
    return false
  }
  const urgent = p.team === 'a' ? game.remaining < 6 : game.device.remaining < 7
  if (b.focus && !urgent && (b.working == null || now - b.working < .8)) {
    b.working = null
    return false
  }
  b.working ??= now
  radio.deploy = { site, time: now, by: p.id }
  return true
}

function nextStep(b, p, now, goal) {
  if (!goal || dist(goal, p) < .6) return null
  if (now >= b.check) {
    const stuck = b.last && b.moving && dist(p, b.last) < .33
    if (stuck) b.route = []
    b.last = point(p)
    b.check = now + .72 + b.random() * .14
  }
  if (!b.route.length || dist(b.route.at(-1), goal) > .85) {
    if (now < b.retryAt) return null
    b.route = botRoute(p, goal)
    // A contact may be on a raised prop or otherwise unreachable. Avoid
    // re-running A* at tick rate while waiting for the next observation.
    if (!b.route.length) b.retryAt = now + .25
  }
  while (b.route.length > 1 && free(p, b.route[1], .425)) b.route.shift()
  if (b.route.length > 1 && dist(p, b.route[0]) < .24 && free(p, b.route[1], .37)) b.route.shift()
  return b.route[0]
}

function upperStep(game, p, b, radio, elapsed) {
  const f = b.flank, now = game.time
  const stop = () => {
    b.flank = null
    b.route = []
    b.retryAt = b.think = 0
    b.entry = 1 // Do not double back to the ordinary ground entrance.
  }
  const stalled = now >= f.check && dist(p, f.last) < .48
  if (now >= f.check) {
    f.last = point(p)
    f.check = now + 1
  }
  const report = radio.report
  // A glimpse across the central avenue is not a reason to abandon cover.
  // The bot still aims and fires normally while closing on the flank.
  const assist = report && now - report.time < .8 && dist(p, report) < 7
  const threatened = b.focus && (dist(p, b.focus) < 7.5 || now - p.lastHurt < 1)
  const alarm = game.device || threatened || assist || stalled || game.remaining < 16
  if (!f.index) {
    if (alarm || elapsed > 13) return stop()
    if (f.cover && dist(p, f.cover) > 1.2) return nextStep(b, p, now, f.cover)
    f.cover = null
    if (f.pad && !game.power.used && dist(p, f.pad) > .61) return nextStep(b, p, now, f.pad)
    f.pad = null
    if (dist(p, f.path[0]) > .61) return nextStep(b, p, now, f.path[0])
    f.index = 1
  }
  // A healthy climber already over halfway up can take the lip for one
  // burst. Low health, a link or a blocked stair still calls for an exit.
  if (threatened && !f.leaving && !game.device && game.remaining > 16 && !stalled &&
      f.index === 2 && dist(p, f.path[1]) < 9 && p.hp > 50 && !p.reload && p.y > 1.5) {
    if (p.y < upperRoutes[mapId].top) return f.path[2]
    f.holdUntil ??= now + .85
    if (now < f.holdUntil) {
      f.check = now + 1
      return null
    }
  }
  // The 2D planner cannot route from a riser. On an interruption, clear
  // the nearest landing first. Perception, aiming and firing remain live.
  if (alarm && !f.leaving) {
    f.leaving = true
    if (f.index === 1 || (f.index === 2 && dist(p, f.path[1]) < dist(p, f.path[2]))) {
      f.path.reverse()
      if (f.index === 1) f.index = 3
    }
  }
  if (dist(p, f.path[f.index]) < .32) f.index++
  if (f.index === f.path.length || (stalled && !p.y && free(p, p, .36))) return stop()
  return f.path[f.index]
}

// Scan a fixed, visible architectural feature on a staggered patrol rhythm.
// Opponents must still enter the ordinary view cone and pass reaction delay.
function checkOverlook(game, p, b) {
  const post = upperRoutes[mapId].overlook
  if (p.y > .4 || game.device?.remaining < 10 || (game.time + b.slot * 1.17) % 5.6 > 1.55 ||
      dist(p, post) > 15 || !visible(p.x, p.z, post.x, post.z, eye(p), post.y)) return null
  return post
}

function aim(game, p, b, skill, waypoint, u, dt) {
  const now = game.time
  const focus = b.focus
  const memory = b.contact && now - b.contact.time < Math.min(skill.memory, 1.7) && b.contact
  const sound = b.sound && now - b.sound.time < 1.1 && b.sound
  const watch = !focus && !memory && !sound && checkOverlook(game, p, b)
  let yaw = p.yaw, pitch = -.01
  if (focus && now >= focus.ready - skill.reaction * .55) {
    // Use a sampled track and independent drift, never an unseen live position.
    const elapsed = (now - focus.time) * skill.accuracy
    const tracked = { x: focus.x + focus.vx * elapsed, z: focus.z + focus.vz * elapsed }
    const range = Math.max(.2, dist(p, tracked))
    if (now >= b.noiseAt) {
      b.noiseAt = now + .16 + b.random() * .22
      b.noiseX = (b.random() * 2 - 1) * skill.error
      b.noiseY = (b.random() * 2 - 1) * skill.error * .67
    }
    yaw = heading(p, tracked) + b.noiseX
    pitch = Math.atan2(focus.height - eye(p), range) + b.noiseY
    if (now >= focus.ready && p.ammo > 0 && !p.reload && p.cooldown <= 0 &&
        now >= b.pause && Math.abs(angle(yaw - p.yaw)) < .012 + .3 / range &&
        Math.abs(pitch - p.pitch) < .022 + .31 / range &&
        visible(p.x, p.z, tracked.x, tracked.z, eye(p), focus.height)) {
      if (b.burst <= 0) {
        b.burst = range < 11 ? 5 + Math.floor(b.random() * 4) : 2 + Math.floor(b.random() * 3)
      }
      u.fire = true
      b.burst--
      if (!b.burst) b.pause = now + .56 - .34 * skill.accuracy + .17 * b.random()
    }
  } else if (memory && !focus) {
    yaw = heading(p, memory)
  } else if (sound && !focus) {
    yaw = heading(p, sound)
  } else if (watch) {
    yaw = heading(p, watch)
    pitch = Math.atan2(watch.y - eye(p), dist(p, watch))
  } else if (waypoint && !focus) {
    yaw = heading(p, waypoint)
  } else if (!focus) {
    const guard = game.device && p.team === 'a' ? game.device : spawns[p.team === 'a' ? 'b' : 'a'][0]
    yaw = heading(p, guard) + Math.sin(now * .88 + b.slot) * .76
  }
  const maxTurn = Math.max(0, dt) * skill.turn
  u.yaw = p.yaw + clamp(angle(yaw - p.yaw) * Math.min(1, dt * (7 + 13 * skill.accuracy)), -maxTurn, maxTurn)
  u.pitch = p.pitch + clamp((pitch - p.pitch) * Math.min(1, dt * 15), -maxTurn, maxTurn)
}

function steer(game, p, b, skill, waypoint, u) {
  const now = game.time
  // Walking straight through a narrow landing takes precedence over the
  // usual sidestep. Still turn and fire independently at visible contacts.
  if (b.flank?.index) {
    if (!waypoint) return
    const turn = heading(p, waypoint) - u.yaw
    u.forward = Math.cos(turn)
    u.strafe = -Math.sin(turn)
    b.moving = true
    return
  }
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
  const urgent = game.device && p.team === 'b' && game.device.remaining < 9
  if (b.focus && now >= b.focus.ready && !b.retreat && !urgent) {
    if (now >= b.dodgeAt) {
      b.dodge = b.random() < .5 ? -1 : 1
      b.dodgeAt = now + .5 + b.random() * .82
      b.stand = b.random() > .27 + .58 * skill.accuracy
    }
    const d = dist(b.focus, p)
    const side = b.stand ? 0 : b.dodge
    const close = d < 3 ? -.4 : d > 20 ? .32 : 0
    dx = Math.cos(u.yaw) * side - Math.sin(u.yaw) * close
    dz = -Math.sin(u.yaw) * side - Math.cos(u.yaw) * close
    if (!free(p, { x: p.x + dx * .64, z: p.z + dz * .64 }, .36)) {
      b.dodge *= -1
      dx = dz = 0
    }
    u.crouch = d > 8 && b.stand && skill.accuracy > .3 && !p.reload
    u.walk = d > 11 && !p.reload
  } else if (!waypoint && p.team === 'b' && skill.accuracy > .4) {
    u.crouch = b.crouchBias > .5
  }
  const n = Math.max(1, Math.hypot(dx, dz))
  u.forward = (-Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz) / n
  u.strafe = (Math.cos(u.yaw) * dx - Math.sin(u.yaw) * dz) / n
  b.moving = Math.abs(u.forward) + Math.abs(u.strafe) > .25
}

// Power is optional. The match owns the hold timer, charge and lift impulse,
// exactly as for a human. Cross only after clearing the edge of the deck.
function usePower(game, p, b, radio, skill, u, dt) {
  const f = b.flank
  if (b.launched != null) {
    if (!p.grounded) {
      aim(game, p, b, skill, f.path[2], u, dt)
      if (game.time - b.launched > .29) {
        const west = clamp((p.x - f.path[2].x) * 1.8, 0, 1)
        u.forward = Math.sin(u.yaw) * west
        u.strafe = -Math.cos(u.yaw) * west
      }
      return true
    }
    b.launched = null
    f.check = game.time + 1
    if (p.y > 2.7) f.index = 2
  }
  if (!game.power) return false
  const pad = powerSites[mapId]
  if (pad.effect === 'lift') {
    if (!f?.pad || dist(p, f.pad) > 2.5) return false
  } else if (!canActivatePower(game, p)) return false
  if (game.device || b.focus || p.reload || game.remaining < 25 || game.time - p.lastHurt < 1 ||
      game.players.some(q => q !== p && q.team === p.team && q.alive && q.interact > 0 &&
        (!q.bot || pad.effect === 'lift'))) {
    if (f) f.pad = null
    return false
  }
  if (pad.effect === 'lift') {
    if (dist(p, pad) > .65) return false
    if (jumpBoost(game.power, mapId, p) > 1 && game.power.remaining > .2) {
      u.jump = true
      b.launched = game.time
      f.pad = null
      return true
    }
    if (!canActivatePower(game, p)) return false
  } else {
    // A passing B flanker opens the Arcade for a teammate in the west
    // approach. No detour, and a human at the panel gets first choice.
    if (game.players.some(q => q !== p && q.alive && q.action === 'power' &&
        (q.interact > 0 || (!q.bot && q.team === p.team)))) return false
    const gear = GEAR[p.gun]
    const holding = p.action === 'power' && p.interact > 0
    if (!holding && p.reserve > gear.reserve - gear.mag) {
      if (p.team !== 'a' || b.role !== 'flank' || radio.main.id !== 'B') return false
      if (!game.players.some(q => q !== p && q.team === p.team && q.alive &&
          q.x > 4 && q.x < relayShutter.x && q.z > -2.5 && q.z < relayShutter.z + 6)) return false
    }
  }
  if (f) f.check = game.time + 1
  u.yaw += clamp(angle(heading(p, pad.console) - p.yaw), -skill.turn * dt, skill.turn * dt)
  u.interact = true
  return true
}

export function botInput(game, p, dt) {
  const u = {
    forward: 0, strafe: 0, yaw: p.yaw, pitch: p.pitch,
    fire: false, reload: false, interact: false, crouch: false, walk: false, jump: false, slot: 0,
  }
  if (!p.alive || game.phase !== 'live') return u
  const skill = BOT_LEVELS[clamp(Math.round(game.level) - 1, 0, 9)]
  const [b, radio, elapsed] = squadFor(game, p)
  const now = game.time
  if (now >= b.scan) perceive(game, p, b, radio, skill)
  if (operate(game, p, b, radio)) {
    u.interact = true
    return u
  }
  if (usePower(game, p, b, radio, skill, u, dt)) return u
  // A human can disconnect on a stair. Route the substitute to the closer
  // foot rather than asking the street graph to start inside a solid riser.
  if (!b.flank && p.grounded && p.y > .08) {
    const [, south, north] = upperRoutes[mapId].path
    if (Math.abs(p.x - south.x) < 1.3 && p.z < south.z && p.z > north.z) {
      b.flank = upperPlan(p, now, dist(p, south) < dist(p, north), true)
    }
  }
  let waypoint
  if (b.flank) waypoint = upperStep(game, p, b, radio, elapsed)
  if (!b.flank) {
    if (now >= b.think || !!game.device !== b.planted) {
      b.planted = !!game.device
      b.goal = decide(game, p, b, radio, skill, elapsed)
    }
    waypoint = nextStep(b, p, now, b.goal)
  }
  aim(game, p, b, skill, waypoint, u, dt)
  steer(game, p, b, skill, waypoint, u)
  const backup = p.inventory?.pulse
  if (p.gun !== 'pulse' && !p.ammo && !p.reserve && (backup?.ammo || backup?.reserve)) u.slot = 2
  const charging = mapId === 'ridge' && inPowerField(game.power, mapId, p)
  const low = p.ammo <= GEAR[p.gun].mag * (charging ? .75 : .34)
  const safe = !b.focus && (!b.contact || now - b.contact.time > 1.2)
  u.reload = !p.reload && p.reserve > 0 && (!p.ammo || (low && safe))
  return u
}
