// Navigation and cover selection run on the server's active arena.
import { bounds, nav, sites, spawns, tramShift } from './arena.js'
import { clearPath, eyeHeight, visible } from './physics.js'
import { TRAM_DISTANCE } from './tram.js'

export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export const trackState = () => tramShift === 0 ? 0 : tramShift < TRAM_DISTANCE ? 1 : 2
export const free = (a, b, r = .45) => clearPath(a.x, a.z, b.x, b.z, r, trackState() === 1)
export const reloading = p => p.reload > 0 || (!p.ammo && p.reserve > 0)
export const point = ({ x, z }) => ({ x, z })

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

export const nearestTo = (list, goal) => list.reduce((a, b) => dist(a, goal) < dist(b, goal) ? a : b)
export const nearAnchor = (x, z) => nearestTo(tramShift ? navigation().anchors : nav, { x, z })
// Locate lane entrances in the active map's own anchor set. The outer
// approaches line up with their site and the central route joins both bases.
export function lane(depth, flank = null) {
  const from = spawns.a[0], to = spawns.b[0]
  const x = flank ? flank.x : from.x + (to.x - from.x) * depth
  return nearAnchor(x, from.z + (to.z - from.z) * depth)
}

export function entryRoute(role, site) {
  switch (role) {
    case 'flank': return [nearAnchor(Math.sign(site.x) * 32, 12)]
    case 'inside': return [lane(.22), trackState() === 2 ? nearAnchor(0, -3.25) : nearAnchor(site.x * .3, -1)]
    case 'support': return [lane(.22), nearAnchor(site.x * .68, 9)]
    default: return [lane(.055, site)]
  }
}

export function holdPosition(site, slot, attacking) {
  // Watch different approaches from the service alley, cargo and side arches.
  const direction = site.x < 0 ? -1 : 1
  const offsets = attacking
    ? [[5, -4], [-4, 3], [3, 2], [-8, 3], [0, -6]]
    : [[4, -2], [-4, 3], [-9, 3], [3, -6], [-2, -4]]
  const [dx, dz] = offsets[slot % offsets.length]
  return nearAnchor(site.x + dx * direction, site.z + dz)
}

// Pick a place that actually overlooks this placement, not just the site centre.
export function watchPosition(device, preferred, previous, posts, covering = false) {
  let post = preferred, best = Infinity
  for (const n of navigation().nodes) {
    const d = dist(n, device)
    if (d < (covering ? 3.5 : 3) || d > 10 || (previous && dist(n, previous) < 4)) continue
    const crowded = posts.some(other => dist(n, other) < 2.4)
    const handoff = covering && !posts.length ? Math.abs(4 - d) * 2 : .22 * Math.abs(6 - d)
    const detour = covering && !free(preferred, n, .36) ? 5 : 0
    const score = dist(n, preferred) + handoff + detour + (crowded ? 8 : 0)
    if (score < best && visible(n.x, n.z, device.x, device.z, 1.55, .44)) {
      best = score
      post = n
    }
  }
  return post
}

export function findCover(p, target) {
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

// A player on the track at activation must leave it using live collision,
// before the cached graph's full swept-area exclusion can apply.
export function leaveTrack(p, u) {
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

// A disconnected player can leave the substitute standing on cover.
// Walk to a clear landing at foot height before using the ground graph.
function landing(p) {
  let exit, limit = Infinity
  for (const n of navigation().nodes) {
    const d = dist(n, p)
    if (d < limit && clearPath(p.x, p.z, n.x, n.z, .36, trackState() === 1, p.y)) {
      limit = d
      exit = n
    }
  }
  return exit
}

export function nextStep(b, p, now, goal) {
  if (p.y > .02 && p.grounded) b.landing ??= landing(p)
  if (b.landing) {
    if (p.y > .02) return b.landing
    b.landing = null
    b.route = []
    b.retryAt = 0
  }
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
