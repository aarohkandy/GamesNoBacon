// Crosswind's server-side players only know their own squad, the uplink state,
// and contacts acquired through sight, sound, or a delayed teammate report.
import { bounds, nav, sites, spawns, tramShift } from './arena.js'
import { clearPath, eyeHeight, visible } from './physics.js'
import { GEAR } from './gear.js'
import { PANELS, TRAM_DISTANCE, tramControl } from './tram.js'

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
const trackState = () => tramShift === 0 ? 0 : tramShift < TRAM_DISTANCE ? 1 : 2
const free = (a, b, r = .45) => clearPath(a.x, a.z, b.x, b.z, r, trackState() === 1)
const eye = p => (p.y || 0) + eyeHeight(p)
const reloading = p => p.reload > 0 || (!p.ammo && p.reserve > 0)
const point = ({ x, z }) => ({ x, z })

// Cache each map's graph. Blackwater has just three layouts. While the tram
// is in motion, exclude its entire path so all intermediate positions can
// share one graph even when two simultaneous rooms have different progress.
const graphs = new WeakMap()
function navigation() {
  const layout = trackState()
  const variants = graphs.get(nav) || []
  if (variants[layout]) return variants[layout]
  const nodes = []
  function add(p) {
    if (free(p, p) && !nodes.some(n => Math.abs(n.x - p.x) < .25 && Math.abs(n.z - p.z) < .25)) {
      nodes.push({ ...point(p), id: nodes.length, links: [] })
    }
  }
  for (const p of [...nav, ...sites, ...spawns.a, ...spawns.b]) add(p)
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
  variants[layout] = { nodes, anchors: layout ? nav.filter(n => free(n, n)) : nav }
  graphs.set(nav, variants)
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
      if (cost >= (g.get(next) ?? Infinity)) continue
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
      a: { rotation: (plan >>> 2) % 5, main: sites[plan % sites.length], switchRoll: (plan >>> 13) % 100 },
      b: { rotation: (plan >>> 8) % 5, switchRoll: (plan >>> 20) % 100 },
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
  if (elapsed > 4 && p.team === 'a') b.entry = entryRoute(b.role, site).length
}

