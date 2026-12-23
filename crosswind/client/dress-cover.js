// Cover for the strike: crate stacks, sacks, sandbag and sleeper barricades.
// Every piece is built inside its authoritative collision box, never outside.
import * as THREE from 'three'
import { boxes, rooms } from '../shared/storm.js'
import { groundAt } from './rainstreet-maps.js'
import { streetHeight } from './rainstreet-height.js'
import { PANELS } from '../shared/tram.js'
import { masonryBatch } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'
import { dressMaterial } from './dress-kit.js'
import { makeDressAtlas } from './dress-posters.js'
import { block, lampward } from './debris.js'
// Sacks are one smooth instanced pillow: fat middle, pinched and creased ends.
const sacks = []
function sack(f, u, y, v, len, ht, dep, tint) {
  sacks.push({ at: f.pt(u, y, v), yaw: Math.atan2(f.nx, f.nz), size: [len / 2, ht / 2, dep / 2], tint })
}
function sackMesh(low) {
  const geometry = new THREE.SphereGeometry(1, low ? 9 : 12, low ? 6 : 7)
  geometry.rotateZ(Math.PI / 2)
  const p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv')
  const soft = (n, power) => Math.sign(n) * Math.abs(n) ** power
  for (let i = 0; i < p.count; i++) {
    const x = soft(p.getX(i), .42), end = 1 - .42 * THREE.MathUtils.smoothstep(Math.abs(x), .72, 1)
    const r = Math.hypot(p.getY(i), p.getZ(i)) || 1
    const ring = Math.sqrt(Math.max(0, 1 - p.getX(i) ** 2)) ** .35
    const y = soft(p.getY(i) / r, .62) * ring, z = soft(p.getZ(i) / r, .62) * ring
    const crease = 1 + .035 * Math.sin(x * 9 + z * 5) * Math.sin(y * 7 + x * 3)
    p.setXYZ(i, x, y * end * crease, z * (1 - (1 - end) * .35) * crease)
    uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3)
  }
  geometry.computeVertexNormals()
  // Baked contact shade in the belly of each sack.
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => {
    const k = .5 + .5 * THREE.MathUtils.smoothstep(p.getY(i), -.85, .35)
    return [k, k, k]
  }).flat(), 3))
  const mesh = new THREE.InstancedMesh(geometry, dressMaterial('hessian_230', { gain: 1.2, roughness: .97 }), sacks.length)
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Euler(), colour = new THREE.Color()
  sacks.forEach((s, i) => {
    tilt.set(Math.sin(i * 7.3) * .035, s.yaw + Math.sin(i * 3.7) * .02, Math.sin(i * 5.1) * .03)
    at.compose(new THREE.Vector3(...s.at), turn.setFromEuler(tilt), new THREE.Vector3(...s.size))
    mesh.setMatrixAt(i, at)
    mesh.setColorAt(i, colour.setHex(s.tint))
  })
  mesh.name = 'Blackwater / cover / sacks'
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

const burlap = [0xc4c2b4, 0x9a9a8c, 0xd8d4c2, 0x7d7c70, 0xb0ac9a]

