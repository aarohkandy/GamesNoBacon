// Real-time materials for the shared cast (three r187, WebGL2): skin that bleeds light and breaks its own
// highlights, wet eyes under shaded lids, strand-lit hair, cloth that reads as wool, cotton, oilskin or leather,
// and retroreflective tape. Built from the GLB's own materials; one compiled program per kind.
import * as THREE from 'three'

const { clamp, smoothstep } = THREE.MathUtils

// Pore / grain tile (from kit/skin.js). RG = slope of the height field, B = fine mottle, A = broad mottle.
let detail
function detailTexture() {
  if (detail) return detail
  const N = 512, CELLS = 34
  let s = 11 * 2654435761 >>> 0
  const R = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
  const value = cells => {
    const g = Float32Array.from({ length: cells * cells }, R)
    return (x, y) => {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v)
      let fu = u - i, fv = v - j
      fu *= fu * (3 - 2 * fu); fv *= fv * (3 - 2 * fv)
      const at = (a, b) => g[(b % cells) * cells + (a % cells)]
      return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(i, j), at(i + 1, j), fu), THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv)
    }
  }
  const points = Array.from({ length: CELLS * CELLS }, (_, k) => [k % CELLS + .15 + .7 * R(), Math.floor(k / CELLS) + .15 + .7 * R(), .5 + R()])
  const grain = value(160), warpA = value(40), warpB = value(40)
  const fine = [value(24), value(48), value(96)], broad = [value(4), value(9), value(19)]
  const h = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * CELLS + (warpA(x, y) - .5) * .7, v = y / N * CELLS + (warpB(x, y) - .5) * .7
    let f1 = 9, f2 = 9, depth = 1
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = Math.floor(u) + i, b = Math.floor(v) + j
      const p = points[((b % CELLS + CELLS) % CELLS) * CELLS + (a % CELLS + CELLS) % CELLS]
      const d = Math.hypot(a + p[0] % 1 - u, b + p[1] % 1 - v)
      if (d < f1) { f2 = f1; f1 = d; depth = p[2] } else if (d < f2) f2 = d
    }
    h[y * N + x] = -depth * smoothstep(.42 - f1, 0, .34) + .5 * smoothstep(f2 - f1, 0, .28) + .45 * (grain(x, y) - .5)
  }
  const data = new Uint8Array(N * N * 4)
  const at = (x, y) => h[((y + N) % N) * N + (x + N) % N]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4
    data[o] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) * 190, 0, 255)
    data[o + 1] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) * 190, 0, 255)
    data[o + 2] = 255 * (.5 * fine[0](x, y) + .3 * fine[1](x, y) + .2 * fine[2](x, y))
    data[o + 3] = 255 * (.55 * broad[0](x, y) + .3 * broad[1](x, y) + .15 * broad[2](x, y))
  }
  detail = new THREE.DataTexture(data, N, N)
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping
  detail.magFilter = THREE.LinearFilter
  detail.minFilter = THREE.LinearMipmapLinearFilter
  detail.generateMipmaps = true
  detail.anisotropy = 8
  detail.needsUpdate = true
  return detail
}

