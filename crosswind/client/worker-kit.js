// What each side wears over the kit's clothes, so a foe is picked out at a glance, at 30 m and from
// any side. Each side has its own outline and one large thing no one on the other side wears.
// A striker: dark flat cap, short jacket, kitbag or haversack, and RED: a fat muffler with its ends
// down his chest and its corner down his back, a broad band on each arm. Nothing on him is pale.
// A watchman: a long skirted greatcoat of dark slate wool, dark cap and boots, and the signs one knows
// him by: a pale cap band, a pale cross-belt and belt, and a lantern on his hip. Nothing on him is red.
// He takes the street's light and shadow as the wall beside him does: no lifted skin, no glow.
// Each set is built once from that person's own standing pose. Whatever lies on the body takes the
// body's skin weights, so it moves with him and nothing pokes through.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const outfits = {
  striker_1: { cap: 0x3d352a, shirt: 0x4a4436, jacket: 0x5c4a36, bag: 'kitbag' },
  striker_2: { cap: 0x33322e, shirt: 0x3f443f, jacket: 0x4d534e, bag: 'haversack' },
  townsfolk_5: { cap: 0x3a2f22, shirt: 0x50442f, jacket: 0x645238, bag: 'haversack' },
  crew_2: { cap: 0x2f2b26, shirt: 0x463a2c, jacket: 0x534437, bag: 'kitbag' },
  company_1: { coat: 0x3a4458 }, company_2: { coat: 0x3a4458 }, company_3: { coat: 0x3a4458 }, company_4: { coat: 0x3a4458 },
}

// The one dyed cloth of each side. The settings screen may swap the pair: only these two uniforms
// change, so nothing is rebuilt and no shader is made.
const DYES = { usual: { strikers: 0xa3150e, company: 0x3f9c94 }, other: { strikers: 0xe2b21c, company: 0x7a5cc0 } }
const sideDye = { strikers: { value: new THREE.Color() }, company: { value: new THREE.Color() } }
function dyeSides(pair) {
  for (const side of Object.keys(sideDye)) sideDye[side].value.set((DYES[pair] ?? DYES.usual)[side])
}
dyeSides(globalThis.document?.documentElement.dataset.colours)
globalThis.addEventListener?.('crosswind:settings', (/** @type {CustomEvent} */ e) => dyeSides(e.detail.colours))

// The pose the kit is built in here: feet at the origin, facing -z, his right hand towards +x.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const materialName = mesh => /** @type {THREE.Material} */ (mesh.material).name

// The Company's greatcoat. The skirt is built in this dye; the shader puts the same on the kit's own
// clothes above it, and darkens calves and feet to boots.
const GREATCOAT = new THREE.Color(outfits.company_1.coat), GREATCOAT_ROUGH = 0.82, BOOT = new THREE.Color(0x191411)
const glslColour = c => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`

/** 1 under the Cape's evening sky: it then catches one shoulder and the cap of every guard. */
export const evening = { value: 0 }

/** How hard it is raining on the people: 1 where it rains, 0 where it does not. */
export const rain = { value: 0 }
const rained = new WeakSet()
// Tweed: flecks, uneven dye and shallow creases, drawn from where a point lay in the standing pose.
// The weave itself is under a pixel a stride away, and without these the cloth reads as putty.
const tweed = `
  varying vec3 vCloth;
  float clothHash(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float clothNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    return mix(mix(mix(clothHash(i), clothHash(i + o.yxx), f.x), mix(clothHash(i + o.xyx), clothHash(i + o.yyx), f.x), f.y),
      mix(mix(clothHash(i + o.xxy), clothHash(i + o.yxy), f.x), mix(clothHash(i + o.xyy), clothHash(i + o.yyy), f.x), f.y), f.z);
  }`
const creased = `
  {
    // skin, hair, glass and brass are left alone
    float woven = vLit.y < -1.5 ? 1.0 : 1.0 - clamp(vLit.x - vLit.y + vLit.z, 0.0, 1.0);
    float close = clamp(1.6 - length(fwidth(vCloth)) * 110.0, 0.0, 1.0);
    float dye = clothNoise(vCloth * 19.0 + 3.1), fleck = clothNoise(vCloth * 130.0);
    diffuseColor.rgb *= mix(1.0, (0.85 + 0.3 * dye) * (1.0 + (fleck - 0.5) * 0.5 * close), woven);
    float height = woven * ((clothNoise(vCloth * vec3(15.0, 38.0, 15.0)) - 0.5) * 0.0075 + (clothNoise(vCloth * vec3(48.0, 26.0, 48.0)) - 0.5) * 0.0035 * close);
    vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
    vec3 r1 = cross(alongY, normal), r2 = cross(normal, alongX);
    float det = dot(alongX, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(height) * r1 + dFdy(height) * r2));
  }`

// A faint rim where a lamp that is really there stands behind a guard. `GUARD` is set on his
// materials alone; lamp-grid.js calls guardLight for the street's lamps. The rim is capped for each
// lamp: at more than this he read as a ghost with a white line round him.
const RIM = 0.22, RIM_MOST = 0.018
const guardGlsl = `
  #ifdef GUARD
    vec3 guardLight(vec3 colour, vec3 n, vec3 l, vec3 v) {
      float edge = 1.0 - saturate(dot(n, v));
      float rim = edge * edge * edge * smoothstep(0.0, 0.7, -dot(l, v)) * saturate(dot(n, l) + 0.4);
      return min(colour * rim * ${(RIM / Math.PI).toFixed(3)}, vec3(${RIM_MOST.toFixed(3)}));
    }
    void RE_Direct_Guard(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
      // whatever lights him already (the people kit's skin has its own)
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      reflectedLight.directDiffuse += guardLight(directLight.color, geometryNormal, directLight.direction, geometryViewDir);
    }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Guard
  #endif`

// The greatcoat on the kit's own clothes: trunk, arms and hips of the body (never skin, leather or
// hands), and the whole cap; then boots. The weave and creases of the kit's cloth are kept.
// kitId is the people kit's: 0 skin, 1 wool, 2 cotton, 3 oilskin, 4 leather.
const greatcoat = `
        #ifdef COATED
        {
          float coated = 1.0;
          #ifdef GUARD_HANDS
            coated = vCoat;
            // the close body alone carries the people kit's cloth ids; the far one is a plain material
            #ifdef PHYSICAL
              coated *= step(0.5, kitId) * step(kitId, 3.5);
            #endif
          #endif
          float grain = clamp(sqrt(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) / 0.085, 0.7, 1.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColour(GREATCOAT)} * 0.6 * grain, coated);
          roughnessFactor = mix(roughnessFactor, ${GREATCOAT_ROUGH}, coated);
          #ifdef GUARD_HANDS
            diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColour(BOOT)} * grain, clamp(vBoot, 0.0, 1.0));
          #endif
        }
        #endif`

/**
 * Rain on whatever faces the sky: shoulders, the crown of a cap. With `lamplit`, the surface also
 * reads the attribute `lit`: x is a lantern's burning glass, y is -1 where it is no cloth, -2 on
 * the strikers' dyed cloth and -3 on the Company's, z is polished brass.
 */
export function weathered(material, lamplit = false) {
  if (rained.has(material)) return material
  rained.add(material)
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.rain = rain
    shader.uniforms.evening = evening
    let fragment = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float rain;\nuniform float evening;' + (lamplit ? '\nvarying vec3 vLit;' + tweed : ''))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>` + (lamplit ? '' : greatcoat) + `
        float soaked = rain * smoothstep(0.2, 0.75, inverseTransformDirection(normal, viewMatrix).y);
        roughnessFactor = mix(roughnessFactor, 0.66, soaked);
        diffuseColor.rgb *= 1.0 - 0.22 * soaked;
        #ifdef GUARD
        {
          // the evening sky on the upper edge of one side of him: a pixel or two at range, no fill
          float grazing = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
          float upper = smoothstep(0.5, 0.85, dot(normal, vec3(0.6, 0.8, 0.0)));
          // fainter close to, where the same edge is many pixels wide
          float far = 0.3 + 0.7 * smoothstep(4.0, 18.0, length(vViewPosition));
          totalEmissiveRadiance += evening * far * upper * smoothstep(0.3, 0.6, grazing) * vec3(0.6, 0.48, 0.62);
        }
        #endif` + (lamplit ? creased + `
        roughnessFactor = mix(roughnessFactor, 0.28, max(vLit.z, 0.0));
        metalnessFactor = mix(metalnessFactor, 0.85, max(vLit.z, 0.0));` : ''))
    // before main: the people kit has already written the lighting chunk out in full
    fragment = fragment.replace('void main() {', guardGlsl + '\nvoid main() {')
    if (!lamplit) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n#ifdef GUARD_HANDS\nattribute float boot;\nattribute float coat;\nvarying float vBoot;\nvarying float vCoat;\n#endif')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef GUARD_HANDS\nvBoot = boot;\nvCoat = coat;\n#endif')
      fragment = fragment.replace('#include <common>', '#include <common>\n#ifdef GUARD_HANDS\nvarying float vBoot;\nvarying float vCoat;\n#endif')
    } else {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;\nvarying vec3 vCloth;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;\nvCloth = position;')
      shader.uniforms.strikerDye = sideDye.strikers
      shader.uniforms.companyDye = sideDye.company
      fragment = fragment.replace('#include <color_fragment>', `#include <color_fragment>
        if (vLit.y < -1.5) diffuseColor.rgb *= vLit.y < -2.5 ? companyDye : strikerDye;`)
        .replace('uniform float rain;', 'uniform float rain;\nuniform vec3 strikerDye;\nuniform vec3 companyDye;')
      fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vLit.x * vec3(7.0, 3.1, 0.8);`)
    }
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => key + (lamplit ? ' lamplit' : ' rained')
  return material
}