// One boarded crate, its outer faces inside [w,h,d] around the local origin.
function crate(f, base, w, h, d, tint, open, rand, atlas, make = 0, marked = false) {
  const half = [w / 2, d / 2]
  f.relief(0, base + h / 2, d / 2 - .045, w - .09, h - .06, d - .09, 0x4a3a2a, 'timber', true)
  for (let side = 0; side < 4; side++) {
    if (!open[side]) continue
    const depth = side % 2 ? half[0] : half[1], span = side % 2 ? d : w
    const s = f.child(side === 1 ? depth : side === 3 ? -depth : 0, side === 0 ? depth : side === 2 ? -depth : 0, side * Math.PI / 2)
    if (make) {
      // 1: close boarded and iron strapped. 2: a ply tea chest with a tinned edge.
      if (make === 1) {
        const n = Math.max(3, Math.round(span / .19))
        for (let i = 0; i < n; i++) {
          const bw = (span - .02) / n
          s.relief(-span / 2 + .01 + (i + .5) * bw, base + h / 2, -.012 - rand() * .012, bw - .008, h - .012, .025,
            rand() < .2 ? 0xb29a78 : tint, 'timber')
        }
        for (const p of [-.33, .33]) {
          s.plane(0, base + h * (.5 + p), -.007, span - .02, .045, 0x3b3a38, 'timber')
          for (let u = -span / 2 + .07; u < span / 2; u += .24) s.plane(u, base + h * (.5 + p), -.005, .016, .016, 0xb8b4ac, 'timber')
        }
      } else {
        s.relief(0, base + h / 2, -.014, span - .03, h - .016, .02, 0xfff0c4, 'timber')
        for (const p of [-1, 1]) {
          s.relief(p * (span / 2 - .027), base + h / 2, -.008, .024, h - .012, .02, 0x8d9498, 'timber')
          s.relief(0, base + h / 2 + p * (h / 2 - .022), -.009, span - .05, .024, .02, 0x8d9498, 'timber')
        }
      }
      continue
    }
    const boards = Math.max(3, Math.round(h / .17))
    for (let i = 0; i < boards; i++) {
      const bh = (h - .02) / boards
      s.relief((rand() - .5) * .006, base + .01 + (i + .5) * bh, -.028 - rand() * .007, span - .03, bh - .012, .025,
        rand() < .15 ? 0x9b7f60 : tint, 'timber')
    }
    for (const p of [-1, 1]) {
      s.relief(p * (span / 2 - .052), base + h / 2, -.003, .09, h - .012, .03, 0xe2c59e, 'timber')
      s.relief(0, base + h / 2 + p * (h / 2 - .052), -.004, span - .16, .09, .03, 0xd9bb93, 'timber')
      for (const q of [-1, 1]) s.plane(p * (span / 2 - .052), base + h / 2 + q * (h / 2 - .05), -.001, .022, .022, 0x2a2a28, 'timber')
    }
    // Diagonal brace.
    const x = span / 2 - .12, y0 = base + .11, y1 = base + h - .11, z = -.008, t = .05
    const lean = rand() < .5 ? -1 : 1
    s.quad('timber', 0xd4b48b, s.pt(-x * lean - t, y0, z), s.pt(-x * lean + t, y0, z), s.pt(x * lean + t, y1, z), s.pt(x * lean - t, y1, z))
    // No handbill where a shipping mark has to be read.
    if (rand() < .24 && !marked) {
      s.plane((rand() - .5) * span * .3, base + h * .55, -.001, .3, .45, 0xc9c0ae, 'bill', atlas.tiles[Math.floor(rand() * 6)])
    }
  }
  const n = Math.max(3, Math.round(w / .18))
  for (let i = 0; i < n; i++) {
    f.horizontal(-w / 2 + (i + .5) * w / n, base + h - .008 - rand() * .006, 0, w / n - .012, d - .02, i % 3 ? tint : 0xb59a78, 'timber')
  }
}

// Split a length into pieces of uneven size that still fill it exactly.
function partition(total, unit, spread, rand) {
  const n = Math.max(1, Math.round(total / unit))
  const parts = Array.from({ length: n }, () => 1 + (rand() - .5) * spread)
  const sum = parts.reduce((a, v) => a + v, 0)
  return parts.map(v => v * total / sum)
}

// Raw pine, sea-greyed, tarred, green depot paint, red oxide.
const woods = [0xfff0cc, 0xfff0cc, 0xc8c6c0, 0x6a625a, 0x7f9c8c, 0xc9806a, 0xd8c29a]
const pale = [0xfff6dc, 0xfff0cc, 0xfff0cc, 0xf0d8a8, 0xd8d4c8]

