import * as THREE from 'three'
import { spruceTrees } from '../shared/ridge.js'
import { ground } from './alpine-terrain.js'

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
    brush(128, 1, 128, 496, 6.5, 0x44352d)
    brush(126, 1, 127, 477, 3, 0x846451)
    for (let tier = 0; tier < 31; tier++) {
      for (const side of [-1, 1]) {
        const t = tier / 31
        const y = 82 + t * 416 + (random() - .5) * 17
        const r = 4 + (1 - t) ** .79 * (81 + 34 * random())
        const dip = (.22 + random() * .27) * r
        const icy = random() < frost + t * .27
        const color = [0x14302e, 0x203c39, 0x2b4541, 0x254144][Math.floor(random() * 4)]
        brush(128, y, 128 + side * r, y - dip, 6, color)
        for (let j = 0; j < 24; j++) {
          const u = j / 24, x = 128 + side * r * u
          const base = y - dip * (u * 1.36 - u * u * .36)
          const span = (5 + random() * 13) * (1.21 - u * .56) * (1 - .58 * t)
          brush(x, base + 3, x + side * span * .54, base - span * (1.17 + random() * .57), 4.5, color)
          brush(x, base + 2, x + side * span, base - span * .6, 2.4, random() < .52 ? 0x45635a : 0x335047)
          if (icy && random() < .92) {
            const height = 3 + random() * 4
            brush(x, base + height, x + side * span * .83, base - span * .48, 3.95, 0x859dae)
            brush(x, base + height + 3, x + side * span * .68, base - span * .17, 3.6, random() < .4 ? 0xd2e2ed : 0xb3c9dc)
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

let needleMap
export function forest(scene, quality, random, contact) {
  let state = 75398
  const map = needleMap ??= firAtlas(() => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296)
  const beds = grove(scene, random, map, 'Frostline spruce planters', contact)
  const edge = grove(scene, random, map, 'Spruces at the edge of the pass', contact)
  const far = grove(scene, random, map, 'Far tree line', contact)
  for (const { x, z, w, d, height } of spruceTrees) {
    const h = Math.min(1.98 * Math.min(w, d) + .54, height + .95 * random())
    beds.plant(x, .55, z, h, Math.min(h * .264, w * .35, d * .34), 5)
  }
  beds.finish().castShadow = true
  const low = quality === 'low'
  for (let i = 0; i < (low ? 87 : 148); i++) {
    const angle = random() * 2 * Math.PI
    const r = (40.5 + 22 * random()) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)))
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r
    if (x < -37 && Math.abs(z) < 29) continue
    const h = 5 + 11 * random()
    edge.plant(x, ground(x, z) - 1.1, z, h, Math.min(3.96, h * (.205 + random() * .096)), 3)
  }
  edge.finish()
  for (let i = 0; i < (low ? 330 : 757); i++) {
    const a = random() * Math.PI * 2, r = 61 + random() * 70
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    if ((x < -71 && x > -106 && Math.abs(z) < 47) || Math.abs(Math.sin(a * 7) + .38) < .15) continue
    const h = 5.5 + random() * 10
    far.plant(x, ground(x, z) - 1.65, z, h, h * .251, 2)
  }
  // Small stands of younger trees shelter the uphill side of the village.
  // Leave clearings for the church and the western cableway.
  for (const center of [-56, -22, -13, 14, 23, 41, 53]) {
    for (let i = 0; i < (low ? 4 : 9); i++) {
      const x = -109 - random() * 13, z = center + (random() - .5) * 12
      const h = 4.2 + random() * 5.8
      far.plant(x, ground(x, z) - 1.3, z, h, h * .27, 2)
    }
  }
  // Leave the lane and the views into the churchyard open between stands.
  for (const [x, z, h] of [[-98, -16, 5], [-88, -8, 7.2], [-87, -5.6, 4.8],
    [-99, 6, 5.8], [-98, 11, 7], [-89, 16, 6.8], [-88, 19, 4.3],
    [-99, 32, 6.3], [-98, 35, 4.6], [-88, 37, 7.2]]) {
    far.plant(x, ground(x, z) - 1, z, h, h * .235, 2)
  }
  far.finish()
}