// ---------------------------------------------------------------- per-vertex data read once from the mesh
// gltfpack stores positions in its own integer units; the bind pose turns them back into metres.
export function toMetres(mesh) {
  const { bones, boneInverses } = mesh.skeleton
  return new THREE.Matrix4().multiplyMatrices(bones[0].matrixWorld, boneInverses[0]).multiply(mesh.bindMatrix)
}
// signed curvature per vertex (+ = crease), welded across UV seams, smoothed twice
function cavity(points, index) {
  const n = points.length, ids = new Map(), weld = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const p = points[i], key = `${p.x.toFixed(5)},${p.y.toFixed(5)},${p.z.toFixed(5)}`
    if (!ids.has(key)) ids.set(key, i)
    weld[i] = ids.get(key)
  }
  const near = Array.from({ length: n }, () => new Set())
  const normals = Array.from({ length: n }, () => new THREE.Vector3())
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), face = new THREE.Vector3()
  for (let t = 0; t < index.length; t += 3) {
    const v = [weld[index[t]], weld[index[t + 1]], weld[index[t + 2]]]
    face.crossVectors(e1.subVectors(points[v[1]], points[v[0]]), e2.subVectors(points[v[2]], points[v[0]]))
    for (let k = 0; k < 3; k++) { normals[v[k]].add(face); near[v[k]].add(v[(k + 1) % 3]); near[v[(k + 1) % 3]].add(v[k]) }
  }
  let value = new Float32Array(n)
  const sum = new THREE.Vector3()
  for (const i of ids.values()) {
    sum.set(0, 0, 0)
    let length = 0
    for (const j of near[i]) { e1.subVectors(points[j], points[i]); length += e1.length(); sum.add(e1) }
    value[i] = near[i].size ? clamp(sum.dot(normals[i].normalize()) / Math.max(length, 1e-9), -1, 1) : 0
  }
  for (let pass = 0; pass < 2; pass++) {
    const next = value.slice()
    for (const i of ids.values()) {
      let s = value[i] * 2, w = 2
      for (const j of near[i]) { s += value[j]; w++ }
      next[i] = s / w
    }
    value = next
  }
  return i => value[weld[i]]
}

/** aKit = (eyeball, height on the eyeball -1..1, cavity) for a head mesh. */
function headAttributes(mesh) {
  const g = mesh.geometry
  if (g.attributes.aKit) return
  const { position, skinIndex, skinWeight } = g.attributes
  const bones = mesh.skeleton.bones
  const eyes = bones.map((b, i) => /Bip01_?\s?[LR]Eye$/.test(b.name) ? i : -1).filter(i => i >= 0)
  const centre = new Map(eyes.map(i => [i, new THREE.Vector3().setFromMatrixPosition(bones[i].matrixWorld)]))
  const metres = toMetres(mesh)
  const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(metres))
  const curve = cavity(points, g.index.array)
  const data = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    let best = -1, weight = 0
    for (let k = 0; k < 4; k++) {
      const b = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k)
      if (centre.has(b) && w > weight) { best = b; weight = w }
    }
    if (weight > .9 && points[i].distanceTo(centre.get(best)) < .019) {
      data[i * 3] = 1
      data[i * 3 + 1] = clamp((points[i].y - centre.get(best).y) / .011, -1, 1)
    }
    data[i * 3 + 2] = curve(i)
  }
  g.setAttribute('aKit', new THREE.BufferAttribute(data, 3))
  // where on the face, in eye distances from between the eyes (x to the side, y up, z forward): for expression creases
  const [a, b] = [...centre.values()]
  const mid = a.clone().add(b).multiplyScalar(.5), iod = a.distanceTo(b)
  const face = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) face.set([(points[i].x - mid.x) / iod, (points[i].y - mid.y) / iod, (points[i].z - mid.z) / iod], i * 3)
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 3))
}

