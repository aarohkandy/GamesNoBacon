// The quick match's day on Cape Solis: what the harbour does when nobody is shooting. Striped awnings
// over the doors, washing in real colours on lines across the alleys, painted crates and fish boxes
// along the walls, gulls that sit on the roof edges and now and then take off and come back, wet
// stones by the quay. Owner: quickmaps. All of it is built once, at load; nothing here is solid,
// nothing stands higher than a knee below 3.2 m, and the wind is one shader uniform.
import * as THREE from 'three'
import { Bag, noise } from './quick-kit.js'
import { dice, groundSpots } from './quick-street.js'
import { perches } from '../nights.js'
import { places } from '../arena-life.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const { sin, cos, PI, abs, hypot, floor } = Math

const AWNINGS = [[0xcbbf9c, 0x56708c], [0xcbbf9c, 0x9a4a3a], [0xcbbf9c, 0x62806a], [0xc4a458, 0x4a6a72], [0xcbbf9c, 0x3e5878]]
const CLOTHES = [0xd8d0b8, 0x9a4a3a, 0x58708c, 0xc0a050, 0x62806a, 0xb87a88, 0xc8bea4, 0x7890a8, 0x8a4a30]
const PAINTS = [0x56708c, 0x62806a, 0x9a4a3a, 0xc0a050, 0xbab29a, 0x3e5878]
const WOOD = 0xa88a60

