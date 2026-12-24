// Blackwater 1947 materials: blued and bright steel, oiled walnut, brass,
// Bakelite, worn leather and greatcoat wool. All maps are generated in code.
import * as THREE from 'three'

const { clamp, smoothstep } = THREE.MathUtils
let seed = 4177
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

// Tileable value noise: integer lattice periods for each axis.
function noise(px, py) {
  const grid = Float32Array.from({ length: px * py }, random)
  return (u, v) => {
    const x = (u - Math.floor(u)) * px, y = (v - Math.floor(v)) * py
    const i = x | 0, j = y | 0, fx = x - i, fy = y - j
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const r0 = (j % py) * px, r1 = ((j + 1) % py) * px, i0 = i % px, i1 = (i + 1) % px
    const top = grid[r0 + i0] + (grid[r0 + i1] - grid[r0 + i0]) * sx
    const low = grid[r1 + i0] + (grid[r1 + i1] - grid[r1 + i0]) * sx
    return top + (low - top) * sy
  }
}

function data(size, paint, srgb = false) {
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b] = paint(x / size, y / size, x, y)
    const k = (y * size + x) * 4
    pixels[k] = clamp(r, 0, 255); pixels[k + 1] = clamp(g, 0, 255); pixels[k + 2] = clamp(b, 0, 255)
    pixels[k + 3] = 255
  }
  const t = new THREE.DataTexture(pixels, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function normalFrom(size, height, strength) {
  const h = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size, x, y)
  const m = size - 1
  return data(size, (u, v, x, y) => {
    const dx = (h[y * size + ((x - 1) & m)] - h[y * size + ((x + 1) & m)]) * strength
    const dy = (h[((y - 1) & m) * size + x] - h[((y + 1) & m) * size + x]) * strength
    const f = 127 / Math.hypot(dx, dy, 1)
    return [128 + dx * f, 128 + dy * f, 128 + f]
  })
}

function walnutMaps() {
  const warp = noise(5, 7), fine = noise(14, 96), pore = noise(96, 384), figure = noise(3, 9)
  // The three maps share one field, so each texel is worked out once.
  const seen = new Map()
  const grain = (u, v) => {
    const key = v * 65536 + u
    let hit = seen.get(key)
    if (!hit) seen.set(key, hit = sample(u, v))
    return hit
  }
  const sample = (u, v) => {
    const bent = v + 0.2 * warp(u, v) + 0.07 * figure(u * 3, v)
    const rings = 0.5 + 0.5 * Math.sin(bent * Math.PI * 2 * 9 + 5 * warp(u * 2, v * 2))
    return { rings: rings ** 6, streak: fine(u, bent), pores: smoothstep(pore(u, bent), 0.6, 0.8), flame: figure(u, v) }
  }
  return {
    map: data(256, (u, v) => {
      const g = grain(u, v)
      const tone = clamp(0.1 + 0.95 * g.flame * g.flame + 0.55 * (g.streak - 0.5) - 0.6 * g.rings, 0, 1)
      const dark = 1 - 0.45 * g.pores
      return [(26 + 88 * tone) * dark, (16 + 54 * tone) * dark, (11 + 30 * tone) * dark]
    }, true),
    roughnessMap: data(256, (u, v) => {
      const g = grain(u, v)
      const r = 150 + 60 * g.pores + 40 * g.rings - 30 * g.flame
      return [r, r, r]
    }),
    normalMap: normalFrom(256, (u, v) => {
      const g = grain(u, v)
      return -0.6 * g.pores - 0.25 * g.rings
    }, 0.55),
  }
}

function steelMaps() {
  const cloud = noise(6, 6), blot = noise(17, 17), grit = noise(128, 128), draw = noise(4, 220)
  const scratches = new Float32Array(256 * 256)
  for (let n = 0; n < 240; n++) {
    let x = random() * 256, y = random() * 256
    const angle = (random() - 0.5) * (n % 5 ? 0.35 : 3), length = 3 + random() ** 3 * 44, level = 0.3 + random() * 0.7
    for (let s = 0; s < length; s++) {
      x += Math.cos(angle); y += Math.sin(angle)
      scratches[((y & 255) * 256) + (x & 255)] = level * Math.sin(Math.PI * s / length)
    }
  }
  const at = (u, v) => scratches[((v * 256) & 255) * 256 + ((u * 256) & 255)]
  return {
    map: data(256, (u, v) => {
      const s = 196 + 60 * (cloud(u, v) - 0.5) + 30 * (blot(u, v) - 0.5) + 22 * (grit(u, v) - 0.5) + 150 * at(u, v)
      // A breath of brown patina in the low blotches.
      const rust = smoothstep(blot(u + 0.37, v + 0.11), 0.68, 0.86)
      return [s + 5 * rust, s - 5 * rust, s - 12 * rust]
    }, true),
    roughnessMap: data(256, (u, v) => {
      const r = 176 + 100 * (cloud(u, v) - 0.5) + 70 * (blot(u, v) - 0.5) + 40 * (draw(u, v) - 0.5) - 90 * at(u, v)
      return [r, r, r]
    }),
    normalMap: normalFrom(256, (u, v) => 0.25 * grit(u, v) + 0.2 * blot(u, v) + 0.16 * draw(u, v) - 0.6 * at(u, v), 0.45),
  }
}

