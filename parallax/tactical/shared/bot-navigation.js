import { bounds, mapId, nav, sites, spawns } from './arena.js'
import { clearPath, visible } from './physics.js'

export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const free = (a, b, r = .45) => clearPath(a.x, a.z, b.x, b.z, r)
export const point = ({ x, z }) => ({ x, z })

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

function nearest(p, floor = 0) {
  const nodes = navigation()
  let best = null, limit = Infinity
  for (const n of nodes) {
    const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2
    if (d < limit && n.links.length && clearPath(p.x, p.z, n.x, n.z, .38, floor)) {
      best = n
      limit = d
    }
  }
  // An actor pressed against a wall can have just .36m of clearance.
  if (!best) {
    for (const n of nodes) {
      const d = dist(p, n)
      if (d < limit && n.links.length && clearPath(p.x, p.z, n.x, n.z, .35, floor)) { best = n; limit = d }
    }
  }
  return best
}

// A* with line-of-sight string pulling. Waypoints are copied so a caller can
// safely retain the result while a tracked contact or an ally is moving.
export function botRoute(from, to) {
  if (free(from, to)) return [point(to)]
  // Only the first leg may leave a raised surface after a disconnect.
  // The remainder still uses the ordinary, ground-level route graph.
  const start = nearest(from, from.grounded ? from.y : 0), end = nearest(to)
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
export const nearAnchor = (x, z) => nearestTo(nav, { x, z })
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
    case 'inside': return [lane(.22), nearAnchor(site.x * .3, -1)]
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
export function watchPosition(device, preferred, previous, posts) {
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

export function findCover(p, target) {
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

export function nextStep(b, p, now, goal) {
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
