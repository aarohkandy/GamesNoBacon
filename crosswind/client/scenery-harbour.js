// The port behind Cape Solis: bonded warehouses, tall ships at their berths, cranes,
// gulls and sea mist. All of it stands outside the walls, so nothing here collides.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boxes } from '../shared/cape.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'
import { District } from './scenery-mesh.js'
import { hull } from './scenery-boats.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const tau = Math.PI * 2
const tar = 0x23282b
const oak = 0x4a3b30
const rust = 0x6a3a2c

// Footprints for the sea shader: centre x/z, half spans, rotation.
export const quayFootprints = [
  [62, 0, 20, 86, 0], [12, 76, 52, 16, 0], [8, -78, 56, 17, 0], [-84, 74, 26, 10, -.3], [-92, -72, 30, 9, .34]
]

// Textured blocks, merged per scan. UVs follow world metres so brick stays brick sized.
function masonry() {
  const parts = new Map()
  function add(id, geometry) {
    if (!parts.has(id)) parts.set(id, [])
    parts.get(id).push(geometry)
  }
  function block(id, x, y, z, w, h, d, yaw = 0) {
    const g = new THREE.BoxGeometry(w, h, d)
    const uv = g.attributes.uv, m = SCAN_METRES[id]
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
    for (let i = 0; i < uv.count; i++) {
      const [a, b] = sizes[Math.floor(i / 4)]
      uv.setXY(i, uv.getX(i) * a / m, uv.getY(i) * b / m)
    }
    g.rotateY(yaw).translate(x, y, z)
    add(id, g)
  }
  function finish(scene, tints) {
    for (const [id, list] of parts) {
      const material = scannedMaterial(id, { color: new THREE.Color(...tints[id]) })
      material.aoMap = null
      const mesh = new THREE.Mesh(mergeGeometries(list), material)
      mesh.name = 'Solis / port ' + id
      scene.add(mesh)
      for (const g of list) g.dispose()
    }
  }
  return { block, finish }
}

