// Static irradiance for three player heights. All positions and emitters are
// in metres. Pixels below use the same +Z row direction as the minimap.
const clamp = (x, hi = 1) => Math.min(hi, Math.max(0, x))
const byte = x => Math.round(255 * clamp(x))
const wood = new Set(['crate', 'counter', 'lodge', 'panel', 'house'])
const metal = new Set(['bin', 'cargo', 'van', 'tram', 'car'])
function solid(b) {
  return {
    x0: b.x - b.w / 2, x1: b.x + b.w / 2,
    z0: b.z - b.d / 2, z1: b.z + b.d / 2,
    y0: b.y || 0, y1: (b.y || 0) + b.h,
    tint: wood.has(b.kind) ? .76 : metal.has(b.kind) ? .27 : .48
  }
}

// Positive ray parameters use a slab interval on each axis. For a lamp
// endpoint at t=1 we only count blockers on the segment to the emitter.
function entry(box, x, y, z, ix, iy, iz, limit) {
  const xa = ((ix < 0 ? box.x1 : box.x0) - x) * ix
  const xb = ((ix < 0 ? box.x0 : box.x1) - x) * ix
  const za = ((iz < 0 ? box.z1 : box.z0) - z) * iz
  const zb = ((iz < 0 ? box.z0 : box.z1) - z) * iz
  const near = Math.max(0, xa, za)
  const far = Math.min(limit, xb, zb)
  if (near > far) return Infinity
  const ya = ((iy < 0 ? box.y1 : box.y0) - y) * iy
  const yb = ((iy < 0 ? box.y0 : box.y1) - y) * iy
  return Math.max(near, ya) <= Math.min(far, yb) ? Math.max(near, ya) : Infinity
}

// Stratify a cosine-weighted hemisphere by projected area. Parameterize
// each ray by vertical rise, so the first roof intersection is inexpensive.
const skyRays = Array.from({ length: 48 }, (_, i) => {
  const u = (i + .5) / 48, radius = Math.sqrt((1 - u) / u)
  const theta = (i + .5) * 2.39996323
  const dx = radius * Math.cos(theta), dz = radius * Math.sin(theta)
  return { dx, dz, ix: 1 / dx, iz: 1 / dz }
})

function skyFan(roof, world) {
  return skyRays.map(({ dx, dz, ix, iz }) => {
    // Swept bounds reject solids no ray from this room can reach. Keep
    // exterior buildings: the next roof across an alley can shade a door.
    const blockers = world.filter(b => b !== roof &&
      b.x0 <= roof.x1 + Math.max(0, b.y1 * dx) &&
      b.x1 >= roof.x0 + Math.min(0, b.y1 * dx) &&
      b.z0 <= roof.z1 + Math.max(0, b.y1 * dz) &&
      b.z1 >= roof.z0 + Math.min(0, b.y1 * dz))
    return { dx, dz, ix, iz, blockers }
  })
}

function skyFraction(x, y, z, roof, fan) {
  const rise = roof.y0 - y
  let count = 0
  rays: for (let i = 0; i < fan.length; ++i) {
    const { dx, dz, ix, iz, blockers } = fan[i]
    const u = x + rise * dx, v = z + rise * dz
    if (u >= roof.x0 && u <= roof.x1 && v >= roof.z0 && v <= roof.z1) continue
    for (let j = 0; j < blockers.length; ++j) {
      if (entry(blockers[j], x, y, z, ix, 1, iz, Infinity) < Infinity) continue rays
    }
    count++
  }
  return count / fan.length
}

function emitter(light, roof) {
  const { x, y = roof.y0 - .3, z, w = .45, d = .45, radius, cool } = light
  const samples = []
  // Long strips receive more strata along their length than their width.
  const across = w > d ? 4 : 2
  for (let j = 0; j < 8 / across; j++) {
    for (let i = 0; i < across; i++) {
      samples.push({ x: x + ((i + .5) / across - .5) * w, z: z + ((j + .5) * across / 8 - .5) * d })
    }
  }
  return { x, y, z, samples, channel: cool ? 2 : 1, reach: radius + Math.max(w, d) * .5,
    inverseArea: 1 / (radius * radius) }
}

