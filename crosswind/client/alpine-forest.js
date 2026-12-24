import * as THREE from 'three'
import { spruceTrees } from '../shared/ridge.js'
import { ground } from './alpine-terrain.js'
import { valleyMist, villageTrees } from './ridge-village.js'

// Draw a little atlas of evergreen boughs once at startup. Foliage is
// alpha-tested so branches from crossing layers interleave in depth and
// cut real shadows without requiring one mesh per twig.
function firAtlas(random) {
  const width = 256, height = 512, variants = 4
  const pixels = new Uint8Array(width * variants * height * 4)
  let offset = 0
  function brush(x0, y0, x1, y1, radius, rgb) {
    const length = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= length; i++) {
      const x = x0 + (x1 - x0) * i / length
      const y = y0 + (y1 - y0) * i / length
      const r = Math.max(.86, radius * (1 - .56 * i / length))
      const top = Math.max(0, Math.ceil(y - r)), bottom = Math.min(height - 1, Math.floor(y + r))
      for (let v = top; v <= bottom; v++) {
        const span = Math.sqrt(Math.max(0, r * r - (v - y) ** 2))
        const right = Math.min(width - 1, Math.floor(x + span))
        for (let u = Math.max(0, Math.ceil(x - span)); u <= right; u++) {
          const p = 4 * (v * variants * width + u + offset)
          pixels[p] = rgb >> 16
          pixels[p + 1] = rgb >> 8 & 255
          pixels[p + 2] = rgb & 255
          pixels[p + 3] = 255
        }
      }
    }
  }
  for (let variant = 0; variant < variants; variant++) {
    offset = variant * width
    const frost = [.28, .65, .51, .77][variant]
    brush(128, 1, 128, 496, 6.5, 0x2c241f)
    brush(126, 1, 127, 477, 3, 0x4c3d33)
    for (let tier = 0; tier < 31; tier++) {
      for (const side of [-1, 1]) {
        // Old trees have gaps where a bough broke under the weight.
        if (tier % 31 > 2 && random() < .14) continue
        const t = tier / 31
        const y = 82 + t * 416 + (random() - .5) * 17
        const r = 4 + (1 - t) ** .79 * (52 + 68 * random())
        const dip = (.22 + random() * .27) * r
        const icy = random() < frost * .7 + t * .18
        const color = [0x0d201e, 0x152a27, 0x1c302c, 0x182c2e][Math.floor(random() * 4)]
        brush(128, y, 128 + side * r, y - dip, 6, color)
        for (let j = 0; j < 24; j++) {
          const u = j / 24, x = 128 + side * r * u
          const base = y - dip * (u * 1.36 - u * u * .36)
          const span = (5 + random() * 13) * (1.21 - u * .56) * (1 - .58 * t)
          brush(x, base + 3, x + side * span * .54, base - span * (1.17 + random() * .57), 4.5, color)
          brush(x, base + 2, x + side * span, base - span * .6, 2.4, random() < .52 ? 0x2c4039 : 0x21352e)
          // Snow lies only along the top of a bough, in broken clumps, as blue as the sky over it.
          if (icy && random() < .6) {
            const height = 3 + random() * 4
            brush(x, base + height, x + side * span * .6, base + height - 2, 2.6, random() < .45 ? 0x8b9db4 : 0x647790)
          }
        }
      }
    }
    brush(128, 478, 128, 509, 2.6, 0x2a4740)
  }
  const map = new THREE.DataTexture(pixels, width * variants, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function grove(scene, random, map, name, contact) {
  const xyz = [], uv = [], colors = [], indices = []
  function plant(x, y, z, h, radius, planes) {
    const phase = random() * Math.PI, brightness = .82 + random() * .22
    contact(x, z, radius, h, .7)
    for (let i = 0; i < planes; ++i) {
      const angle = phase + i / planes * Math.PI
      const r = radius * (.85 + .15 * random())
      const dx = Math.cos(angle) * r, dz = Math.sin(angle) * r
      const high = y + h * (.94 + .06 * random())
      const p = xyz.length / 3
      const tile = Math.floor(random() * 4) / 4
      xyz.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, high, z + dz, x - dx, high, z - dz)
      uv.push(tile, 0, tile + .25, 0, tile + .25, 1, tile, 1)
      const shade = brightness * (.73 + .27 * Math.abs(Math.sin(angle - .52)))
      for (const light of [.65, .65, 1.19, 1.19]) colors.push(shade * light, shade * light, shade * light * 1.04)
      indices.push(p, p + 1, p + 2, p, p + 2, p + 3)
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const material = new THREE.MeshBasicMaterial({
      map, vertexColors: true, side: THREE.DoubleSide, alphaTest: .36, alphaToCoverage: true,
    })
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = name
    scene.add(mesh)
    return mesh
  }
  return { plant, finish }
}

// The trees across the valley stand in the same snow mist as the village among them.
function misted(mesh) {
  const paint = mesh.material
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 treeAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntreeAt = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 treeAt;
        ${valleyMist}`)
      // Only the far side of the valley, west of the station. The fog's colour arrives
      // already encoded for the screen; the mist is mixed before that.
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(fogColor, vec3(2.2)) * .98,
          valleyMist(treeAt) * smoothstep(80., 100., -treeAt.x));
        #include <tonemapping_fragment>`)
  }
  paint.customProgramCacheKey = () => 'frostline-misted'
}