function freight(b, frame, y, atlas, low) {
  const h = b.h - y
  const f = frame(b.x, b.z)
  const lamp = lampward(b.x, b.z)
  // The two strike walls are what a round opens on: pale new cases, all marked.
  const spawnWall = Math.abs(b.x) < 6 && Math.abs(b.z) > 20
  let seed = (b.x * 9859 + b.z * 5107) | 0
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  // Sacking packed down the middle, so no gap between cases shows daylight.
  f.relief(0, y + h / 2 - .03, .11, b.w - .08, h - .1, .22, 0x4a463a, 'canvas', true)
  const widths = partition(b.w, 1, .8, rand), depths = partition(b.d, 1.05, .5, rand)
  let left = -b.w / 2
  widths.forEach((w, i) => {
    let back = -b.d / 2
    depths.forEach((d, j) => {
      const u = left + w / 2, v = back + d / 2
      back += d
      const open = [j === depths.length - 1, i === widths.length - 1, j === 0, i === 0]
      const courses = partition(h, .66, .9, rand)
      let base = y
      courses.forEach((ht, k) => {
        const top = k === courses.length - 1
        // Stacked in a hurry: one in four has been shoved round, none sit flush.
        const shoved = rand() < .26
        const cell = f.child(u, v, low ? 0 : (rand() - .5) * (shoved ? .5 : top ? .14 : .05))
        if (courses.length > 1 && top && (i + j + ((b.x + b.z) | 0)) % 3 === 0) {
          const rows = Math.max(2, Math.round(ht / .22)), along = w > d
          const g = cell.child(0, 0, along ? 0 : Math.PI / 2)
          const len = along ? w : d, dep = along ? d : w
          for (let r = 0; r < rows; r++) for (const p of [-1, 1]) {
            sack(g, (rand() - .5) * .08, base + (r + .5) * ht / rows, p * dep * .25, len * (.9 + rand() * .1), ht / rows * 1.22, dep * .5,
              burlap[Math.floor(rand() * 5)])
          }
        } else {
          const make = [0, 1, 2, 2][Math.floor(rand() * 4)]
          const tint = spawnWall ? pale[Math.floor(rand() * pale.length)] : woods[Math.floor(rand() * woods.length)]
          // Short and shallow cases leave ledges and black slots between them.
          const narrow = low ? 0 : .03 + rand() * .11, shallow = low ? 0 : rand() * rand() * .26
          const cw = w - narrow, cd = d - .04 - shallow
          crate(cell, base, cw, ht - .012, cd, tint, open, rand, atlas, make, spawnWall)
          for (let side = 0; side < 4; side++) {
            const span = side % 2 ? cd : cw
            // Marks go on the plain faces, big enough to read across the street.
            if (!open[side] || ht < .34 || span < .5 || rand() < (spawnWall ? .08 : .35)) continue
            const face = (side % 2 ? cw : cd) / 2
            const s = cell.child(side === 1 ? face : side === 3 ? -face : 0, side === 0 ? face : side === 2 ? -face : 0, side * Math.PI / 2)
            const size = Math.min(.84, span - .1, (ht - .08) * 2.7)
            s.plane((rand() - .5) * (span - size) * .5, base + ht * .52, .018, size, size * .36, 0xffffff, 'bill', atlas.marks[Math.floor(rand() * 8)])
          }
          // The worn front edge of each case catches whatever light there is.
          if (!low && open[0]) block(cell, 'timber', 0xfff6e0, [0, base + ht - .022, cd / 2 - .02], [cw - .06, .018, .03], [], lamp)
        }
        base += ht
      })
    })
    left += w
  })
  // No tarpaulin or lashing on the strike walls: their marks are what a round opens on.
  if (b.w < 3 || low || spawnWall) return
  for (const turn of [0, Math.PI]) lash(f.child(0, 0, turn), b, y, rand)
}

// A handcart thrown on its side against the works: spoked wheels, bed boards, shafts.
function cart(s, y, face, height, lamp) {
  const r = Math.min(.46, (height - .06) / 2)
  const wheel = (u, cy, v, spin, lean) => {
    const at = a => [u + Math.cos(a) * r, cy + Math.sin(a) * r, v + Math.sin(a) * lean]
    for (let k = 0; k < 16; k++) {
      const a = spin + k * Math.PI / 8
      s.beam(at(a), at(a + Math.PI / 8), .042, 0xb9563c, 'timber', 6)
      const rim = at(a).map((value, n) => n < 2 ? (value - (n ? cy : u)) * 1.09 + (n ? cy : u) : value + .012)
      const next = at(a + Math.PI / 8).map((value, n) => n < 2 ? (value - (n ? cy : u)) * 1.09 + (n ? cy : u) : value + .012)
      s.beam(rim, next, .014, 0x6a6e72, 'timber', 4)
      if (k % 2 === 0) s.beam([u, cy, v + .02], at(a), .021, 0xd8a878, 'timber', 5)
    }
    s.beam([u, cy, v - .05], [u, cy, v + .06], .075, 0x8a4a36, 'timber', 8)
  }
  const bed = Math.min(.82, height - .14)
  for (let k = 0; k < 5; k++) {
    block(s, 'timber', k % 2 ? 0x8fb09c : 0x7b9a88, [0, y + .08 + bed * (k + .5) / 5, face - .075], [1.3, bed / 5 - .016, .045], [0, -.05, .06], lamp)
  }
  for (const u of [-.55, .55]) block(s, 'timber', 0xc7a47c, [u, y + .08 + bed / 2, face - .045], [.075, bed + .05, .035], [0, -.05, .06], lamp)
  wheel(-.56, y + r + .02, face - .005, .2, 0)
  wheel(.66, y + r * .86, face - .02, .5, .03)
  for (const dy of [.16, .5]) s.beam([.6, y + dy, face - .04], [1.42, y + .04 + dy * .4, face - .03], .032, 0xd0ac80, 'timber', 6)
}

