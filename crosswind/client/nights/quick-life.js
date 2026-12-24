// The quick match's day on Cape Solis: what the harbour does when nobody is shooting. Striped awnings
// over the doors, washing in real colours on lines across the alleys, painted crates and fish boxes
// along the walls, gulls that sit on the roof edges and now and then take off and come back, wet
// stones by the quay. Owner: quickmaps. All of it is built once, at load; nothing here is solid,
// nothing stands higher than a knee below 3.2 m, and the wind is one shader uniform.
import * as THREE from 'three'
import { Bag } from './quick-kit.js'
import { dice, groundSpots } from './quick-street.js'
import { perches } from '../nights.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const { sin, cos, PI, abs, hypot, floor } = Math

const AWNINGS = [[0xe8e0cc, 0x3a68a8], [0xe8e0cc, 0xb8352a], [0xe8e0cc, 0x3f7a52], [0xd9b45a, 0x2f6670], [0xe8e0cc, 0x1f3f6e]]
const CLOTHES = [0xf0ece0, 0xc23b2e, 0x3e6aa8, 0xe0b030, 0x4a8a5a, 0xd88aa0, 0xe8e0cc, 0x7a9ec4, 0xb04a2a]
const BOXES = [0x3a68a8, 0x2f7a5c, 0xb8352a, 0xe0b030, 0xd8d2c0, 0x2a5a80]

/** Awnings over doors: stripes running out and down from the wall, a valance that lifts in the wind. */
function awnings(bag, boxes, random) {
  for (const p of perches(boxes, { height: [3.8, 4.5], every: 7, chance: .45, seed: 7 }).slice(0, 44)) {
    const [cream, stripe] = AWNINGS[floor(random() * AWNINGS.length)]
    const tx = p.nz, tz = -p.nx, wide = 2.1 + random() * 1.3, deep = 1.15 + random() * .35, strips = 8
    const at = (u, out, y) => v(p.x + tx * u + p.nx * (.04 + out), y, p.z + tz * u + p.nz * (.04 + out))
    const sag = .5
    for (let i = 0; i < strips; i++) {
      const u0 = (i / strips - .5) * wide, u1 = ((i + 1) / strips - .5) * wide, hue = i % 2 ? stripe : cream
      bag.as(0, () => {
        bag.triangle(at(u0, 0, p.y), at(u1, 0, p.y), at(u1, deep, p.y - sag), hue)
        bag.triangle(at(u0, 0, p.y), at(u1, deep, p.y - sag), at(u0, deep, p.y - sag), hue)
      })
      // The valance, a hand deep, scalloped by its stripes, free to flutter.
      bag.as(.35, () => {
        const low = p.y - sag - .22
        bag.triangle(at(u0, deep, p.y - sag), at(u1, deep, p.y - sag), at((u0 + u1) / 2, deep + .03, low), hue)
      })
    }
    // Two irons from the wall to the front corners.
    bag.as(0, () => {
      for (const u of [-wide / 2, wide / 2]) bag.span(at(u * .98, 0, p.y - sag - .5), at(u * .98, deep, p.y - sag), .022, 0x2a2c2e, 4)
      bag.span(at(-wide / 2, deep, p.y - sag), at(wide / 2, deep, p.y - sag), .018, 0x2a2c2e, 4)
    })
  }
}

