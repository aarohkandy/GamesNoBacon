// Cloth for the players: woven wool and creased leather textures, folds, seams
// and hem grime pressed into the bind-pose geometry, and the face scarf.
import * as THREE from 'three'

const hash = (x, y) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1
const cache = new Map()

function texture(data, n, colour) {
  const map = new THREE.DataTexture(data, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  if (colour) map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

const smooth = (x, y, period) => {
  const gx = Math.floor(x / period), gy = Math.floor(y / period), wrap = 128 / period
  const fx = x / period - gx, fy = y / period - gy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const at = (i, j) => hash((gx + i) % wrap, (gy + j) % wrap + period)
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
}

// { map, normalMap, roughnessMap } for 'wool' (herringbone tweed) or 'leather'.
export function fabric(kind) {
  if (cache.has(kind)) return cache.get(kind)
  const n = 128, height = new Float32Array(n * n)
  const colour = new Uint8Array(n * n * 4), normal = new Uint8Array(n * n * 4), rough = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = x + y * n, grain = hash(x, y)
      let value
      if (kind === 'wool') {
        const rib = ((x + (Math.floor(x / 16) % 2 ? y : n - y)) % 8) / 8
        height[i] = 0.9 * Math.abs(rib - 0.5) + 0.7 * grain
        value = 0.8 + 0.16 * Math.abs(rib - 0.5) + 0.14 * grain
      } else {
        const cell = smooth(x, y, 4), crease = Math.abs(smooth(x, y, 32) - 0.5)
        height[i] = 1.1 * cell + 20.8 * Math.min(crease, 0.09)
        value = 0.86 + 0.1 * cell + (crease < 0.03 ? 0.06 : 0)
      }
      // Rain patches and wear.
      const patch = smooth(x, y, 32) * 0.65 + smooth(x, y, 8) * 0.35
      const c = Math.min(255, 255 * value * (0.76 + 0.22 * patch))
      colour.set([c, c, c, 255], i * 4)
      const r = kind === 'wool' ? 235 + 20 * grain : 150 + 80 * patch
      rough.set([255, Math.min(255, r), 0, 255], i * 4)
    }
  }
  const at = (x, y) => height[(x + n) % n + ((y + n) % n) * n]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1)
      const k = 127 / Math.hypot(dx, dy, 1)
      normal.set([128 + k * dx, 128 + k * dy, 128 + k, 255], (x + y * n) * 4)
    }
  }
  const set = { map: texture(colour, n, true), normalMap: texture(normal, n), roughnessMap: texture(rough, n) }
  for (const map of Object.values(set)) map.repeat.set(7, 7)
  cache.set(kind, set)
  return set
}

// A brightness floor so a man in a dark coat still reads across a dark street.
// It follows the diffuse colour, so folds and weave survive; no outline or glow.
// The rim is a faint cool sky edge, warmer and stronger toward a lit lamp.
const rim = `#include <lights_fragment_end>
{
  float edge = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
  vec3 light = vec3(0.03, 0.042, 0.064);
  #if NUM_POINT_LIGHTS > 0
  IncidentLight lamp;
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    getPointLightInfo(pointLights[i], geometryPosition, lamp);
    light += min(lamp.color * saturate(dot(geometryNormal, lamp.direction) + 0.5) * 0.09, vec3(0.5));
  }
  #endif
  totalEmissiveRadiance += light * edge * edgeKeep;
}`
// Edges fade out below the belt (bind height), where they read as glowing legs.
// Skin keeps little of them and little shine: either one reads as wax.
// `floor` null reads floor, far and self light per vertex from `glow`: one
// material for a whole distant player.
export function lift(material, floor = 0.08, far = 0.45, skin = false) {
  const each = floor === null
  material.onBeforeCompile = shader => {
    shader.vertexShader = (each ? 'attribute vec3 glow;\nvarying vec3 vGlow;\n' : '') + 'varying float vRise;\n'
      + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvRise = position.y;' + (each ? '\nvGlow = glow;' : ''))
    const keep = `float edgeKeep = ${skin ? '0.3' : '1.0'} * mix(0.15, 1.0, smoothstep(0.75, 1.2, vRise));`
    const matte = skin ? 'reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.2;' : ''
    shader.fragmentShader = (each ? 'varying vec3 vGlow;\n' : '') + 'varying float vRise;\n' + shader.fragmentShader
      // Rim light patched in later by the district lands between these two lines.
      .replace('#include <opaque_fragment>', `vec3 unrimmed = outgoingLight;
      #include <opaque_fragment>
      gl_FragColor.rgb = mix(unrimmed, gl_FragColor.rgb, edgeKeep);`)
      .replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      // Across a street, haze and dark backgrounds swallow him: lift more with range.
      float reach = smoothstep(8.0, 28.0, length(vViewPosition));
      ${each ? 'totalEmissiveRadiance += diffuseColor.rgb * vGlow.z;' : ''}
      totalEmissiveRadiance = totalEmissiveRadiance * (1.0 + 2.0 * reach)
        + diffuseColor.rgb * (${each ? 'vGlow.x + vGlow.y' : floor.toFixed(3) + ' + ' + far.toFixed(3)} * reach) + vec3(0.004, 0.005, 0.007);`)
      // And most of the haze is taken back off him, so his shape stays solid.
      .replace('#include <fog_fragment>', `vec3 clear = gl_FragColor.rgb;
      #include <fog_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, clear, 0.75 * smoothstep(6.0, 22.0, length(vViewPosition)));`)
      .replace('#include <lights_fragment_end>', `${keep}\n${rim}\n${matte}`)
  }
  material.customProgramCacheKey = () => 'player-floor-' + floor + '-' + far + '-' + skin
  return material
}