// What holds a barricade together: boards nailed askew across the joints and,
// on one section of each line, a lorry sheet roped over the top.
function lash(s, b, y, rand) {
  const face = b.d / 2 - .006
  for (let n = 0; n < 2; n++) {
    const u0 = -b.w / 2 + .12 + rand() * b.w * .3, u1 = b.w / 2 - .12 - rand() * b.w * .3
    const y0 = y + .25 + rand() * (b.h - y - .8), y1 = y0 + (rand() - .5) * .9
    const tint = rand() < .5 ? 0xb0a288 : 0xe0cca6
    s.quad('timber', tint, s.pt(u0, y0, face), s.pt(u1, y1, face), s.pt(u1, y1 + .15, face), s.pt(u0, y0 + .13, face))
    for (const [u, h] of [[u0 + .09, y0 + .07], [u1 - .09, y1 + .08]]) s.plane(u, h, face + .001, .028, .028, 0x1d1c1a, 'timber')
  }
  if (b.x * b.z > -20) return
  const cols = 9, rows = 5, span = b.w * .48, start = -span / 2 + (rand() - .5) * b.w * .3, top = b.h + .012
  const foot = Array.from({ length: cols + 1 }, () => y + .2 + rand() * (b.h - y) * .45)
  const at = (i, j) => s.pt(start + span * i / cols, top - (top - foot[i]) * j / rows,
    j ? b.d / 2 - .002 - (i % 2) * .03 : b.d / 2)
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) s.quad('canvas', i % 2 ? 0x9aa08c : 0xc6cab2, at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j))
    s.quad('canvas', 0xb0b49e, at(i, 0), at(i + 1, 0), s.pt(start + span * (i + 1) / cols, top, 0), s.pt(start + span * i / cols, top, 0))
  }
  const tie = y + (b.h - y) * .66
  s.beam([start - .1, tie - .12, b.d / 2], [start + span / 2, tie, b.d / 2 + .004], .012, 0x8d7a56, 'canvas', 5)
  s.beam([start + span / 2, tie, b.d / 2 + .004], [start + span + .1, tie - .2, b.d / 2], .012, 0x8d7a56, 'canvas', 5)
}