function lampFraction(x, y, z, lamp, blockers, moment) {
  let total = 0, towardX = 0, towardZ = 0
  const dy = lamp.y - y, iy = 1 / (dy || 1e-8)
  rays: for (let i = 0; i < lamp.samples.length; i++) {
    const dx = lamp.samples[i].x - x, dz = lamp.samples[i].z - z
    const falloff = 1 - (dx * dx + dz * dz) * lamp.inverseArea
    if (falloff <= 0) continue
    const ix = 1 / (dx || 1e-8), iz = 1 / (dz || 1e-8)
    for (let j = 0; j < blockers.length; j++) {
      const b = blockers[j]
      if (b.y1 < Math.min(y, lamp.y)) continue
      if (entry(b, x, y, z, ix, iy, iz, 1) <= 1) continue rays
    }
    // The same unobstructed rays that supply energy also determine which
    // way a surface must face to catch it. Include height in the unit vector.
    const weight = falloff * falloff
    const strength = weight / Math.sqrt(dx * dx + dy * dy + dz * dz || 1)
    towardX += dx * strength
    towardZ += dz * strength
    total += weight
  }
  // Normalize the vertical attenuation at standing chest height. The
  // authored radius describes the horizontal pool at that height.
  const vertical = (1 + .055 * (lamp.y - 1.5) ** 2) / (1 + .055 * dy * dy)
  const gain = Math.min(1.15, vertical) / lamp.samples.length
  moment.x += towardX * gain
  moment.z += towardZ * gain
  moment.energy += total * gain
  return total * gain
}

const diffuse = Array.from({ length: 6 }, (_, i) => {
  const angle = (i + .5) * Math.PI / 3 + .14
  return { x: Math.cos(angle), z: Math.sin(angle) }
})

// Gather one diffuse bounce from the first wall, prop or floor along each
// downward ray. Read only the completed direct field, so sweep order cannot
// change the result or leak light by repeatedly accumulating it.
function resolve(room, x, y, z, pixel, data, out) {
  const { roof, field, blockers, width, height, firstX, firstZ, scale, tint } = room
  const reach = .87 + .88 * y
  let warm = 0, cool = 0, contact = 0
  for (let i = 0; i < diffuse.length; i++) {
    const dx = diffuse[i].x * reach, dz = diffuse[i].z * reach
    const ix = 1 / dx, iz = 1 / dz, iy = -1 / y
    let nearest = 1, color = tint
    for (let j = 0; j < blockers.length; ++j) {
      const b = blockers[j]
      const t = entry(b, x, y, z, ix, iy, iz, nearest)
      if (t < nearest) {
        nearest = t
        color = b.tint
      }
    }
    if (nearest < 1) contact += Math.max(0, 1 - reach * nearest / .85)
    // Sample on the air side of a hit to avoid interpreting a solid voxel
    // as dark incoming radiance. No samples cross a wall to another room.
    const t = nearest === 1 ? 1 : Math.max(0, nearest - .7 / (scale * reach))
    const u = Math.round((x + dx * t - firstX) * scale)
    const v = Math.round((z + dz * t - firstZ) * scale)
    if (u < 0 || u >= width || v < 0 || v >= height) continue
    const hitY = y * (1 - t), band = hitY < .81 ? 0 : hitY < 2.35 ? 1 : 2
    const q = 4 * ((band * height + v) * width + u)
    const daylight = field[q], amber = field[q + 1], blue = field[q + 2]
    warm += amber * (.54 + .49 * color) + color * (.5 * daylight + .13 * blue)
    cool += blue * (1 - .5 * color) + (1 - color) * (.84 * daylight + .13 * amber)
  }
  const occlusion = 1 - .56 * contact / diffuse.length
  const depth = Math.min(x - roof.x0, roof.x1 - x, z - roof.z0, roof.z1 - z)
  const edge = clamp(depth / .46)
  const sky = field[pixel]
  // Blend the finite roof footprint into uncovered daylight only at an
  // opening. A sealed wall with no sky rays remains dark at the threshold.
  const transition = edge * edge * (3 - 2 * edge)
  data[out] = byte(sky * transition + clamp(sky * 3) * (1 - transition))
  data[out + 1] = byte(occlusion * (field[pixel + 1] + warm * .19 / diffuse.length))
  data[out + 2] = byte(occlusion * (field[pixel + 2] + cool * .19 / diffuse.length))
}