// A gabled bonded store. `face` is the yaw of the long wall that looks at the town.
function warehouse(stone, paint, random, x, z, length, depth, eaves, face, id) {
  const base = -6.4
  const c = Math.cos(face), s = Math.sin(face)
  const at = (u, y, out) => v(x + u * c + out * s, y, z - u * s + out * c)
  const mid = at(0, (base + eaves) / 2, 0)
  stone.block(id, mid.x, mid.y, mid.z, length, eaves - base, depth, face)
  const plinth = at(0, base + 1, 0)
  stone.block('stone', plinth.x, plinth.y, plinth.z, length + .5, 2, depth + .5, face)
  for (const k of [eaves - .25, eaves - 3.7]) {
    const p = at(0, k, depth / 2 + .08)
    paint.box(p.x, p.y, p.z, length + .16, .22, .2, 0x8b857a, face)
  }
  // Gable roof along the length.
  const rise = depth * .28
  for (const side of [-1, 1]) {
    const a = at(-length / 2 - .4, eaves, side * (depth / 2 + .5)), b = at(length / 2 + .4, eaves, side * (depth / 2 + .5))
    const d = at(-length / 2 - .4, eaves + rise, 0), e = at(length / 2 + .4, eaves + rise, 0)
    paint.triangle(a, b, e, side > 0 ? 0x3b4249 : 0x2f353c)
    paint.triangle(a, e, d, side > 0 ? 0x3b4249 : 0x2f353c)
  }
  for (const end of [-length / 2, length / 2]) {
    paint.triangle(at(end, eaves, -depth / 2), at(end, eaves, depth / 2), at(end, eaves + rise, 0), 0x50423b)
  }
  for (let u = -length / 2 + 2; u < length / 2 - 1.4; u += 5.2) {
    const p = at(u, eaves + rise * .55, (random() - .5) * 2)
    if (random() < .5) paint.box(p.x, p.y + .9, p.z, .8, 2.2, .8, 0x4a3430, face)
  }
  // No two stores were built to one drawing: their own storey, bay and window, some panes boarded,
  // some blinded, the loading doors one over another under a gabled hoist house.
  const storey = 3.05 + random() * .65, wide = .9 + random() * .42, tall = 1.25 + random() * .55
  const bays = Math.max(3, Math.floor(length / (2.7 + random() * 1.1))), out = depth / 2 + .04
  const loading = new Set([1 + Math.floor(random() * (bays - 2))])
  if (length > 20) loading.add(Math.floor(random() * bays))
  const panel = (u, y, proud, w, h, d, color) => { const p = at(u, y, out + proud); paint.box(p.x, p.y, p.z, w, h, d, color, face) }
  for (let i = 0; i < bays; i++) {
    const u = (i + .5) * length / bays - length / 2
    const door = loading.has(i)
    if (door) panel(u, (eaves - 1) / 2, -.02, 1.75, eaves + .6, .06, 0x2b211c)
    for (let y = eaves - 2.1; y > -1; y -= storey) {
      const w = door ? 1.3 : wide, h = door ? 2.25 : tall, state = random()
      panel(u, y - h / 2 - .08, .08, w + .34, .15, .28, 0x8f897c)
      panel(u, y + h / 2 + .09, .06, w + .26, .2, .2, state < .5 ? 0x7e776b : 0x6a3f30)
      if (door) {
        panel(u - w / 4, y, .03, w / 2 - .04, h, .08, random() < .25 ? 0x14191d : oak)
        panel(u + w / 4, y, .03, w / 2 - .04, h, .08, oak)
        panel(u, y - h / 2 - .2, .45, w + .2, .09, .8, 0x4a3a2c)
        continue
      }
      panel(u, y, 0, w, h, .08, state < .05 ? 0xe8b068 : state < .17 ? oak : 0x12171b)
      if (state < .17) { if (state >= .05) panel(u, y + (random() - .5) * .5, .06, w, .12, .03, 0x2b211c) }
      else {
        if (state > .72) panel(u, y + h * (.5 - (state - .72) * 1.3), .05, w - .08, h * (state - .72) * 2.6, .02, 0x8d8571)
        panel(u, y, .07, .06, h, .03, 0x55544e)
        for (const k of h > 1.5 ? [-h / 6, h / 6] : [0]) panel(u, y + k, .07, w, .05, .03, 0x55544e)
      }
    }
    if (door) {
      // The hoist house: a boarded box and its little roof standing out over the doors.
      panel(u, eaves + .35, .55, 1.6, 1.5, 1.2, 0x3c2f27)
      const a = at(u - 1.05, eaves + 1.05, out + 1.25), b = at(u + 1.05, eaves + 1.05, out + 1.25)
      const c2 = at(u - 1.05, eaves + 1.05, out - .3), d = at(u + 1.05, eaves + 1.05, out - .3)
      const front = at(u, eaves + 1.85, out + 1.25), back = at(u, eaves + 1.85, out - .3)
      for (const [p, q, r] of [[a, front, back], [a, back, c2], [b, d, back], [b, back, front], [a, b, front]]) paint.triangle(p, q, r, 0x343b42)
      const beam = at(u, eaves + .15, out + 2.05)
      paint.span(at(u, eaves + .15, out + 1), beam, .12, oak)
      paint.span(beam, at(u, eaves - 6.5 * random() - 2, out + 2.05), .03, tar, 3)
      paint.box(beam.x, beam.y - .25, beam.z, .22, .34, .22, tar, face)
    }
  }
  // Downpipes off the gutter and the iron tie plates that hold the walls in.
  for (const u of [-length / 2 + .5, length / 2 - .5]) paint.span(at(u, eaves, out + .1), at(u, base + 2, out + .1), .09, 0x1d2124, 5)
  for (let y = eaves - 3.7; y > -1; y -= storey * 2) {
    for (let u = -length / 2 + length / bays; u < length / 2 - 1; u += length / bays * 2) panel(u, y, .04, .36, .36, .06, 0x241c18)
  }
}

