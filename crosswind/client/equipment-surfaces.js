import * as THREE from 'three'

// Small, deterministic swatches give close-up gloves a woven nap and the
// polymer shells fine scuffs. Only the first-person kit samples these maps.
function swatch(woven) {
  const size = woven ? 128 : 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = woven ? 117 : 821
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4
      const warp = ((x + (y >> 1)) & 3) < 2
      const weft = ((y + (x >> 1)) & 3) < 2
      const surface = woven
        ? 182 + 20 * Number(warp) + 25 * Number(weft) + 28 * random()
        : 219 + 27 * random() + 8 * Math.cos(x * 0.17) * Math.sin(y * 0.26)
      pixels.fill(surface, offset, offset + 3)
      pixels[offset + 3] = 255
    }
  }
  if (!woven) {
    for (let i = 0; i < 122; i++) {
      const start = random() * size, row = random() * size
      const length = 2 + random() * 31, slope = random() * 0.72 - 0.36
      for (let step = 0; step < length; step++) {
        const x = Math.floor(start + step) % size
        const y = Math.floor(row + step * slope + size) % size
        const shade = 195 + 34 * Math.cos(step / length * Math.PI * 2)
        const offset = (y * size + x) * 4
        pixels.fill(shade, offset, offset + 3)
      }
    }
  }
  return texture(pixels, size)
}

// Three shared tiles for the dry kit. A single height field per material
// aligns the changing reflections with the grain, worn edges and cuts.
// All details are in local space and use the regular mipmapped PBR shader.
function drySurface(kind) {
  const fabric = kind === 'soft', metal = kind === 'alloy'
  const size = 256, mask = size - 1, count = size * size
  const height = new Float32Array(count)
  const color = new Uint8Array(count * 4), normal = new Uint8Array(count * 4), rough = new Uint8Array(count * 4)
  let seed = fabric ? 7153 : metal ? 929 : 781
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const tau = 2 * Math.PI / size
  for (let y = 0; y < size; y++) {
    const brushing = metal ? random() - 0.5 : 0
    for (let x = 0; x < size; x++) {
      const i = y * size + x, k = i * 4
      const noise = random() - 0.5
      const stain = Math.sin((x * 3 + y * 5) * tau) * Math.cos((x * 7 - y * 2) * tau)
      let albedo, finish
      if (fabric) {
        // Two-over twill. Threads lift where they cross, separated by
        // narrow shadowed channels, with occasional lighter fibres.
        const over = ((x + (y & ~1)) & 7) < 4
        const crown = (((over ? x : y) + 1) & 3) < 2 ? 1 : 0
        const strand = 0.46 * Number(over) + 0.54 * crown
        height[i] = 0.25 * strand + 0.092 * noise
        albedo = 153 + 80 * strand + 37 * noise + 9 * stain
        finish = 239 - 50 * strand + 24 * noise
      } else {
        const pits = random() < (metal ? 0.013 : 0.033) ? random() : 0
        const grain = metal ? 0.046 * noise + 0.083 * brushing : 0.105 * noise
        height[i] = grain + 0.049 * stain - 0.19 * pits
        albedo = 227 + 186 * grain + 11 * stain - 58 * pits
        finish = 195 + 64 * noise + 45 * brushing + 24 * stain + 37 * pits
      }
      color.fill(THREE.MathUtils.clamp(albedo, 0, 255), k, k + 3)
      rough.fill(THREE.MathUtils.clamp(finish, 0, 255), k, k + 3)
      color[k + 3] = rough[k + 3] = 255
    }
  }
  if (!fabric) {
    // Shallow scored lines have an abraded core and a polished lip.
    // A few crossing cuts break up the longer parallel tooling marks.
    for (let j = 0; j < (metal ? 125 : 82); j++) {
      const cx = random() * size, cy = random() * size
      const length = 4 + random() ** 2 * (metal ? 47 : 31)
      const angle = (random() - 0.5) * (j % 4 ? 0.42 : 2.8)
      const dx = Math.cos(angle), dy = Math.sin(angle)
      const depth = 0.26 + 0.49 * random()
      for (let step = 1; step < length; step++) {
        const x = Math.round(cx + dx * step), y = Math.round(cy + dy * step)
        const i = (y & mask) * size + (x & mask)
        const lip = ((y + 1) & mask) * size + (x & mask)
        const pressure = Math.sin(step * Math.PI / length) * depth
        height[i] -= pressure * 0.44
        height[lip] += pressure * 0.15
        const scuff = 229 - 144 * pressure, polish = 180 - 128 * pressure
        color.fill(scuff, i * 4, i * 4 + 3)
        color.fill(248, lip * 4, lip * 4 + 3)
        rough.fill(polish, i * 4, i * 4 + 3)
        rough.fill(polish, lip * 4, lip * 4 + 3)
      }
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4
    const u = height[y * size + ((x - 1) & mask)] - height[y * size + ((x + 1) & mask)]
    const v = height[((y - 1) & mask) * size + x] - height[((y + 1) & mask) * size + x]
    const scale = 127 / Math.sqrt(1 + u * u + v * v)
    normal[k] = 128 + u * scale
    normal[k + 1] = 128 + v * scale
    normal[k + 2] = 128 + scale
    normal[k + 3] = 255
  }
  return { map: texture(color, size), normalMap: texture(normal, size), roughnessMap: texture(rough, size) }
}

// A whole rigid part becomes one draw per finish, regardless of the number
// of seams, inserts, or panels. All the colour is baked into its vertices.
export const finishes = {
  remote: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.13 }),
  shell: new THREE.MeshStandardMaterial({
    ...drySurface('shell'), vertexColors: true, roughness: 0.61, metalness: 0.22, envMapIntensity: 1.08,
  }),
  soft: new THREE.MeshStandardMaterial({
    ...drySurface('soft'), vertexColors: true, roughness: 0.96, normalScale: new THREE.Vector2(0.79, 0.79),
  }),
  alloy: new THREE.MeshStandardMaterial({
    ...drySurface('alloy'), vertexColors: true, roughness: 0.45, metalness: 0.59, envMapIntensity: 1.23,
  }),
  glass: new THREE.MeshPhysicalMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    roughness: 0.19, metalness: 0.23, opacity: 0.38, clearcoat: 0.72,
    clearcoatRoughness: 0.1, envMapIntensity: 1.2,
  }),
  light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
}