// A wall or crate has no air sample inside it. Extend the nearest exposed
// face inward for bilinear filtering without mixing the two sides together.
function fillSolid(room, i, j, p, data, out, size) {
  const { width, height, field, directions } = room
  for (let n = 1; n < Math.max(width, height); n++) {
    let near
    if (i >= n && field[p - 4 * n + 3]) near = out - 4 * n
    else if (i + n < width && field[p + 4 * n + 3]) near = out + 4 * n
    else if (j >= n && field[p - 4 * width * n + 3]) near = out - 4 * size * n
    else if (j + n < height && field[p + 4 * width * n + 3]) near = out + 4 * size * n
    else continue
    data[out] = data[near]
    data[out + 1] = data[near + 1]
    data[out + 2] = data[near + 2]
    directions[out / 2] = directions[near / 2]
    directions[out / 2 + 1] = directions[near / 2 + 1]
    return
  }
  data[out] = 0
}

function bakeRoof(data, directions, size, scale, roof, world, lights) {
  const edge = x => clamp(Math.ceil(size / 2 + x * scale - .5), size)
  const left = edge(roof.x0), top = edge(roof.z0)
  const width = edge(roof.x1) - left, height = edge(roof.z1) - top
  if (!width || !height) return
  const firstX = (left + .5 - size / 2) / scale, firstZ = (top + .5 - size / 2) / scale
  const bands = [.12, 1.5, Math.min(3.2, roof.y0 - .32)]
  const blockers = world.filter(b => b.y0 < roof.y0 &&
    b.x1 >= roof.x0 && b.x0 <= roof.x1 && b.z1 >= roof.z0 && b.z0 <= roof.z1)
  const lamps = lights.filter(l => l.radius > 0 && l.x >= roof.x0 && l.x <= roof.x1 &&
    l.z >= roof.z0 && l.z <= roof.z1).map(l => emitter(l, roof))
  const fan = skyFan(roof, world)
  const field = new Float32Array(4 * width * height * bands.length)
  const room = { roof, field, directions, blockers, width, height, firstX, firstZ, scale, tint: roof.tint }
  const moment = { x: 0, z: 0, energy: 0 }
  for (let layer = 0; layer < bands.length; layer++) {
    const y = bands[layer]
    for (let j = 0; j < height; j++) {
      const z = firstZ + j / scale
      columns: for (let i = 0; i < width; i++) {
        const x = firstX + i / scale
        for (let n = 0; n < blockers.length; n++) {
          const b = blockers[n]
          if (b.y0 <= y && b.y1 >= y && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) continue columns
        }
        const p = 4 * ((layer * height + j) * width + i)
        field[p] = skyFraction(x, y, z, roof, fan)
        field[p + 3] = 1
        moment.x = moment.z = moment.energy = 0
        for (let n = 0; n < lamps.length; n++) {
          const lamp = lamps[n]
          if (Math.abs(x - lamp.x) > lamp.reach || Math.abs(z - lamp.z) > lamp.reach) continue
          field[p + lamp.channel] += lampFraction(x, y, z, lamp, blockers, moment)
        }
        if (moment.energy >= .5 / 255) {
          const out = 2 * ((layer * size + top + j) * size + left + i)
          directions[out] = Math.round(128 + 127 * moment.x / moment.energy)
          directions[out + 1] = Math.round(128 + 127 * moment.z / moment.energy)
        }
      }
    }
  }
  const ceiling = Math.min(255, Math.round(roof.y0 * 32))
  for (let layer = 0; layer < bands.length; layer++) {
    const y = bands[layer]
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const p = 4 * ((layer * height + j) * width + i)
        const out = 4 * ((layer * size + top + j) * size + left + i)
        data[out + 3] = ceiling
        if (field[p + 3]) resolve(room, firstX + i / scale, y, firstZ + j / scale, p, data, out)
      }
    }
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const p = 4 * ((layer * height + j) * width + i)
        if (field[p + 3]) continue
        fillSolid(room, i, j, p, data, 4 * ((layer * size + top + j) * size + left + i), size)
      }
    }
  }
}

export function traceShelter(boxes, lights = [], { size = 320, extent = 80 } = {}) {
  const data = new Uint8Array(size * size * 12)
  const directions = new Uint8Array(size * size * 6).fill(128)
  for (let i = 0; i < data.length; i += 4) data[i] = 255
  const world = boxes.map(solid)
  for (const roof of world) {
    if (roof.y0 > 0) bakeRoof(data, directions, size, size / extent, roof, world, lights)
  }
  return { data, directions, width: size, height: size * 3 }
}
