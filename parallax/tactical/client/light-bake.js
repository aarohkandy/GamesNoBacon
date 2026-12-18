import { reading } from '../shared/quad-explore.js'
import { boxes as quad } from '../shared/quad.js'
import { boxes as bay } from '../shared/bay.js'
import { Color } from 'three'
import { boxes as hangar } from '../shared/cape.js'
import { boxes as district } from '../shared/ridge.js'
import { extensions } from '../shared/extensions.js'
import { relayShutter } from '../shared/arena.js'
import { areaLights } from './fixture-lights.js'

// Texture axes are X,Z,Y. Samples lie at texel centres, every half metre
// along the pavement and every metre vertically. All radiance stays linear.
const size = 148, layers = 7, height = 7, span = 74
const plane = size * size, count = plane * layers, skySamples = 48
const origin = (size - 1) * .5, pitch = span / size
const index = x => x / pitch + origin
const world = i => (i - origin) * pitch
const level = k => (k + .5) * height / layers
const first = x => Math.max(0, Math.ceil(index(x)))
const last = x => Math.min(size - 1, Math.floor(index(x)))

// Diffuse finishes of the large surfaces in metro.js and orbital.js.
const finishes = {
  lodge: [0x75838b, 0x546675, 0x3f5361, 0x957863],
  bin: [0xbc6839, 0x3d7e83, 0x9b654f],
  house: [0x546b7a, 0x425565, 0x344c5e, 0x85959b, 0x45616d],
  cargo: [0x405d73, 0xa24c26, 0x85745b]
}

// Bake the static masonry around the moving door. Keep the passage lit when
// it opens without mutating the active collision map or baking again mid-round.
function passage(box) {
  const { x, z, w, d, h } = relayShutter
  const start = box.z - box.d / 2, end = box.z + box.d / 2
  if (box.kind !== 'lodge' || box.x !== x || box.w !== w || start > z || end < z) return [box]
  const part = (a, b) => ({ ...box, z: (a + b) / 2, d: b - a })
  return [part(start, z - d / 2), part(z + d / 2, end), { ...box, z, d, y: h, h: box.h - h }]
}

function bounds(box, i) {
  const { x, z, w, d, y, h } = box
  return {
    id: i + 1, x, z, mid: y + h / 2, x0: x - w / 2, x1: x + w / 2,
    z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h,
    color: new Color(finishes[box.kind]?.[box.tone] ?? 0x536472)
  }
}

// Parallel rays share their slab intersections. For one direction (dx,1,dz)
// and probe row, intersect the Y and Z slabs first. The remaining X interval
// is exactly the run of probes whose rays hit this box. No voxel marching.
function project(mask, b, dx, dz) {
  const near = dz > 0 ? b.z0 : b.z1, far = dz > 0 ? b.z1 : b.z0
  for (let k = 0; k < layers; k++) {
    const y = level(k)
    if (y >= b.y1) break
    const lo = Math.max(0, b.y0 - y), hi = b.y1 - y
    const start = first(b.z0 - dz * (dz > 0 ? hi : lo))
    const end = last(b.z1 - dz * (dz > 0 ? lo : hi))
    for (let j = start; j <= end; j++) {
      const z = world(j)
      const a = Math.max(lo, (near - z) / dz), c = Math.min(hi, (far - z) / dz)
      const left = first(b.x0 - dx * (dx > 0 ? c : a))
      const right = last(b.x1 - dx * (dx > 0 ? a : c))
      if (left > right) continue
      const row = k * plane + j * size
      mask.fill(b.id, row + left, row + right + 1)
    }
  }
}

function skyRays(boxes) {
  const mask = new Uint16Array(count), sums = new Float32Array(count * 4)
  const ordered = boxes.slice()
  for (let n = 0; n < skySamples; n++) {
    // Cosine-weighted hemisphere, stratified in projected area.
    const u = (n + .5) / skySamples, angle = n * 2.39996323 + .37
    const slope = Math.sqrt(u / (1 - u))
    const dx = Math.cos(angle) * slope, dz = Math.sin(angle) * slope
    mask.fill(0)
    // Far to near gives a representative diffuse finish on overlapping
    // silhouettes. Sky visibility itself is the exact union of the hits.
    ordered.sort((a, b) => (b.x - a.x) * dx + (b.z - a.z) * dz + b.mid - a.mid)
    for (const b of ordered) project(mask, b, dx, dz)
    for (let i = 0; i < count; i++) {
      const hit = mask[i], p = i * 4
      if (!hit) { sums[p]++; continue }
      const c = boxes[hit - 1].color
      sums[p+1] += c.r
      sums[p+2] += c.g
      sums[p+3] += c.b
    }
  }
  return sums
}