/** Lines of washing across the alleys, between two facing walls: pegged sheets and shirts that billow. */
function washing(bag, boxes, random) {
  const walls = perches(boxes, { height: [3.7, 4.3], every: 4, chance: .9, seed: 13 })
  const used = new Set()
  let lines = 0
  for (const [i, p] of walls.entries()) {
    if (lines >= 16 || used.has(i)) continue
    for (const [j, q] of walls.entries()) {
      if (j === i || used.has(j) || q.nx !== -p.nx || q.nz !== -p.nz) continue
      const dn = (q.x - p.x) * p.nx + (q.z - p.z) * p.nz, tl = (q.x - p.x) * p.nz - (q.z - p.z) * p.nx
      if (dn < 3 || dn > 8.5 || abs(tl) > 1.6 || abs(q.y - p.y) > .8) continue
      used.add(i); used.add(j); lines++
      const a = v(p.x + p.nx * .06, p.y, p.z + p.nz * .06), c = v(q.x + q.nx * .06, q.y, q.z + q.nz * .06)
      const length = a.distanceTo(c), sagAt = t => a.y + (c.y - a.y) * t - .28 * sin(t * PI)
      const along = t => v(a.x + (c.x - a.x) * t, sagAt(t), a.z + (c.z - a.z) * t)
      bag.as(0, () => {
        for (let k = 0; k < 8; k++) bag.span(along(k / 8), along((k + 1) / 8), .011, 0x6a5a40, 3)
        bag.span(a, a.clone().add(v(p.nx * .1, 0, p.nz * .1)), .02, 0x2a2c2e, 4)
      })
      // Dressed in order along the line: sheets, shirts, a run of small things.
      const dir = c.clone().sub(a).setY(0).normalize()
      for (let t = .1; t < .9;) {
        const wideCloth = [1, .52, .42, .34][floor(random() * 4)] * (.9 + random() * .3), hang = [.85, .7, .86, .55][floor(random() * 4)] * (.9 + random() * .25)
        const t1 = t + wideCloth / length
        if (t1 > .92) break
        const hue = CLOTHES[floor(random() * CLOTHES.length)], other = random() < .25 ? CLOTHES[floor(random() * CLOTHES.length)] : hue
        const top = tt => along(tt)
        const rings = [0, .5, 1].map(r => [0, 1].map(s => {
          const tt = t + (t1 - t) * s, base = top(tt)
          return base.clone().add(v(0, -hang * r - .02, 0)).addScaledVector(dir, 0)
        }))
        const first = bag.positions.length / 3
        bag.loft(rings, (ri, sj) => (sj === 1 && ri === 2 ? other : hue), { flip: p.nx + p.nz < 0 })
        // Free at the bottom, pegged at the line.
        ;[0, .55, 1].forEach((amp, r) => { for (let s = 0; s < 2; s++) bag.kinds[first + r * 2 + s] = amp })
        t = t1 + .015 + random() * .035
      }
      break
    }
  }
}

/** Painted crates and slatted fish boxes along the wall feet: knee high, one or two to a stack. */
function crates(bag, boxes, ground, random) {
  for (const p of perches(boxes, { height: [.1, .2], every: 3.4, chance: .55, seed: 21 }).slice(0, 70)) {
    const out = .32 + random() * .12, tx = p.nz, tz = -p.nx
    const place = (u, off) => ({ x: p.x + p.nx * off + tx * u, z: p.z + p.nz * off + tz * u })
    const yaw = Math.atan2(p.nx, p.nz) + (random() - .5) * .3
    if (random() < .5) {
      // A painted crate, a stripe round it.
      const hue = BOXES[floor(random() * BOXES.length)], at = place((random() - .5) * 1.6, out), s = .48 + random() * .16, gy = ground(at.x, at.z)
      bag.as(0, () => {
        bag.box(at.x, gy + s / 2, at.z, s * 1.2, s, s, hue, yaw)
        bag.box(at.x, gy + s * .5, at.z, s * 1.22, s * .16, s * 1.02, 0xe8e0cc, yaw)
        if (random() < .4) bag.box(at.x + .03, gy + s * 1.5 - .02, at.z, s * .9, s * .9, s * .85, BOXES[floor(random() * BOXES.length)], yaw + .2)
      })
    } else {
      // Fish boxes with ice in the top one and the boat's letters on the end.
      const at = place((random() - .5) * 1.6, out), n = 1 + floor(random() * 3), gy = ground(at.x, at.z)
      bag.as(0, () => {
        for (let k = 0; k < n; k++) {
          bag.box(at.x, gy + .1 + k * .2, at.z, .62, .18, .38, k % 2 ? 0xa8845a : 0xb89868, yaw + (random() - .5) * .12)
          bag.box(at.x, gy + .12 + k * .2, at.z, .64, .04, .4, 0x8a6a44, yaw)
        }
        bag.box(at.x, gy + .1 + n * .2 - .01, at.z, .56, .03, .32, 0xd8e4e8, yaw)
      })
    }
  }
}