function barricade(b, frame, y, atlas, index) {
  const h = b.h - y
  const alongX = b.w > b.d
  const len = alongX ? b.w : b.d, depth = alongX ? b.d : b.w
  const f = frame(b.x, b.z, alongX ? 0 : 1, alongX ? 1 : 0)
  const lamp = lampward(b.x, b.z)
  // The side the avenue sees.
  const front = (alongX ? -Math.sign(b.z) : -Math.sign(b.x)) || 1
  const carted = [0, 3, 9, 10].includes(index) && len > 2.6
  const cartAt = len * .16
  let seed = 77 + index * 991
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  if (index % 3 === 2) {
    // Lifted tram sleepers, whole, stacked crosswise: a course along the line,
    // then a course across it with the sawn ends showing.
    const rows = Math.round(h / .23), rh = h / rows
    const tar = () => [0x6f685e, 0x524c45, 0x84796a, 0x5d544a][Math.floor(rand() * 4)]
    const sleeper = (u, yy, v, long, across, angle = /** @type {[number?,number?,number?]} */ ([0])) => {
      block(f, 'timber', tar(), [u, yy, v], across ? [.24, rh - .018, long] : [long, rh - .018, .25], angle, lamp)
      for (const end of [-1, 1]) block(f, 'timber', 0xc9ac84, across ? [u, yy, v + end * (long / 2 + .004)] : [u + end * (long / 2 + .004), yy, v],
        across ? [.2, rh - .06, .01] : [.01, rh - .06, .21], angle, lamp)
    }
    const pieces = Math.ceil(len / 2.7)
    for (let r = 0; r < rows; r++) {
      const yy = y + (r + .5) * rh
      for (const p of [-1, 1]) {
        if (carted && p === front && yy < y + .9) continue
        // Joints fall in a different place in every course and on each face.
        const cut = pieces > 1 ? (rand() - .5) * .9 : 0
        for (let i = 0; i < pieces; i++) {
          const from = -len / 2 + i * len / pieces + (i ? cut : 0), to = -len / 2 + (i + 1) * len / pieces + (i < pieces - 1 ? cut : 0)
          const long = to - from - .03 - rand() * .08
          sleeper((from + to) / 2 + (rand() - .5) * .05, yy, p * (depth / 2 - .19 - rand() * .07), long, false, [(rand() - .5) * .035])
        }
      }
      // Cross sleepers tie the two faces at the ends of every other course.
      if (r % 2) for (const end of [-1, 1]) sleeper(end * (len / 2 - .18 - rand() * .12), yy, 0, depth - .02, true, [(rand() - .5) * .14])
    }
    // One on each face slid off the top and leans where it stopped.
    const long = Math.min(2.3, len * .8), tip = Math.asin(Math.min(.95, (h - .08) / long))
    for (const p of [-1, 1]) {
      if (carted && p === front) continue
      block(f, 'timber', 0x9a8a74, [-p * len * .17, y + Math.sin(tip) * long / 2 + .05, p * (depth / 2 - .01)], [long, .21, .12], [0, 0, p * tip], lamp)
    }
  } else {
    const rows = Math.round(h / .22), rh = h / rows
    for (let r = 0; r < rows; r++) {
      const n = Math.max(2, Math.round(len / .66)), each = len / n
      const offset = r % 2 ? each / 2 : 0
      const count = r % 2 ? n - 1 : n
      for (const p of [-1, 1]) for (let i = 0; i < count; i++) {
        const u = -len / 2 + offset + (i + .5) * each + (rand() - .5) * .07
        // The cart takes the front face of its stretch.
        if (carted && p === front && Math.abs(u - cartAt) < .85 && r * rh < .9) continue
        sack(f, u, y + (r + .5) * rh, p * depth * (.24 - rand() * .02),
          each * (.96 + rand() * .1), rh * (1.14 + rand() * .14), depth * .52, burlap[Math.floor(rand() * 5)])
      }
      if (r % 2) for (const s of [-1, 1]) {
        sack(f.child(s * (len / 2 - each / 4), 0, Math.PI / 2), 0, y + (r + .5) * rh, 0, depth * .98, rh * 1.2, each * .52, burlap[r % 5])
      }
    }
  }
  if (carted) cart(f.child(cartAt, 0, front > 0 ? 0 : Math.PI), y, depth / 2, Math.min(h, 1.05), lamp)
  // A picket sign propped against the works on either side.
  for (const side of [-1, 1]) {
    if (side === front && (carted || index % 3 === 2)) continue
    // Keep the tram switch panels readable.
    if (rand() < .25 || PANELS.some(p => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2 + .1)) continue
    const g = f.child((rand() - .5) * len * .6, side * (depth / 2 + .012), side < 0 ? Math.PI : 0)
    g.beam([0, y - .0, .11], [0, y + .5, .03], .019, 0x8d7357, 'timber', 5)
    g.quad('timber', 0x9d8569, g.pt(-.24, y + .42, .044), g.pt(.24, y + .42, .044), g.pt(.24, y + .98, .02), g.pt(-.24, y + .98, .02))
    g.quad('bill', 0xd8d0c0, g.pt(-.22, y + .45, .05), g.pt(.22, y + .45, .05), g.pt(.22, y + .95, .028), g.pt(-.22, y + .95, .028),
      atlas.tiles[[0, 1, 2, 5][index % 4]])
  }
}

