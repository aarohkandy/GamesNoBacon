// Cover for the strike: crate stacks, sacks, sandbag and sleeper barricades.
// Every piece is built inside its authoritative collision box, never outside.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { boxes, rooms } from '../shared/storm.js'
import { groundAt } from './rainstreet-maps.js'
import { streetHeight } from './rainstreet-height.js'
import { PANELS } from '../shared/tram.js'
import { masonryBatch } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial, alsoWait } from './materials.js'
import { dressMaterial, placeProps } from './dress-kit.js'
import { makeDressAtlas } from './dress-posters.js'
import { block, lampward } from './debris.js'
import { buildBarricade } from './dress-barricade.js'
// Sacks, crates and drums are scans (public/dress/cover/cover.glb), each normalised to a unit
// box in Blender so one instance fills exactly the place it is given inside the collision box.
const placed = {}
function put(kind, f, u, y, v, size, tint, turn = 0) {
  (placed[kind] ??= []).push({ at: f.pt(u, y, v), yaw: Math.atan2(f.nx, f.nz) + turn, size, tint })
}
const sack = (f, u, y, v, len, ht, dep, tint, turn = 0) => put('bag', f, u, y - ht / 2, v, [len, ht, dep], tint, turn)

// Filled with sand, tied, rained on: never two the same shade.
const burlap = [0x9ea092, 0x7a7e70, 0xb0b0a2, 0x5e6256, 0x8a887a]