// Expression creases. These heads have no wrinkle maps and too few polygons to fold, so a raised brow or a knit
// one leaves the skin smooth and the feeling unreadable. The creases are drawn from the morph weights themselves.
const CREASE = ['BrowInnerUp', 'BrowOuterUpLeft', 'BrowDownLeft', 'BrowDownRight', 'NoseSneerLeft', 'MouthSmileLeft', 'CheekSquintLeft', 'EyeSquintLeft', 'MouthFrownLeft', 'MouthShrugLower']
const creaseIndices = mesh => CREASE.map(n => {
  const key = Object.keys(mesh.morphTargetDictionary ?? {}).find(k => k.endsWith('_' + n))
  return key ? mesh.morphTargetDictionary[key] : 0
})
const CREASE_VERTEX = /* glsl */`
#ifdef USE_MORPHTARGETS
  #define W(i) morphTargetInfluences[ kitCrease[ i ] ]
  // x: forehead furrows, y: the two lines between the brows, z: nose-to-mouth folds, w: eye corners
  vWr = vec4( clamp( W(0) / 1.1 + W(1) / 2.0, 0.0, 1.0 ),
              clamp( ( W(2) + W(3) ) / 2.4 + W(0) * 0.25, 0.0, 1.0 ),
              clamp( W(4) / 1.4 + W(5) / 2.2 + W(8) / 3.0, 0.0, 1.0 ),
              clamp( W(6) / 1.0 + W(7) / 1.1, 0.0, 1.0 ) );
  vWr2 = vec2( clamp( W(9) / 0.3, 0.0, 1.0 ), clamp( W(1) / 1.2, 0.0, 1.0 ) );
#endif
`
const CREASE_FRAGMENT = /* glsl */`
uniform float kitAge;
float kitLine( float d, float w ) { w *= 1.35; return exp( - d * d / ( w * w ) ); }
float kitCreaseHeight( vec3 p, out float shade ) {
  float ax = abs( p.x ), front = smoothstep( -0.2, 0.15, p.z );
  float wob = sin( p.x * 7.0 + 1.3 ) * 0.022 + sin( p.x * 17.0 ) * 0.009;
  float h = 0.0;
  // forehead: three broken lines, strongest in the middle when the inner brow lifts, bowing with it
  float fy = p.y - wob - 0.16 * exp( - ax * ax / 0.12 ) * vWr.x;
  float brow = smoothstep( 0.4, 0.55, p.y ) * ( 1.0 - smoothstep( 1.15, 1.45, p.y ) ) * ( 1.0 - smoothstep( 0.55, 1.0, ax ) );
  h -= vWr.x * brow * ( kitLine( fy - 0.6, 0.028 ) + 0.8 * kitLine( fy - 0.82, 0.026 ) + 0.55 * kitLine( fy - 1.03, 0.026 ) );
  // between the brows
  float between = smoothstep( 0.02, 0.18, p.y ) * ( 1.0 - smoothstep( 0.42, 0.62, p.y ) );
  h -= vWr.y * between * ( kitLine( p.x - 0.105 - 0.05 * p.y, 0.028 ) + 0.8 * kitLine( p.x + 0.12 + 0.04 * p.y, 0.026 ) ) * 1.3;
  // the fold from the side of the nose past the corner of the mouth
  float t = clamp( ( -0.62 - p.y ) / 0.75, 0.0, 1.0 );
  float fold = 0.3 + 0.3 * t + 0.05 * sin( t * 3.14 );
  float along = smoothstep( 0.0, 0.2, t ) * ( 1.0 - smoothstep( 0.75, 1.0, t ) );
  h -= vWr.z * along * kitLine( ax - fold, 0.05 ) * 1.2;
  // crow's feet
  float side = smoothstep( 0.72, 0.84, ax ) * ( 1.0 - smoothstep( 1.0, 1.15, ax ) );
  float v = p.y + 0.02;
  h -= vWr.w * side * ( kitLine( v - ( ax - 0.75 ) * 0.5, 0.022 ) + kitLine( v, 0.02 ) + kitLine( v + ( ax - 0.75 ) * 0.55, 0.022 ) ) * 0.6;
  // chin pushed up: dimpled
  h -= vWr2.x * exp( - ( p.x * p.x / 0.06 + ( p.y + 1.62 ) * ( p.y + 1.62 ) / 0.02 ) ) * ( 0.5 + 0.5 * sin( p.x * 40.0 ) * sin( p.y * 37.0 ) );
  h *= front;
  h *= kitAge;
  shade = clamp( 1.0 + h * 0.13, 0.78, 1.0 );
  return h * 0.00046;
}
`