// Displace along the normal and shade the valleys, so folds read in flat light
// and in silhouette. joints: waist and hem height, elbow and knee points.
export function fold(geometry, slot, joints) {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal')
  const colour = new Float32Array(p.count * 3)
  const { waist, hem, elbows, knees } = joints
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const { x, y, z } = v
    let push, shade
    if (slot === 'wool' && y < waist - 0.03) {
      // Skirt: deep hanging folds that widen toward the hem, never inward.
      const t = THREE.MathUtils.clamp((waist - y) / (waist - hem), 0, 1)
      const a = Math.atan2(x, z)
      const wave = Math.sin(a * 9 + 1.6 * Math.sin(y * 7 + a)) * 0.7 + Math.sin(a * 5 + 1.9) * 0.3
      push = 0.004 + (0.004 + 0.016 * t) * wave
      shade = 1 + 0.42 * wave - 0.35 * THREE.MathUtils.smoothstep(t, 0.72, 1)
      if (z > 0 && Math.abs(x - 0.025) < 0.014) shade *= 0.4
      if (Math.abs(z) < 0.012) shade *= 0.6
    } else {
      // Bunching at the elbows, knees and above the belt.
      let near = 0, phase = 0
      for (const joint of slot === 'trousers' ? knees : elbows) {
        const d = v.distanceTo(joint)
        if (d < 0.15 && 1 - d / 0.15 > near) { near = 1 - d / 0.15; phase = (y - joint.y) * 170 + x * 60 }
      }
      if (slot !== 'trousers') {
        const d = Math.abs(y - waist - 0.04)
        if (d < 0.12 && 1 - d / 0.12 > near) { near = 1 - d / 0.12; phase = y * 150 + 2.5 * Math.sin(x * 40 + z * 33) }
      }
      const wave = Math.sin(phase)
      push = 0.011 * near * wave
      shade = 1 + 0.45 * near * wave + 0.1 * Math.sin(x * 47 + y * 23) * Math.sin(z * 53 - y * 31)
      // Sleeve and body seams.
      if (Math.abs(z - 0.012) < 0.008) shade *= 0.62
    }
    p.setXYZ(i, x + n.getX(i) * push, y + n.getY(i) * push * 0.3, z + n.getZ(i) * push)
    colour.fill(Math.max(0.2, shade), i * 3, i * 3 + 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  if (slot === 'wool') cut(geometry, joints)
  geometry.computeVertexNormals()
}

// Break the cone: pinched at the belt, a skirt that hangs narrow and short, and
// split up the front so the legs show.
function cut(geometry, { waist, hem, depth }) {
  const p = geometry.getAttribute('position')
  const skirt = y => THREE.MathUtils.clamp((waist - y) / (waist - hem), 0, 1)
  const front = i => p.getY(i) < waist - 0.05 && p.getZ(i) > depth + 0.02
  const index = geometry.index.array, kept = []
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t], index[t + 1], index[t + 2]]
    const straddles = corners.some(i => p.getX(i) > 0) && corners.some(i => p.getX(i) <= 0)
    if (!(straddles && corners.every(front))) kept.push(...corners)
  }
  geometry.setIndex(kept)
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const t = skirt(y), pinch = 1 - 0.13 * Math.max(0, 1 - Math.abs(y - waist) / 0.14) - 0.13 * t
    if (front(i)) x = (x > 0 ? 1 : -1) * Math.max(Math.abs(x), 0.012 + 0.1 * t)
    if (y < waist) y = waist - (waist - y) * 0.84
    p.setXYZ(i, x * pinch, y, depth + (z - depth) * pinch)
  }
}

