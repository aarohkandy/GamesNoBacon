// Path traces the light that the game does not compute live: the sky with its shadows, and what
// bounces off walls and ground from the sky, the key light and each group of lamps. One probe grid,
// six faces each, one layer per source (client/sky-volume.js reads it). Plain JavaScript on every
// core: seconds on a server.
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { layersFor, probeBoxes, MAPS } from '../client/light-table.js'

const shared = array => {
  const copy = new /** @type {any} */ (array.constructor)(new SharedArrayBuffer(array.byteLength))
  copy.set(array)
  return copy
}

// tris: nine floats a triangle; paint: its albedo, three floats.
function buildTree(tris) {
  const count = tris.length / 9, order = new Uint32Array(count), centre = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    order[i] = i
    for (let k = 0; k < 3; k++) centre[i * 3 + k] = (tris[i * 9 + k] + tris[i * 9 + 3 + k] + tris[i * 9 + 6 + k]) / 3
  }
  const boxes = [], links = []
  function node(from, to) {
    const at = links.length / 2, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    const clo = [...lo], chi = [...hi]
    for (let i = from; i < to; i++) {
      const t = order[i] * 9
      for (let v = 0; v < 9; v++) {
        const k = v % 3, x = tris[t + v]
        if (x < lo[k]) lo[k] = x
        if (x > hi[k]) hi[k] = x
      }
      for (let k = 0; k < 3; k++) {
        const c = centre[order[i] * 3 + k]
        if (c < clo[k]) clo[k] = c
        if (c > chi[k]) chi[k] = c
      }
    }
    boxes.push(...lo, ...hi)
    links.push(from, to - from)
    if (to - from <= 4) return at
    let axis = 0
    for (let k = 1; k < 3; k++) if (chi[k] - clo[k] > chi[axis] - clo[axis]) axis = k
    let mid = (clo[axis] + chi[axis]) / 2, split = from
    for (let i = from; i < to; i++) {
      if (centre[order[i] * 3 + axis] < mid) {
        const swap = order[split]
        order[split++] = order[i]
        order[i] = swap
      }
    }
    if (split === from || split === to) split = (from + to) >> 1
    node(from, split)
    links[at * 2] = node(split, to)
    links[at * 2 + 1] = 0
    return at
  }
  node(0, count)
  return { boxes: Float32Array.from(boxes), links: Int32Array.from(links), order }
}

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function tracer({ tris, paint, tree, lamps, keys, layout, names, rooms }) {
  const { boxes, links, order } = tree
  const stack = new Int32Array(128)
  const hit = { t: 0, tri: -1 }
  // Nearest hit, or with `any` the first one.
  function trace(ox, oy, oz, dx, dy, dz, far, any) {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
    let top = 0, best = far, tri = -1
    stack[top++] = 0
    while (top) {
      const n = stack[--top], b = n * 6
      let t0 = (boxes[b] - ox) * ix, t1 = (boxes[b + 3] - ox) * ix
      let near = Math.min(t0, t1), away = Math.max(t0, t1)
      t0 = (boxes[b + 1] - oy) * iy
      t1 = (boxes[b + 4] - oy) * iy
      near = Math.max(near, Math.min(t0, t1))
      away = Math.min(away, Math.max(t0, t1))
      t0 = (boxes[b + 2] - oz) * iz
      t1 = (boxes[b + 5] - oz) * iz
      near = Math.max(near, Math.min(t0, t1))
      away = Math.min(away, Math.max(t0, t1))
      if (away < Math.max(near, 0) || near > best) continue
      const size = links[n * 2 + 1]
      if (!size) {
        stack[top++] = links[n * 2]
        stack[top++] = n + 1
        continue
      }
      for (let i = links[n * 2], end = i + size; i < end; i++) {
        const v = order[i] * 9
        const ax = tris[v], ay = tris[v + 1], az = tris[v + 2]
        const e1x = tris[v + 3] - ax, e1y = tris[v + 4] - ay, e1z = tris[v + 5] - az
        const e2x = tris[v + 6] - ax, e2y = tris[v + 7] - ay, e2z = tris[v + 8] - az
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (det > -1e-9 && det < 1e-9) continue
        const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az
        const u = (sx * px + sy * py + sz * pz) * inv
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
        const w = (dx * qx + dy * qy + dz * qz) * inv
        if (w < 0 || u + w > 1) continue
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv
        if (t > 1e-3 && t < best) {
          best = t
          tri = order[i]
          if (any) {
            hit.t = t
            hit.tri = tri
            return true
          }
        }
      }
    }
    hit.t = best
    hit.tri = tri
    return tri >= 0
  }

  const channels = names.length * 3
  const at = name => names.indexOf(name) * 3
  const zenith = at('zenith'), horizon = at('horizon')
  const keyAt = keys.map((_, i) => at('key' + i))
  const near = new Map()
  const lampsNear = (x, z) => {
    const id = Math.floor(x / 4) + ',' + Math.floor(z / 4)
    let list = near.get(id)
    if (!list) {
      const cx = (Math.floor(x / 4) + .5) * 4, cz = (Math.floor(z / 4) + .5) * 4
      near.set(id, list = lamps.filter(l => Math.hypot(l.x - cx, l.z - cz) < l.radius + 2.9))
    }
    return list
  }
  const roomOf = (x, y, z) => rooms.findIndex(r => Math.abs(x - r.x) < r.w / 2 - .08 && Math.abs(z - r.z) < r.d / 2 - .08 && y < r.h) + 1

  // Irradiance on a surface from the last pass's probes, as the shader reads it.
  function bounced(probes, x, y, z, nx, ny, nz, out) {
    const px = x + nx * .5, py = y + ny * .5, pz = z + nz * .5
    const box = layout.boxes[roomOf(px, py, pz)]
    const [rx, ry, rz] = box.res
    const g = [[px, 0, rx], [py, 1, ry], [pz, 2, rz]].map(([v, k, res]) => {
      let t = Math.max(0, Math.min(1, (v - box.min[k]) / (box.max[k] - box.min[k])))
      if (k === 1) t = t ** box.curve
      const c = Math.max(.5, Math.min(res - .5, t * res)) - .5, i = Math.min(res - 2, Math.floor(c))
      return [Math.max(0, i), Math.max(0, Math.min(1, c - Math.max(0, i)))]
    })
    const n = [nx, ny, nz]
    for (let corner = 0; corner < 8; corner++) {
      const cx = g[0][0] + (corner & 1), cy = g[1][0] + (corner >> 1 & 1), cz = g[2][0] + (corner >> 2 & 1)
      const w = (corner & 1 ? g[0][1] : 1 - g[0][1]) * (corner & 2 ? g[1][1] : 1 - g[1][1]) * (corner & 4 ? g[2][1] : 1 - g[2][1])
      if (!w) continue
      const probe = box.first + (cz * ry + cy) * rx + cx
      for (let axis = 0; axis < 3; axis++) {
        const share = w * n[axis] * n[axis], from = (probe * 6 + axis * 2 + (n[axis] <= 0 ? 1 : 0)) * channels
        for (let c = 0; c < channels; c++) out[c] += probes[from + c] * share
      }
    }
  }

  const E = new Float64Array(channels)
  // One probe: rays all round, each carrying what it sees of every source. `bounce` keeps only what
  // came off surfaces: that is what the next pass may add, since it looks for the sky itself.
  return function probe(index, p, rays, last, result, bounce) {
    let seed = (index * 7919 + 17) >>> 0
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const spin = random() * Math.PI * 2, face = new Float64Array(6 * channels), sky = new Float64Array(6 * channels)
    let behind = 0
    const give = (dx, dy, dz, radiance, into) => {
      const weights = [dx, -dx, dy, -dy, dz, -dz]
      for (let f = 0; f < 6; f++) {
        const w = weights[f]
        if (w <= 0) continue
        for (let c = 0; c < channels; c++) into[f * channels + c] += radiance[c] * w
      }
    }
    for (let i = 0; i < rays; i++) {
      const dy = 1 - 2 * (i + random()) / rays, r = Math.sqrt(Math.max(0, 1 - dy * dy))
      const turn = i * 2.399963229728653 + spin, dx = r * Math.cos(turn), dz = r * Math.sin(turn)
      E.fill(0)
      if (!trace(p[0], p[1], p[2], dx, dy, dz, 300, false)) {
        const up = smooth(.01, .72, dy), dim = dy < 0 ? .25 : 1
        for (let c = 0; c < 3; c++) {
          E[zenith + c] = up * dim
          E[horizon + c] = (1 - up) * dim
        }
        give(dx, dy, dz, E, sky)
        continue
      }
      const v = hit.tri * 9, t = hit.t
      let ax = tris[v + 3] - tris[v], ay = tris[v + 4] - tris[v + 1], az = tris[v + 5] - tris[v + 2]
      const bx = tris[v + 6] - tris[v], by = tris[v + 7] - tris[v + 1], bz = tris[v + 8] - tris[v + 2]
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      if (nx * dx + ny * dy + nz * dz > 0) {
        behind++
        nx = -nx
        ny = -ny
        nz = -nz
      }
      const tri = hit.tri
      const x = p[0] + dx * t + nx * .01, y = p[1] + dy * t + ny * .01, z = p[2] + dz * t + nz * .01
      // The sky, by one ray the surface's own cosine chooses.
      const u = random(), a = random() * Math.PI * 2, s = Math.sqrt(u), h = Math.sqrt(1 - u)
      const tx = Math.abs(nx) < .9 ? 1 : 0, ty = 1 - tx
      ax = ty * nz
      ay = -tx * nz
      az = tx * ny - ty * nx
      const al = Math.hypot(ax, ay, az)
      ax /= al
      ay /= al
      az /= al
      const cx = ny * az - nz * ay, cy = nz * ax - nx * az, cz = nx * ay - ny * ax
      const sx = ax * s * Math.cos(a) + cx * s * Math.sin(a) + nx * h
      const sy = ay * s * Math.cos(a) + cy * s * Math.sin(a) + ny * h
      const sz = az * s * Math.cos(a) + cz * s * Math.sin(a) + nz * h
      if (!trace(x, y, z, sx, sy, sz, 300, true)) {
        const up = smooth(.01, .72, sy), dim = sy < 0 ? .25 : 1
        for (let c = 0; c < 3; c++) {
          E[zenith + c] += Math.PI * up * dim
          E[horizon + c] += Math.PI * (1 - up) * dim
        }
      }
      keys.forEach((k, n) => {
        const facing = nx * k[0] + ny * k[1] + nz * k[2]
        if (facing > 0 && !trace(x, y, z, k[0], k[1], k[2], 300, true)) for (let c = 0; c < 3; c++) E[keyAt[n] + c] += facing
      })
      for (const l of lampsNear(x, z)) {
        const lx = l.x - x, ly = l.y - y, lz = l.z - z, d2 = lx * lx + ly * ly + lz * lz
        if (d2 > l.radius * l.radius) continue
        const d = Math.sqrt(d2) || 1e-4, facing = (nx * lx + ny * ly + nz * lz) / d
        if (facing <= 0) continue
        const cone = l.inner < -1.5 ? 1 : smooth(l.outer, l.inner, -(lx * l.dir[0] + ly * l.dir[1] + lz * l.dir[2]) / d)
        if (cone <= 0) continue
        const window = 1 - d2 * d2 / l.radius ** 4
        // Stop short of the lamp: its own glass and shade must not shut it in.
        if (d > .45 && trace(x, y, z, lx / d, ly / d, lz / d, d - .4, true)) continue
        const power = facing * cone * window * window / (d2 + l.soft)
        for (let c = 0; c < 3; c++) E[l.layer + c] += l.color[c] * power
      }
      if (last) bounced(last, x, y, z, nx, ny, nz, E)
      for (let c = 0; c < channels; c++) E[c] *= paint[tri * 3 + c % 3] / Math.PI
      give(dx, dy, dz, E, face)
    }
    const scale = 4 * Math.PI / rays
    for (let k = 0; k < face.length; k++) {
      result[index * 6 * channels + k] = (face[k] + sky[k]) * scale
      bounce[index * 6 * channels + k] = face[k] * scale
    }
    return behind / rays
  }
}