// Flat litter only: nothing here rises high enough to read as cover.
function strikeLitter(frame, atlas, floorAt) {
  let seed = 1947
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const drop = (x, z, w, d, tile, tint) => {
    frame(x, z).child(0, 0, rand() * 6.28).horizontal(0, floorAt(x, z) + .006 + rand() * .006, 0, w, d, tint, 'bill', true, atlas.tiles[tile])
  }
  // Handbills blown into drifts: the south gate, the tram crossing, the bar door.
  for (const [x, z, n, spread] of [[-1.5, 26, 16, 2.6], [3.5, 22, 9, 1.8], [-5.6, 17, 14, 1.6], [-6, 9.2, 8, 1],
    [1, 4, 10, 3], [-4, -6.4, 7, 1.5], [-21, -7, 12, 3], [22, -1, 8, 2]]) {
    for (let i = 0; i < n; i++) {
      const r = rand() * rand() * spread * 1.5, a = rand() * 6.28
      drop(x + Math.cos(a) * r, z + Math.sin(a) * r, .2, .29, [0, 2, 3, 4, 5][i % 5], rand() < .5 ? 0x8d887c : 0xa8a294)
    }
  }
  // Dropped placards, sticks and all.
  for (const [x, z, tile] of [[1.9, 25.3, 0], [-3.1, 13.2, 1], [2.3, -4.6, 5], [-24.8, -9.5, 2]]) {
    const y = floorAt(x, z)
    const g = frame(x, z).child(0, 0, rand() * 6.28)
    g.horizontal(0, y + .022, 0, .52, .74, 0x8d7b63, 'timber')
    g.horizontal(0, y + .028, 0, .47, .69, 0xb9b1a0, 'bill', true, atlas.tiles[tile])
    g.beam([0, y + .02, .36], [.06, y + .02, 1.05], .019, 0x8d7357, 'timber', 5)
  }
  // Plane leaves blown into the channels under the kerbs and the dry corners.
  const tints = [0x8a6c38, 0x60482a, 0x9a8248, 0x4a3826, 0x6e5c32, 0x8c877a]
  for (let n = 0, tries = 0; n < 2200 && tries < 60000; tries++) {
    let x, z
    if (tries % 5 < 3) {
      x = (rand() < .5 ? -1 : 1) * (6.47 - rand() ** 3 * 1.1)
      z = rand() * 72 - 36
      if (Math.sin(z * .53 + x) + Math.sin(z * .19) < -.3) continue
    } else {
      x = rand() * 68 - 34
      z = rand() * 68 - 34
      if (Math.max(groundAt(x, z, 2), groundAt(x, z, 1) * .7) < .35 + rand() * .4) continue
    }
    if (boxes.some(b => !b.y && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)) continue
    if (rooms.some(r => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2)) continue
    const size = .045 + rand() * .045, y = streetHeight(x, z) + .012 + rand() * .01
    const g = frame(x, z).child(0, 0, rand() * 6.28)
    // Cupped, so an edge lifts off the stone and catches the lamp.
    const lift = () => y + rand() * size * .5
    g.quad('bill', tints[Math.floor(rand() * tints.length)], g.pt(-size, lift(), size), g.pt(size, y, size),
      g.pt(size, lift(), -size), g.pt(-size, y, -size), atlas.leaf)
    n++
  }
  // Setts prised out of the roadway.
  for (const [x, z] of [[-4.3, 9.1], [-4.8, 6.1], [3.4, -20], [13.8, 28.1], [-29.4, 25.8]]) {
    for (let i = 0; i < 9; i++) {
      const px = x + (rand() - .5) * 1.5, pz = z + (rand() - .5) * .9
      const g = frame(px, pz).child(0, 0, rand() * 6.28)
      g.relief(0, floorAt(px, pz) + .045, .07, .17, .09, .13, rand() < .5 ? 0x6d6e6c : 0x55585c, 'timber', true)
    }
  }
}

export function buildCover(scene, floorAt, low) {
  sacks.length = 0
  const batch = masonryBatch(SCAN_METRES)
  const atlas = makeDressAtlas()
  let barriers = 0
  for (const b of boxes) {
    if (b.kind === 'barrier') barricade(b, batch.frame, floorAt(b.x, b.z), atlas, barriers++)
    if (b.kind === 'crate') freight(b, batch.frame, floorAt(b.x, b.z), atlas, low)
  }
  strikeLitter(batch.frame, atlas, floorAt)
  const timber = scannedMaterial('timber', { vertexColors: true, roughness: .95 })
  // The scan is a red-brown floor; freight is grey-gold softwood.
  timber.color.setRGB(2.1, 2.7, 3.3)
  const group = batch.finish({
    timber,
    canvas: dressMaterial('hessian_230', { gain: 1.1, roughness: .96, side: THREE.DoubleSide }),
    bill: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas.texture, roughness: .85, alphaTest: .45,
      polygonOffset: true, polygonOffsetFactor: -1 })
  })
  group.name = 'Blackwater / strike cover'
  for (const mesh of group.children) mesh.name = mesh.name.replace('Blackwater / ', 'Blackwater / cover / ')
  group.add(sackMesh(low))
  scene.add(group)
}