// A scarf pulled up over nose and mouth: the lower face, lifted off the skin.
export function mask(skin, eye) {
  const p = skin.getAttribute('position'), n = skin.getAttribute('normal')
  const inside = i => p.getY(i) < eye.y - 0.028 && p.getY(i) > eye.y - 0.19 && p.getZ(i) > eye.z - 0.11
  const index = skin.index.array, kept = [], remap = new Map()
  for (let t = 0; t < index.length; t += 3) {
    if (!(inside(index[t]) && inside(index[t + 1]) && inside(index[t + 2]))) continue
    for (let k = 0; k < 3; k++) {
      if (!remap.has(index[t + k])) remap.set(index[t + k], remap.size)
      kept.push(remap.get(index[t + k]))
    }
  }
  const geometry = new THREE.BufferGeometry()
  for (const key of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    const from = skin.getAttribute(key)
    const array = new (/** @type {Float32ArrayConstructor} */ (from.array.constructor))(remap.size * from.itemSize)
    for (const [old, i] of remap) {
      for (let c = 0; c < from.itemSize; c++) array[i * from.itemSize + c] = from.array[old * from.itemSize + c]
    }
    geometry.setAttribute(key, new THREE.BufferAttribute(array, from.itemSize))
  }
  const out = geometry.getAttribute('position')
  for (const [old, i] of remap) {
    const fold = 0.011 + 0.004 * Math.sin(p.getY(old) * 420 + p.getX(old) * 90)
    out.setXYZ(i, p.getX(old) + n.getX(old) * fold, p.getY(old) + n.getY(old) * fold, p.getZ(old) + n.getZ(old) * fold)
  }
  geometry.setIndex(kept)
  geometry.computeVertexNormals()
  return geometry
}

// Stubble, ruddy cheeks, sunk eye sockets, a soot smear on one side, the cap
// brim's shadow and a face that is not a mirror image. eye is the bind joint.
export function weather(geometry, eye, variant, male, capped) {
  const p = geometry.getAttribute('position')
  const colour = new Float32Array(p.count * 3).fill(1)
  const side = variant % 2 ? 1 : -1
  const near = (x, y, z, cx, cy, r) => Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r) * (z > eye.z - 0.075 ? 1 : 0)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (y < eye.y - 0.19) continue
    const rgb = [1, 1, 1]
    const mix = (amount, r, g, b) => [r, g, b].forEach((c, k) => { rgb[k] *= 1 + (c - 1) * amount })
    mix(Math.min(1, near(x, y, z, 0, eye.y - 0.095, 0.085) * 1.8) * (male ? [1, 0.55, 0.85][variant] : 0), 0.56, 0.56, 0.6)
    mix(Math.max(near(x, y, z, 0.048, eye.y - 0.04, 0.038), near(x, y, z, -0.048, eye.y - 0.04, 0.038)), 1.02, 0.86, 0.83)
    mix(Math.max(near(x, y, z, 0.032, eye.y - 0.004, 0.032), near(x, y, z, -0.032, eye.y - 0.004, 0.032)), 0.72, 0.64, 0.66)
    mix(Math.min(1, near(x, y, z, side * 0.04, eye.y - 0.055, 0.05) * 1.6), 0.5, 0.47, 0.45)
    if (capped) mix(THREE.MathUtils.smoothstep(y, eye.y - 0.022, eye.y + 0.004), 0.36, 0.36, 0.4)
    const grain = 1 - 0.16 * hash(Math.round(x * 420), Math.round((y + z) * 420))
    colour.set(rgb.map(c => c * grain), i * 3)
    // Crooked jaw and nose, one cheek fuller than the other.
    const low = THREE.MathUtils.smoothstep(eye.y - y, 0.015, 0.09) * THREE.MathUtils.smoothstep(y, eye.y - 0.19, eye.y - 0.13)
    const wide = 1 + low * ([0.05, -0.07, 0.01][variant] + (x * side > 0 ? 0.045 : 0))
    p.setXYZ(i, x * wide + low * side * 0.0045, y - low * (x * side > 0 ? 0.003 : 0), z)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  geometry.computeVertexNormals()
}
