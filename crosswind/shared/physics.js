// Metres, seconds, right-handed Y-up. This module runs on client and server.
import { boxes, bounds, tramShift } from './arena.js'
import { TRAM_DISTANCE } from './tram.js'

const RADIUS = 0.36
const GRAVITY = 21
const JUMP_SPEED = Math.sqrt(2 * GRAVITY * 1.02)
const EPS = 1e-8
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))

// Multiple matches can alternate maps each server tick. Cache packed geometry
// and the spatial index together by each arena's immutable boxes array.
const N = 12
const maps = new WeakMap()
function currentGeometry() {
  let geometry = maps.get(boxes)
  if (!geometry) {
    const solids = boxes.map(b => ({
      x0: b.x - b.w / 2, x1: b.x + b.w / 2,
      z0: b.z - b.d / 2, z1: b.z + b.d / 2,
      y0: b.y ?? 0, y1: (b.y ?? 0) + b.h,
    }))
    const tram = solids[boxes.findIndex(b => b.kind === 'tram')]
    geometry = {
      solids, tram, shift: 0,
      track: tram && { ...tram, x1: tram.x1 + TRAM_DISTANCE },
      tileW: (bounds.maxX - bounds.minX) / N,
      tileD: (bounds.maxZ - bounds.minZ) / N,
      regions: new Array(N ** 4),
    }
    maps.set(boxes, geometry)
  }
  // Every crossing cell holds the same packed box. Reposition it from the
  // authored track limits, so alternating rooms never accumulate drift.
  if (geometry.tram && geometry.shift !== tramShift) {
    geometry.tram.x0 = geometry.track.x0 + tramShift
    geometry.tram.x1 = geometry.track.x1 - TRAM_DISTANCE + tramShift
    geometry.shift = tramShift
  }
  return geometry
}

// Nearby movement checks and repeated bot sightlines share the overlapping
// solids for each rectangle of cells without per-tick allocations.
const cellX = (x, tileW) => clamp(Math.floor((x - bounds.minX) / tileW), 0, N - 1)
const cellZ = (z, tileD) => clamp(Math.floor((z - bounds.minZ) / tileD), 0, N - 1)
function candidates(x, z, tx, tz, r, geometry = currentGeometry()) {
  const { solids, regions, tileW, tileD, tram, track } = geometry
  const left = cellX(Math.min(x, tx) - r, tileW), right = cellX(Math.max(x, tx) + r, tileW)
  const front = cellZ(Math.min(z, tz) - r, tileD), back = cellZ(Math.max(z, tz) + r, tileD)
  const key = ((left * N + right) * N + front) * N + back
  if (regions[key]) return regions[key]
  const x0 = bounds.minX + left * tileW, x1 = bounds.minX + (right + 1) * tileW
  const z0 = bounds.minZ + front * tileD, z1 = bounds.minZ + (back + 1) * tileD
  return (regions[key] = solids.filter(solid => {
    const b = solid === tram ? track : solid
    return b.x0 <= x1 && b.x1 >= x0 && b.z0 <= z1 && b.z1 >= z0
  }))
}

// Parametric slab intersection. A stationary axis belongs to the whole
// interval when inside its slab, including for a zero-length occupancy query.
function entry(b, x, y, z, dx, dy, dz, limit, r = 0) {
  let lo = 0, hi = limit
  if (Math.abs(dx) < EPS) {
    if (x < b.x0 - r || x > b.x1 + r) return Infinity
  } else {
    const a = (b.x0 - r - x) / dx, c = (b.x1 + r - x) / dx
    lo = Math.max(lo, Math.min(a, c))
    hi = Math.min(hi, Math.max(a, c))
    if (hi < lo) return Infinity
  }
  if (Math.abs(dz) < EPS) {
    if (z < b.z0 - r || z > b.z1 + r) return Infinity
  } else {
    const a = (b.z0 - r - z) / dz, c = (b.z1 + r - z) / dz
    lo = Math.max(lo, Math.min(a, c))
    hi = Math.min(hi, Math.max(a, c))
    if (hi < lo) return Infinity
  }
  // A nonzero navigation margin tests an upright walking volume.
  const bottom = b.y0 - (r > 0 ? 1.82 : 0)
  if (Math.abs(dy) < EPS) {
    if (y < bottom || y > b.y1) return Infinity
  } else {
    const a = (bottom - y) / dy, c = (b.y1 - y) / dy
    lo = Math.max(lo, Math.min(a, c))
    hi = Math.min(hi, Math.max(a, c))
  }
  return hi >= lo ? lo : Infinity
}

export function visible(x1, z1, x2, z2, y1 = 1.55, y2 = 1.55) {
  for (const b of candidates(x1, z1, x2, z2, 0)) {
    if (entry(b, x1, y1, z1, x2 - x1, y2 - y1, z2 - z1, 1) <= 1) return false
  }
  return true
}

