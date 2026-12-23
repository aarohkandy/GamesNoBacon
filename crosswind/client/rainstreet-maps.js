import * as THREE from 'three'
import { boxes } from '../shared/storm.js'
import { blocks } from './rainstreet-height.js'

function randomizer(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}
// One immutable field backs the rendered rain and the sound of a boot splash.
const grainSize = 256
let streetPixels
function grainData() {
  if (streetPixels) return streetPixels
  const rng = randomizer(264852)
  const size = grainSize, pixels = new Uint8Array(size * size * 4)
  const layer = new Float32Array(size * size)
  const fade = x => x * x * (3 - 2 * x)
  let power = 1, sum = 0
  for (let n = 4; n <= size; n *= 2) {
    const noise = Float32Array.from({length:n*n}, rng)
    for (let j = 0; j < size; j++) {
      const y = j * n / size, a = Math.floor(y), b = (a + 1) % n, fy = fade(y - a)
      for (let i = 0; i < size; i++) {
        const x = i * n / size, c = Math.floor(x), d = (c + 1) % n, fx = fade(x - c)
        const top = noise[a*n+c] * (1-fx) + noise[a*n+d] * fx
        const bottom = noise[b*n+c] * (1-fx) + noise[b*n+d] * fx
        layer[j*size+i] += power * ((1-fy) * top + fy * bottom)
      }
    }
    sum += power
    power *= .63
  }
  for (let i = 0; i < layer.length; i++) {
    pixels[i*4] = Math.max(0, Math.min(255, 128 + (layer[i] / sum - .5) * 347))
    pixels[i*4+1] = rng() * 255
    pixels[i*4+2] = rng() * 255
    pixels[i*4+3] = 255
  }
  streetPixels = pixels
  return pixels
}

// Match linear filtering and repeat wrapping without reading pixels from the GPU.
export function sampleGrain(u, v, channel = 0) {
  const pixels = grainData()
  const x = u * grainSize - .5, y = v * grainSize - .5
  const i = Math.floor(x), j = Math.floor(y), mask = grainSize - 1
  const a = (i & mask) * 4 + channel, b = ((i + 1) & mask) * 4 + channel
  const top = (j & mask) * grainSize * 4, bottom = ((j + 1) & mask) * grainSize * 4
  const fx = x - i, fy = y - j
  return ((pixels[top + a] * (1 - fx) + pixels[top + b] * fx) * (1 - fy) +
    (pixels[bottom + a] * (1 - fx) + pixels[bottom + b] * fx) * fy) / 255
}