// A lattice jib crane on a travelling portal.
export function crane(mesh, x, z, height, swing, reach, bare = false, thick = 1) {
  const base = -4.2
  const legs = [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]
  const top = base + height * .45
  for (let i = 0; i < 4; i++) {
    const [a, b] = legs[i], [c, d] = legs[(i + 1) % 4]
    mesh.span(v(x + a, base, z + b), v(x + a * .55, top, z + b * .55), .19 * thick, tar)
    mesh.span(v(x + a * .78, base + height * .22, z + b * .78), v(x + c * .78, base + height * .22, z + d * .78), .08, tar)
    mesh.span(v(x + a, base, z + b), v(x + c * .78, base + height * .22, z + d * .78), .06, tar)
  }
  mesh.box(x, top + .9, z, 3.6, 2.1, 4.2, 0x39423f, swing)
  mesh.box(x, top + 2.05, z, 3.9, .18, 4.5, tar, swing)
  const dir = v(Math.cos(swing), 0, -Math.sin(swing))
  const side = v(-dir.z, 0, dir.x)
  const foot = v(x, top + 1.6, z)
  const tip = foot.clone().addScaledVector(dir, reach).setY(base + height)
  const apex = foot.clone().addScaledVector(dir, -1.4).add(v(0, height * .3, 0))
  const n = 12
  for (const s of [-1, 1]) {
    const lower = t => foot.clone().lerp(tip, t).addScaledVector(side, s * (.85 - .6 * t))
    const upper = t => lower(t).add(v(0, (1.4 - 1.1 * t) * Math.min(1, t * 5 + .15), 0))
    for (let i = 0; i < n; i++) {
      mesh.span(lower(i / n), lower((i + 1) / n), .09 * thick, tar, 4)
      mesh.span(upper(i / n), upper((i + 1) / n), .08 * thick, tar, 4)
      mesh.span(lower(i / n), upper((i + 1) / n), .045 * thick, tar, 3)
      mesh.span(lower((i + 1) / n), upper((i + 1) / n), .045 * thick, tar, 3)
    }
    mesh.span(foot.clone().addScaledVector(side, s * .85), apex, .09 * thick, tar, 4)
    mesh.span(apex, tip, .035 * thick, tar, 3)
  }
  const hook = tip.clone().setY(base + height * .3)
  if (!bare) {
    mesh.span(tip, hook, .025, tar, 3)
    mesh.box(hook.x, hook.y, hook.z, .34, .5, .34, rust)
  }
  // Counterweight.
  const back = foot.clone().addScaledVector(dir, -3.1)
  mesh.box(back.x, back.y - .4, back.z, 2.2, 1.5, 2.6, 0x2b3033, swing)
}

// A sail stowed on its yard: canvas gathered in slack bights between the gaskets, bulkiest at the bunt.
function furled(mesh, random, half, y, z, size) {
  const ties = 7, steps = 3
  const at = i => {
    const t = i / (ties * steps), slack = Math.sin((i % steps) / steps * Math.PI)
    const bunt = 1 + .8 * Math.exp(-((t - .5) ** 2) * 60)
    return { p: v((2 * t - 1) * half, y - size * (.07 * slack + .02) * bunt, z + size * .03 * slack), r: size * (.034 + .038 * slack) * bunt }
  }
  for (let i = 0; i < ties * steps; i++) {
    const a = at(i), b = at(i + 1)
    mesh.span(a.p, b.p, (a.r + b.r) / 2 * (.85 + random() * .3), random() < .3 ? 0x6e6554 : 0x857b66, 6)
    if (i % steps === 0) mesh.box(a.p.x, a.p.y + size * .03, a.p.z, size * .035, size * .13, size * .11, tar)
  }
}