// Clip the segment from this probe to one point on the emitter, including
// the Y slab so that rays can pass above cover and under a lintel.
function visible(boxes, x, y, z, sx, sy, sz) {
  const vx = 1 / (sx - x || 1e-10), vy = 1 / (sy - y), vz = 1 / (sz - z || 1e-10)
  for (const b of boxes) {
    if (b.y1 <= y) continue
    const a = (b.x0 - x) * vx, c = (b.x1 - x) * vx
    const d = (b.z0 - z) * vz, e = (b.z1 - z) * vz
    const enter = Math.max(0, Math.min(a, c), Math.min(d, e), (b.y0 - y) * vy)
    const leave = Math.min(1, Math.max(a, c), Math.max(d, e), (b.y1 - y) * vy)
    if (enter < leave) return 0
  }
  return 1
}

function illuminate(direct, boxes, [source, target, radius, tint, intensity]) {
  const [sx, sy, sz] = source, [tx, ty, tz] = target
  const dx = tx - sx, dz = tz - sz, length = Math.hypot(dx, dz)
  const ux = length ? -dz / length : 1, uz = length ? dx / length : 0
  const color = new Color(tint), samples = []
  // Two rows across the strip, with the long side across the beam.
  for (const u of [-.21, 0, .21]) for (const v of [-.08, .08]) {
    samples.push({ x: sx + u * radius * ux - v * uz, z: sz + u * radius * uz + v * ux })
  }
  const reach = radius * 2.15
  const nearby = boxes.filter(b => b.y0 < sy &&
    b.x1 >= Math.min(sx, tx) - reach && b.x0 <= Math.max(sx, tx) + reach &&
    b.z1 >= Math.min(sz, tz) - reach && b.z0 <= Math.max(sz, tz) + reach)
  const gain = .65 * Math.sqrt(intensity) / samples.length
  for (let k = 0; k < layers; k++) {
    const y = level(k)
    if (y >= sy) break
    const t = (sy - y) / (sy - ty), cx = sx + dx * t, cz = sz + dz * t
    const r = radius * (1.3 + .85 * t)
    const power = gain * Math.min(1, (sy - y) * 2.5) * (1.14 - .14 * t)
    const x1 = last(cx + r), z1 = last(cz + r)
    for (let j = first(cz - r); j <= z1; j++) {
      const z = world(j)
      for (let i = first(cx - r); i <= x1; i++) {
        const x = world(i)
        const falloff = 1 - ((x - cx) ** 2 + (z - cz) ** 2) / (r * r)
        if (falloff <= 0) continue
        let hits = 0
        for (const s of samples) hits += visible(nearby, x, y, z, s.x, sy, s.z)
        const p = 4 * (k * plane + j * size + i)
        const energy = hits * power * falloff * falloff
        direct[p+1] += energy * color.r
        direct[p+2] += energy * color.g
        direct[p+3] += energy * color.b
      }
    }
  }
}