// A woven wool, worn by everything here; the colour comes from each piece. The guard's is the same
// cloth with his rim on it.
const cloths = []
function wool(guard = false) {
  if (cloths[+guard]) return cloths[+guard]
  if (guard) {
    const worn = wool().clone()
    worn.defines = { ...worn.defines, GUARD: '' }
    return cloths[1] = weathered(worn, true)
  }
  const N = 128, height = new Float32Array(N * N), colour = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4)
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // herringbone: the twill turns every sixteen threads
    const slope = (x >> 4) & 1 ? x + y : x - y + N
    height[y * N + x] = ((slope >> 2) & 1) * 0.6 + random() * 0.4
  }
  const at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4
    const shade = 178 + height[y * N + x] * 55 + random() * 30 - 8
    colour.set([shade, shade, shade, 255], i)
    normal.set([128 - (at(x + 1, y) - at(x - 1, y)) * 70, 128 - (at(x, y + 1) - at(x, y - 1)) * 70, 255, 255], i)
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, N, N)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const map = texture(colour)
  map.colorSpace = THREE.SRGBColorSpace
  const cloth = new THREE.MeshStandardMaterial({ map, normalMap: texture(normal), vertexColors: true, roughness: 0.94, side: THREE.DoubleSide })
  cloth.name = 'worker-wool'
  return cloths[0] = weathered(cloth, true)
}

// The people kit, for the far figure's materials (shared by everyone of a name): beyond 18 m the
// guard is drawn with those. Loaded by avatars.js anyway; in a browser only.
let people
if (globalThis.document) import('../../kit/people/people.js').then(module => { people = module })
const guarded = new Set()

// How much of each vertex is coat (not hand or leg) and how much is boot (calf and foot).
function guardParts(mesh) {
  const g = mesh.geometry
  if (!mesh.skeleton || g.attributes.coat) return
  const names = mesh.skeleton.bones.map(bone => bone.userData.name ?? bone.name)
  const bare = names.map(name => /Hand|Finger|Thigh|Calf|Foot|Toe/.test(name)), shod = names.map(name => /Calf|Foot|Toe/.test(name))
  const { skinIndex, skinWeight, position } = g.attributes, boot = new Float32Array(position.count), coat = new Float32Array(position.count).fill(1)
  for (let i = 0; i < position.count; i++) for (let j = 0; j < 4; j++) {
    const bone = skinIndex.getComponent(i, j), weight = skinWeight.getComponent(i, j)
    if (shod[bone]) boot[i] += weight
    if (bare[bone]) coat[i] -= weight
  }
  g.setAttribute('boot', new THREE.BufferAttribute(boot, 1))
  g.setAttribute('coat', new THREE.BufferAttribute(coat, 1))
}

function guardSkin(meshes) {
  const skin = meshes.find(mesh => materialName(mesh) === 'head')
  const face = skin && /** @type {any} */ (skin.material).map
  for (const mesh of meshes) {
    const material = /** @type {any} */ (mesh.material), name = material.name
    const isFace = face && material.map === face
    if (!isFace && !['body', 'cap', 'hair'].includes(name)) continue
    if (name === 'body') guardParts(mesh)
    if (material.defines?.GUARD != null) continue
    material.defines = { ...material.defines, GUARD: '', ...(name === 'body' && { GUARD_HANDS: '' }), ...((name === 'body' || name === 'cap') && { COATED: '' }) }
    weathered(material)
    material.needsUpdate = true
  }
}

// The person's own surface in the standing pose, with the weights that move each point.
function surface(person, bones, names) {
  const points = []
  for (const mesh of person.meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || !names.includes(materialName(mesh))) continue
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    for (let k = 0; k < position.count; k++) {
      const p = mesh.getVertexPosition(k, V()).applyMatrix4(mesh.matrixWorld)
      const index = [], weight = []
      for (let j = 0; j < 4; j++) {
        index.push(Math.max(0, bones.indexOf(mesh.skeleton.bones[skinIndex.getComponent(k, j)])))
        weight.push(skinWeight.getComponent(k, j))
      }
      points.push({ p, index, weight })
    }
  }
  return points
}

// `lit` for skin, hair and horn: the cloth's flecks and creases are not drawn on them.
const notCloth = () => [0, -1, 0]

/**
 * Colour, woven uv and skinning for one piece; `bind(point)` gives a vertex its weights unless
 * the piece already carries them. `soil(point)` darkens it where work has.
 */
function piece(geometry, colour, bind, soil, lit) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const p = g.attributes.position, count = p.count
  if (!g.attributes.normal) g.computeVertexNormals()
  const n = g.attributes.normal
  const uv = new Float32Array(count * 2), tint = new Float32Array(count * 3), shine = new Float32Array(count * 3)
  const skinned = !!g.attributes.skinIndex
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
  const c = new THREE.Color(colour), at = V()
  for (let i = 0; i < count; i++) {
    at.fromBufferAttribute(p, i)
    const side = Math.abs(n.getX(i)) > Math.abs(n.getZ(i))
    const flat = Math.abs(n.getY(i)) > 0.7
    uv[i * 2] = (side ? at.z : at.x) / 0.09
    uv[i * 2 + 1] = (flat ? at.z : at.y) / 0.09
    // blotches a hand's breadth across, so no two panels are one flat tone
    const grime = (soil?.(at) ?? 1) * (0.93 + 0.07 * Math.sin(at.x * 47 + at.y * 31) * Math.sin(at.y * 59 - at.z * 43))
    tint.set([c.r * grime, c.g * grime, c.b * grime], i * 3)
    if (lit) shine.set(lit(at, i, n), i * 3)
    if (skinned) continue
    const bound = bind(at)
    index.set(bound.index, i * 4)
    weight.set(bound.weight, i * 4)
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  g.setAttribute('lit', new THREE.BufferAttribute(shine, 3))
  if (!skinned) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  }
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv', 'color', 'lit', 'skinIndex', 'skinWeight'].includes(name)) g.deleteAttribute(name)
  }
  return g
}