function leatherMaps() {
  const cells = []
  for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) cells.push([(i + random()) / 15, (j + random()) / 15])
  const crease = noise(8, 8), blotch = noise(5, 5), grit = noise(128, 128)
  const size = 256, field = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, ci = (u * 15) | 0, cj = (v * 15) | 0
    let first = 9, second = 9
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const [px, py] = cells[((cj + dj + 15) % 15) * 15 + ((ci + di + 15) % 15)]
      let dx = Math.abs(px - u), dy = Math.abs(py - v)
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy)
      const d = dx * dx + dy * dy
      if (d < first) { second = first; first = d } else if (d < second) second = d
    }
    field[y * size + x] = smoothstep((Math.sqrt(second) - Math.sqrt(first)) * 15, 0, 0.35)
  }
  const at = (x, y) => field[y * size + x]
  return {
    map: data(size, (u, v, x, y) => {
      const wear = smoothstep(blotch(u, v), 0.5, 0.82)
      const s = 0.72 + 0.34 * at(x, y) + 0.24 * (grit(u, v) - 0.5) + 0.34 * wear
      return [38 * s, 29 * s, 23 * s]
    }, true),
    roughnessMap: data(size, (u, v, x, y) => {
      const r = 178 + 14 * (1 - at(x, y)) - 40 * smoothstep(blotch(u, v), 0.5, 0.82)
      return [r, r, r]
    }),
    normalMap: normalFrom(size, (u, v, x, y) => at(x, y) * 0.55 + crease(u, v) * 1.7 + 0.12 * grit(u, v), 0.55),
  }
}

// Dense twill with a heather of grey fibres standing off it.
function woolMaps() {
  const fuzz = noise(128, 128), slub = noise(40, 40), damp = noise(5, 5)
  const weave = (x, y) => (((x + y) % 6) < 3 ? 1 : 0) * 0.5 + 0.5 * Math.sin((x - y) * Math.PI / 3) ** 2
  return {
    map: data(256, (u, v, x, y) => {
      const s = 0.72 + 0.34 * weave(x, y) + 0.75 * (fuzz(u, v) - 0.5) + 0.4 * (slub(u, v) - 0.5) - 0.22 * damp(u, v)
      // Felted blotches and pale stray fibres.
      const stray = fuzz(u * 2, v * 2) > 0.84 ? 1.2 : 1
      return [218 * s * stray, 216 * s * stray, 212 * s * stray]
    }, true),
    normalMap: normalFrom(256, (u, v, x, y) => weave(x, y) * 0.9 + fuzz(u, v) * 1.4 + 1.6 * slub(u, v) + 2.2 * damp(u, v), 1.6),
  }
}

let cache
// The two pairs of side colours; the settings screen says which pair is worn. Every armband
// cloth is kept here and dyed again in place when that changes, so nothing is rebuilt.
const DYES = { usual: { strikers: 0xd8190f, company: 0x3f9c94 }, other: { strikers: 0xe2b21c, company: 0x7a5cc0 } };
const dyed = new Map();
let pair = globalThis.document?.documentElement.dataset.colours;
const paint = ([side, shade], material) => material.color.set((DYES[pair] ?? DYES.usual)[side]).multiplyScalar(shade);
export function dye(material, side, shade = 1) {
  dyed.set(material, [side, shade]);
  material.addEventListener('dispose', () => dyed.delete(material));
  paint([side, shade], material);
  return material;
}
globalThis.addEventListener?.('crosswind:settings', (/** @type {CustomEvent} */ e) => {
  pair = e.detail.colours;
  dyed.forEach(paint);
});