// Two boughs seen from above, stem at the bottom of the tile: a ragged frond of needles
// with snow lying in clumps along its back.
function boughAtlas(random) {
  const size = 256, half = size / 2
  const pixels = new Uint8Array(size * size * 4)
  const dot = (tile, x, y, r, rgb) => {
    for (let v = Math.max(0, Math.floor(y - r)); v <= Math.min(size - 1, Math.ceil(y + r)); v++) {
      for (let u = Math.max(0, Math.floor(x - r)); u <= Math.min(half - 1, Math.ceil(x + r)); u++) {
        if (Math.hypot(u - x, v - y) > r) continue
        pixels.set([rgb >> 16, rgb >> 8 & 255, rgb & 255, 255], 4 * (v * size + tile * half + u))
      }
    }
  }
  const stroke = (tile, x0, y0, x1, y1, r, rgb) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let i = 0; i <= n; i++) dot(tile, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r * (1 - .5 * i / n), rgb)
  }
  for (let tile = 0; tile < 2; tile++) {
    stroke(tile, 64, 0, 64, 238, 4, 0x2a211b)
    for (let y = 6; y < 244; y += 2.6) {
      const t = y / size
      const reach = (16 + 46 * Math.sin(Math.PI * Math.min(1, t * .86 + .07))) * (.62 + .5 * random())
      for (const side of [-1, 1]) {
        const tip = [64 + side * reach, y + 10 + random() * 16]
        const green = [0x0a211f, 0x10302d, 0x173b36, 0x0d2927][Math.floor(random() * 4)]
        stroke(tile, 64, y, tip[0], tip[1], 4.4, green)
        // Needles off each twig.
        for (let k = .16; k < 1; k += .11) {
          const x = 64 + side * reach * k, at = y + (tip[1] - y) * k
          stroke(tile, x, at, x + side * 3, at + 9 + random() * 7, 1.5, green)
          stroke(tile, x, at, x + side * 8, at + random() * 4 - 4, 1.4, green)
        }
      }
    }
    // Snow settles along the middle and breaks up towards the edges.
    for (let i = 0; i < (tile ? 150 : 95); i++) {
      const y = 14 + random() * 218, spread = (random() + random() - 1) * 34 * Math.sin(Math.PI * y / size)
      const x = 64 + spread, r = 2.2 + random() * 4.2
      dot(tile, x, y, r, 0x8d9cb4)
      dot(tile, x, y + 1.6, r * .68, random() < .4 ? 0xd8e2f0 : 0xb9c7dc)
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// A spruce as a thing with a shape: a tapered trunk and whorls of drooping boughs, lit by
// whatever lights the wall beside it.
function spruces(scene, random, map, name, contact) {
  const xyz = [], uv = [], normals = [], colors = [], indices = []
  function corner(p, n, u, v, shade) {
    xyz.push(...p)
    normals.push(...n)
    uv.push(u, v)
    colors.push(shade, shade, shade)
  }
  function plant(x, y, z, h, radius, tiers, round) {
    contact(x, z, radius, h, .7)
    const base = .8 + random() * .3, turn = random() * Math.PI * 2
    // The trunk samples the stem painted down the middle of the first tile.
    for (let i = 0; i < 5; i++) {
      const a = turn + i / 5 * Math.PI * 2, b = turn + (i + 1) / 5 * Math.PI * 2, r = .035 * radius + .03
      const p = xyz.length / 3
      for (const [angle, width, height] of [[a, r, 0], [b, r, 0], [b, .015, h * .93], [a, .015, h * .93]]) {
        corner([x + Math.cos(angle) * width, y + height, z + Math.sin(angle) * width],
          [Math.cos(angle), 0, Math.sin(angle)], .25, .12, base)
      }
      indices.push(p, p + 2, p + 1, p, p + 3, p + 2)
    }
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / tiers
      const at = y + h * (.11 + .84 * t + (random() - .5) * .035)
      const reach = radius * .93 * ((1 - t) ** .82 * .88 + .12)
      for (let i = 0; i < round; i++) {
        const a = turn + tier * 2.4 + i / round * Math.PI * 2 + (random() - .5) * .5
        const length = reach * (.72 + .28 * random()), wide = length * .4
        const droop = length * (.28 + .3 * (1 - t) + .2 * random())
        const c = Math.cos(a), s = Math.sin(a), tile = random() < .5 ? 0 : .5
        const n = Math.hypot(c * .55, 1, s * .55), up = [c * .55 / n, 1 / n, s * .55 / n]
        const out = [x + c * length, at - droop, z + s * length]
        const p = xyz.length / 3
        corner([x - s * wide * .2, at, z + c * wide * .2], up, tile + .08, 0, base * .62)
        corner([x + s * wide * .2, at, z - c * wide * .2], up, tile + .42, 0, base * .62)
        corner([out[0] + s * wide, out[1], out[2] - c * wide], up, tile + .5, 1, base * 1.1)
        corner([out[0] - s * wide, out[1], out[2] + c * wide], up, tile, 1, base * 1.1)
        indices.push(p, p + 1, p + 2, p, p + 2, p + 3)
      }
    }
    // The leader: two narrow boughs stood on end.
    for (const a of [turn, turn + Math.PI / 2]) {
      const c = Math.cos(a) * radius * .09, s = Math.sin(a) * radius * .09, p = xyz.length / 3
      corner([x - c, y + h * .88, z - s], [0, 1, 0], 0, 0, base)
      corner([x + c, y + h * .88, z + s], [0, 1, 0], .5, 0, base)
      corner([x, y + h * 1.02, z], [0, 1, 0], .25, 1, base)
      indices.push(p, p + 1, p + 2)
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map, vertexColors: true, side: THREE.DoubleSide, alphaTest: .42, alphaToCoverage: true, roughness: .93
    }))
    mesh.name = name
    scene.add(mesh)
    return mesh
  }
  return { plant, finish }
}