/** A flat band through `path`, `width` across, lying against a body whose surface faces `outward`. */
function ribbon(path, width, outward) {
  const position = [], index = []
  const along = V(), across = V()
  path.forEach((p, i) => {
    along.copy(path[Math.min(i + 1, path.length - 1)]).sub(path[Math.max(i - 1, 0)])
    across.crossVectors(along, outward).normalize().multiplyScalar(width / 2)
    position.push(p.x + across.x, p.y + across.y, p.z + across.z, p.x - across.x, p.y - across.y, p.z - across.z)
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// The nearest point of the body: what lies there takes its weights.
function closest(body) {
  return point => {
    let best = body[0], near = Infinity
    for (const q of body) {
      const d = q.p.distanceToSquared(point)
      if (d < near) { near = d; best = q }
    }
    return best
  }
}

// Just off the front (-1) or back (+1) of the body at a height and sideways position; `cover` is
// whatever is already worn there.
function onSkin(body, cover, x, y, side) {
  for (let reach = 0.03; reach < 0.4; reach *= 1.6) {
    let best = null
    for (const { p } of body) {
      if (Math.abs(p.x - x) > reach || Math.abs(p.y - y) > reach) continue
      if (best == null || p.z * side > best * side) best = p.z
    }
    if (best != null) {
      // over the jacket, where he wears one there
      let z = best + side * 0.016
      for (const p of cover) if (Math.abs(p.x - x) < 0.05 && Math.abs(p.y - y) < 0.045 && p.z * side > z * side - 0.011) z = p.z + side * 0.011
      return V(x, y, z)
    }
  }
  return V(x, y, side * 0.12)
}

/** A strap over one shoulder to the other hip, as two paths, front and back. `from` is +1 for his right. */
function crossing(person, body, cover, from) {
  const where = bone => person.bones['Bip01 ' + bone].getWorldPosition(V())
  const spine = where('Spine2'), pelvis = where('Pelvis'), arm = where('R UpperArm')
  const middle = spine.x, shoulder = arm.y + 0.045, wide = Math.abs(arm.x - middle)
  return [-1, 1].map(side => {
    const path = []
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      const x = middle + from * wide * THREE.MathUtils.lerp(0.62, -0.78, t)
      path.push(onSkin(body, cover, x, THREE.MathUtils.lerp(shoulder, pelvis.y + 0.04, t), side))
    }
    // over the top of the shoulder
    path[0].z = spine.z
    path[0].y += 0.012
    return { side, path }
  })
}

// A band round a limb: `along` of the way from one joint to the next, clear of whatever is there.
function round(person, body, from, to, along, long, give, flare = 0) {
  const a = person.bones['Bip01 ' + from].getWorldPosition(V()), b = person.bones['Bip01 ' + to].getWorldPosition(V())
  const axis = b.clone().sub(a), length = axis.length()
  axis.normalize()
  const centre = a.clone().addScaledVector(axis, length * along), off = V()
  let r = 0.036
  for (const { p } of body) {
    const t = off.copy(p).sub(centre).dot(axis)
    if (Math.abs(t) > long / 2) continue
    const d = off.addScaledVector(axis, -t).length()
    if (d < 0.085) r = Math.max(r, d)
  }
  r += give
  return new THREE.CylinderGeometry(r + flare, r, long, 18, 1, true)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, axis.clone().negate()))
    .translate(centre.x, centre.y, centre.z)
}

// An armband cut out of the sleeve itself and laid 4 mm over it: it lies on the cloth all round and
// bends as the sleeve does. `along` of the way from shoulder to elbow, `wide` metres.
function armband(person, side, sleeve, along, wide) {
  const where = bone => person.bones[`Bip01 ${side} ${bone}`].getWorldPosition(V())
  const shoulder = where('UpperArm'), axis = where('Forearm').sub(shoulder), length = axis.length()
  axis.normalize()
  const from = length * along - wide / 2, to = from + wide
  const { position, normal, skinIndex, skinWeight } = sleeve.attributes
  const out = { position: [], normal: [], skinIndex: [], skinWeight: [] }
  for (let i = 0; i < position.count; i += 3) {
    const corners = [0, 1, 2].map(k => {
      const p = V().fromBufferAttribute(position, i + k), bind = new Map()
      for (let j = 0; j < 4; j++) {
        const bone = skinIndex.getComponent(i + k, j)
        bind.set(bone, (bind.get(bone) ?? 0) + skinWeight.getComponent(i + k, j))
      }
      return { p, n: V().fromBufferAttribute(normal, i + k), s: p.clone().sub(shoulder).dot(axis), bind }
    })
    // this arm's sleeve only
    if (corners.some(c => c.p.clone().sub(shoulder).addScaledVector(axis, -c.s).length() > 0.11)) continue
    for (const low of halves(corners, from)) for (const part of halves(low, to)) {
      const middle = part.reduce((t, c) => t + c.s, 0) / part.length
      if (middle < from || middle > to) continue
      for (let k = 2; k < part.length; k++) for (const c of [part[0], part[k - 1], part[k]]) {
        const at = c.p.clone().addScaledVector(c.n, 0.004)
        out.position.push(at.x, at.y, at.z)
        out.normal.push(c.n.x, c.n.y, c.n.z)
        const most = [...c.bind].sort((a, b) => b[1] - a[1]).slice(0, 4)
        const total = most.reduce((t, [, w]) => t + w, 0) || 1
        for (let j = 0; j < 4; j++) {
          out.skinIndex.push(most[j]?.[0] ?? 0)
          out.skinWeight.push((most[j]?.[1] ?? 0) / total)
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.skinWeight, 4))
  return g
}

// The parts of a polygon on each side of a level `s`, its new corners carrying a share of both ends.
function halves(corners, s) {
  const sides = [[], []]
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]
    sides[a.s > s ? 1 : 0].push(a)
    if ((a.s > s) === (b.s > s)) return
    const t = (s - a.s) / (b.s - a.s)
    const bind = new Map()
    for (const [from, share] of /** @type {const} */ ([[a, 1 - t], [b, t]])) {
      for (const [bone, w] of from.bind) bind.set(bone, (bind.get(bone) ?? 0) + w * share)
    }
    const cut = { p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), s, bind }
    sides[0].push(cut)
    sides[1].push(cut)
  })
  return sides.filter(side => side.length > 2)
}

// Sleeves made from the man's own arms and moving with them: the jacket down over the elbow, a
// turned-back shirt cuff below it, then bare forearm. Returns [jacket, shirt, skin].
function sleeves(person, bones) {
  const out = [0, 1, 2].map(() => ({ position: [], normal: [], skinIndex: [], skinWeight: [] }))
  const arms = ['L', 'R'].map(side => {
    const elbow = person.bones[`Bip01 ${side} Forearm`].getWorldPosition(V())
    return { elbow, axis: person.bones[`Bip01 ${side} Hand`].getWorldPosition(V()).sub(elbow).normalize() }
  })
  // How far down the forearm a point is, from its own elbow.
  const below = p => {
    const arm = p.distanceToSquared(arms[0].elbow) < p.distanceToSquared(arms[1].elbow) ? arms[0] : arms[1]
    return p.clone().sub(arm.elbow).dot(arm.axis)
  }
  const ROLL = 0.095
  const armOf = p => p.distanceToSquared(arms[0].elbow) < p.distanceToSquared(arms[1].elbow) ? arms[0] : arms[1]
  for (const mesh of person.meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || materialName(mesh) !== 'body') continue
    const { skinIndex: joints, skinWeight: weights, position: source } = mesh.geometry.attributes
    const cut = mesh.geometry.index
    const points = [], arm = [], sum = new Map()
    const key = p => Math.round(p.x * 2000) + ',' + Math.round(p.y * 2000) + ',' + Math.round(p.z * 2000)
    for (let k = 0; k < source.count; k++) {
      points.push(mesh.getVertexPosition(k, V()).applyMatrix4(mesh.matrixWorld))
      let most = 0
      for (let j = 1; j < 4; j++) if (weights.getComponent(k, j) > weights.getComponent(k, most)) most = j
      const bone = mesh.skeleton.bones[joints.getComponent(k, most)]
      arm.push(/(UpperArm|Forearm)$/.test(bone.userData.name ?? bone.name))
    }
    const faces = []
    for (let i = 0; i < (cut ? cut.count : source.count); i += 3) {
      const f = [0, 1, 2].map(k => cut ? cut.getX(i + k) : i + k)
      // at the shoulder two corners are enough, or slivers of the old body show; lower down that leaves teeth
      const held = f.filter(k => arm[k]).length
      if (held < 3 && !(held === 2 && below(points[f[0]]) < -0.15)) continue
      faces.push(f)
      // Normals are summed by place, so seams in the mesh do not open.
      const n = points[f[1]].clone().sub(points[f[0]]).cross(points[f[2]].clone().sub(points[f[0]]))
      for (const k of f) sum.set(key(points[k]), (sum.get(key(points[k])) ?? V()).add(n))
    }
    // The triangles are cut across the arm so that the fold and the edge of the sleeve are round
    // and level whatever the mesh underneath.
    for (const f of faces) {
      let parts = [f.map(k => {
        const bind = new Map()
        for (let j = 0; j < 4; j++) {
          const bone = Math.max(0, bones.indexOf(mesh.skeleton.bones[joints.getComponent(k, j)]))
          bind.set(bone, (bind.get(bone) ?? 0) + weights.getComponent(k, j))
        }
        return { p: points[k], n: sum.get(key(points[k])).clone().normalize(), s: below(points[k]), bind }
      })]
      for (const plane of [-0.13, -0.104, -0.078, -0.052, -0.026, 0, ROLL - 0.075, ROLL - 0.012, ROLL]) parts = parts.flatMap(corners => halves(corners, plane))
      for (const corners of parts) {
        const middle = corners.reduce((t, c) => t + c.s, 0) / corners.length
        const bare = middle > ROLL, over = middle < ROLL - 0.075
        const to = out[bare ? 2 : over ? 0 : 1]
        for (let i = 2; i < corners.length; i++) for (const c of [corners[0], corners[i - 1], corners[i]]) {
          // The fold stands proudest just above the edge; bare skin below it lies close.
          const fold = bare ? 0 : Math.max(0, 1 - Math.abs(c.s - ROLL + 0.012) / 0.03)
          const bunch = over ? Math.exp(-(((c.s + 0.02) / 0.085) ** 2)) : 0
          const wave = c.s * Math.PI * 2 / 0.052 + c.n.y * 2.4 + c.n.x * 1.3
          const at = c.p.clone().addScaledVector(c.n, (bare ? 0.0025 : over ? 0.01 : 0.005) + 0.0025 * fold + bunch * (0.006 + 0.006 * Math.sin(wave)))
          to.position.push(at.x, at.y, at.z)
          // the light has to see the folds too
          const turned = c.n.clone().addScaledVector(armOf(c.p).axis, -0.75 * bunch * Math.cos(wave)).normalize()
          to.normal.push(turned.x, turned.y, turned.z)
          const most = [...c.bind].sort((a, b) => b[1] - a[1]).slice(0, 4)
          const total = most.reduce((t, [, w]) => t + w, 0) || 1
          for (let j = 0; j < 4; j++) {
            to.skinIndex.push(most[j]?.[0] ?? 0)
            to.skinWeight.push((most[j]?.[1] ?? 0) / total)
          }
        }
      }
    }
  }
  return out.map(part => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(part.normal, 3))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(part.skinIndex, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(part.skinWeight, 4))
    return g
  })
}