/** Gulls: body, head, beak, tail and two wings; the wings carry kind 1 (left) and 2 (right). */
function gulls(boxes, random) {
  const bag = new Bag(), homes = [], seeds = []
  const white = 0xf0eee8, grey = 0x9aa4ac, tip = 0x1c1e22, beak = 0xe0a030
  const roof = perches(boxes, { gutters: true, every: 6, chance: .5, seed: 41 }).slice(0, 30)
  for (const p of roof) {
    const first = bag.positions.length / 3
    bag.as(0, () => {
      // Fat at the middle, drawn to a tail: two rings.
      const ring = (z, r, y) => [v(0, y + r, z), v(r * .9, y, z), v(0, y - r * .75, z), v(-r * .9, y, z)]
      const rings = [ring(-.34, .02, .15), ring(-.2, .1, .13), ring(.02, .15, .15), ring(.2, .12, .17), ring(.32, .06, .2)]
      bag.loft(rings, () => white, { closed: true })
      // Head and beak.
      bag.stone(0, .24, .38, .07, .07, .08, white, 0, 1)
      bag.triangle(v(.02, .24, .44), v(-.02, .24, .44), v(0, .22, .56), beak)
      // Tail fan.
      bag.triangle(v(-.07, .15, -.3), v(.07, .15, -.3), v(0, .13, -.56), white)
    })
    for (const side of [1, -1]) {
      bag.as(side > 0 ? 1 : 2, () => {
        const root = v(side * .08, .19, .06)
        bag.triangle(root, v(side * .55, .22, .02), v(side * .12, .19, -.26), grey)
        bag.triangle(v(side * .55, .22, .02), v(side * .1, .19, -.28), v(side * .12, .19, -.26), grey)
        bag.triangle(v(side * .55, .22, .02), v(side * .98, .2, -.12), v(side * .5, .21, -.28), tip)
        bag.triangle(root, v(side * .55, .22, .02), v(side * .5, .21, .22), white)
      })
    }
    bag.mark()
    const n = bag.positions.length / 3 - first, seed = random()
    for (let i = 0; i < n; i++) { homes.push(p.x, p.y, p.z); seeds.push(seed) }
  }
  const geometry = bag.geometry()
  geometry.setAttribute('home', new THREE.Float32BufferAttribute(homes, 3))
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1))
  return roof.length ? geometry : null
}

// A soft round blot for the wet stones, so that each reads as water and not as a disc.
function blot() {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) / n - .5, y = (j + .5) / n - .5, r = hypot(x, y) * 2
    const wob = .12 * sin(Math.atan2(y, x) * 3 + 1.3) + .08 * sin(Math.atan2(y, x) * 5 + 4.1)
    const a = Math.max(0, Math.min(1, (1 - r - wob) * 3.2))
    const at = (j * n + i) * 4
    data[at] = data[at + 2] = data[at + 3] = 255
    data[at + 1] = a * 255
  }
  const map = new THREE.DataTexture(data, n, n)
  map.needsUpdate = true
  return map
}

/** The group, and its update(t) for the wind and the birds. boxes: the map's solids; ground(x, z). */
/**
 * @param {{ boxes?: any[], ground?: (x: number, z: number) => number }} ctx
 */