/** Awnings over doors: stripes running out and down from the wall, a valance that lifts in the wind. */
function awnings(bag, boxes, random) {
  for (const p of perches(boxes, { height: [3.8, 4.5], every: 7, chance: .45, seed: 7 }).slice(0, 30)) {
    const [cream, stripe] = AWNINGS[floor(random() * AWNINGS.length)]
    const tx = p.nz, tz = -p.nx, wide = 2.1 + random() * 1.3, deep = 1.15 + random() * .35, strips = 6
    const at = (u, out, y) => v(p.x + tx * u + p.nx * (.04 + out), y, p.z + tz * u + p.nz * (.04 + out))
    const sag = .5
    for (let i = 0; i < strips; i++) {
      const u0 = (i / strips - .5) * wide, u1 = ((i + 1) / strips - .5) * wide, hue = i % 2 ? stripe : cream
      // Each strip is a little slack between its ribs: it dips in the middle, on both axes.
      const rings = [0, 1, 2].map(k => [0, .5, 1].map(ui => {
        const out = deep * k / 2, dip = .05 * sin(PI * ui) * sin(PI * k / 2)
        return at(u0 + (u1 - u0) * ui, out, p.y - sag * out / deep - dip)
      }))
      bag.as(.04, () => bag.loft(rings, () => hue))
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

/** Where the harbour already has washing out (arena-life.js): no second line through it. */
const HUNG = places.filter(row => row[0] === 'washing').map(([, ax, az, bx, bz]) => [Number(ax), Number(az), Number(bx), Number(bz)])
function taken(a, c) {
  return HUNG.some(([ax, az, bx, bz]) => [0, .25, .5, .75, 1].some(t => {
    const x = a.x + (c.x - a.x) * t, z = a.z + (c.z - a.z) * t
    const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    return Math.hypot(x - ax - dx * u, z - az - dz * u) < 2.5
  }))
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
      if (dn < 3 || dn > 8.5 || abs(tl) > 1.6 || abs(q.y - p.y) > .8 || taken(p, q)) continue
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

const local = (x, z, yaw) => (lx, lz) => ({ x: x + lx * cos(yaw) + lz * sin(yaw), z: z - lx * sin(yaw) + lz * cos(yaw) })

/** One fish crate of planks, painted and worn, with rope handles; the top one may hold ice and fish. */
function fishCrate(bag, x, y, z, yaw, paint, full, random) {
  const at = local(x, z, yaw), L = .62, W = .36, H = .27, t = .014
  bag.as(-1, () => {
    const plank = (lx, lz, w, h, d, ly, hue = paint) => { const q = at(lx, lz); bag.box(q.x, y + ly, q.z, w, h, d, hue, yaw) }
    plank(0, 0, L - .02, t, W - .02, .02, WOOD)
    for (const side of [-1, 1]) {
      for (const ly of [.09, .21]) {
        plank(0, side * (W / 2 - t / 2), L, .11, t, ly)
        plank(side * (L / 2 - t / 2), 0, t, .11, W - 2 * t, ly)
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) plank(sx * (L / 2 - .012), sz * (W / 2 - .012), .028, H, .028, H / 2, WOOD)
  })
  // Rope handles through the end boards.
  bag.as(0, () => {
    for (const side of [-1, 1]) {
      const a = at(side * L / 2, -.07), c = at(side * L / 2, .07), m = at(side * (L / 2 + .035), 0)
      bag.span(v(a.x, y + .2, a.z), v(m.x, y + .185, m.z), .007, 0x8a7852, 3)
      bag.span(v(m.x, y + .185, m.z), v(c.x, y + .2, c.z), .007, 0x8a7852, 3)
    }
  })
  if (full) {
    bag.as(0, () => {
      const ice = at(0, 0)
      bag.stone(ice.x, y + .26, ice.z, .26, .06, .16, 0xc8d4d8, yaw, 1)
      for (const [lx, lz, tilt] of [[-.12, .04, .3], [.06, -.06, -.4], [.14, .06, .1], [-.02, .08, .7]]) {
        const f = at(lx, lz)
        bag.stone(f.x, y + .3, f.z, .2, .045, .06, random() < .5 ? 0x8a9aa4 : 0xa8b4b8, yaw + tilt, 1)
      }
    })
  }
}

/** A cask: staves, hoops, the head. */
function cask(bag, x, y, z, random, lying = false) {
  const sides = 10, tall = .86, r = .3
  const rows = [0, .1, .3, .5, .7, .9, 1]
  const hoops = new Set([1, 5])
  const rings = rows.map(t => {
    const bulge = r * (1 + .13 * sin(PI * t)) * (t < .02 || t > .98 ? .9 : 1)
    return Array.from({ length: sides + 1 }, (_, j) => {
      const a = j / sides * PI * 2
      const px = cos(a) * bulge, pz = sin(a) * bulge, py = t * tall
      return lying ? v(x + py - tall / 2, y + r + px, z + pz) : v(x + px, y + py, z + pz)
    })
  })
  bag.as(-1, () => bag.loft(rings, (i, j) => (hoops.has(i) ? 0x2c2a28 : [0x8a6a44, 0x7a5c3a, 0x9a7a50][(j + (random() < .02 ? 1 : 0)) % 3])))
}

/** A heap of net with its floats, or of canvas: a lump, folds shaded in the shader. */
function heap(bag, x, y, z, size, hue, kind, random) {
  const rings = [0, .2, .45, .7, .9, 1].map(t => Array.from({ length: 13 }, (_, j) => {
    const a = j / 12 * PI * 2, r = size * (t < 1 ? sin((1 - t * .8) * PI / 2 + .3) : .1) * (1 + .16 * sin(a * 3 + t * 5 + size * 7) + .08 * sin(a * 7 + 1.3))
    return v(x + cos(a) * r * 1.25, y + sin(Math.min(t, .95) * PI / 2) * size * .42 * (1 + .2 * sin(a * 2)), z + sin(a) * r)
  }))
  bag.as(kind, () => bag.loft(rings, () => hue))
  if (kind === -2) {
    bag.as(0, () => {
      for (let k = 0; k < 4; k++) {
        const a = random() * PI * 2, r = size * (.4 + random() * .4)
        bag.stone(x + cos(a) * r, y + .3 * size, z + sin(a) * r * .8, .09, .07, .09, k % 2 ? 0xc8c0a8 : 0x9a4a3a, 0, 1)
      }
    })
  }
}

/** A coil of fresh rope, low: three turns wide, two layers, 14 cm high, laid against a wall. */
function coil(bag, x, y, z, random) {
  const turns = [.24, .17, .1], tube = .022, segments = 12
  bag.as(0, () => {
    for (const [layer, lift] of [[0, tube], [1, tube * 2.5]]) {
      for (const [i, r] of turns.entries()) {
        const rad = r * (1 + .05 * random()) + (layer ? .012 : 0)
        const hue = (i + layer) % 2 ? 0xa8946a : 0x9c8860
        for (let k = 0; k < segments; k++) {
          const a0 = k / segments * PI * 2, a1 = (k + 1) / segments * PI * 2
          bag.span(v(x + cos(a0) * rad, y + lift, z + sin(a0) * rad), v(x + cos(a1) * rad, y + lift, z + sin(a1) * rad), tube, hue, 4)
        }
      }
    }
    // The tail, laid out across the stones.
    const a = random() * PI * 2
    bag.span(v(x + cos(a) * .24, y + tube, z + sin(a) * .24), v(x + cos(a + .5) * .55, y + tube, z + sin(a + .5) * .55), tube, 0x9c8860, 4)
  })
}

/** Fish crates stacked by hand and the odd cask along the wall feet. */
function crates(bag, boxes, ground, random) {
  let coils = 0
  for (const p of perches(boxes, { height: [.1, .2], every: 4.6, chance: .5, seed: 21 }).slice(0, 12)) {
    const tx = p.nz, tz = -p.nx, yaw = Math.atan2(p.nx, p.nz) + (random() - .5) * .25
    const off = .34 + random() * .1, u = (random() - .5) * 1.4
    const x = p.x + p.nx * off + tx * u, z = p.z + p.nz * off + tz * u, gy = ground(x, z)
    if (random() < .22) { cask(bag, x, gy, z, random); continue }
    if (coils < 3 && random() < .2) { coils++; coil(bag, x, gy, z, random); continue }
    const paint = PAINTS[floor(random() * PAINTS.length)], n = 1 + floor(random() * 3)
    for (let k = 0; k < n; k++) fishCrate(bag, x + (random() - .5) * .04, gy + k * .275, z + (random() - .5) * .04, yaw + (random() - .5) * .22, k === 1 && random() < .5 ? PAINTS[floor(random() * PAINTS.length)] : paint, k === n - 1 && random() < .6, random)
  }
}

/** The quay: casks by the sea wall, nets heaped to dry, two heaps of red canvas, crates. */
function quay(bag, boxes, ground, random) {
  for (const p of groundSpots({ boxes, ground, count: 9, seed: 91, reach: -33.2, west: -35, pad: .35 })) cask(bag, p.x, p.y, p.z, random, random() < .3)
  for (const p of groundSpots({ boxes, ground, count: 6, seed: 92, reach: -30, west: -34.6, pad: .9 })) heap(bag, p.x, p.y, p.z, .55 + random() * .35, 0x9a8660, -2, random)
  for (const p of groundSpots({ boxes, ground, count: 2, seed: 93, reach: -28, west: -34, pad: 1 })) heap(bag, p.x, p.y, p.z, .7 + random() * .2, 0x7a2a1c, -3, random)
  for (const p of groundSpots({ boxes, ground, count: 5, seed: 94, reach: -31, west: -34.6, pad: .6 })) {
    for (let k = 0; k < 2; k++) fishCrate(bag, p.x, p.y + k * .275, p.z, random() * .6, PAINTS[floor(random() * PAINTS.length)], k === 1, random)
  }
}

/** Gulls: body, head, beak, tail and two wings; the wings carry kind 1 (left) and 2 (right). */
function gulls(boxes, random) {
  const bag = new Bag(), homes = [], seeds = []
  const white = 0xf0eee8, grey = 0x9aa4ac, tip = 0x1c1e22, beak = 0xe0a030
  const roof = perches(boxes, { gutters: true, every: 6, chance: .5, seed: 41 }).slice(0, 22)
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
  quay(bag, boxes, ground, random)
  if (bag.positions.length) {
    const material = new THREE.MeshStandardMaterial({ name: 'Quick / life', vertexColors: true, roughness: .88, side: THREE.DoubleSide })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float kind;\nuniform float qTime;\nvarying float qKind;\nvarying vec3 qP;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          qKind = kind; qP = position;
          if (kind > 0.) {
            // The sea breeze from the west, in gusts: it lifts a free edge and swings it east.
            float ph = position.x * 1.7 + position.z * 2.3;
            float gust = .55 + .45 * sin(qTime * .55 + position.x * .08);
            float sway = (sin(qTime * 2.3 + ph) * .55 + sin(qTime * 4.1 + ph * 1.7) * .25 + .55) * gust;
            transformed += vec3(.42, .06, .14) * sway * kind * .6 + vec3(0., 1., 0.) * sin(qTime * 5. + ph) * kind * .03;
          }`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float qKind;
          varying vec3 qP;
          ${noise}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float k = qKind;
            vec3 P = qP;
            // Sun-bleached: nothing here is the colour it was sold in.
            float luma = dot(diffuseColor.rgb, vec3(.3, .59, .11));
            diffuseColor.rgb = mix(vec3(luma), diffuseColor.rgb, .82);
            if (k < -.5 && k > -1.5) {
              // Planks: grain along the board, paint worn through at the edges and where hands go.
              float grain = .78 + .22 * sin(dot(P, vec3(1., 1.3, 1.)) * 38. + qNoise(vec2(P.x + P.z, P.y) * 7.) * 6.);
              float wear = smoothstep(.42, .72, qFbm(vec2(P.x + P.z, P.y) * 9. + 2.));
              vec3 bare = vec3(.55, .4, .26) * grain;
              diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .3 * grain), bare, wear * .7);
              diffuseColor.rgb *= .8 + .3 * qNoise(P.xz * 30.);
            } else if (k < -1.5 && k > -2.5) {
              // Net: tarred diamonds, dark where the mesh is open.
              // Soft: on a heap the diamonds only shade the cord, they do not stripe it.
              vec2 d = vec2(P.x + P.z, P.y + P.x * .5) * 14.;
              float line = min(abs(fract(d.x + d.y) - .5), abs(fract(d.x - d.y) - .5));
              float cord = mix(.62, 1.05, 1. - smoothstep(.08, .3, line));
              diffuseColor.rgb *= cord * (.75 + .4 * qFbm(P.xz * 9.));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .27, .17), .35);
            } else if (k < -2.5) {
              // Canvas lying in folds: big soft creases and dirt.
              float f = sin((P.x * 5. + P.z * 4.) * 3. + qNoise(P.xz * 3.) * 5.);
              diffuseColor.rgb *= (.66 + .3 * f) * (.7 + .5 * qFbm(P.xz * 6.));
            } else {
              // Cloth: a weave you can see at arm's length, soft shade in the folds.
              float amt = 1. - smoothstep(.25, .8, fwidth(P.y) * 120. + fwidth(P.x + P.z) * 120.);
              float weave = .86 + .14 * sin((P.x + P.z) * 120.) * sin(P.y * 120.);
              diffuseColor.rgb *= mix(1., weave, amt) * (.88 + .2 * qNoise(vec2((P.x + P.z) * 5., P.y * 6.)));
            }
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
    ...groundSpots({ boxes, ground, count: 64, seed: 71, reach: -24, west: -35 }),
    ...groundSpots({ boxes, ground, count: 16, seed: 72, reach: 30, west: -24 })
  ]
  if (stains.length) {
    const position = [], uv = [], index = []
    stains.forEach((p, i) => {
      const size = 1.8 + random() * 2.6, turn = random() * PI, w = size * (1 + random() * .6) / 2, h = size / 2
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
      name: 'Quick / wet stone', color: 0x0c1216, roughness: .06, metalness: .1, transparent: true, opacity: .74, alphaMap: blot(),
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    }))
    mesh.name = 'Quick / wet stone'
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return { group, update: t => { uniforms.qTime.value = t } }
}