// A sheet from rows of points, top row first.
function sheet(rows) {
  const across = rows[0].length, position = [], index = []
  for (const row of rows) for (const p of row) position.push(p.x, p.y, p.z)
  for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < across; c++) {
    const a = r * across + c, b = a + across
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// A short back and sides, laid on the man's own head: without it a cap sits on bare scalp.
function crop(person, bones, colour) {
  const corners = [], bound = new Map()
  for (const mesh of person.meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || materialName(mesh) !== 'head') continue
    const index = mesh.geometry.index, { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const at = Array.from({ length: position.count }, (_, k) => {
      const p = mesh.getVertexPosition(k, V()).applyMatrix4(mesh.matrixWorld)
      // the hair takes each point's own weights: the face moves the temples under it
      bound.set(p, {
        index: [0, 1, 2, 3].map(j => Math.max(0, bones.indexOf(mesh.skeleton.bones[skinIndex.getComponent(k, j)]))),
        weight: [0, 1, 2, 3].map(j => skinWeight.getComponent(k, j))
      })
      return p
    })
    for (let i = 0; i < (index ? index.count : at.length); i++) corners.push(at[index ? index.getX(i) : i])
  }
  const box = new THREE.Box3().setFromPoints(corners), top = box.max.y
  const skull = new THREE.Box3()
  for (const p of corners) if (p.y > top - 0.09) skull.expandByPoint(p)
  const centre = skull.getCenter(V()).setY(top - 0.09), half = skull.getSize(V()).x / 2
  // Positive where hair grows: low at the nape, stopping at the top of the ear, short at the temple.
  const line = [[-0.085, 0.02], [-0.06, 0.09], [-0.025, 0.115], [0.025, 0.15]]
  const grows = p => {
    const back = p.z - centre.z
    let limit = back < line[0][0] ? line[0][1] : line[line.length - 1][1]
    for (let i = 1; i < line.length; i++) {
      const [from, low] = line[i - 1], [to, high] = line[i]
      if (back >= from && back < to) limit = THREE.MathUtils.lerp(low, high, (back - from) / (to - from))
    }
    return Math.min(limit - (top - p.y), top - p.y - 0.018)
  }
  // not on the ears, which stand out from the skull a little behind its middle
  const ear = p => {
    const back = p.z - centre.z
    return top - p.y > 0.085 && back > 0 && back < 0.048 && Math.abs(p.x - centre.x) > half - 0.006
  }
  // off the skin along its own normal, or the two flicker through each other
  const key = p => p.toArray().map(v => Math.round(v * 2e4)).join(), sum = new Map()
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = corners.slice(i, i + 3), turn = b.clone().sub(a).cross(c.clone().sub(a))
    for (const p of [a, b, c]) sum.set(key(p), (sum.get(key(p)) ?? V()).add(turn))
  }
  const position = [], joints = [], weights = []
  for (let i = 0; i < corners.length; i += 3) {
    const face = corners.slice(i, i + 3)
    if (face.some(ear)) continue
    // cut the face along the hairline, so the edge is a line and not a stair
    const inside = []
    face.forEach((a, k) => {
      const b = face[(k + 1) % 3], at = grows(a), next = grows(b)
      if (at > 0) inside.push(a)
      if ((at > 0) === (next > 0)) return
      const cut = a.clone().lerp(b, at / (at - next))
      bound.set(cut, bound.get(at > 0 ? a : b))
      inside.push(cut)
    })
    const out = face.reduce((t, p) => t.add(sum.get(key(p))), V()).normalize()
    for (let k = 2; k < inside.length; k++) for (const p of [inside[0], inside[k - 1], inside[k]]) {
      const n = sum.get(key(p))?.clone().normalize() ?? out
      position.push(...p.clone().addScaledVector(n, top - p.y < 0.03 ? 0.0012 : 0.0028).toArray())
      joints.push(...bound.get(p).index)
      weights.push(...bound.get(p).weight)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  g.computeVertexNormals()
  return piece(g, colour, undefined, p => 0.8 + 0.35 * Math.abs(Math.sin(p.x * 900 + p.y * 400) * Math.sin(p.z * 700 - p.y * 300)), notCloth)
}

function flatCap(head, colour, bind, slouch) {
  let top = -Infinity
  for (const { p } of head) top = Math.max(top, p.y)
  const box = new THREE.Box3()
  for (const { p } of head) if (p.y > top - 0.08) box.expandByPoint(p)
  const centre = box.getCenter(V()), size = box.getSize(V())
  const a = size.x / 2 + 0.011, b = size.z / 2 + 0.012, high = 0.056, base = top - 0.05
  // The crown: low, full at the sides, drawn forward and down over the peak, slumped to one side.
  const shape = (x, y, z, lift = 0) => {
    const fore = Math.max(0, -z), full = 1 + 0.15 * Math.sin(Math.PI * Math.min(1, y))
    return V(centre.x + x * a * full, base + Math.pow(y, 0.7) * high * (1 - 0.4 * fore * fore) * (1 + slouch * x) + lift,
      centre.z + z * b * full - 0.036 * fore * fore)
  }
  const crown = new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = crown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const at = shape(p.getX(i), Math.max(0, p.getY(i)), p.getZ(i))
    p.setXYZ(i, at.x, at.y, at.z)
  }
  crown.computeVertexNormals()
  const seams = Array.from({ length: 8 }, (_, k) => {
    const turn = (k + 0.5) / 8 * Math.PI * 2, x = Math.sin(turn), z = Math.cos(turn)
    const path = Array.from({ length: 9 }, (_, i) => {
      const up = i / 8 * Math.PI / 2
      return shape(x * Math.cos(up), Math.sin(up), z * Math.cos(up), 0.0015)
    })
    return ribbon(path, 0.0055, V(x, 0.9, z))
  })
  const button = new THREE.SphereGeometry(0.012, 8, 6).scale(1, 0.5, 1).translate(centre.x, shape(0, 1, 0).y + 0.002, centre.z)
  const band = new THREE.CylinderGeometry(1, 1, 0.022, 22, 1, true).scale(a, 1, b).translate(centre.x, base - 0.006, centre.z)
  // The short stiff peak.
  const peak = [], faces = [], steps = 12
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps - 0.5) * 2.3, x = Math.sin(t) * a, z = -Math.cos(t) * b - 0.022 * Math.cos(t) ** 2
    const reach = 0.046 * Math.cos(t * 1.25)
    for (const [dy, out] of [[0.004, 0], [-0.012, 1], [-0.018, 1], [-0.004, 0]]) {
      peak.push(centre.x + x * (1 + 0.04 * out), base + dy, centre.z + z - reach * out)
    }
    if (i) for (let k = 0; k < 4; k++) {
      const u = (i - 1) * 4 + k, v = (i - 1) * 4 + (k + 1) % 4, w = i * 4 + k, s = i * 4 + (k + 1) % 4
      faces.push(u, w, v, v, w, s)
    }
  }
  const brim = new THREE.BufferGeometry()
  brim.setAttribute('position', new THREE.Float32BufferAttribute(peak, 3))
  brim.setIndex(faces)
  brim.computeVertexNormals()
  const wool = new THREE.Color(colour).multiplyScalar(0.72).getHex()
  const dark = new THREE.Color(colour).multiplyScalar(0.34).getHex()
  return [piece(crown, wool, bind), ...[...seams, button].map(g => piece(g, dark, bind)), piece(band, dark, bind), piece(brim, dark, bind)]
}