export function weaponMaterials() {
  if (cache) return cache
  const steel = steelMaps(), walnut = walnutMaps(), leather = leatherMaps(), wool = woolMaps()
  // No clear coat anywhere: varnish on wood and lacquer on steel read as toys.
  // Blueing is nearly black; the bright metal is in the worn edges.
  const metal = (color, roughness, extra = {}) => new THREE.MeshPhysicalMaterial({
    ...steel, color, roughness, metalness: 1, vertexColors: true, envMapIntensity: 1.25,
    normalScale: new THREE.Vector2(0.8, 0.8), ...extra,
  })
  const cloth = (color, sheen = 0x555b66) => new THREE.MeshPhysicalMaterial({
    ...wool, color, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.45,
    sheen: 0.55, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.75,
  })
  cache = {
    steel: metal(0x28282a, 0.66),
    bright: metal(0x6f6c65, 0.6),
    brass: metal(0x8f7038, 0.66),
    walnut: new THREE.MeshPhysicalMaterial({
      ...walnut, color: 0xb6a59a, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.45,
      normalScale: new THREE.Vector2(0.9, 0.9), specularIntensity: 0.45,
    }),
    bakelite: new THREE.MeshPhysicalMaterial({
      color: 0x24120a, map: steel.map, roughnessMap: steel.roughnessMap, roughness: 0.75, metalness: 0,
      vertexColors: true, envMapIntensity: 0.8,
    }),
    leather: new THREE.MeshPhysicalMaterial({
      ...leather, color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.75,
      normalScale: new THREE.Vector2(1.2, 1.2), specularIntensity: 0.5,
    }),
    wool: cloth(0x1e1c1a, 0x302c28),
    armA: cloth(0xc2491d, 0xff9a62),
    armB: cloth(0x12808c, 0x6fe3e8),
    dark: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.75, metalness: 0.3, vertexColors: true }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x0b1820, roughness: 0.04, metalness: 0.9, vertexColors: true, envMapIntensity: 2.6,
      iridescence: 0.7, iridescenceIOR: 1.6,
    }),
  }
  for (const [name, material] of Object.entries(cache)) material.name = 'period-' + name
  return cache
}

// The service pistol in the hand: its scan's steel dulled to worn grey with a broad highlight and
// its grip panels oiled walnut, warm enough to read as wood under a street lamp. One program for all
// its parts, built with the rest of the first-person view behind the loading screen.
const dressed = new Map()
function pistolMaterial(source) {
  let material = dressed.get(source)
  if (material) return material
  dressed.set(source, material = source.clone())
  material.name = 'pistol-1947'
  material.envMapIntensity = 1.05
  material.onBeforeCompile = shader => {
    // how far down the grip a point lies, in the gun's own metres
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vDrop;\nvoid main() {\n\tvDrop = -position.y;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vDrop;\nvoid main() {').replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
float grey = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
float steely = smoothstep(.3, .7, metalnessFactor);
// steel: the scan's own wear carried on a dull gunmetal; wood: its own grain, redder and lifted
vec3 gunmetal = vec3(1.02, .99, .95) * (.05 + .42 * grey);
vec3 walnut = pow(diffuseColor.rgb, vec3(.9)) * vec3(1.45, .96, .62);
diffuseColor.rgb = mix(walnut, gunmetal, steely);
roughnessFactor = mix(.5, clamp(roughnessFactor * .7 + .2, .38, .52), steely);
metalnessFactor = steely * .9;
// the grip's frame is browned and dull from years in a fist, or its back strap shines like a rod
float butt = steely * smoothstep(.028, .05, vDrop);
diffuseColor.rgb *= mix(vec3(1.), vec3(.46, .4, .36), butt);
roughnessFactor = mix(roughnessFactor, .66, butt);`)
  }
  material.customProgramCacheKey = () => 'pistol-1947'
  return material
}
/** `size` scales the pistol against the hands that hold it; its parts carry no offsets of their own. */
export function dressPistol(model, size) {
  model.traverse(o => {
    if (!o.isMesh || o.userData.dressed || o.name === 'muzzleFlash' || !o.name.startsWith('pulse')) return
    o.userData.dressed = true
    o.geometry = o.geometry.clone().scale(size, size, size)
    o.material = pistolMaterial(o.material)
  })
}
/** Ends the dressed pistol's grip and magazine at height `floor`, inside the fists: below them the
 * back strap hung toward the eye like a stick. Returns a switch back to the whole gun, for when the
 * magazine is out or the gun lies on the stones. The grips are solved on the whole gun. */
export function endGrip(model, floor) {
  const parts = []
  model.traverse(o => {
    if (!o.isMesh || !o.userData.dressed) return
    const whole = o.geometry, short = whole.clone(), p = short.getAttribute('position')
    // the back strap, nearest the eye, ends higher than the trigger guard ahead of it
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), p.getZ(i) > .1 ? floor : -.072))
    parts.push([o, short, whole])
    o.geometry = short
  })
  return full => { for (const [o, short, whole] of parts) o.geometry = full ? whole : short }
}