function acknowledge(game, p, b) {
  if (b.order && b.order === game.calls?.[p.team] && !b.focus && !b.order.ack && p.name) {
    b.order.ack = p.name
  }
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
      ...point(foe), height, eyeY: top, time: now, id: foe.id,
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
const nearAnchor = (x, z) => nearestTo(tramShift ? navigation().anchors : nav, { x, z })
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
    case 'inside': return [lane(.22), trackState() === 2 ? nearAnchor(0, -3.25) : nearAnchor(site.x * .3, -1)]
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
  for (const n of navigation().nodes) {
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
  // Test against the eye position sampled at contact. A chest-height ray
  // can be blocked while a standing opponent still sees our helmet.
  const height = eyeHeight({ crouch: reloading(p) })
  const sheltered = n => !visible(n.x, n.z, target.x, target.z, (n.y || 0) + height, target.eyeY)
  if (sheltered(p)) return point(p)
  let best = null, limit = 8
  for (const n of navigation().nodes) {
    const d = dist(p, n)
    if (d < limit && free(p, n, .37) && sheltered(n)) {
      best = n
      limit = d
    }
  }
  return best
}

// Inside runners can open Clock Avenue. A defending scout can instead
// obstruct the Gallery approach. Leave human operators and allies on the
// track alone, and abandon the diversion when contact or an uplink takes priority.
function choosePanel(game, p, b, radio, skill, elapsed) {
  if (!game.tram || game.tram.activatedBy != null || game.tram.moving || tramShift ||
      game.device || (b.called && !p.interact) || elapsed < 2.7 || elapsed > 14 || game.remaining < 24 ||
      b.focus || p.hp < 35 || !p.ammo || p.reload > 0 || game.time - p.lastHurt < 2 ||
      (b.contact && game.time - b.contact.time < 1.6) ||
      (radio.deploy && game.time - radio.deploy.time < 5)) return null
  const attack = p.team === 'a'
  if (b.role !== (attack ? 'inside' : 'scout')) return null
  const eastPressure = attack ? radio.main.id === 'B' : radio.report?.x > 0
  if (radio.switchRoll >= 16 + skill.teamwork * 23 + (eastPressure ? 12 : 0)) return null
  const panel = PANELS[attack ? 0 : 1]
  if (dist(p, panel) > 11) return null
  for (const q of game.players) {
    if (q === p || !q.alive) continue
    if (!q.bot && q.interact > 0 && tramControl(q)) return null
    if (q.team !== p.team) continue
    if (!q.bot && dist(q, panel) < 4) return null
    if (clearPath(q.x, q.z, q.x, q.z, .35) && !clearPath(q.x, q.z, q.x, q.z, .35, true)) return null
  }
  return panel
}

const onObjective = (game, q) => q.alive && q.interact > 0 && !(game.tram && tramControl(q))
const holdSeconds = game => game.device ? 4 : 3

function deadlineTarget(game, p, called) {
  const remaining = game.device?.remaining ?? game.remaining
  if ((p.team === 'b') !== !!game.device || remaining > 20) return null
  const target = game.device || nearestTo(sites, p)
  // Budget for the hold, a run at slightly below top speed and time to brake.
  const needed = holdSeconds(game) + dist(p, called || target) / 5 + 1.5
  if (remaining > Math.max(game.device ? 9 : 6, needed)) return null
  if (game.players.some(q => q !== p && q.team === p.team && onObjective(game, q))) return null
  return target
}

function decide(game, p, b, radio, skill, elapsed) {
  const now = game.time
  b.think = now + skill.decision * (.78 + .48 * b.random())
  // Losing sight after ducking is expected. Finish this reload in shelter.
  if (b.retreat && p.reload > 0 && !b.focus && dist(p, b.retreat) < .6) return b.retreat
  b.retreat = null
  if (b.focus && (p.reload > 0 || !p.ammo || p.hp < 30) && b.random() < .45 + skill.accuracy * .55) {
    b.retreat = findCover(p, b.focus)
    if (b.retreat) return b.retreat
  }
  const allies = game.players.filter(q => q.team === p.team && q.alive)
  const helping = allies.find(q => !q.bot && onObjective(game, q))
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
    let assigned = sites[(b.slot + (game.round % 2)) % sites.length]
    if (b.called) {
      const bots = allies.filter(q => q.bot)
      const spotter = bots.find(q => (q.index + radio.rotation) % 5 === 4) || bots.at(-1)
      assigned = bots.length > 1 && spotter === p ? sites.find(s => s !== b.called) : b.called
    }
    const last = b.contact && now - b.contact.time < skill.memory ? b.contact : help ? report : null
    if (last && dist(p, last) > 4 && (b.slot >= 2 || dist(last, assigned) < 15 || allies.length < 3)) return last
    if (b.called) {
      if (assigned === b.called) acknowledge(game, p, b)
      return holdPosition(assigned, b.slot, false)
    }
    if (b.role === 'scout' && elapsed < 17) return lane(.64)
    if (allies.length === 1 && elapsed > 25) return holdPosition(sites[Math.floor(elapsed / 12) % 2], 0, false)
    return holdPosition(assigned, Math.floor(b.slot / 2), false)
  }

  const main = b.called || radio.main
  // The outer pair advances along the quay, two use the centre and one
  // pressures the other site. An ally entering a site calls the rest in.
  const regroup = radio.deploy && now - radio.deploy.time < 6 &&
    (!b.called || radio.deploy.site === b.called || allies.some(q => q.id === radio.deploy.by && onObjective(game, q)))
  const site = regroup ? radio.deploy.site :
    (b.role === 'scout' && allies.length > 2 && elapsed < 16 ? sites.find(s => s !== main) : main)
  if (site === b.called) acknowledge(game, p, b)
  if (!regroup && elapsed < 14 && game.remaining > 16) {
    const entry = entryRoute(b.role, site)
    while (b.entry < entry.length && dist(p, entry[b.entry]) < 2.5) b.entry++
    if (b.entry < entry.length) return entry[b.entry]
  }
  if (regroup && radio.deploy.by !== p.id && dist(p, site) < 8 &&
      allies.some(q => q.id === radio.deploy.by && onObjective(game, q))) return holdPosition(site, b.slot, true)
  if (help && dist(report, site) < 10 && dist(p, report) > 9 && b.role === 'support') return report
  return site
}