// A square-rigged trader alongside: hull, three masts, furled sails and standing rigging.
function tallShip(scene, random, x, z, size, yaw, name) {
  const ship = new District()
  const sails = new District()
  const inner = new District()
  hull(inner, [0x1f2a30, 0x35251f, 0x23302a][Math.floor(random() * 3)])
  const offset = ship.positions.length / 3
  for (let i = 0; i < inner.positions.length; i += 3) {
    ship.positions.push(inner.positions[i] * size * 1.35, inner.positions[i + 1] * size * 1.7, inner.positions[i + 2] * size * 2.1)
    ship.normals.push(inner.normals[i], inner.normals[i + 1], inner.normals[i + 2])
    ship.colors.push(inner.colors[i] * .55, inner.colors[i + 1] * .55, inner.colors[i + 2] * .55)
  }
  for (const i of inner.indices) ship.indices.push(offset + i)
  const bow = v(0, size * 1.9, size * 8.4)
  ship.span(v(0, size * 1.3, size * 5.6), bow, size * .1, oak)
  ship.box(0, size * 1.45, -size * 3.6, size * 1.9, size * .8, size * 2.6, 0x3a2c24)
  const masts = [[-3.2, 12.5], [.4, 15.4], [3.9, 13.2]]
  let previous = null
  for (const [mz, mh] of masts) {
    const foot = v(0, size * .8, mz * size), head = v(0, size * mh, mz * size)
    ship.span(foot, v(0, size * mh * .62, mz * size), size * .13, oak)
    ship.span(v(0, size * mh * .6, mz * size), head, size * .07, oak)
    for (const [at, half] of [[.42, 3.1], [.64, 2.4], [.83, 1.6]]) {
      const y = size * mh * at
      ship.span(v(-half * size, y, mz * size + .15), v(half * size, y, mz * size + .15), size * .065, oak)
      furled(sails, random, half * size * .92, y - size * .08, mz * size + .2, size)
      for (const s of [-1, 1]) ship.span(v(s * half * size, y, mz * size + .15), head, size * .012, tar, 3)
    }
    for (const s of [-1, 1]) for (const k of [-.8, -.3, .2]) {
      ship.span(v(s * size * 1.25, size * .9, (mz + k) * size), v(0, size * mh * .6, mz * size), size * .014, tar, 3)
    }
    if (previous) ship.span(previous, head, size * .016, tar, 3)
    else ship.span(v(0, size * 1.3, -size * 6), head, size * .016, tar, 3)
    previous = head
  }
  ship.span(previous, bow, size * .016, tar, 3)
  const mesh = ship.finish(scene, name, false)
  sails.finish(mesh, name + ' furled sails', false)
  // For whoever sets her canvas: masts as [along the deck, height], yards as [share of height, half span].
  Object.assign(mesh.userData, { size, masts: masts.map(([mz, mh]) => [mz * size, mh * size]), yards: [[.42, 3.1 * size], [.64, 2.4 * size], [.83, 1.6 * size]] })
  mesh.position.set(x, -6.4, z)
  mesh.rotation.y = yaw
  return mesh
}

// A herring gull, standing. `turn` faces it; the folded wings cross over the tail.
function gull(mesh, x, y, z, turn, size = 1) {
  const c = Math.cos(turn), s = Math.sin(turn)
  const p = (side, up, fore) => v(x + (side * c + fore * s) * size, y + up * size, z + (fore * c - side * s) * size)
  for (const side of [-.045, .045]) mesh.span(p(side, 0, 0), p(side, .12, 0), .009 * size, 0xc79a5a, 4)
  const body = p(0, .2, -.02)
  mesh.stone(body.x, body.y, body.z, .1 * size, .1 * size, .19 * size, 0xd9dcda, 0, 1)
  const chest = p(0, .25, .09)
  mesh.stone(chest.x, chest.y, chest.z, .075 * size, .085 * size, .09 * size, 0xe8e8e2, 0, 1)
  const head = p(0, .35, .15)
  mesh.stone(head.x, head.y, head.z, .053 * size, .053 * size, .066 * size, 0xeeeee8, 0, 1)
  mesh.span(p(0, .345, .19), p(0, .325, .28), .014 * size, 0xd9a83c, 4)
  for (const side of [-1, 1]) {
    mesh.triangle(p(side * .1, .25, .1), p(side * .11, .19, -.08), p(side * .012, .24, -.34), 0x7c858c)
    mesh.triangle(p(side * .1, .25, .1), p(side * .012, .24, -.34), p(side * .05, .29, -.1), 0x8d969c)
    mesh.triangle(p(side * .03, .23, -.3), p(side * .045, .2, -.26), p(0, .245, -.43), tar)
  }
}