// ---------------------------------------------------------------- shader
const DECLARE = /* glsl */`
uniform sampler2D kitDetail;
uniform float kitWet;
float kitSkin = 0.0, kitHair = 0.0, kitAO = 1.0;
// light goes round inside skin: a shadow or a fold on it is dark warm flesh, never black
vec3 kitSoft( float shadow ) { return mix( vec3( shadow ), vec3( 1.0 ), vec3( 0.4, 0.22, 0.14 ) * kitSkin ); }
`
const SHADOWS = THREE.ShaderChunk.lights_fragment_begin.replace(/\? (get\w*Shadow\([^;]*\)) : 1\.0;/g, '? kitSoft( $1 ) : vec3( 1.0 );')
// light that enters skin and leaves beside where it went in, and the two highlights along a strand of hair
const DIRECT = /* glsl */`
	vec3 kitIrradiance = irradiance;
	if ( kitSkin > 0.0 ) {
		float kitNL = dot( geometryNormal, directLight.direction );
		vec3 w = vec3( 0.3, 0.15, 0.09 ) * kitSkin;
		vec3 wrapped = saturate( ( kitNL + w ) / ( 1.0 + w ) );
		kitIrradiance = irradiance + directLight.color * max( wrapped / ( 1.0 + w ) - saturate( kitNL ), vec3( -0.06 ) );
	}
	reflectedLight.directDiffuse += max( kitIrradiance, 0.0 ) * diffuseBRDF * ( 1.0 - F ) * kitAO;
	if ( kitHair > 0.0 ) {
		vec3 down = ( viewMatrix * vec4( 0.0, -1.0, 0.0, 0.0 ) ).xyz;
		vec3 T = normalize( down - geometryNormal * dot( down, geometryNormal ) + 0.0001 );
		vec3 H = normalize( directLight.direction + geometryViewDir );
		float shift = kitShift - 0.5;
		float t1 = dot( normalize( T + geometryNormal * ( shift * 0.7 - 0.08 ) ), H );
		float t2 = dot( normalize( T + geometryNormal * ( shift * 0.9 + 0.22 ) ), H );
		float facing = saturate( dot( geometryNormal, directLight.direction ) * 0.7 + 0.3 );
		float a = pow( max( 1.0 - t1 * t1, 0.0 ), 60.0 ), b = pow( max( 1.0 - t2 * t2, 0.0 ), 14.0 );
		reflectedLight.directSpecular += directLight.color * facing * kitHair * ( a * 0.03 + b * material.diffuseColor * 0.3 ) * ( 0.4 + kitShift );
	}
`

/** The loose-hair ribbons the build grows over the scalp include flyaways that read as wires: drop every ribbon
 *  that stands more than a centimetre off the head anywhere along it. */
function trimStrays(model) {
  let head, strand
  model.traverse(m => { if (m.isMesh && m.material.name === 'head') head = m; else if (m.isMesh && m.material.name === 'strand') strand = m })
  if (!head || !strand || !strand.visible || strand.geometry.userData.trimmed) return
  const reach = .01, cell = v => Math.floor(v / reach), grid = new Map(), p = new THREE.Vector3()
  let metres = toMetres(head)
  for (let i = 0; i < head.geometry.attributes.position.count; i++) {
    p.fromBufferAttribute(head.geometry.attributes.position, i).applyMatrix4(metres)
    const k = `${cell(p.x)},${cell(p.y)},${cell(p.z)}`
    ;(grid.get(k) ?? grid.set(k, []).get(k)).push(p.clone())
  }
  const near = q => {
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++)
      for (const v of grid.get(`${cell(q.x) + x},${cell(q.y) + y},${cell(q.z) + z}`) ?? []) if (v.distanceTo(q) < reach) return true
    return false
  }
  const g = strand.geometry, index = g.index.array, of = Array.from({ length: g.attributes.position.count }, (_, i) => i)
  const root = i => { while (of[i] !== i) i = of[i] = of[of[i]]; return i }
  for (let i = 0; i < index.length; i += 3) for (let k = 1; k < 3; k++) of[root(index[i + k])] = root(index[i])
  const stray = new Set()
  metres = toMetres(strand)
  for (let i = 0; i < of.length; i++) if (!stray.has(root(i)) && !near(p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(metres))) stray.add(root(i))
  const kept = []
  for (let i = 0; i < index.length; i += 3) if (!stray.has(root(index[i]))) kept.push(index[i], index[i + 1], index[i + 2])
  g.setIndex(new THREE.BufferAttribute(new index.constructor(kept), 1))
  g.userData.trimmed = true
}