function pack(sky, direct, boxes) {
  const solid = new Uint8Array(count), data = new Uint8Array(count * 4)
  for (const b of boxes) for (let k = 0; k < layers; k++) {
    if (level(k) < b.y0 || level(k) >= b.y1) continue
    for (let z = first(b.z0); z <= last(b.z1); z++) {
      const row = k * plane + z * size
      solid.fill(1, row + first(b.x0), row + last(b.x1) + 1)
    }
  }
  for (let i = 0; i < count; i++) {
    if (solid[i]) continue
    const p = 4 * i
    const a = i % size && !solid[i-1] ? p-4 : p
    const b = i % size < size-1 && !solid[i+1] ? p+4 : p
    const c = i % plane >= size && !solid[i-size] ? p-4*size : p
    const d = i % plane < plane-size && !solid[i+size] ? p+4*size : p
    const open = (4 * sky[p] + sky[a] + sky[b] + sky[c] + sky[d]) / (8 * skySamples)
    data[p] = Math.round(255 * (.035 + .965 * open * (1.32 - .32 * open)))
    for (let ch = 1; ch < 4; ch++) {
      // Approximate one diffuse return from the solid angle of each finish,
      // lit by the local low-frequency field. Keep the direct shadow sharp.
      const pool = (direct[a+ch] + direct[b+ch] + direct[c+ch] + direct[d+ch]) * .25
      const bounce = sky[p+ch] / skySamples * (.44 * open + .9 * pool)
      data[p+ch] = Math.min(255, Math.round(255 * (direct[p+ch] + bounce)))
    }
  }
  // Pad one cell into masonry so linear filtering near a vertical face or
  // crate lid picks up neighbouring air. Only sample the original air cells.
  const steps = [-1, 1, -size, size, -plane, plane]
  const sum = [0, 0, 0, 0]
  for (let i = 0; i < count; i++) {
    if (!solid[i]) continue
    const p = 4 * i
    let n = 0
    sum.fill(0)
    for (const step of steps) {
      const j = i + step
      if (solid[j] !== 0 || Math.abs(j % size - i % size) > 1 ||
          Math.abs(j % plane - i % plane) > size) continue
      n++
      for (let ch = 0; ch < 4; ch++) sum[ch] += data[4*j+ch]
    }
    if (n) for (let ch = 0; ch < 4; ch++) data[p+ch] = Math.round(sum[ch] / n)
  }
  return data
}

export function traceLightField(solids, fixtures) {
  const boxes = solids.map(bounds)
  const sky = skyRays(boxes), direct = new Float32Array(count * 4)
  for (const lamp of fixtures) illuminate(direct, boxes, lamp)
  return { data: pack(sky, direct, boxes), size, layers, height, span }
}

export function bakeLightField(mapId) {
  if (mapId === 'bay' || mapId === 'quad') {
    // Reuse the same number of probes over a larger region. Horizontal
    // rescaling also preserves the vertical coverage of the upper decks.
    const scale = mapId === 'quad' ? 114 : 106
    const base = mapId === 'quad' ? [...quad.filter(b=>b.kind!=='library'), ...reading] : bay
    const ratio = span/scale
    const fixtures=base.filter(b=>b.kind==='arch').map(b=>[
      [b.x*ratio,4.2,b.z*ratio],[b.x*ratio,0,b.z*ratio],2.2,0xffb664,.095
    ])
    // The collision hull of a market stall is solid. Split its light
    // volume into the counter, rear rack and canopy, leaving air between.
    const open=base.flatMap(b=>{
      if(mapId!=='quad'||b.kind!=='stall')return [b]
      const side=b.d>b.w, nx=side?-Math.sign(b.x):0, nz=side?0:1
      const depth=Math.min(b.w,b.d), width=Math.max(b.w,b.d)
      const point=(u,y,v)=>[(b.x+nx*v+nz*u)*ratio,y,(b.z+nz*v-nx*u)*ratio]
      for(const j of [-1,0,1]){
        const x=width*.317*j
        fixtures.push([point(x,2.06,depth*.222),point(x,.97,.16),.77,0xffd595,.57])
      }
      return [{...b,h:1},{...b,y:2.4,h:.21},
        {...b,x:b.x-nx*(depth/2-.08),z:b.z-nz*(depth/2-.08),w:side?.11:b.w,d:side?b.d:.11}]
    })
    const scene = [...open, ...extensions[mapId]].map(b=>({
      ...b, x:b.x*ratio, z:b.z*ratio, w:b.w*ratio, d:b.d*ratio
    }))
    if (mapId==='quad') {
      // Library pendant pools and pale fill under the clerestory.
      for(const x of [-14,-7,0,7,14]) {
        fixtures.push([[x*ratio,8.8,-15*ratio],[x*ratio,0,-15*ratio],2.78,0xffddab,1.6])
        fixtures.push([[x*ratio,6.3,-19.9*ratio],[x*ratio,0,-16*ratio],2.7,0xb9d9ff,.84])
      }
    }
    return { ...traceLightField(scene, fixtures), span:scale }
  }
  const city = mapId === 'ridge'
  const base = city ? district.flatMap(passage) : hangar
  return traceLightField([...base, ...extensions[mapId]], areaLights(city, base))
}