// A gliding gull, built at the origin of its own little mesh.
function glider(mesh, x, y, z, span, lift) {
  for (const side of [-1, 1]) {
    const elbow = v(x + side * span * .45, y + lift, z + span * .06)
    const tip = v(x + side * span, y + lift * .4, z - span * .2)
    mesh.triangle(v(x, y, z + span * .16), elbow, v(x, y, z - span * .14), 0xdfe2e0)
    mesh.triangle(v(x, y, z - span * .14), elbow, v(x + side * span * .4, y + lift * .8, z - span * .14), 0xaab2b6)
    mesh.triangle(elbow, tip, v(x + side * span * .4, y + lift * .8, z - span * .14), 0x757e85)
  }
  mesh.stone(x, y - .02, z, span * .09, span * .08, span * .3, 0xe8e8e2, 0, 1)
}

function flocks(scene, random) {
  const groups = [
    { x: -6, y: 13, z: 4, radius: 17, speed: .16, count: 5 }, { x: -46, y: 9, z: -14, radius: 22, speed: -.11, count: 9 },
    { x: 28, y: 17, z: -30, radius: 26, speed: .08, count: 6 }
  ].map(({ x, y, z, radius, speed, count }, n) => {
    const mesh = new District()
    for (let i = 0; i < count; i++) {
      glider(mesh, (random() - .5) * 11, (random() - .5) * 3.2, (random() - .5) * 11, .55 + random() * .2, (random() - .35) * .3)
    }
    const flock = mesh.finish(scene, n ? 'Gulls ' + n : 'Gulls above the strait')
    return time => {
      const a = time * speed + n * 2.1
      flock.position.set(x + radius * Math.cos(a), y + 1.1 * Math.sin(a * 2.3), z + radius * Math.sin(a))
      flock.rotation.y = -a + (speed > 0 ? 0 : Math.PI)
    }
  })
  return time => { for (const move of groups) move(time) }
}

// Gear a working quay leaves on the sea wall: bollards, coils, gulls on the coping.
function wallLife(mesh, random) {
  const walls = boxes.filter(b => b.kind === 'wall' && (Math.abs(b.x) > 35 || Math.abs(b.z) > 35))
  for (const b of walls) {
    const along = b.w > b.d
    const length = along ? b.w : b.d
    for (let u = -length / 2 + 2 + random() * 3; u < length / 2 - 1; u += 4.5 + random() * 7) {
      const x = b.x + (along ? u : 0), z = b.z + (along ? 0 : u)
      const kind = random()
      if (kind < .55) {
        const flock = 1 + Math.floor(random() * 3)
        for (let i = 0; i < flock; i++) {
          gull(mesh, x + (along ? i * .55 : (random() - .5) * .3), b.h, z + (along ? (random() - .5) * .3 : i * .55), random() * tau, .95 + random() * .2)
        }
      } else if (kind < .8) {
        mesh.post(x, b.h, z, .16, .34, tar, .12, 10)
        mesh.post(x, b.h + .34, z, .2, .1, 0x3a4146, .17, 10)
      } else {
        for (let k = 0; k < 3; k++) {
          const r = .34 - k * .035
          for (let i = 0; i < 12; i++) {
            const a = i * tau / 12, c = (i + 1) * tau / 12
            mesh.span(v(x + r * Math.cos(a), b.h + .04 + k * .06, z + r * Math.sin(a)), v(x + r * Math.cos(c), b.h + .04 + k * .06, z + r * Math.sin(c)), .032, 0x6f6450, 4)
          }
        }
      }
    }
  }
  // And a few more on the low roofs, where the player looks up.
  for (const b of boxes.filter(b => b.kind === 'house' && b.h < 6.5)) {
    for (let i = 0; i < 2; i++) {
      if (random() < .5) continue
      gull(mesh, b.x + (random() - .5) * (b.w - .6), b.h + .36, b.z + (i ? 1 : -1) * (b.d / 2 - .08), random() * tau, 1.1)
    }
  }
}