if (!isMainThread) {
  const probe = tracer(workerData)
  parentPort.on('message', ({ from, step, points, rays, last, result, bounce, back }) => {
    for (let i = from; i < points.length / 3; i += step) {
      back[i] = probe(i, [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], rays, last, result, bounce)
    }
    parentPort.postMessage(true)
  })
}

export const rgb9e5 = (r, g, b) => {
  const top = Math.min(65408, Math.max(r, g, b, 0))
  let exp = Math.max(-16, Math.floor(Math.log2(top || 1e-30))) + 16, unit = 2 ** (exp - 24)
  if (Math.floor(top / unit + .5) === 512) {
    exp++
    unit *= 2
  }
  const part = v => Math.min(511, Math.floor(Math.max(0, v) / unit + .5))
  return (exp << 27 | part(b) << 18 | part(g) << 9 | part(r)) >>> 0
}

/** Returns { head, data } for public/light/<map>.bin.
 *  scene: { map, tris: Float32Array, paint: Float32Array, rooms, lamps: [{x,y,z,color,dir,inner,outer,radius,soft,group}] } */
export async function traceLight(scene, { rays = 768, passes = 3, threads = availableParallelism(), log = console.log } = {}) {
  const { map, rooms } = scene, began = performance.now()
  const layout = probeBoxes(map, rooms), names = layersFor(map)
  const points = []
  for (const box of layout.boxes) {
    box.first = points.length / 3
    const [rx, ry, rz] = box.res
    for (let z = 0; z < rz; z++) for (let y = 0; y < ry; y++) for (let x = 0; x < rx; x++) {
      const t = [(x + .5) / rx, ((y + .5) / ry) ** (1 / box.curve), (z + .5) / rz]
      points.push(...t.map((v, k) => box.min[k] + v * (box.max[k] - box.min[k])))
    }
  }
  const probes = points.length / 3, channels = names.length * 3
  const tris = shared(scene.tris), paint = shared(scene.paint), built = buildTree(tris)
  const tree = { boxes: shared(built.boxes), links: shared(built.links), order: shared(built.order) }
  const keys = MAPS[map].keys.map(k => k.map(v => v / Math.hypot(...k)))
  const lamps = scene.lamps.map(l => {
    const d = l.dir ?? [0, -1, 0], n = Math.hypot(...d)
    return { ...l, dir: d.map(v => v / n), inner: l.inner ?? -2, outer: l.outer ?? -3, radius: l.radius ?? 8, soft: l.soft ?? .6, layer: names.indexOf(l.group) * 3 }
  })
  log(`tracing ${probes} probes x ${rays} rays x ${passes} passes, ${tris.length / 9} triangles, ${lamps.length} lamps, ${threads} threads`)
  const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url), {
    workerData: { tris, paint, tree, lamps, keys, layout, names, rooms }
  }))
  const where = shared(Float32Array.from(points))
  const back = new Float32Array(new SharedArrayBuffer(probes * 4))
  let result = null, last = null
  const room = () => new Float32Array(new SharedArrayBuffer(probes * 6 * channels * 4))
  try {
    for (let pass = 0; pass < passes; pass++) {
      const next = room(), bounce = room()
      await Promise.all(workers.map((worker, from) => new Promise((resolve, reject) => {
        worker.once('message', resolve)
        worker.once('error', reject)
        worker.postMessage({ from, step: threads, points: where, rays, last, result: next, bounce, back })
      })))
      result = next
      last = bounce
      fill(result, back, layout, channels)
      fill(last, back, layout, channels)
      log(`pass ${pass + 1}: ${((performance.now() - began) / 1000).toFixed(1)} s`)
    }
  } finally {
    await Promise.all(workers.map(w => w.terminate()))
  }
  const { face, width, height, depth } = layout
  const data = new Uint32Array(width * height * depth * names.length)
  for (const box of layout.boxes) {
    const [rx, ry, rz] = box.res
    for (let z = 0; z < rz; z++) for (let y = 0; y < ry; y++) for (let x = 0; x < rx; x++) {
      const probe = box.first + (z * ry + y) * rx + x
      for (let f = 0; f < 6; f++) for (let layer = 0; layer < names.length; layer++) {
        const v = (probe * 6 + f) * channels + layer * 3
        data[(layer * depth + y) * width * height + (box.row + z) * width + f * face + x] = rgb9e5(result[v], result[v + 1], result[v + 2])
      }
    }
  }
  const inside = [...back].filter(v => v > .25).length
  return { head: { map, width, height, depth, layers: names, rays, passes, probes, inside, made: new Date().toISOString() }, data }
}