const PALE = 0xd8cfae, BRASS = 0xd9a843
// The Company's dye stands out further than work cloth: its pieces are drawn this much brighter.
// The strikers' deep red is not: brighter than 1 it clips flat and turns pink.
const bright = () => 1.55
const dyedStrikers = () => [0, -2, 0], dyedCompany = () => [0, -3, 0]
// Where the band lies: the cap cut level, the cut's reach taken bearing by bearing.
function capBand(person) {
  const triangles = []
  for (const mesh of person.meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || materialName(mesh) !== 'cap') continue
    const g = mesh.geometry, count = g.index ? g.index.count : g.attributes.position.count
    const at = Array.from({ length: g.attributes.position.count }, (_, i) => mesh.getVertexPosition(i, V()).applyMatrix4(mesh.matrixWorld))
    for (let i = 0; i < count; i += 3) triangles.push([0, 1, 2].map(k => at[g.index ? g.index.getX(i + k) : i + k]))
  }
  if (!triangles.length) return null
  const box = new THREE.Box3().setFromPoints(triangles.flat()), mid = box.getCenter(V())
  // A cap sits tilted: its lower edge is read bearing by bearing round the back and sides (the
  // peak in front hangs lower), and a sloping plane laid through it.
  const low = new Map()
  for (const p of triangles.flat()) {
    const bearing = Math.atan2(p.x - mid.x, p.z - mid.z)
    if (Math.abs(bearing) > 1.9) continue
    const i = Math.round(bearing * 3)
    if (!low.has(i) || p.y < low.get(i).y) low.set(i, p)
  }
  const edge = [...low.values()], n = edge.length
  const z = edge.reduce((sum, p) => sum + p.z, 0) / n, y = edge.reduce((sum, p) => sum + p.y, 0) / n
  const slope = edge.reduce((sum, p) => sum + (p.z - z) * (p.y - y), 0) / (edge.reduce((sum, p) => sum + (p.z - z) ** 2, 0) || 1)
  const level = p => y + slope * (p.z - z) + 0.022
  const cut = []
  for (const t of triangles) for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], above = a.y - level(a), below = b.y - level(b)
    if ((above > 0) !== (below > 0)) cut.push(a.clone().lerp(b, above / (above - below)))
  }
  if (cut.length < 8) return null
  const centre = new THREE.Box3().setFromPoints(cut).getCenter(V())
  const reach = Array.from({ length: 16 }, () => 0)
  for (const p of cut) {
    const i = Math.round(Math.atan2(p.x - centre.x, p.z - centre.z) / Math.PI * 8 + 16) % 16
    reach[i] = Math.max(reach[i], Math.hypot(p.x - centre.x, p.z - centre.z))
  }
  const mean = reach.reduce((sum, r) => sum + r, 0) / reach.filter(Boolean).length
  return reach.map((r, i) => {
    const a = i / 8 * Math.PI, near = (r || mean) + 0.004
    const point = V(centre.x + Math.sin(a) * near, 0, centre.z + Math.cos(a) * near)
    return point.setY(level(point))
  })
}
// The skirt of a watchman's greatcoat, from the belt to mid-calf, flaring as it falls, and the
// lantern that hangs outside it on his left hip.
function watchKit(person, bones, look) {
  const body = surface(person, bones, ['body'])
  const where = bone => person.bones['Bip01 ' + bone].getWorldPosition(V())
  const pelvis = where('Pelvis'), knee = where('R Calf'), foot = where('R Foot')
  const waist = pelvis.y + 0.1, hem = THREE.MathUtils.lerp(foot.y, knee.y, 0.52)
  const around = 48, down = 14
  // How far out the body and its own coat reach, at a height and a bearing.
  const out = (y, x, z) => {
    let r = 0.1
    for (const { p } of body) {
      if (Math.abs(p.y - y) > 0.05) continue
      const dx = p.x - pelvis.x, dz = p.z - pelvis.z, d = Math.hypot(dx, dz)
      if (d < 0.27 && (dx * x + dz * z) / d > 0.94) r = Math.max(r, d)
    }
    return r
  }
  // Heavy wool falls nearly straight from the belt, broken by three deep folds.
  const folds = [[1.3, 0.6], [2.45, 1], [3.85, 1]]
  const bump = (a, at, width) => Math.exp(-(((a - at) / width) ** 2))
  const point = (t, a, least = 0) => {
    const y = THREE.MathUtils.lerp(waist, hem, t), x = Math.sin(a), z = -Math.cos(a)
    let deep = 0
    for (const [at, much] of folds) deep += much * (bump(a, at, 0.2) - 0.7 * bump(a, at + 0.32, 0.17))
    // one front edge lapped over the other
    // room over the seat, which moves further than the skirt does when he shifts his weight
    const seat = 0.018 * bump(a, Math.PI, 0.9) * THREE.MathUtils.smoothstep(t, 0, 0.25)
    const fold = t * 0.022 * deep + (a < 0.5 ? 0.012 : 0) + seat
    const r = Math.max(out(y, x, z) + 0.018, out(waist, x, z) + 0.018 + 0.04 * t, least) + fold
    return V(pelvis.x + x * r, y, pelvis.z + z * r)
  }
  // Two panels: open in front below the belt, split up the back.
  const half = around / 2
  const panel = side => {
    const rows = []
    for (let k = 0; k <= down; k++) {
      const t = k / down, row = []
      const open = 0.44 * THREE.MathUtils.smoothstep(t, 0.02, 0.7)
      const vent = 0.13 * THREE.MathUtils.smoothstep(t, 0.3, 0.85)
      for (let i = 0; i <= half; i++) {
        const a = side ? THREE.MathUtils.lerp(Math.PI + vent, Math.PI * 2 - open, i / half) : THREE.MathUtils.lerp(open, Math.PI - vent, i / half)
        const above = k ? Math.hypot(rows[k - 1][i].x - pelvis.x, rows[k - 1][i].z - pelvis.z) - 0.006 : 0
        row.push(point(t, a, above))
      }
      rows.push(row)
    }
    return rows
  }
  const legs = ['Pelvis', 'R Thigh', 'L Thigh', 'R Calf', 'L Calf'].map(n => bones.indexOf(person.bones['Bip01 ' + n]))
  const onLegs = p => {
    const t = THREE.MathUtils.clamp((waist - p.y) / (waist - hem), 0, 1)
    // The front goes where the thighs go, or a crouch puts them through it; the back hangs.
    const front = 1 - THREE.MathUtils.smoothstep(p.z - pelvis.z, -0.06, 0.06)
    const thigh = Math.min(THREE.MathUtils.lerp(0.34, 0.94, front), t * THREE.MathUtils.lerp(1, 2.6, front))
    // Each flap goes with its own leg; only the very middle of the back is shared.
    const right = THREE.MathUtils.smoothstep(p.x - pelvis.x, -0.025, 0.025)
    // Below the knee it hangs from the shin, or kneeling holds it out like a board.
    const shin = thigh * THREE.MathUtils.smoothstep(knee.y + 0.07 - p.y, 0, 0.16)
    const upper = 1 - shin / (thigh || 1)
    return { index: [...legs.slice(0, 3), legs[right > 0.5 ? 3 : 4]], weight: [1 - thigh, thigh * right * upper, thigh * (1 - right) * upper, shin] }
  }
  const only = bone => {
    const fixed = { index: [bones.indexOf(person.bones['Bip01 ' + bone]), 0, 0, 0], weight: [1, 0, 0, 0] }
    return () => fixed
  }
  const hips = only('Pelvis')
  // Where the lantern hangs: on his left hip, far enough forward to be seen from in front.
  const y = pelvis.y - 0.11, ring = Array.from({ length: around + 1 }, (_, i) => point(0, i / around * Math.PI * 2))
  const hook = Math.round(around * 0.82), hang = point((waist - y) / (waist - hem), hook / around * Math.PI * 2)
  const outward = V(hang.x - pelvis.x, 0, hang.z - pelvis.z).normalize()
  const at = V(hang.x, y, hang.z).addScaledVector(outward, 0.055)
  const brass = () => [0, 0, 1], glass = () => [1, 0, 0]
  // mud along the hem
  const soil = p => {
    const a = (Math.atan2(p.x - pelvis.x, -(p.z - pelvis.z)) + Math.PI * 2) % (Math.PI * 2)
    const t = THREE.MathUtils.clamp((waist - p.y) / (waist - hem), 0, 1)
    // light on the crest of each fold, dark in its hollow and under the lapped edge
    let shade = 1
    for (const [at, much] of folds) shade += much * Math.min(1, t * 2.5) * (0.22 * bump(a, at, 0.2) - 0.42 * bump(a, at + 0.32, 0.17))
    const edge = t > 0.1 && a > 0.4 && a < 0.62 ? 0.5 : 1
    return shade * edge * (1 + 0.5 * THREE.MathUtils.smoothstep(hem + 0.16 - p.y, 0, 0.16))
  }
  const coated = p => [0, 0, -0.5 - 0.9 * THREE.MathUtils.smoothstep(hem + 0.16 - p.y, 0, 0.16)]
  const kit = [0, 1].map(side => piece(sheet(panel(side)), look.coat, onLegs, soil, coated))
  // A broad pale webbing belt with a brass buckle over the dark greatcoat.
  const belt = ring.slice(0, around)
  const strapping = [0.035, -0.033].map(lift => ring.map(p => {
    const d = Math.hypot(p.x - pelvis.x, p.z - pelvis.z), x = (p.x - pelvis.x) / d, z = (p.z - pelvis.z) / d
    const r = Math.max(d, out(waist + Math.max(0, lift), x, z) + 0.022) + 0.008
    return V(pelvis.x + x * r, waist + lift, pelvis.z + z * r)
  }))
  kit.push(piece(sheet(strapping), PALE, hips))
  kit.push(piece(new THREE.BoxGeometry(0.052, 0.05, 0.012).translate(belt[0].x, belt[0].y, strapping[0][0].z - 0.006), BRASS, hips, undefined, brass))
  // One cross-belt from the right shoulder to the belt, the same from behind. With the belt and the cap
  // band it is all the pale there is on him: two cross-belts, gauntlets and a covered cap made a white figure.
  const nearest = closest(body)
  for (const { side, path } of crossing(person, body, [], 1)) {
    // Laid on in five threads, each on the coat where it runs: a flat strap sank into the chest.
    const high = path.filter(p => p.y > waist), out = V(0, 0, side)
    const rows = high.map((p, i) => {
      const across = V().crossVectors(high[Math.min(i + 1, high.length - 1)].clone().sub(high[Math.max(i - 1, 0)]).setZ(0), out).normalize()
      return [-1, -0.5, 0, 0.5, 1].map(k => {
        const q = p.clone().addScaledVector(across, k * 0.047)
        if (i) q.z = onSkin(body, [], q.x, q.y, side).z
        q.z += side * 0.017
        return q
      })
    })
    // Down his back the coat moves more than the strap: it lies flat there and stands clear, or it shows
    // through in torn pieces when he raises his gun.
    if (side > 0) for (const row of rows) {
      const clear = Math.max(...row.map(q => q.z)) + 0.02
      for (const q of row) q.z = clear
    }
    kit.push(piece(sheet(rows), PALE, nearest))
  }
  // The company's own band on the left arm.
  kit.push(piece(round(person, body, 'L UpperArm', 'L Forearm', 0.52, 0.11, 0.014), 0xffffff, only('L UpperArm'), bright, dyedCompany))
  // Two rows of brass buttons, down to the belt.
  const chest = where('Spine2')
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    const height = THREE.MathUtils.lerp(chest.y + 0.07, waist + 0.07, k / 3), x = chest.x + side * (0.085 - 0.012 * k)
    let front = pelvis.z
    for (const { p } of body) if (Math.abs(p.x - x) < 0.035 && Math.abs(p.y - height) < 0.035) front = Math.min(front, p.z)
    const button = V(x, height, front - 0.006)
    const bound = nearest(button)
    kit.push(piece(new THREE.SphereGeometry(0.017, 8, 6).scale(1, 1, 0.55).translate(button.x, button.y, button.z),
      BRASS, () => bound, undefined, brass))
  }
  kit.push(crop(person, bones, 0x2a1d13))
  // A pale band round the peaked cap, on the bone that lets a shot take it off with the cap.
  const cap = capBand(person), onCap = { index: [bones.length - 1, 0, 0, 0], weight: [1, 0, 0, 0] }
  if (cap) kit.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cap, true), 48, 0.025, 6, true), PALE, () => onCap))
  // The lantern itself hangs from the belt on a strap and rides on the coat under it.
  const coat = onLegs(hang), share = 0.5 * (coat.weight[1] + coat.weight[2])
  const carried = { index: coat.index, weight: [1 - share, coat.weight[1] / 2, coat.weight[2] / 2, 0] }
  const rides = () => carried
  const from = belt[hook], top = V(at.x, at.y + 0.165, at.z)
  const along = top.clone().sub(from)
  kit.push(piece(new THREE.BoxGeometry(0.03, along.length(), 0.012)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()))
    .translate(from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2), 0x20160f, rides))
  kit.push(piece(new THREE.CylinderGeometry(0.05, 0.054, 0.12, 10).translate(at.x, at.y, at.z), 0xffd9a0, rides, undefined, glass),
    piece(new THREE.CylinderGeometry(0.064, 0.064, 0.016, 10).translate(at.x, at.y - 0.068, at.z), 0x2b2317, rides),
    piece(new THREE.ConeGeometry(0.068, 0.05, 10).translate(at.x, at.y + 0.085, at.z), 0x2b2317, rides),
    piece(new THREE.TorusGeometry(0.036, 0.006, 5, 14).translate(at.x, at.y + 0.14, at.z), 0x2b2317, rides))
  // the cage round the glass
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    kit.push(piece(new THREE.BoxGeometry(0.008, 0.12, 0.008).translate(at.x + dx * 0.054, at.y, at.z + dz * 0.054), 0x2b2317, rides))
  }
  const inverses = bones.map(bone => bone.matrixWorld.clone().invert())
  // Where the flame is, in the bones' own terms: a light can be hung there as he moves.
  const flame = at.clone().applyMatrix4(inverses[legs[0]])
  // Lying down, the stiff tube of the skirt stood over his hips like a crate. A second shape, pressed
  // flat front to back below the belt, is drawn in as he goes down (avatars.js).
  const merged = mergeGeometries(kit), at0 = merged.attributes.position, press = new Float32Array(at0.count * 3)
  for (let i = 0, skirt = kit[0].attributes.position.count + kit[1].attributes.position.count; i < skirt; i++)
    press[i * 3 + 2] = -0.65 * (at0.getZ(i) - pelvis.z) * THREE.MathUtils.smoothstep(waist - at0.getY(i), 0, 0.2)
  merged.morphAttributes.position = [new THREE.BufferAttribute(press, 3)]
  merged.morphTargetsRelative = true
  return { cap: null, kit: merged, inverses, flame }
}