// Low banks of sea mist, lying on the water between the ships.
function mistBanks(scene, random) {
  const size = 64
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1
    const soft = Math.max(0, 1 - Math.hypot(dx, dy))
    const i = (y * size + x) * 4
    data[i] = data[i + 1] = data[i + 2] = 255
    data[i + 3] = Math.round(255 * soft * soft * (.65 + .35 * random()))
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const material = new THREE.MeshBasicMaterial({ map, color: 0xb9bcbc, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide })
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const banks = [[-62, -4.6, -24], [-80, -3.8, 26], [-56, -5, 34], [-110, -2.5, -8], [-70, -5.1, -52], [-52, -5.3, 4]].map(([x, y, z], i) => {
    const bank = new THREE.Mesh(plane, material)
    bank.name = 'Solis / sea mist ' + i
    bank.position.set(x, y, z)
    bank.scale.set(34 + random() * 26, 1, 22 + random() * 24)
    bank.renderOrder = 22
    scene.add(bank)
    return { bank, z }
  })
  return time => {
    for (const [i, { bank, z }] of banks.entries()) bank.position.z = z + 6 * Math.sin(time * .035 + i * 1.7)
  }
}

export function buildHarbour(scene, random, quality) {
  const stone = masonry()
  const paint = new District()
  const iron = new District()
  // East of the town the stores stand shoulder to shoulder, two deep.
  /** @typedef {[number, number, number, number, string]} Store */
  for (const [x, z, length, eaves, id] of /** @type {Store[]} */ ([
    [49, -52, 24, 10.5, 'brick'], [50, -25, 25, 13.5, 'masonry'], [48.5, 2, 25, 9.6, 'brick'], [50, 29, 24, 12.6, 'brick'], [49, 55, 23, 9, 'masonry'],
    [70, -40, 34, 18, 'brick'], [72, -2, 30, 15.5, 'brick'], [70, 34, 34, 21, 'masonry']
  ])) warehouse(stone, paint, random, x, z, length - 1.2, 11, eaves, -Math.PI / 2, id)
  // Across the basins north and south.
  for (const [x, z, length, eaves, id] of /** @type {Store[]} */ ([
    [-22, 70, 26, 9.5, 'brick'], [8, 72, 30, 13, 'masonry'], [39, 68, 24, 10, 'brick'], [-4, 90, 44, 20, 'brick'],
    [-30, -72, 24, 10, 'masonry'], [0, -74, 28, 12.5, 'brick'], [32, -70, 28, 9, 'brick'], [14, -94, 46, 21, 'masonry']
  ])) warehouse(stone, paint, random, x, z, length - 1.5, 12, eaves, z > 0 ? Math.PI : 0, id)
  // The wharves they stand on, and two moles that close the harbour mouth.
  for (const [x, z, hw, hd, yaw] of quayFootprints) {
    stone.block('stone', x, -5.9, z, hw * 2, 2.6, hd * 2, -yaw)
  }
  for (const [x, z, length, eaves] of [[-90, 76, 22, 4.5], [-98, -73, 26, 5.5]]) {
    warehouse(stone, paint, random, x, z, length, 9, eaves, z > 0 ? Math.PI - .3 : .34, 'brick')
  }
  stone.finish(scene, { brick: [.8, .74, .72], masonry: [.95, .93, .9], stone: [1.1, 1.12, 1.15] })
  crane(iron, 42, -12, 31, Math.PI + .35, 19)
  crane(iron, 24, 50, 30, Math.PI / 2 + .5, 17)
  crane(iron, -80, 70, 26, .9, 17)
  crane(iron, -20, -50, 33, -Math.PI / 2 - .6, 19)
  wallLife(iron, random)
  iron.finish(scene, 'Solis / quay ironwork and gulls', false, 0xc4c8ca)
  paint.finish(scene, 'Solis / port joinery', false, 0xc4c4c6)
  tallShip(scene, random, -57, 14, 1.25, .12, 'Solis / barque alongside')
  tallShip(scene, random, -66, -46, 1.1, -.55, 'Solis / brig in the roads')
  if (quality !== 'low') {
    tallShip(scene, random, -14, 50, 1.65, Math.PI / 2 + .08, 'Solis / south basin trader')
    tallShip(scene, random, 8, -51, 1.75, -Math.PI / 2 + .06, 'Solis / north basin trader')
    tallShip(scene, random, -108, 34, 1.4, .5, 'Solis / clipper at anchor')
  }
  const gulls = flocks(scene, random)
  const mist = mistBanks(scene, random)
  return time => {
    gulls(time)
    mist(time)
  }
}