function texture(pixels, dimension) {
  const result = new THREE.DataTexture(pixels, dimension, dimension)
  result.wrapS = result.wrapT = THREE.RepeatWrapping
  result.magFilter = THREE.LinearFilter
  result.minFilter = THREE.LinearMipmapLinearFilter
  result.generateMipmaps = true
  result.anisotropy = 2
  result.needsUpdate = true
  return result
}

// A single tile describes the ordinary clear coat and hundreds of raised
// beads. Derivatives of the height field become actual tangent-space normals.
// There is no screen-space overlay, so reflections follow the moving arm.
export function rainFilm() {
  const size = 256, mask = size - 1
  const height = new Float32Array(size * size)
  const normal = new Uint8Array(size * size * 4)
  const rough = new Uint8Array(size * size * 4)
  let seed = 55119
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function drop(x, y, radius, elongation, amount) {
    const rx = radius, ry = radius * elongation
    for (let j = Math.floor(y - ry); j <= y + ry; j++) {
      const dy = (j - y) / ry
      for (let i = Math.floor(x - rx); i <= x + rx; i++) {
        const dx = (i - x) / rx
        const d = 1 - dx * dx - dy * dy
        if (d <= 0) continue
        const index = (j & mask) * size + (i & mask)
        height[index] = Math.max(height[index], amount * Math.sqrt(d))
      }
    }
  }
  for (let k = 0; k < 1220; k++) {
    const x = random() * size, y = random() * size
    const r = 0.42 + Math.pow(random(), 4.6) * 2.04
    drop(x, y, r, 1 + 0.46 * random(), 0.36 * r)
    if (r > 1.8 && random() < 0.35) {
      const count = 5 + Math.floor(random() * 17)
      for (let j = 1; j <= count; j++) {
        drop(x + Math.sin(0.24 * j), y + j, r * (0.52 - j / count * 0.28), 1.8, 0.24)
      }
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x
    const dx = height[y * size + ((x - 1) & mask)] - height[y * size + ((x + 1) & mask)]
    const dy = height[((y - 1) & mask) * size + x] - height[((y + 1) & mask) * size + x]
    const f = 127 / Math.hypot(dx, dy, 1)
    const noise = (random() - 0.5) * 4
    normal[i * 4] = 128 + dx * f + noise
    normal[i * 4 + 1] = 128 + dy * f - noise
    normal[i * 4 + 2] = 128 + f
    normal[i * 4 + 3] = 255
    const film = 0.5 + 0.18 * Math.sin(x * 0.1227 + y * 0.1473) +
      0.21 * Math.cos(y * 0.07363) + 0.11 * Math.sin((x + y) * 0.02454)
    const sheen = height[i] ? 33 + 13 * random() : 128 + film * 84 + 25 * random()
    rough.fill(sheen, i * 4, i * 4 + 3)
    rough[i * 4 + 3] = 255
  }
  return { normal: texture(normal, size), roughness: texture(rough, size) }
}

function wetFinishes() {
  const film = rainFilm(), polymer = swatch(false), weave = swatch(true)
  const wet = {
    normalMap: film.normal, roughnessMap: film.roughness,
    vertexColors: true, envMapIntensity: 1.21,
  }
  const glass = finishes.glass.clone()
  glass.normalMap = film.normal
  glass.normalScale.set(0.64, 0.64)
  glass.roughnessMap = film.roughness
  glass.opacity = 0.56
  glass.envMapIntensity = 1.9
  return {
    remote: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.34, metalness: 0.33, color: 0xb9c9d0,
    }),
    shell: new THREE.MeshPhysicalMaterial({
      ...wet, color: 0x9caeb8, map: polymer, metalness: 0.34, roughness: 0.61,
      clearcoat: 0.65, clearcoatRoughness: 0.21, clearcoatNormalMap: film.normal,
    }),
    alloy: new THREE.MeshStandardMaterial({
      ...wet, color: 0xd9e3e7, map: polymer, metalness: 0.62, roughness: 0.44,
    }),
    soft: new THREE.MeshStandardMaterial({
      ...wet, color: 0xe2e7ea, map: weave, roughness: 0.89, metalness: 0.05,
      normalScale: new THREE.Vector2(0.54, 0.54),
    }),
    glass,
    light: finishes.light,
  }
}

let wetPalette
export function setWeatherFinish(group, storm) {
  if (storm && !wetPalette) wetPalette = wetFinishes()
  const palette = storm ? wetPalette : finishes
  group.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    const finish = node.userData.kitFinish
    if (finish) node.material = palette[finish]
  })
}