// A short work jacket hanging open: from the shoulders to over the hips, so neither the waist nor
// the waistcoat reads as one smooth drum. It moves with the body under it.
function jacket(person, bones, colour, cover) {
  const body = surface(person, bones, ['body']).filter(({ index, weight }) => {
    const bone = bones[index[weight.indexOf(Math.max(...weight))]]
    return !/(UpperArm|Forearm|Hand|Finger)/.test(bone.userData.name ?? bone.name)
  })
  const where = bone => person.bones['Bip01 ' + bone].getWorldPosition(V())
  const pelvis = where('Pelvis'), spine = where('Spine2'), neck = where('Neck'), arm = where('R UpperArm')
  const top = arm.y - 0.035, hem = pelvis.y - 0.1, around = 48, down = 22
  const out = (y, x, z) => {
    let r = 0.09
    for (const { p } of body) {
      if (Math.abs(p.y - y) > 0.035) continue
      const dx = p.x - spine.x, dz = p.z - pelvis.z, d = Math.hypot(dx, dz)
      if (d < 0.27 && (dx * x + dz * z) / d > 0.95) r = Math.max(r, d)
    }
    return r
  }
  const rows = []
  for (let k = 0; k <= down; k++) {
    const t = k / down, y = THREE.MathUtils.lerp(top, hem, t), row = []
    // open down the front, wider toward the hem
    const gap = 0.3 + 0.32 * t * t
    for (let i = 0; i <= around; i++) {
      const a = THREE.MathUtils.lerp(gap, Math.PI * 2 - gap, i / around), x = Math.sin(a), z = -Math.cos(a)
      // drawn in at the waist, skirted below it, creased where a man bends, a seam down the back
      const waisted = Math.exp(-(((t - 0.66) / 0.16) ** 2))
      const loose = 0.026 - 0.008 * waisted + 0.085 * Math.max(0, t - 0.74) + 0.008 * t * Math.sin(a * 7 + 2)
        + 0.0045 * waisted * Math.sin(y * 150 + Math.sin(a * 3) * 2.5) - 0.003 * Math.exp(-(((a - Math.PI) / 0.07) ** 2)) + 0.018 * Math.max(0, 1 - t / 0.3)
      let r = out(y, x, z) + loose
      // it hangs from the chest and follows the waist in only part of the way
      if (k) r = Math.max(r, Math.hypot(rows[k - 1][i].x - spine.x, rows[k - 1][i].z - pelvis.z) - 0.011)
      row.push(V(spine.x + x * r, y, pelvis.z + z * r))
    }
    rows.push(row)
  }
  const nearest = point => {
    let best = body[0], near = Infinity
    for (const q of body) {
      const d = q.p.distanceToSquared(point)
      if (d < near) { near = d; best = q }
    }
    return best
  }
  const shade = p => {
    const t = (top - p.y) / (top - hem), a = (Math.atan2(p.x - spine.x, -(p.z - pelvis.z)) + Math.PI * 2) % (Math.PI * 2)
    const back = Math.abs(a - Math.PI)
    const seam = back < 0.08 ? 0.84 : back < 1.9 && Math.abs(t - 0.2 - 0.05 * Math.cos(back * 1.5)) < 0.028 ? 0.72 : 1
    const side = Math.abs(back - Math.PI / 2) < 0.07 && t > 0.28 ? 0.62 : 1
    const worn = side * (1 + 0.55 * Math.exp(-(((back - 1.1) / 0.6) ** 2) - ((t - 0.08) / 0.16) ** 2))
    return seam * worn * (t > 0.95 ? 0.6 : 1) * (1 + 0.2 * Math.sin(a * 7 + 2)) * (1 + 0.07 * Math.exp(-(((t - 0.66) / 0.14) ** 2)) * Math.sin(p.y * 150 + Math.sin(a * 3) * 2.5))
  }
  const parts = [piece(sheet(rows), colour, nearest, shade)]
  cover.push(...rows.flat())
  // a half belt across the small of the back, buttoned at both ends
  const row = rows[Math.round(down * 0.66)]
  const band = row.filter((p, i) => Math.abs(THREE.MathUtils.lerp(0.62, Math.PI * 2 - 0.62, i / around) - Math.PI) < 0.95)
    .map(p => V(p.x + (p.x - spine.x) * 0.055, p.y, p.z + (p.z - pelvis.z) * 0.085))
  parts.push(piece(ribbon(band, 0.046, V(0, 0, 1)), colour, nearest, () => 1.55))
  for (const p of [band[1], band.at(-2)]) {
    const bound = nearest(p)
    parts.push(piece(new THREE.SphereGeometry(0.014, 8, 6).scale(1, 1, 0.5).translate(p.x, p.y, p.z + 0.008), 0x9c8a6a, () => bound))
  }
  // a flap over each side pocket
  for (const side of [1, -1]) {
    const flap = [0.72, 0.96, 1.2].map(a => {
      const p = rows[Math.round(down * 0.74)][Math.round(((side > 0 ? a : Math.PI * 2 - a) - 0.55) / (Math.PI * 2 - 1.1) * around)]
      return V(p.x + (p.x - spine.x) * 0.06, p.y, p.z + (p.z - pelvis.z) * 0.06)
    })
    parts.push(piece(ribbon(flap, 0.034, V(flap[1].x - spine.x, 0, flap[1].z - pelvis.z).normalize()), colour, nearest, () => 1.6))
  }
  // the fronts turned back into lapels, and a collar standing round the neck
  for (const i of [0, around]) {
    const edge = rows.slice(0, 7).map((row, k) => row[i].clone().add(V(Math.sign(row[i].x - spine.x) * 0.014 * (1 - k / 7), 0, -0.006)))
    parts.push(piece(ribbon(edge, 0.038, V(0, 0, -1)), colour, nearest, () => 1.5))
  }
  const front = rows.slice(5).map(row => row[0].clone().add(V(Math.sign(row[0].x - spine.x) * 0.012, 0, -0.005)))
  parts.push(piece(ribbon(front, 0.026, V(0, 0, -1)), colour, nearest, () => 0.55))
  for (const k of [2, 6, 10]) {
    const p = front[k], bound = nearest(p)
    parts.push(piece(new THREE.SphereGeometry(0.014, 8, 6).scale(1, 1, 0.45).translate(p.x, p.y, p.z - 0.006), 0x17100b, () => bound, undefined, notCloth))
  }
  // Over the shoulders to the neck, lying on whatever is highest under it, then the collar.
  const yoke = Array.from({ length: 7 }, (_, j) => Array.from({ length: around + 1 }, (_, i) => {
    const end = rows[0][i], a = Math.atan2(end.x - spine.x, -(end.z - pelvis.z)), t = j / 6
    const p = V(neck.x + Math.sin(a) * 0.075, neck.y - 0.014, neck.z - Math.cos(a) * 0.075).lerp(end, t)
    if (j === 6) return p
    for (const q of body) if (q.p.y < neck.y + 0.02 && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 0.05) p.y = Math.max(p.y, q.p.y + 0.028)
    return p
  }))
  parts.push(piece(sheet(yoke), colour, nearest, shade))
  cover.push(...yoke.flat())
  // the collar: up round the neck, then turned down over the yoke
  const turned = (out, rise) => yoke[0].map(p => p.clone().add(V((p.x - neck.x) * out, rise, (p.z - neck.z) * out)))
  parts.push(piece(sheet([turned(0.08, 0.052), turned(0.02, 0.004)]), colour, nearest, () => 0.7))
  parts.push(piece(sheet([turned(0.1, 0.054), turned(0.72, -0.004)]), colour, nearest, () => 1.7))
  return parts
}