// A sewn hessian bag of sand, built in a unit box (x, z centred, y from 0): full and lumpy in
// the belly, flat where it rests, one end sewn into ears and the other tied to a neck.
export function sandbag(seed) {
  const long = 14, round = 10, wrap = round + 1
  const position = [], uv = [], shade = [], index = []
  const lump = (t, a) => .075 * Math.sin(t * 4.7 + seed * 2.1) * Math.sin(a * 2 + seed * 4.3) +
    .045 * Math.sin(t * 11.3 + a * 3 + seed * 5.7) + .025 * Math.sin(t * 23 - a * 5 + seed)
  for (let i = 0; i <= long; i++) {
    const t = i / long * 2 - 1, end = Math.abs(t)
    // How full the section is (tall, wide) along the bag.
    let tall = Math.pow(Math.max(0, 1 - Math.pow(end, 4)), .55), wide = Math.pow(Math.max(0, 1 - Math.pow(end, 7)), .42)
    if (t < -.9) { tall = Math.max(tall, .1); wide = Math.max(wide, .74) }
    const neck = THREE.MathUtils.smoothstep(t, .55, .84), flare = THREE.MathUtils.smoothstep(t, .86, 1)
    wide = THREE.MathUtils.lerp(wide, .24 + .3 * flare, neck)
    tall = THREE.MathUtils.lerp(tall, .26 - .14 * flare, neck)
    for (let j = 0; j <= round; j++) {
      const a = j / round * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
      const k = 1 + lump(t, a) + .09 * Math.sin(a * 7 + seed) * THREE.MathUtils.smoothstep(t, .45, .8)
      const z = Math.sign(c) * Math.pow(Math.abs(c), .62) * .5 * wide * k * (s < 0 ? 1.04 : .95)
      // The middle of the top has sunk; the underside lies flat.
      const dip = s > 0 ? .11 * s * Math.exp(-Math.pow((t - .22 * Math.sin(seed * 3)) / .42, 2)) : 0
      let y = s >= 0 ? .42 + .58 * Math.pow(s, .68) * tall * k - dip : .42 - .42 * Math.pow(-s, .42) * Math.max(tall, .42)
      y = THREE.MathUtils.clamp(y + .04 * t * Math.sin(seed * 5), 0, 1.04)
      position.push(t * .5 + .012 * Math.sin(a * 2 + seed) * end, y, THREE.MathUtils.clamp(z, -.52, .52))
      uv.push((t + 1) * 1.5 + seed * .37, j / round * 4)
      const blot = Math.max(0, Math.sin(t * 3.1 + seed * 7) * Math.sin(a * 2 + seed * 3))
      const dark = (.42 + .58 * THREE.MathUtils.smoothstep(y, .02, .72)) * (1 - .2 * neck) * (1 - .24 * blot)
      shade.push(dark, dark * (1 - .03 * blot), dark * (1 - .09 * blot))
      if (i < long && j < round) {
        const n = i * wrap + j
        index.push(n, n + wrap, n + 1, n + 1, n + wrap, n + wrap + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  geometry.computeVertexNormals()
  // The seam column is doubled for the weave: give both copies one normal.
  const normal = geometry.getAttribute('normal')
  for (let i = 0; i <= long; i++) {
    const p = i * wrap, q = p + round
    const x = normal.getX(p) + normal.getX(q), y = normal.getY(p) + normal.getY(q), z = normal.getZ(p) + normal.getZ(q)
    const l = Math.hypot(x, y, z) || 1
    normal.setXYZ(p, x / l, y / l, z / l)
    normal.setXYZ(q, x / l, y / l, z / l)
  }
  return geometry
}
// Stacks and street barriers use the scanned sack, slumped: full in the belly, gathered flat at the
// ends, dark where it sits.
function slump(source) {
  const geometry = source.clone()
  const p = geometry.getAttribute('position'), shade = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const end = THREE.MathUtils.smoothstep(Math.abs(x), .36, .5), side = THREE.MathUtils.smoothstep(Math.abs(z), .22, .5)
    const full = 1.12 - .36 * end - .22 * side
    p.setXYZ(i, x, .5 + (y - .5) * full - .05 * end, z * (1 - .1 * end) + .025 * Math.sin(x * 11) * side)
    const k = .45 + .55 * THREE.MathUtils.smoothstep(y, .05, .8) * (1 - .25 * end)
    shade.push(k, k, k)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  geometry.computeVertexNormals()
  return geometry
}
// Instance tints over the scans: fresh, weathered, tarred and damp.
const woods = [0xffffff, 0xe8e0d0, 0xc4bcae, 0x9a948a, 0xf2e2c4]
const tarred = [0xc4bcb0, 0xa89e92, 0xd8cab6, 0xb4a28c, 0xccc0ae]
const pale = [0xffffff, 0xfff0d0, 0xe6dccb, 0xf4e6c8, 0xd8cdb8]

// sewn: the rebuilt barricades' own bags (sandbag above); everything else gets the slumped scan.
export function scans(group, items, prefix = 'Blackwater / cover / ', sewn = false) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return
  alsoWait(new GLTFLoader().loadAsync('/dress/cover/cover.glb').then(gltf => {
    const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    const roll = new THREE.Quaternion(), tilt = new THREE.Euler()
    const colour = new THREE.Color(), position = new THREE.Vector3(), scale = new THREE.Vector3()
    const hash = n => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1
    if (sewn && items.bag?.length) {
      const cloth = dressMaterial('hessian_230', { gain: 1.2, roughness: 1, envMapIntensity: .5 })
      for (let v = 0; v < 3; v++) {
        const list = items.bag.filter((_, i) => i % 3 === v)
        if (!list.length) continue
        const mesh = new THREE.InstancedMesh(sandbag(v + 1), cloth, list.length)
        list.forEach((item, n) => {
          const i = n * 3 + v
          // Laid by hand: necks either way, each one settled and filled its own way.
          turn.setFromAxisAngle(up, item.yaw + (hash(i + 3) < .5 ? Math.PI : 0) + (hash(i + 7) - .5) * .16)
          turn.multiply(roll.setFromEuler(tilt.set((hash(i) - .5) * .16, 0, (hash(i + 1) - .5) * .12)))
          if (item.roll) turn.multiply(roll.setFromEuler(tilt.set(0, 0, item.roll)))
          scale.fromArray(item.size)
          scale.x *= 1.02 + .14 * hash(i + 5)
          scale.y *= 1.06 + .24 * hash(i + 9)
          scale.z *= 1.06
          at.compose(position.fromArray(item.at), turn, scale)
          mesh.setMatrixAt(n, at)
          mesh.setColorAt(n, colour.setHex(item.tint))
        })
        mesh.computeBoundingSphere()
        mesh.name = prefix + 'bag'
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      }
    }
    for (const [kind, list] of Object.entries(items)) {
      if (kind === 'bag' && sewn) continue
      const node = gltf.scene.getObjectByName(kind)
      const parts = []
      node.traverse(o => { if (o instanceof THREE.Mesh) parts.push(o) })
      for (const part of parts) {
        let material = part.material
        if (kind === 'bag') {
          // The scanned cement sack keeps its folds; the paper print gives way to hessian.
          const cloth = dressMaterial('hessian_230', { gain: 1.25, roughness: .9 })
          cloth.normalMap = material.normalMap
          material = cloth
        } else {
          // Rain has been on it, but freight is rough timber, not varnish.
          material.roughness = 1.25
          material.color.setRGB(1.2, 1.42, 1.68)
        }
        const mesh = new THREE.InstancedMesh(kind === 'bag' ? slump(part.geometry) : part.geometry, material, list.length)
        list.forEach((item, i) => {
          turn.setFromAxisAngle(up, item.yaw)
          // Each bag settles its own way.
          if (kind === 'bag') turn.multiply(roll.setFromEuler(tilt.set(Math.sin(i * 7.3) * .07, Math.sin(i * 3.7) * .06, Math.sin(i * 5.1) * .06)))
          if (item.roll) turn.multiply(roll.setFromEuler(tilt.set(0, 0, item.roll)))
          at.compose(position.fromArray(item.at), turn, scale.fromArray(item.size))
          mesh.setMatrixAt(i, at)
          mesh.setColorAt(i, colour.setHex(item.tint))
        })
        mesh.computeBoundingSphere()
        mesh.name = prefix + kind
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      }
    }
  }))
}

// Split a length into pieces of uneven size that still fill it exactly.
function partition(total, unit, spread, rand) {
  const n = Math.max(1, Math.round(total / unit))
  const parts = Array.from({ length: n }, () => 1 + (rand() - .5) * spread)
  const sum = parts.reduce((a, v) => a + v, 0)
  return parts.map(v => v * total / sum)
}

function freight(b, frame, y, low) {
  const h = b.h - y
  const alongX = b.w >= b.d
  const long = alongX ? b.w : b.d, short = alongX ? b.d : b.w
  // u runs along the longer side of the stack.
  const f = frame(b.x, b.z, alongX ? 0 : 1, alongX ? 1 : 0)
  let seed = (b.x * 9859 + b.z * 5107) | 0
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  // Sacking packed down the middle, so no gap between cases shows daylight.
  f.relief(0, y + h / 2 - .08, .08, long - .24, h - .2, .16, 0x3a372e, 'canvas', true)
  // 0 mixed cases, 1 heavy crates, 2 sacked grain, 3 tea chests.
  const load = [0, 1, 3, 0, 2, 1][Math.abs(Math.round(b.x * 3 + b.z * 7)) % 6]
  const courses = partition(h, [.44, .72, .36, .4][load], .5, rand)
  const rows = Math.max(1, Math.round(short / [.56, .7, .5, .48][load]))
  let base = y
  courses.forEach((ht, k) => {
    const top = k === courses.length - 1
    for (let j = 0; j < rows; j++) {
      const dep = short / rows, v = -short / 2 + (j + .5) * dep
      let left = -long / 2
      const widths = partition(long, [k % 2 ? 1.25 : 1.02, k % 2 ? 1.5 : 1.8, .68, .56][load], .75, rand)
      widths.forEach((w, i) => {
        const u = left + w / 2
        left += w
        // Nothing sees a case buried in the middle of the stack.
        if (!top && j > 0 && j < rows - 1 && i > 0 && i < widths.length - 1) return
        if (load === 2 ? k > 0 : top && courses.length > 1 && (i + j + ((b.x + b.z) | 0)) % 4 === 0) {
          for (let n = 0; n < 2; n++) {
            sack(f, u + (rand() - .5) * .1, base + (n + .5) * ht / 2, v + (rand() - .5) * .07, w * (.84 + rand() * .22), ht * (.52 + rand() * .2), dep * (.84 + rand() * .14),
              burlap[Math.floor(rand() * 5)], (rand() - .5) * (top ? .5 : .22))
          }
          return
        }
        // Mostly plain pine; an army box only here and there.
        const army = rand() < .14
        const kind = load === 3 ? 'chest' : w > .95 ? army ? 'ammo' : 'long' : army || load === 1 ? 'case' : 'chest'
        // Stacked in a hurry: gaps, a shove here and there, none quite flush.
        const slack = low ? .01 : rand() * .05
        const yaw = low ? 0 : (rand() - .5) * (rand() < .2 ? .12 : .03)
        put(kind, f, u + (rand() - .5) * slack, base, v + (rand() - .5) * slack * .6,
          [w - .025 - slack, ht - .006, dep - .03 - slack], (load === 1 ? tarred : load === 3 ? pale : woods)[Math.floor(rand() * 5)], yaw + (rand() < .5 ? Math.PI : 0))
      })
    }
    base += ht
  })
  // Lorry sheets and nailed boards over the longer side walls.
  if (long < 3 || low) return
  const face = frame(b.x, b.z, alongX ? 0 : 1, alongX ? 1 : 0)
  for (const turn of [0, Math.PI]) lash(face.child(0, 0, turn), { x: b.x, z: b.z, w: long, d: short, h: b.h }, y, rand)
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
    const rows = Math.round(h / .2), rh = h / rows
    // Laid by tired men: no two bags the same length, the odd one end-on, necks tied any which way.
    for (let r = 0; r < rows; r++) {
      for (const p of [-1, 1]) {
        let from = -len / 2
        while (from < len / 2 - .05) {
          const header = from > -len / 2 && rand() < .16
          let long = header ? .28 + rand() * .06 : .4 + rand() * .46
          if (len / 2 - from - long < .3) long = len / 2 - from
          const u = from + long / 2
          from += long
          // The cart takes the front face of its stretch.
          if (carted && p === front && Math.abs(u - cartAt) < .85 && r * rh < .9) continue
          const yy = y + (r + .5) * rh - rand() * rand() * .035, tint = burlap[Math.floor(rand() * 5)]
          const fat = rh * (1.08 + rand() * .42), v = p * depth * (.25 - rand() * rand() * .09)
          if (header && long < .5) {
            sack(f.child(u, p * depth * .2, Math.PI / 2), 0, yy, 0, depth * .56, fat, long * 1.14, tint, (rand() - .5) * .2)
            continue
          }
          sack(f, u, yy, v, long * (1.02 + rand() * .12), fat, depth * (.46 + rand() * .1), tint, (rand() - .5) * .16)
          if (rand() < .3) {
            const end = rand() < .5 ? -1 : 1, x = u + end * long * .42
            f.beam([x, yy, p * (depth / 2 - .03)], [x + end * .07, yy - .02 - rand() * .05, p * (depth / 2 + .012)], .018, 0x8d8266, 'canvas', 5)
          }
        }
      }
      // Ends are closed by one or two bags across, never quite in line with the course below.
      for (const s of [-1, 1]) {
        const deep = .26 + rand() * .16
        sack(f.child(s * (len / 2 - deep / 2 - rand() * .04), (rand() - .5) * .07, Math.PI / 2), 0, y + (r + .5) * rh, 0,
          depth * (.84 + rand() * .14), rh * (1.1 + rand() * .3), deep, burlap[Math.floor(rand() * 5)], (rand() - .5) * .22)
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
}

// Granite setts prised out of the roadway: rough hewn, half sunk, lying where they were thrown.
function setts(group, floorAt) {
  let seed = 4451
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const geometry = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    // The same corner is shared by three faces, so the jitter comes from the position.
    const n = k => Math.sin(x * 91.7 + y * 47.3 + z * 63.1 + k) * .5
    const round = 1 - .2 * ([x, y, z].filter(k => Math.abs(k) > .4).length - 1) * .5
    p.setXYZ(i, x * round + n(1) * .11, y * round + n(2) * .13, z * round + n(3) * .11)
  }
  const flat = geometry.toNonIndexed()
  flat.computeVertexNormals()
  const stone = scannedMaterial('cobbles', { roughness: .85 })
  stone.aoMap = null
  stone.color.setRGB(.62, .66, .74)
  const sites = [[-4.3, 9.1], [-4.8, 6.1], [3.4, -20], [13.8, 28.1], [-29.4, 25.8]]
  const mesh = new THREE.InstancedMesh(flat, stone, sites.length * 9)
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Euler()
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color()
  let n = 0
  for (const [x, z] of sites) {
    for (let i = 0; i < 9; i++) {
      const px = x + (rand() - .5) * 1.5, pz = z + (rand() - .5) * .9
      turn.setFromEuler(tilt.set((rand() - .5) * .7, rand() * 6.28, (rand() - .5) * .7))
      scale.set(.14 + rand() * .06, .085 + rand() * .04, .1 + rand() * .04)
      at.compose(position.set(px, floorAt(px, pz) + .025 + rand() * .02, pz), turn, scale)
      mesh.setMatrixAt(n, at)
      mesh.setColorAt(n++, colour.setScalar(.6 + rand() * .35))
    }
  }
  mesh.name = 'Blackwater / cover / setts'
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
}

// The same scanned cases for Cape Solis and Frostline: each box of the server's cover, filled.
// Where a stack stands the floor loses the sky and the lamps: darkest under its foot, gone a
// forearm's length out. One instanced patch a stack, sized from what is drawn there.
function footShade(list) {
  const reach = .42
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `
      varying vec2 at, half_;
      void main() {
        half_ = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)) * .5 - ${reach.toFixed(2)};
        at = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 at, half_;
      void main() {
        float out_ = length(max(abs(at) - half_ + .05, 0.));
        float ragged = .86 + .14 * sin(at.x * 9.1 + sin(at.y * 7.3)) * sin(at.y * 11.7);
        float dark = .72 * pow(1. - smoothstep(0., ${(reach + .05).toFixed(2)}, out_), 1.8) * ragged;
        gl_FragColor = vec4(.012, .008, .006, dark);
      }`
  })
  const patch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, list.length)
  const at = new THREE.Matrix4()
  list.forEach((b, i) => patch.setMatrixAt(i, at.makeScale(b.w + reach * 2, 1, b.d + reach * 2).setPosition(b.x, (b.y || 0) + .012, b.z)))
  patch.name = 'Cargo stacks / foot shade'
  patch.layers.set(1) // flat on the street: the puddle mirror never sees it
  return patch
}

export function stackFreight(scene, list, low) {
  if (typeof window === 'undefined' || !list.length) return
  for (const kind of Object.keys(placed)) delete placed[kind]
  const frames = masonryBatch(SCAN_METRES)
  const group = new THREE.Group()
  group.name = 'Cargo stacks'
  // A dark core, so no gap between cases shows daylight.
  const core = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 1 }), list.length)
  const at = new THREE.Matrix4()
  list.forEach((b, i) => {
    freight(b, frames.frame, 0, low)
    core.setMatrixAt(i, at.makeScale(b.w - .3, b.h - .16, b.d - .3).setPosition(b.x, (b.h - .16) / 2, b.z))
  })
  core.name = 'Cargo stacks / core'
  group.add(core)
  group.add(footShade(list))
  scans(group, { ...placed })
  scene.add(group)
}