// A probe that sees mostly the backs of faces stands inside something: it takes its neighbours' light,
// so that nothing near a wall reads black.
function fill(result, back, layout, channels) {
  for (const box of layout.boxes) {
    const [rx, ry, rz] = box.res, id = (x, y, z) => box.first + (z * ry + y) * rx + x
    const good = new Uint8Array(rx * ry * rz)
    for (let i = 0; i < good.length; i++) good[i] = back[box.first + i] > .25 ? 0 : 1
    for (let round = 0; round < 24; round++) {
      const found = []
      for (let z = 0; z < rz; z++) for (let y = 0; y < ry; y++) for (let x = 0; x < rx; x++) {
        if (good[id(x, y, z) - box.first]) continue
        const from = [[x - 1, y, z], [x + 1, y, z], [x, y - 1, z], [x, y + 1, z], [x, y, z - 1], [x, y, z + 1]]
          .filter(([a, b, c]) => a >= 0 && b >= 0 && c >= 0 && a < rx && b < ry && c < rz && good[id(a, b, c) - box.first])
          .map(n => id(...n))
        if (from.length) found.push([id(x, y, z), from])
      }
      if (!found.length) break
      for (const [at, from] of found) {
        for (let k = 0; k < 6 * channels; k++) result[at * 6 * channels + k] = from.reduce((sum, n) => sum + result[n * 6 * channels + k], 0) / from.length
        good[at - box.first] = 1
      }
    }
  }
}