function build(person, name, bones) {
  const look = outfits[name]
  if (look.coat) return watchKit(person, bones, look)
  const body = surface(person, bones, ['body']), head = surface(person, bones, ['head', 'hair'])
  const where = bone => person.bones['Bip01 ' + bone].getWorldPosition(V())
  const only = bone => {
    const fixed = { index: [bones.indexOf(person.bones['Bip01 ' + bone]), 0, 0, 0], weight: [1, 0, 0, 0] }
    return () => fixed
  }
  const nearest = closest(body)
  const spine = where('Spine2'), pelvis = where('Pelvis'), neck = where('Neck'), arm = where('R UpperArm')
  const middle = spine.x, shoulder = arm.y + 0.045, wide = Math.abs(arm.x - middle)

  const cap = mergeGeometries(flatCap(head, look.cap, only('Head'), look.bag === 'kitbag' ? 0.22 : -0.22))
  const cover = [], kit = jacket(person, bones, look.jacket, cover)
  kit.push(crop(person, bones, 0x2a1d13))
  const canvas = 0x3a3322, leather = 0x33241a
  const skin = (x, y, side) => onSkin(body, cover, x, y, side)
  function strap(from, colour) {
    for (const { side, path } of crossing(person, body, cover, from)) kit.push(piece(ribbon(path, 0.048, V(0, 0, side)), colour, nearest))
  }
  if (look.bag === 'kitbag') {
    const bag = new THREE.CapsuleGeometry(0.11, 0.34, 6, 20, 10)
    const p = bag.attributes.position
    // soft and unevenly packed: creased, with boots and a tin making corners, slumped at the foot
    // (no finer than the mesh can carry, or it bristles)
    const lumpy = (p, lift) => {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i) + lift, z = p.getZ(i), round = Math.atan2(z, x)
        const lump = 1 + 0.07 * Math.sin(y * 14 + round * 2) * Math.sin(y * 9 + 1) + 0.035 * Math.sin(round * 3 + y * 21)
          + (y < 0 ? -y * 0.4 : 0)
        p.setXYZ(i, x * lump * 1.08, Math.max(y, -0.25 + 0.02 * Math.sin(round * 2)), z * lump * 0.66)
      }
    }
    lumpy(p, 0)
    bag.computeVertexNormals()
    const tie = new THREE.TorusGeometry(0.043, 0.01, 6, 16).rotateX(Math.PI / 2).translate(0, 0.27, 0)
    const mouth = new THREE.CylinderGeometry(0.058, 0.032, 0.075, 14, 2, true).translate(0, 0.31, 0)
    // lying across his back, the neck standing over the left shoulder
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, V(-0.52, 0.85, 0).normalize())
    const lay = new THREE.Matrix4().compose(V(middle - 0.015, spine.y - 0.04, 0), turn, V(1, 1, 1))
    // It rests against him, leaning as his back leans. One straight line: following every hollow
    // of the back made it bristle on a man with creases in his coat.
    const backAt = y => skin(middle, THREE.MathUtils.clamp(y, pelvis.y + 0.08, shoulder - 0.07), 1).z
    const low = backAt(spine.y - 0.2), high = backAt(spine.y + 0.12)
    const rest = y => THREE.MathUtils.lerp(low, high, THREE.MathUtils.clamp((y - spine.y + 0.2) / 0.32, 0, 1)) + 0.04
    // a red cloth knotted round its middle: from behind the bag hides most of what else is red
    const wrap = new THREE.CylinderGeometry(0.115, 0.115, 0.15, 24, 8, true)
    lumpy(wrap.attributes.position, 0.02)
    wrap.computeVertexNormals()
    const parts = /** @type {[THREE.BufferGeometry, number, (() => number[])?][]} */ ([[bag, 0x3f3727], [tie, 0x2e281b], [mouth, 0x383224], [wrap, 0xffffff, dyedStrikers]])
    for (const [g, colour, dyed] of parts) {
      g.applyMatrix4(lay)
      const q = g.attributes.position
      for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + rest(q.getY(i)))
      g.computeVertexNormals()
      // Each height of the bag moves as the back under it moves, or a crouch swallows its foot.
      const under = new Map()
      kit.push(piece(g, colour, point => {
        const height = Math.round(THREE.MathUtils.clamp(point.y, pelvis.y + 0.08, shoulder - 0.09) / 0.03) * 0.03
        let bound = under.get(height)
        if (!bound) under.set(height, bound = nearest(skin(middle, height, 1)))
        return bound
      }, undefined, dyed))
    }
    strap(-1, leather)
  } else {
    let edge = middle
    for (const { p } of body) if (Math.abs(p.y - pelvis.y) < 0.04 && p.x < edge && p.x > middle - 0.26) edge = p.x
    const at = V(edge - 0.05, pelvis.y - 0.015, pelvis.z + 0.035)
    const sack = new RoundedBoxGeometry(0.105, 0.25, 0.29, 3, 0.035).translate(at.x, at.y, at.z)
    const flap = new RoundedBoxGeometry(0.02, 0.14, 0.3, 2, 0.008).translate(at.x - 0.056, at.y + 0.056, at.z)
    const lid = new RoundedBoxGeometry(0.115, 0.02, 0.3, 2, 0.008).translate(at.x - 0.005, at.y + 0.124, at.z)
    const hold = only('Pelvis')
    kit.push(piece(sack, 0x443e2b, hold), piece(flap, 0x4d4730, hold), piece(lid, 0x4d4730, hold))
    for (const z of [-0.08, 0.08]) {
      kit.push(piece(new THREE.BoxGeometry(0.008, 0.13, 0.026).translate(at.x - 0.069, at.y + 0.01, at.z + z), leather, hold))
    }
    strap(1, canvas)
  }
  const [over, cloth, bare] = sleeves(person, bones)
  kit.push(piece(over, look.jacket, null), piece(cloth, look.shirt, null), piece(bare, 0x8d6450, null, undefined, notCloth))
  // The red. A fat muffler round the neck,
  const base = neck.y - 0.018
  const ring = []
  for (let i = 0; i < 20; i++) {
    const t = i / 20 * Math.PI * 2, x = Math.sin(t), z = -Math.cos(t)
    const y = base - 0.026 * Math.max(0, -z) + 0.012 * Math.max(0, z)
    let r = 0.05
    for (const { p } of body.concat(head)) {
      if (Math.abs(p.y - y) > 0.016) continue
      const dx = p.x - neck.x, dz = p.z - neck.z, d = Math.hypot(dx, dz)
      if (d < 0.105 && (dx * x + dz * z) / d > 0.96) r = Math.max(r, d)
    }
    ring.push(V(neck.x + x * (r + 0.018), y, neck.z + z * (r + 0.018)))
  }
  const red = (g, bind = nearest) => kit.push(piece(g, 0xffffff, bind, undefined, dyedStrikers))
  red(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 40, 0.036, 7, true))
  // its two ends down his chest to the belt,
  for (const side of [-1, 1]) {
    const path = [ring[0].clone().add(V(side * 0.022, 0, -0.012))]
    for (let i = 1; i <= 10; i++) {
      const y = THREE.MathUtils.lerp(base - 0.05, pelvis.y + (side > 0 ? 0.1 : 0.17), i / 10)
      path.push(skin(neck.x + side * (0.04 + i * 0.0045), y, -1).add(V(0, 0, -0.01)))
    }
    red(ribbon(path, 0.078, V(0, 0, -1)))
  }
  // and its corner spread over his shoulders and down his back.
  const corner = Array.from({ length: 9 }, (_, k) => {
    const t = k / 8, y = THREE.MathUtils.lerp(shoulder - 0.035, THREE.MathUtils.lerp(shoulder - 0.035, spine.y - 0.13, 0.67), t)
    const half = wide * 0.57 * (1 - t) + 0.012
    return Array.from({ length: 9 }, (_, i) => skin(middle + (i / 4 - 1) * half, y, 1).add(V(0, 0, 0.008 + 0.009 * Math.abs(Math.sin(i * 1.25 + k * 0.45)))))
  })
  kit.push(piece(sheet(corner), 0xffffff, nearest, p => 0.62 + 0.38 * Math.abs(Math.sin((p.x - middle) * 42 + p.y * 17)), dyedStrikers))
  // A broad band on each arm.
  for (const side of ['L', 'R']) red(armband(person, side, over, 0.8, 0.085), null)
  return { cap, kit: mergeGeometries(kit), inverses: bones.map(bone => bone.matrixWorld.clone().invert()) }
}