export function grain() {
  const tex = new THREE.DataTexture(grainData(), grainSize, grainSize)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

// The ground of the port, authored once on the CPU and shared by the shader and
// the footsteps. R: how deep water stands (over .52 is a puddle). G: dry, under
// eaves, wagons and along walls. B: silt, brick dust and wheel mud. A: contact shade.
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// Low spots in the setts: x, z, half width, half length. Most sit where a lamp or
// window can lie in them.
const hollows = [
  [2,8.2,1.5,1.1], [-2.4,16.5,1.3,2.4], [3.6,23.8,1.7,1.2], [-4.8,2.6,1.4,.9], [4.3,-2.4,1.8,1.3],
  [-3.2,-6.4,1.1,2.2], [2.4,-17.6,1.5,2], [-4.6,-21.5,1.6,1.2], [1.2,31.6,1.4,.8], [5.4,13.2,.8,2.6],
  [-5.6,24.2,.9,2.1], [5.5,-12,.9,2.4], [-5.5,-14.6,.8,2], [-23,1.2,2.6,1.1], [-31,-1,1.8,1.4],
  [23,-.8,2.8,1], [31,3,1.4,2.2], [-15,27.5,2.4,1.1], [14,27,2,1.3], [-26,-25,2,1.6],
  [24,-20.5,2.2,.9], [-12,-11,1.6,1], [-21.5,-6,1.2,1.8], [13,1.5,1.7,.8]
]

const WATER = .408
function groundField(n) {
  const data = new Uint8Array(n * n * 4), step = 80 / n
  const noise = (x, z, k, c = 0) => sampleGrain(x * k + c * .31, z * k + c * .57)
  const index = v => Math.max(0, Math.min(n - 1, Math.floor((v + 40) / step)))
  const eachTexel = (x0, z0, x1, z1, visit) => {
    for (let j = index(z0); j <= index(z1); j++) {
      for (let i = index(x0); i <= index(x1); i++) visit((j * n + i) * 4, (i + .5) * step - 40, (j + .5) * step - 40)
    }
  }
  eachTexel(-40, -40, 40, 40, (at, x, z) => {
    const lateral = Math.abs(x)
    const gutter = 1 - smooth(.08, .42, Math.abs(lateral - 6.24))
    const rut = Math.max(1 - smooth(.08, .4, Math.abs(lateral - 3.38)), 1 - smooth(.06, .34, Math.abs(lateral - 1.9)))
    const broken = noise(x, z, .037, 1)
    // Water height over the setts: broad sags that join up, then the groove beside
    // each rail, the channel under each kerb and the ruts the lorries have worn.
    const rail = Math.max(1 - smooth(.1, .55, Math.abs(lateral - .72)), 1 - smooth(.08, .42, Math.abs(Math.abs(z - .5) - .72)))
    const level = WATER + (noise(x, z, .024) - .5) * .5 + (noise(x, z, .085, 2) - .5) * .26 +
      rail * (.02 + .12 * noise(x, z, .05, 8)) + gutter * (.06 + .18 * broken) + rut * (broken - .3) * .26
    data[at] = Math.max(0, Math.min(255, level * 255))
    data[at + 2] = 255 * Math.min(1, gutter * (.35 + .65 * noise(x, z, .06, 3)) + rut * .45 * broken)
    data[at + 3] = 255
  })
  for (const [cx, cz, rx, rz] of hollows) {
    eachTexel(cx - rx * 1.7, cz - rz * 1.7, cx + rx * 1.7, cz + rz * 1.7, (at, x, z) => {
      // Warped so no puddle reads as an ellipse.
      const wx = x + (noise(x, z, .07, 4) - .5) * 2.2, wz = z + (noise(x, z, .07, 5) - .5) * 2.2
      const d = Math.hypot((wx - cx) / rx, (wz - cz) / rz)
      const deep = .7 - .19 * d
      if (deep * 255 > data[at]) data[at] = deep * 255
    })
  }
  for (const b of boxes) {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2
    const masonry = b.kind === 'building' || b.kind === 'upper' || b.kind === 'wall' || b.kind === 'plug'
    const wagon = b.kind === 'car' || b.kind === 'van' || b.kind === 'tram'
    const spoil = b.kind === 'rubble'
    const reach = masonry ? 2 : spoil ? 1.8 : 1.1
    eachTexel(x0 - reach, z0 - reach, x1 + reach, z1 + reach, (at, x, z) => {
      const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      if (b.y === 0 && !wagon) {
        // Stone under a wall stays filthy and dark well out from it.
        const contact = 255 * (1 - .5 * (1 - smooth(0, masonry ? 1.7 : .3 + Math.min(b.h, 4) * .16, d)))
        if (contact < data[at + 3]) data[at + 3] = contact
      }
      if (masonry || wagon) {
        // Some stretches of eave shelter the flags; a broken gutter drenches the next.
        const cover = wagon ? .85 : .25 + .75 * smooth(.32, .62, noise(x, z, .033, 6))
        const dry = 255 * cover * (1 - smooth(.1, wagon ? .5 : 1.5, d + (noise(x, z, .12, 7) - .5) * 1.1))
        if (dry > data[at + 1]) data[at + 1] = dry
      }
      const silt = 255 * (spoil ? 1 - smooth(.1, 1.7, d + (noise(x, z, .2, 8) - .5) * 1.4)
        : (1 - smooth(0, .45, d)) * .7 * noise(x, z, .1, 9) * 2)
      if (silt > data[at + 2]) data[at + 2] = Math.min(255, silt)
    })
  }
  // The kerb face shades the edge of the carriageway.
  for (const [start, end] of blocks) {
    for (const side of [-1, 1]) {
      eachTexel(side < 0 ? -6.5 : 6.25, start, side < 0 ? -6.25 : 6.5, end, (at, x) => {
        data[at + 3] = Math.min(data[at + 3], 255 * (.62 + .38 * smooth(0, .25, 6.5 - Math.abs(x))))
      })
    }
  }
  return { data, n }
}

let field
export function groundAt(x, z, channel = 0) {
  field ||= groundField(768)
  const { data, n } = field
  const i = Math.max(0, Math.min(n - 1, Math.floor((x + 40) / 80 * n)))
  const j = Math.max(0, Math.min(n - 1, Math.floor((z + 40) / 80 * n)))
  return data[(j * n + i) * 4 + channel] / 255
}

export function groundMap() {
  field ||= groundField(768)
  const tex = new THREE.DataTexture(field.data, field.n, field.n)
  tex.name = 'Blackwater ground'
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Plane leaf blown off the square, drawn as alpha so no image has to be fetched.
export function leafMap() {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1
      // A torn elm leaf: narrow, lopsided, saw-toothed, with its stalk.
      const half = .5 * Math.sqrt(Math.max(0, 1 - (y / .82) ** 2)) * (1 - .22 * y) +
        .035 * Math.sin(y * 27 + Math.sign(x) * 1.7)
      const blade = Math.abs(x - .09 * y * y) < half && !(x > .12 && Math.hypot(x - .42, y + .2) < .24)
      const stalk = y < -.7 && Math.abs(x) < .035
      const vein = Math.abs(x - .09 * y * y) < .022 || Math.abs(Math.sin((y - Math.abs(x) * .9) * 9)) < .09
      const shade = vein ? 245 : 175 + 45 * Math.sin(x * 7) * Math.sin(y * 9) - 40 * Math.abs(x)
      data.set([shade, shade, shade, blade || stalk ? 255 : 0], (j * n + i) * 4)
    }
  }
  const tex = new THREE.DataTexture(data, n, n)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}