export function buildCover(scene, floorAt, low) {
  for (const kind of Object.keys(placed)) delete placed[kind]
  const batch = masonryBatch(SCAN_METRES)
  const atlas = makeDressAtlas()
  let barriers = 0
  // The two walls across the avenue are built whole; every other crate box is freight.
  const gates = [[], []], stacks = []
  for (const b of boxes) {
    if (b.kind === 'barrier') barricade(b, batch.frame, floorAt(b.x, b.z), atlas, barriers++)
    if (b.kind !== 'crate') continue
    if (Math.abs(b.x) < 6 && Math.abs(b.z) > 20) gates[b.z > 0 ? 0 : 1].push(b)
    else {
      freight(b, batch.frame, floorAt(b.x, b.z), low)
      stacks.push({ x: b.x, z: b.z, w: b.w, d: b.d, y: floorAt(b.x, b.z) })
    }
  }
  for (const list of gates) {
    const wall = buildBarricade(list, atlas)
    scans(wall.group, wall.scans, `Blackwater / barricade cover / ${wall.name} `, true)
    stacks.push(...wall.feet)
    // High up in the heap, against the sky: its own shadow would not be seen and costs a draw.
    placeProps(wall.group, 'barricade ' + wall.name, wall.props)
    scene.add(wall.group)
  }
  strikeLitter(batch.frame, atlas, floorAt)
  // Where anything rests on the street the setts lose the sky and the lamps.
  const shade = footShade(stacks)
  shade.name = 'Blackwater / cover / foot shade'
  scene.add(shade)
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
  scans(group, { ...placed })
  setts(group, floorAt)
  scene.add(group)
}