/** aFade on a temple card that ends on a ruled line (cast.json "softTemple"): thinned away toward its front edge. */
function softTemple(mesh) {
  const g = mesh.geometry
  if (g.attributes.aFade) return
  const metres = toMetres(mesh), at = g.attributes.position, ix = g.index.array
  const p = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(metres))
  const same = new Map(), of = p.map((v, i) => { const k = v.toArray().map(x => x.toFixed(4)).join(); return same.get(k) ?? (same.set(k, i), i) })
  const up = p.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let t = 0; t < ix.length; t += 3) for (let k = 1; k < 3; k++) up[root(of[ix[t + k]])] = root(of[ix[t]])
  const pieces = new Map()
  for (let i = 0; i < at.count; i++) { const r = root(of[i]); (pieces.get(r) ?? pieces.set(r, []).get(r)).push(i) }
  const fade = new Float32Array(at.count), band = i => Math.round(p[i].y / .012)
  for (const list of pieces.values()) {
    if (Math.abs(list.reduce((s, i) => s + p[i].x, 0) / list.length) < .05) continue
    const front = new Map()
    for (const i of list) front.set(band(i), Math.max(front.get(band(i)) ?? -Infinity, p[i].z))
    for (const i of list) fade[i] = 1 - THREE.MathUtils.smoothstep(front.get(band(i)) - p[i].z, 0, .024)
  }
  g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1))
}

/** aLash = 1 on the hair cards that sit on the eyelids. */
function lashAttribute(mesh) {
  const g = mesh.geometry
  if (g.attributes.aLash) return
  const eyes = mesh.skeleton.bones.map((b, i) => /[LR]Eye$/.test(b.name) ? i : -1).filter(i => i >= 0)
  const centres = eyes.map(i => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.bones[i].matrixWorld)), metres = toMetres(mesh)
  const p = new THREE.Vector3(), data = new Float32Array(g.attributes.position.count)
  for (let i = 0; i < data.length; i++) {
    p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(metres)
    data[i] = centres.some(c => p.distanceTo(c) < .027) ? 1 : 0
  }
  g.setAttribute('aLash', new THREE.BufferAttribute(data, 1))
}