export function dayLife({ boxes = [], ground = () => 0 }) {
  const random = dice(60606), group = new THREE.Group()
  const uniforms = { qTime: { value: 0 } }
  group.name = 'Quick / harbour day'

  // Things of cloth and wood, one draw; the cloth moves with kind as its amount of freedom.
  const bag = new Bag()
  awnings(bag, boxes, random)
  washing(bag, boxes, random)
  crates(bag, boxes, ground, random)
  if (bag.positions.length) {
    const material = new THREE.MeshStandardMaterial({ name: 'Quick / life', vertexColors: true, roughness: .88, side: THREE.DoubleSide })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float kind;\nuniform float qTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (kind > 0.) {
            // The sea breeze from the west, in gusts: it lifts a free edge and swings it east.
            float ph = position.x * 1.7 + position.z * 2.3;
            float gust = .55 + .45 * sin(qTime * .55 + position.x * .08);
            float sway = (sin(qTime * 2.3 + ph) * .55 + sin(qTime * 4.1 + ph * 1.7) * .25 + .55) * gust;
            transformed += vec3(.42, .06, .14) * sway * kind * .6 + vec3(0., 1., 0.) * sin(qTime * 5. + ph) * kind * .03;
          }`)
      // Thin cloth in a shaded lane still shows its colour: the sky fills it.
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .22;')
    }
    material.customProgramCacheKey = () => 'quick-life'
    const cloth = new THREE.Mesh(bag.geometry(), material)
    cloth.name = 'Quick / awnings, washing and crates'
    cloth.castShadow = cloth.receiveShadow = true
    group.add(cloth)
  }

  // Gulls on the roof edges.
  const geometry = gulls(boxes, random)
  if (geometry) {
    const material = new THREE.MeshStandardMaterial({ name: 'Quick / gulls', vertexColors: true, roughness: .7, side: THREE.DoubleSide })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float kind, seed;
          attribute vec3 home;
          uniform float qTime;
          float qFlight, qYaw;`)
        .replace('#include <beginnormal_vertex>', `
          // Each bird sits for most of its own period, then goes round in a loop and sits again.
          float period = 34. + 26. * fract(seed * 7.31);
          float ph = fract((qTime + seed * 211.) / period);
          float go = clamp((ph - .76) / .24, 0., 1.);
          qFlight = step(.76, ph) * step(ph, .999);
          float rad = 6. + 5. * fract(seed * 3.7), lift = 5. + 5. * fract(seed * 5.3);
          float a = go * 6.28318;
          vec3 off = vec3(rad * sin(a) * .5, lift * pow(sin(go * 3.14159), .8), rad * (1. - cos(a)) * .5);
          // Facing: where it is going in flight, the way it sat otherwise.
          vec3 vel = vec3(rad * cos(a) * .5, 0., rad * sin(a) * .5);
          qYaw = mix(seed * 6.28318, atan(vel.x, vel.z + 1e-3), qFlight);
          float cy = cos(qYaw), sy = sin(qYaw);
          mat3 turn = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
          vec3 objectNormal = turn * vec3(normal);`)
        .replace('#include <begin_vertex>', `
          vec3 local = position;
          if (kind > .5) {
            // Folded along the back while it sits; beating when it flies.
            float tuck = mix(.32, 1., qFlight);
            float flap = sin(qTime * 11. + seed * 40.) * abs(local.x) * .55 * qFlight;
            local.y += flap - (1. - qFlight) * abs(local.x) * .25;
            local.x *= tuck;
            local.z += (1. - qFlight) * abs(local.x) * .4;
          }
          vec3 transformed = turn * local + home + (qFlight > 0. ? off : vec3(0.));`)
    }
    material.customProgramCacheKey = () => 'quick-gulls'
    const birds = new THREE.Mesh(geometry, material)
    birds.name = 'Quick / gulls'
    birds.castShadow = true
    birds.frustumCulled = false
    group.add(birds)
  }

  // Wet stones by the quay and a few in the plaza: dark, glossy, no more than a stain.
  const stains = [
    ...groundSpots({ boxes, ground, count: 46, seed: 71, reach: -24, west: -35 }),
    ...groundSpots({ boxes, ground, count: 16, seed: 72, reach: 30, west: -24 })
  ]
  if (stains.length) {
    const position = [], uv = [], index = []
    stains.forEach((p, i) => {
      const size = 1.3 + random() * 2.4, turn = random() * PI, w = size * (1 + random() * .6) / 2, h = size / 2
      const base = position.length / 3
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = s * w, z = t * h
        position.push(p.x + x * cos(turn) - z * sin(turn), p.y + .018 + (i % 5) * .0006, p.z + x * sin(turn) + z * cos(turn))
        uv.push((s + 1) / 2, (t + 1) / 2)
      }
      index.push(base, base + 2, base + 1, base, base + 3, base + 2)
    })
    const wet = new THREE.BufferGeometry()
    wet.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    wet.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
    wet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    wet.setIndex(index)
    const mesh = new THREE.Mesh(wet, new THREE.MeshStandardMaterial({
      name: 'Quick / wet stone', color: 0x0c1216, roughness: .06, metalness: .1, transparent: true, opacity: .62, alphaMap: blot(),
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    }))
    mesh.name = 'Quick / wet stone'
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return { group, update: t => { uniforms.qTime.value = t } }
}