export function clearPath(x1, z1, x2, z2, radius = 0.38, avoidTramSweep = false, feetY = 0) {
  if (Math.min(x1, x2) < bounds.minX + radius || Math.max(x1, x2) > bounds.maxX - radius ||
      Math.min(z1, z2) < bounds.minZ + radius || Math.max(z1, z2) > bounds.maxZ - radius) return false
  const dx = x2 - x1, dz = z2 - z1
  const lengthSq = dx * dx + dz * dz
  const geometry = currentGeometry()
  for (const solid of candidates(x1, z1, x2, z2, radius, geometry)) {
    const b = avoidTramSweep && solid === geometry.tram ? geometry.track : solid
    // A substitute may be standing on a planter or low counter. Use
    // the same floor tolerance as the player's horizontal sweep.
    if (feetY > 0 && b.y1 <= feetY + EPS) continue
    const t = entry(b, x1, feetY, z1, dx, 0, dz, 1, radius)
    if (t > 1) continue
    if (radius === 0) return false

    // The expanded box has square corners. Check the nearest point on the
    // original face or corner so a circle flush against it can still leave.
    const ox = clamp(x1 + dx * t, b.x0, b.x1) - x1
    const oz = clamp(z1 + dz * t, b.z0, b.z1) - z1
    const closest = lengthSq ? clamp((ox * dx + oz * dz) / lengthSq, t, 1) : 0
    const gapX = ox - dx * closest, gapZ = oz - dz * closest
    if (gapX * gapX + gapZ * gapZ < radius * radius * (1 - EPS)) return false
  }
  return true
}

// The authored tram corridor leaves clearance beyond both ends. Sweep the
// nose across the whole step so even a late update cannot pass through a
// player. Keep lateral velocity intact to let the player leave the tracks.
export function displaceTram(p, previousShift, nextShift) {
  if (previousShift === nextShift) return false
  const { track } = currentGeometry()
  if (!track || (p.y ?? 0) >= track.y1 - EPS) return false
  const gap = Math.max(track.z0 - p.z, p.z - track.z1, 0)
  if (gap >= RADIUS - EPS) return false
  const margin = Math.sqrt(RADIUS * RADIUS - gap * gap)
  const direction = Math.sign(nextShift - previousShift)
  const front = direction > 0 ? track.x1 - TRAM_DISTANCE : track.x0
  const stop = front + nextShift + direction * margin
  // Accept partial contact at the previous face, including a player whose
  // center is a fraction of a radius ahead of the nose in a late snapshot.
  if ((p.x - (front + previousShift)) * direction < -EPS || (p.x - stop) * direction >= 0) return false
  p.x = stop
  if (p.vx * direction < 0) p.vx = 0
  return true
}

export const eyeHeight = p => p.crouch ? 1.02 : 1.55

function overlaps(x, z, b) {
  const dx = Math.max(b.x0 - x, x - b.x1, 0)
  const dz = Math.max(b.z0 - z, z - b.z1, 0)
  return dx * dx + dz * dz < RADIUS * RADIUS - EPS
}

// Sweep a circle on one axis. Rounded corner limits allow sliding around
// jambs instead of catching on the square corners of an expanded wall.
function sweep(start, other, target, y, height, nearby, alongX) {
  if (start === target) return start
  for (const b of nearby) {
    if (y >= b.y1 - EPS || y + height <= b.y0 + EPS) continue
    const gap = alongX
      ? Math.max(b.z0 - other, other - b.z1, 0)
      : Math.max(b.x0 - other, other - b.x1, 0)
    if (gap >= RADIUS - EPS) continue
    const margin = Math.sqrt(RADIUS * RADIUS - gap * gap)
    if (target > start) {
      const edge = (alongX ? b.x0 : b.z0) - margin
      if (start <= edge + EPS && target > edge) target = edge
    } else {
      const edge = (alongX ? b.x1 : b.z1) + margin
      if (start >= edge - EPS && target < edge) target = edge
    }
  }
  return target
}

function integrate(p, destX, destZ, dt) {
  const changeX = destX - p.vx, changeZ = destZ - p.vz
  const moving = destX !== 0 || destZ !== 0
  const acceleration = p.grounded ? (moving ? 43 : 50) : (moving ? 11 : 1)
  const scale = Math.min(1, acceleration * dt / (Math.hypot(changeX, changeZ) || 1))
  p.vx += changeX * scale
  p.vz += changeZ * scale

  const y = p.y + (p.vy - GRAVITY * dt * 0.5) * dt
  p.vy -= GRAVITY * dt
  moveToContact(p, p.x + p.vx * dt, y, p.z + p.vz * dt)
}