function patch(material, uniforms, head, body, cards) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    if (head) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aKit;\nvarying vec3 vKit;\nattribute vec3 aFace;\nvarying vec3 vFace;\nvarying vec4 vWr;\nvarying vec2 vWr2;\nuniform int kitCrease[ 10 ];')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = aKit;\nvFace = aFace;\nvWr = vec4( 0.0 );\nvWr2 = vec2( 0.0 );\n' + CREASE_VERTEX)
    }
    if (cards) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aLash;\nvarying float vLash;\nattribute float aFade;\nvarying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLash = aLash;\nvFade = aFade;')
    }
    let f = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DECLARE + 'float kitShift = 0.5;\n' + (head ? 'varying vec3 vKit;\nvarying vec3 vFace;\nvarying vec4 vWr;\nvarying vec2 vWr2;\n' + CREASE_FRAGMENT : '') + (cards ? 'varying float vLash;\nvarying float vFade;\n' : ''))
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
        .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', DIRECT)
        .replace('reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
          'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation * ( 1.0 - 0.7 * kitHair ) * kitAO;'))
      .replace('#include <lights_fragment_begin>', SHADOWS)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix( vec3( kitAO ), vec3( 1.0 ), vec3( 0.25, 0.11, 0.06 ) * kitSkin );\nreflectedLight.indirectSpecular *= kitAO * kitAO * ( 1.0 - 0.8 * kitHair );')
    if (head) f = f
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float kitEye = step( 0.5, vKit.x );
        vec4 kitOrm = texture2D( roughnessMap, vRoughnessMapUv );
        kitSkin = smoothstep( 0.2, 0.8, kitOrm.r ) * ( 1.0 - kitEye );
        float kitLum = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
        kitHair = ( 1.0 - kitSkin ) * ( 1.0 - kitEye ) * ( 1.0 - smoothstep( 0.1, 0.22, kitLum ) );
        kitShift = texture2D( kitDetail, vMapUv * vec2( 46.0, 3.0 ) ).b;
        // creases shade themselves: lid fold, nostrils, lips, ears
        kitAO = clamp( 1.0 - max( vKit.z, 0.0 ) * 1.5 * ( 1.0 - kitEye ), 0.45, 1.0 );
        if ( kitEye > 0.5 ) {
          // the white is never white, and the upper lid shades the top of the eyeball
          float white = smoothstep( 0.12, 0.4, kitLum );
          diffuseColor.rgb *= mix( 0.85, 0.66, white );
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.04, 0.94, 0.9 ), white );
          // both lids shade the ball: without the lower shadow a bright ring runs round the eye
          kitAO = 1.0 - 0.4 * smoothstep( -0.1, 0.9, vKit.y ) - 0.34 * smoothstep( -0.25, -0.95, vKit.y );
        }
        // teeth stand back in the shade of the lips: lit like the cheek they read as a white hole cut in the face
        float kitHi = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
        float kitTooth = ( 1.0 - kitEye ) * smoothstep( -1.55, -1.38, vFace.y ) * ( 1.0 - smoothstep( -0.95, -0.82, vFace.y ) ) * ( 1.0 - smoothstep( 0.32, 0.46, abs( vFace.x ) ) )
          * ( 1.0 - smoothstep( 0.24, 0.42, ( kitHi - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) ) / max( kitHi, 0.001 ) ) ) * smoothstep( 0.08, 0.2, kitLum );
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.5, 0.42, 0.34 ), kitTooth );
        kitAO *= 1.0 - 0.45 * kitTooth;
        // skin is never one colour: blotches a finger wide, redder where they are darker
        float kitBlotch = ( texture2D( kitDetail, vMapUv * 6.0 ).b - 0.5 ) * kitSkin;
        diffuseColor.rgb *= 1.0 + kitBlotch * vec3( 0.12, 0.22, 0.2 );
        diffuseColor.rgb *= 1.0 - 0.22 * kitWet * kitSkin;
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        vec4 kitD = texture2D( kitDetail, vMapUv * 30.0 );
        roughnessFactor = roughness * kitOrm.g * ( 1.0 + ( kitD.b - 0.5 ) * 0.7 * kitSkin );
        roughnessFactor = mix( roughnessFactor, 0.5, kitHair );
        // rain sits on skin in beads, it does not glaze it
        roughnessFactor *= 1.0 - 0.2 * kitWet * kitSkin;
        roughnessFactor = mix( roughnessFactor, min( 1.0, roughnessFactor * 1.12 ), kitSkin );
        if ( kitEye > 0.5 ) roughnessFactor = 0.075;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        if ( kitEye < 0.5 ) {
          vec2 pores = ( texture2D( kitDetail, vMapUv * 30.0 ).rg - 0.5 ) * 0.5 + ( texture2D( kitDetail, vMapUv * 11.0 + 0.37 ).rg - 0.5 ) * 0.28;
          normal = normalize( normal + tbn * vec3( pores * kitSkin, 0.0 ) );
          float kitShade;
          float kitH = kitCreaseHeight( vFace, kitShade ) * kitSkin;
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
          vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
          float det = dot( sx, r1 );
          normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( kitH ) * r1 + dFdy( kitH ) * r2 ) );
          kitAO *= kitShade;
        }
        #endif
      `)
      // one small catch of light on each wet eye, from high and to the side of the lens
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if ( kitEye > 0.5 ) {
          float kitCatch = dot( reflect( - normalize( vViewPosition ), normalize( vNormal ) ), vec3( -0.34, 0.33, 0.88 ) );
          totalEmissiveRadiance += vec3( 0.55, 0.6, 0.66 ) * smoothstep( 0.982, 0.996, kitCatch ) * kitAO;
        }
      `)
      // the eyeball is one smooth wet dome: its own normal, whatever the map says
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nif ( kitEye > 0.5 ) normal = normalize( vNormal ) * faceDirection;')
    else if (body) f = f
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec4 kitOrm = texture2D( roughnessMap, vRoughnessMapUv );
        float kitId = floor( kitOrm.r * 5.0 + 0.5 );   // 0 skin 1 wool 2 cotton 3 oilskin 4 leather 5 tape
        kitSkin = 1.0 - step( 0.5, kitId );
        kitShift = texture2D( kitDetail, vMapUv * 7.0 ).b;
        vec4 kitBroad = texture2D( kitDetail, vMapUv * 2.3 );
        float kitFine = texture2D( kitDetail, vMapUv * 26.0 ).b;
        // wool is flecked and felted; waxed cloth blotches; leather is scuffed pale on its high spots
        if ( kitId == 1.0 ) diffuseColor.rgb *= 0.72 + 0.56 * kitFine + 0.2 * ( kitBroad.a - 0.5 );
        else if ( kitId == 2.0 ) diffuseColor.rgb *= 0.82 + 0.36 * kitFine + 0.22 * ( kitBroad.a - 0.5 );
        else if ( kitId > 0.5 && kitId < 5.0 ) diffuseColor.rgb *= 0.9 + 0.2 * kitFine + 0.22 * ( kitBroad.a - 0.5 );
        diffuseColor.rgb *= 1.0 - kitWet * ( kitId == 3.0 ? 0.12 : 0.3 ) * ( 1.0 - kitSkin );
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = roughness * kitOrm.g;
        roughnessFactor += ( kitBroad.b - 0.5 ) * ( kitId == 4.0 ? 0.3 : 0.14 );
        // waxed cloth is never one gloss: worn and creased patches go matte, or it reads as latex
        if ( kitId == 3.0 ) roughnessFactor = kitOrm.g * 1.35 + ( kitBroad.b - 0.5 ) * 0.34 + ( kitFine - 0.5 ) * 0.22;
        roughnessFactor = clamp( roughnessFactor * ( 1.0 - kitWet * ( kitId == 1.0 ? 0.18 : kitId == 3.0 ? 0.25 : 0.4 ) ), 0.08, 1.0 );
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        {
          // one turn of the body layout is about 1.7 m: a thread every 2 mm on cotton and canvas
          float rep = kitId == 4.0 ? 9.0 : kitId == 0.0 ? 30.0 : kitId == 3.0 ? 22.0 : kitId == 2.0 ? 24.0 : 34.0;
          float amp = kitId == 1.0 ? 1.5 : kitId == 2.0 ? 1.2 : kitId == 4.0 ? 0.7 : kitId == 3.0 ? 0.35 : 0.35;
          vec2 weave = ( texture2D( kitDetail, vMapUv * rep ).rg - 0.5 ) * amp;
          normal = normalize( normal + tbn * vec3( weave, 0.0 ) );
        }
        #endif
      `)
      .replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
        #ifdef USE_SHEEN
          material.sheenColor = diffuseColor.rgb * ( kitId == 1.0 ? 0.55 : kitId == 2.0 ? 0.12 : 0.0 ) + ( kitId == 1.0 ? 0.012 : 0.0 );
          material.sheenRoughness = 0.55;
        #endif
        #ifdef USE_RETROREFLECTION
          material.retroreflectivity = kitId == 5.0 ? 1.0 : 0.0;
          if ( kitId == 5.0 ) { material.specularColor = vec3( 0.85 ); material.specularColorBlended = vec3( 0.85 ); }
        #endif
      `)
    else f = f // hair cards
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        kitHair = 1.0;
        KIT_LASH
        kitShift = texture2D( kitDetail, vMapUv * vec2( 46.0, 3.0 ) ).b;
      `)
      .replace('KIT_LASH', cards ? 'kitHair = 1.0 - vLash; diffuseColor.a *= 1.0 - 0.65 * vLash; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.028, 0.02 ), vLash * 0.6 ); diffuseColor.a *= 1.0 - vFade;' : '')
      // keep thin strands alive in the distance and soft against MSAA
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp( diffuseColor.a * ( 1.0 + 0.25 * min( fwidth( vMapUv.x ) * 1024.0, 4.0 ) ), 0.0, 1.0 );\n#include <alphatest_fragment>')
    shader.fragmentShader = f
  }
  material.customProgramCacheKey = () => head ? 'kit-head' : body ? 'kit-body' : cards ? 'kit-hair' : 'kit-strand'
}

/** Replace a loaded person's glTF materials. `wet` is the shared { value } uniform for rain. `loose`: this head was
 *  drawn for the loose-hair ribbons (cast.json "hair"); over modelled hair they only read as scattered wire. */
export function dress(model, wet = { value: 0 }, age = 40, loose = true, temple = false) {
  const made = new Map()
  model.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.eyeKit) return
    const src = mesh.material, name = src.name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false // the bind-pose sphere does not follow the skeleton
    const head = name === 'head' && !!src.roughnessMap, body = name === 'body' && !!src.roughnessMap, hair = name === 'hair' || name === 'strand'
    if (head) headAttributes(mesh)
    if (name === 'hair') lashAttribute(mesh)
    if (name === 'hair' && temple) softTemple(mesh)
    // hair cards lie millimetres apart and shadow each other into black strips: they cast, they do not receive
    if (hair) mesh.receiveShadow = false
    if (name === 'strand') mesh.visible = loose
    let m = made.get(name)
    if (!m) {
      m = head || body || hair ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial()
      THREE.MeshStandardMaterial.prototype.copy.call(m, src)
      m.name = name
      if (head || body || hair) m.defines = { STANDARD: '', PHYSICAL: '' }
      m.metalness = 0
      if (m.metalnessMap) m.metalnessMap = null
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8
      if (head) { m.specularIntensity = .7; m.normalScale.multiplyScalar(1.1) }
      if (body) { m.sheen = 1; m.sheenColor.setScalar(.001); m.retroreflectivity = .001; m.specularIntensity = .6 }
      if (name === 'strand') { m.side = THREE.DoubleSide; m.specularIntensity = .25; m.color.setScalar(.8) }
      else if (hair) { m.alphaTest = .16; m.alphaToCoverage = true; m.transparent = false; m.side = THREE.DoubleSide; m.specularIntensity = .25 }
      if (name === 'cap') { m.roughness = .72; m.side = THREE.DoubleSide }
      if (name === 'knit' || name === 'scarf' || name === 'hood') {
        m.roughness = name === 'hood' ? .7 : .95
        m.side = THREE.DoubleSide
      }
      if (head || body || hair) patch(m, { kitDetail: { value: detailTexture() }, kitWet: wet, kitCrease: { value: head ? creaseIndices(mesh) : [] }, kitAge: { value: clamp((age - 12) / 50, .45, 1) } }, head, body, name === 'hair')
      made.set(name, m)
    }
    mesh.material = m
  })
  trimStrays(model)
  return [...made.values()]
}