let needleMap, boughMap
export function forest(scene, quality, random, contact) {
  let state = 75398
  const map = needleMap ??= firAtlas(() => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296)
  let leaf = 41
  const fronds = boughMap ??= boughAtlas(() => (leaf = Math.imul(leaf, 1664525) + 1013904223 >>> 0) / 4294967296)
  const low = quality === 'low'
  const beds = spruces(scene, random, fronds, 'Frostline spruce planters', contact)
  const edge = spruces(scene, random, fronds, 'Spruces at the edge of the pass', contact)
  const far = grove(scene, random, map, 'Far tree line', contact)
  for (const { x, z, w, d, height } of spruceTrees) {
    const h = Math.min(1.98 * Math.min(w, d) + .54, height + .95 * random())
    beds.plant(x, .55, z, h, Math.min(h * .264, w * .35, d * .34), low ? 10 : 17, low ? 5 : 7)
  }
  beds.finish().castShadow = true
  for (let i = 0; i < (low ? 87 : 148); i++) {
    const angle = random() * 2 * Math.PI
    const r = (40.5 + 22 * random()) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)))
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r
    if (x < -37 && Math.abs(z) < 29) continue
    const h = 5 + 11 * random()
    edge.plant(x, ground(x, z) - 1.1, z, h, Math.min(3.96, h * (.205 + random() * .096)), low ? 8 : 11, low ? 4 : 6)
  }
  edge.finish()
  for (let i = 0; i < (low ? 330 : 757); i++) {
    const a = random() * Math.PI * 2, r = 61 + random() * 70
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    // The village slope keeps its own trees: see below.
    if ((x < -94 && Math.abs(z) < 100) || Math.abs(Math.sin(a * 7) + .38) < .15) continue
    const h = 5.5 + random() * 10
    far.plant(x, ground(x, z) - 1.65, z, h, h * .251, 2)
  }
  for (const [x, z, h] of villageTrees(random).slice(0, low ? 90 : 190)) {
    far.plant(x, ground(x, z) - .8, z, h, h * .26, 2)
  }
  misted(far.finish())
}