// Network corrections use the same rounded walls, ceilings and raised
// floors as ordinary movement. Never blend a pose directly through cover.
export function moveToContact(p, x, y, z) {
  const nearby = candidates(p.x, p.z, x, z, RADIUS)
  const height = p.crouch ? 1.26 : 1.82
  p.x = clamp(sweep(p.x, p.z, x, p.y, height, nearby, true), bounds.minX + RADIUS, bounds.maxX - RADIUS)
  p.z = clamp(sweep(p.z, p.x, z, p.y, height, nearby, false), bounds.minZ + RADIUS, bounds.maxZ - RADIUS)
  if (p.x !== x) p.vx = 0
  if (p.z !== z) p.vz = 0

  let floor = 0, ceiling = Infinity
  for (const b of nearby) {
    if (!overlaps(p.x, p.z, b)) continue
    if (b.y1 <= p.y + EPS) floor = Math.max(floor, b.y1)
    if (b.y0 >= p.y + height - EPS) ceiling = Math.min(ceiling, b.y0 - height)
  }
  p.grounded = y <= floor
  if (p.grounded || y > ceiling) {
    p.vy = 0
    y = clamp(y, floor, ceiling)
  }
  p.y = y
}

export function movePlayer(p, input, dt) {
  p.y ??= 0
  p.vx ??= 0
  p.vy ??= 0
  p.vz ??= 0
  p.grounded ??= p.y === 0
  p.yaw = input.yaw ?? p.yaw ?? 0
  p.pitch = clamp(input.pitch ?? p.pitch ?? 0, -1.54, 1.54)
  if (p.crouch && !input.crouch) {
    p.crouch = candidates(p.x, p.z, p.x, p.z, RADIUS).some(b =>
      b.y0 < p.y + 1.82 && b.y1 > p.y + EPS && overlaps(p.x, p.z, b))
  } else p.crouch = !!input.crouch
  p.walk = !!input.walk
  if (p.grounded && input.jump && !p.jumpHeld) {
    p.vy = JUMP_SPEED
    p.grounded = false
  }
  p.jumpHeld = !!input.jump

  const forward = input.forward ?? 0, strafe = input.strafe ?? 0
  const speed = p.crouch ? 2.35 : (p.walk || input.aim) ? 3.2 : 5.8
  const factor = speed / Math.max(1, Math.hypot(forward, strafe))
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  const destX = factor * (cos * strafe - sin * forward)
  const destZ = factor * (-sin * strafe - cos * forward)
  const steps = Math.ceil(dt * 60)
  for (let i = 0; i < steps; i++) integrate(p, destX, destZ, dt / steps)
}

// Intersect a vertical hit zone, including end caps for shots from above.
function cylinder(x, y, z, dx, dy, dz, radius, bottom, top) {
  const a = dx * dx + dz * dz
  const b = x * dx + z * dz
  const c = x * x + z * z - radius * radius
  let near = 0, far = Infinity
  if (a < EPS) {
    if (c > 0) return Infinity
  } else {
    const disc = b * b - a * c
    if (disc < 0) return Infinity
    const root = Math.sqrt(disc)
    near = Math.max(0, (-b - root) / a)
    far = (-b + root) / a
  }
  if (Math.abs(dy) < EPS) {
    if (y < bottom || y > top) return Infinity
  } else {
    const d0 = (bottom - y) / dy, d1 = (top - y) / dy
    near = Math.max(near, Math.min(d0, d1))
    far = Math.min(far, Math.max(d0, d1))
  }
  return near <= far ? near : Infinity
}

export function traceShot(p, players, yaw = p.yaw, pitch = p.pitch) {
  const x = p.x, y = (p.y ?? 0) + eyeHeight(p), z = p.z
  const dx = -Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw) * Math.cos(pitch)
  let length = dy < 0 ? Math.min(125, -y / dy) : 125
  for (const b of currentGeometry().solids) {
    length = Math.min(length, entry(b, x, y, z, dx, dy, dz, length))
  }
  let hit = null, head = false
  for (const target of players) {
    if (!target.alive || target.team === p.team || target === p) continue
    const ox = x - target.x, oy = y - (target.y ?? 0), oz = z - target.z
    const split = eyeHeight(target) - 0.13
    // Match the helmet's slight forward offset and the deeper crouched lean.
    const lean = target.crouch ? 0.17 : 0.065
    const hx = ox + Math.sin(target.yaw ?? 0) * lean
    const hz = oz + Math.cos(target.yaw ?? 0) * lean
    const body = cylinder(ox, oy, oz, dx, dy, dz, 0.31, 0, split)
    const helmet = cylinder(hx, oy, hz, dx, dy, dz, 0.19, split, eyeHeight(target) + 0.25)
    if (Math.min(body, helmet) < length) {
      length = Math.min(body, helmet)
      hit = target
      head = helmet <= body
    }
  }
  return { x: x + dx * length, y: y + dy * length, z: z + dz * length, hit, head }
}