const wardrobe = new Map()
// One guard's scalp stands a few millimetres out of his crown, so every cap is eased a little
// wider about its own middle. Once for each shared geometry, and written as floats because the
// kit may keep positions as small integers that would not hold the larger figure.
function easeCap(geometry) {
  if (geometry.userData.eased) return
  geometry.userData.eased = true
  const from = geometry.attributes.position, p = new Float32Array(from.count * 3)
  for (let i = 0; i < from.count; i++) p.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3)
  const to = new THREE.BufferAttribute(p, 3), mid = new THREE.Box3().setFromBufferAttribute(to).getCenter(V())
  for (let i = 0; i < from.count; i++) to.setXYZ(i, mid.x + (to.getX(i) - mid.x) * 1.1, mid.y + (to.getY(i) - mid.y) * 1.1, mid.z + (to.getZ(i) - mid.z) * 1.1)
  geometry.setAttribute('position', to)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}

/**
 * Dresses a freshly made person, before he first moves and with his root already scaled and
 * turned. Returns {cap, kit, lantern} (a watchman keeps his own cap and carries a lantern, whose
 * flame is `at` in the space of `bone`; a striker has neither), or null for
 * someone with no outfit.
 */
export function dressWorker(person) {
  if (!Object.hasOwn(outfits, person.name)) return null
  const skinned = person.meshes.find(mesh => mesh instanceof THREE.SkinnedMesh && materialName(mesh) === 'body')
  if (!skinned) return null
  const guard = !!outfits[person.name].coat
  // one more bone on the head, for what must be able to leave it
  const band = new THREE.Bone()
  person.bones['Bip01 Head'].add(band)
  band.updateMatrixWorld(true)
  const bones = [...skinned.skeleton.bones, band]
  for (const mesh of person.meshes) if (materialName(mesh) === 'cap') easeCap(mesh.geometry)
  let worn = wardrobe.get(person.name)
  if (!worn) wardrobe.set(person.name, worn = build(person, person.name, bones))
  const [cap, kit] = [worn.cap, worn.kit].map((geometry, i) => {
    if (!geometry) return null
    const mesh = new THREE.SkinnedMesh(geometry, wool(guard))
    mesh.name = i ? 'worker-kit' : 'worker-cap'
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    person.root.add(mesh)
    mesh.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton(bones, worn.inverses), new THREE.Matrix4())
    return mesh
  })
  for (const mesh of person.meshes) {
    const material = /** @type {any} */ (mesh.material), name = materialName(mesh)
    // Rough cloth and dry skin: the kit's one hard shine made dolls of them.
    if (name === 'body') { material.roughness = 1.2; material.specularIntensity = 0.2; material.envMapIntensity = 0.6 }
    if (name === 'cap') { material.roughness = 0.94; material.envMapIntensity = 0.6 }
    if (name === 'head') { material.roughness = 1.15; material.specularIntensity = 0.4 }
    if (name === 'body' || name === 'cap') weathered(material)
  }
  if (guard) {
    guardSkin(person.meshes)
    if (people && !guarded.has(person.name)) {
      guarded.add(person.name)
      const far = people.createPerson(person.name, { lod: 'far' })
      guardSkin(far.meshes)
      far.dispose()
    }
  }
  const lantern = worn.flame && { bone: person.bones['Bip01 Pelvis'], at: worn.flame }
  return { cap, kit, lantern, band }
}