function operate(game, p, b, radio) {
  const site = p.team === 'a'
    ? !game.device && sites.find(s => dist(p, s) < s.r - .25)
    : game.device && dist(p, game.device) < 2.28 &&
      visible(p.x, p.z, game.device.x, game.device.z, eye(p), .44) && game.device
  const rotate = b.called && site !== b.called && (!p.interact || p.interact < .5) &&
    game.remaining > holdSeconds(game) + dist(p, b.called) / 5 + 1.5
  if (!site || rotate || p.y > .08 || p.grounded === false) {
    b.working = null
    return false
  }
  const now = game.time
  // Yield to human teammates unless dropping our progress would lose the round.
  if (!p.interact && radio.deploy && radio.deploy.by !== p.id && now - radio.deploy.time < .15) return false
  const human = game.players.find(q => !q.bot && q.team === p.team && onObjective(game, q))
  const remaining = game.device?.remaining ?? game.remaining
  const mustFinish = human && p.interact > human.interact &&
    remaining <= (1 - human.interact) * holdSeconds(game) + .2
  if (human && !mustFinish) {
    b.working = null
    return false
  }
  const urgent = p.team === 'a' ? game.remaining < 6 : game.device.remaining < 7
  if (b.focus && !urgent && (b.working == null || now - b.working < .8)) {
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

function aim(game, p, b, skill, waypoint, u, dt) {
  const now = game.time
  const focus = b.focus
  const memory = b.contact && now - b.contact.time < Math.min(skill.memory, 1.7) && b.contact
  const sound = b.sound && now - b.sound.time < 1.1 && b.sound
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
  } else if (!waypoint && b.retreat) {
    u.crouch = reloading(p)
  } else if (!waypoint && p.team === 'b' && skill.accuracy > .4) {
    u.crouch = b.crouchBias > .5
  }
  const n = Math.max(1, Math.hypot(dx, dz))
  u.forward = (-Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz) / n
  u.strafe = (Math.cos(u.yaw) * dx - Math.sin(u.yaw) * dz) / n
  b.moving = Math.abs(u.forward) + Math.abs(u.strafe) > .25
}

export function botInput(game, p, dt) {
  const u = {
    forward: 0, strafe: 0, yaw: p.yaw, pitch: p.pitch,
    fire: false, reload: false, interact: false, crouch: false, walk: false, slot: 0,
  }
  if (!p.alive || game.phase !== 'live') return u
  const skill = BOT_LEVELS[clamp(Math.round(game.level) - 1, 0, 9)]
  const [b, radio, elapsed] = squadFor(game, p)
  const now = game.time
  const layout = trackState()
  if (b.layout !== layout) {
    b.layout = layout
    b.route = []
    b.post = null
    b.think = b.retryAt = 0
  }
  if (layout === 1 && leaveTrack(p, u)) return u
  if (now >= b.scan) perceive(game, p, b, radio, skill)
  hearCall(game, p, b, skill, elapsed)
  if (operate(game, p, b, radio)) {
    u.interact = true
    return u
  }
  const urgent = deadlineTarget(game, p, b.called)
  const panel = choosePanel(game, p, b, radio, skill, elapsed)
  if (panel !== b.panel) {
    b.panel = panel
    b.think = 0
    b.route = []
  }
  if (urgent) {
    b.retreat = null
    b.goal = urgent
    b.think = 0
  } else if (panel) {
    b.goal = { x: panel.x, z: panel.z + panel.side }
    b.entry = Math.max(1, b.entry)
    if (tramControl(p) === panel) {
      const turn = skill.turn * dt
      u.yaw += clamp(angle(heading(p, panel) - p.yaw), -turn, turn)
      u.pitch += clamp(-.21 - p.pitch, -turn, turn)
      u.interact = true
      return u
    }
  } else if (now >= b.think || !!game.device !== b.planted) {
    b.planted = !!game.device
    b.goal = decide(game, p, b, radio, skill, elapsed)
    if (layout && !free(b.goal, b.goal, .35)) b.goal = nearAnchor(b.goal.x, b.goal.z)
  }
  const waypoint = nextStep(b, p, now, b.goal)
  aim(game, p, b, skill, waypoint, u, dt)
  steer(game, p, b, skill, waypoint, u, urgent)
  const backup = p.inventory?.pulse
  if (p.gun !== 'pulse' && !p.ammo && !p.reserve && (backup?.ammo || backup?.reserve)) u.slot = 2
  const low = p.ammo <= GEAR[p.gun].mag * .34
  const safe = !b.focus && (!b.contact || now - b.contact.time > 1.2)
  u.reload = !p.reload && p.reserve > 0 && (!p.ammo || (low && safe))
  return u
}
