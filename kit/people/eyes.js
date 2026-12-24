// eyes.js: eyes, lids, lashes, brows and tears for every head in the cast, built from the loaded GLB.
// All Rocketbox heads share one UV layout, so every place on a face is named once, in texture coordinates, and
// found on the close-up head by looking it up. Nothing here is per person except colour, sex and age.
//   fitFace(scene, spec)  once per loaded GLB, after dress(): swaps the parts in
//   liveFace(model)       once per created person: lid shading that follows the lids, pupils, tears
import * as THREE from 'three'
import { toMetres } from './materials.js'

const V = THREE.Vector3
const { clamp, lerp, smoothstep } = THREE.MathUtils

// ---------------------------------------------------------------- where things are on the shared head layout
// (u, v from the top), the person's left side (u > .5); the right side mirrors u.
const LID_UP = [[.5452, .2825], [.5509, .2791], [.5579, .2758], [.5661, .2747], [.5777, .2747], [.585, .2805], [.593, .2851]]
const LID_LO = [[.5452, .2825], [.5511, .2868], [.5575, .2902], [.5629, .2922], [.5724, .2936], [.5801, .2928], [.5863, .2909], [.593, .2851]]
const OUT_UP = [[.5412, .282], [.5479, .278], [.5552, .2741], [.5665, .2716], [.5777, .2718], [.5871, .2764], [.595, .2843]]
const OUT_LO = [[.5443, .2894], [.5502, .2945], [.56, .2979], [.5721, .2994], [.5825, .2979], [.5885, .2957], [.5945, .2878]]
const BROW = [[.5195, .2565], [.531, .2492], [.548, .2442], [.566, .2425], [.583, .2455], [.602, .2545]]
const CHEEK = [[.5575, .2925], [.556, .308], [.559, .325], [.5555, .345], [.557, .366], [.548, .39], [.546, .41], [.538, .436]]
const EYEBALL = uv => uv.x > .19 && uv.x < .34 && uv.y > .86
const MOUTH_BAG = uv => uv.x < .19 && uv.y > .57
const R_EYE = .0146, R_CORNEA = .0084, LIMBUS = .0059
const Z_LIMBUS = Math.sqrt(R_EYE ** 2 - LIMBUS ** 2), Z_CORNEA = Z_LIMBUS - Math.sqrt(R_CORNEA ** 2 - LIMBUS ** 2), Z_IRIS = R_EYE + R_CORNEA * 0 + (Z_CORNEA + R_CORNEA - R_EYE) - .0033

let seed = 7
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
const jit = a => (rand() * 2 - 1) * a

// ---------------------------------------------------------------- reading the head
// Everything here works in metres, so each mesh is read through toMetres.
function reader(mesh) {
  const g = mesh.geometry, at = g.attributes
  const map = mesh.material.map
  map?.updateMatrix()
  const n = at.position.count, pos = [], uv = [], nor = []
  const metres = toMetres(mesh), normal = new THREE.Matrix3().getNormalMatrix(metres), linear = new THREE.Matrix3().setFromMatrix4(metres)
  for (let i = 0; i < n; i++) {
    pos.push(new V().fromBufferAttribute(at.position, i).applyMatrix4(metres))
    nor.push(new V().fromBufferAttribute(at.normal, i).applyMatrix3(normal).normalize())
    const t = new THREE.Vector2().fromBufferAttribute(at.uv, i)
    if (map) t.applyMatrix3(map.matrix)
    uv.push(t)
  }
  const morphs = g.morphAttributes.position ?? []
  const delta = (i, m) => new V().fromBufferAttribute(morphs[m], i).applyMatrix3(linear)
  return { mesh, metres, pos, uv, nor, morphs, delta, index: Array.from(g.index.array) }
}

/** A point on the head at a texture coordinate: position, normal, how it moves with every face shape and bone. */
function sample(H, u, v) {
  let best = null, score = Infinity
  const ix = H.index
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], A = H.uv[a], B = H.uv[b], C = H.uv[c]
    if (Math.abs(A.x - u) > .1 || Math.abs(A.y - v) > .1) continue
    const d = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y)
    if (Math.abs(d) < 1e-12) continue
    let w0 = ((B.y - C.y) * (u - C.x) + (C.x - B.x) * (v - C.y)) / d
    let w1 = ((C.y - A.y) * (u - C.x) + (A.x - C.x) * (v - C.y)) / d
    let w2 = 1 - w0 - w1
    const out = Math.max(0, -w0, -w1, -w2)
    if (out < score) {
      w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2)
      const s = w0 + w1 + w2
      score = out
      best = { v: [a, b, c], w: [w0 / s, w1 / s, w2 / s] }
      if (!out) break
    }
  }
  const mix = f => best.v.reduce((o, i, k) => o.addScaledVector(f(i), best.w[k]), new V())
  return {
    p: mix(i => H.pos[i]), n: mix(i => H.nor[i]).normalize(),
    d: H.morphs.map((_, m) => mix(i => H.delta(i, m))),
    from: best.v[best.w.indexOf(Math.max(...best.w))],
  }
}

const mixSample = (a, b, t) => ({
  p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(),
  d: a.d.map((d, m) => d.clone().lerp(b.d[m], t)), from: t < .5 ? a.from : b.from,
})
/** Smooth curve through samples, 0..1. */
function along(points, t) {
  const n = points.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x))
  return mixSample(points[i], points[i + 1], x - i)
}
const curve = (H, uvs, side) => uvs.map(([u, v]) => sample(H, side > 0 ? u : 1 - u, v))

// ---------------------------------------------------------------- building new parts that move with the head
class Part {
  constructor(H) { this.H = H; this.p = []; this.c = []; this.i = []; this.from = []; this.d = H.morphs.map(() => []) }
  vertex(s, offset, colour, extra) {
    const p = offset ? s.p.clone().add(offset) : s.p
    this.p.push(p.x, p.y, p.z); this.c.push(colour.r, colour.g, colour.b); this.from.push(s.from)
    for (let m = 0; m < this.d.length; m++) {
      const e = extra?.[m]
      this.d[m].push(s.d[m].x + (e?.x ?? 0), s.d[m].y + (e?.y ?? 0), s.d[m].z + (e?.z ?? 0))
    }
    return this.from.length - 1
  }
  quad(a, b, c, d) { this.i.push(a, b, d, b, c, d) }
  /** rows of samples+offsets become a surface */
  sheet(rows, colour) {
    const ids = rows.map((r, j) => r.map((q, i) => this.vertex(q[0], q[1], typeof colour === 'function' ? colour(i / (r.length - 1), j / (rows.length - 1)) : colour)))
    for (let j = 0; j + 1 < ids.length; j++) for (let i = 0; i + 1 < ids[j].length; i++) this.quad(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i])
    return ids
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry(), src = this.H.mesh.geometry.attributes
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    const si = [], sw = []
    for (const v of this.from) for (let k = 0; k < 4; k++) { si.push(src.skinIndex.getComponent(v, k)); sw.push(src.skinWeight.getComponent(v, k)) }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const names = Object.entries(this.H.mesh.morphTargetDictionary ?? {}).sort((a, b) => a[1] - b[1]).map(e => e[0])
    const kept = [], dict = {}
    this.d.forEach((d, m) => { if (d.some(x => Math.abs(x) > 3e-5)) { dict[names[m]] = kept.length; kept.push(new THREE.Float32BufferAttribute(d, 3)) } })
    if (kept.length) { g.morphAttributes.position = kept; g.morphTargetsRelative = true }
    const mesh = new THREE.SkinnedMesh(g, material)
    mesh.name = name
    mesh.bind(this.H.mesh.skeleton, this.H.mesh.bindMatrix.clone().multiply(this.H.metres.clone().invert()))
    mesh.frustumCulled = false
    if (kept.length) { mesh.morphTargetDictionary = dict; mesh.morphTargetInfluences = kept.map(() => 0) }
    mesh.userData.eyeKit = name
    this.H.mesh.parent.add(mesh)
    return mesh
  }
}

// ---------------------------------------------------------------- textures drawn once for the whole cast
let shared
function textures() {
  if (shared) return shared
  const noise = (nx, ny, W, H) => {
    const g = Float32Array.from({ length: nx * ny }, rand)
    return (x, y) => {
      const u = x / W * nx, v = y / H * ny, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j
      const at = (a, b) => g[((b % ny + ny) % ny) * nx + (a % nx + nx) % nx]
      return lerp(lerp(at(i, j), at(i + 1, j), fu), lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv)
    }
  }
  // iris, unrolled: x = angle, y = pupil edge to limbus. R fibres, G collarette warmth, B crypts
  seed = 41
  const W = 512, H = 128, iris = new Uint8Array(W * H * 4)
  const f1 = noise(150, 6, W, H), f2 = noise(70, 11, W, H), f3 = noise(260, 20, W, H), blot = noise(30, 7, W, H), wav = noise(40, 8, W, H), cr = noise(46, 9, W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = y / H, wx = x + (wav(x, y) - .5) * 16
    const fibre = clamp(.5 + (f1(wx, y) - .5) * 1.0 + (f2(wx, y) - .5) * .7 + (f3(wx, y) - .5) * .5 + (blot(x, y) - .5) * .5, 0, 1)
    const collar = clamp(1 - Math.abs(r - .3 - (wav(x, 3) - .5) * .25) * 4.5, 0, 1)
    const crypt = smoothstep(cr(wx, y), .66, .86) * smoothstep(r, .2, .45) * (1 - smoothstep(r, .72, .9))
    iris.set([fibre * 255, collar * 255, crypt * 255, 255], (y * W + x) * 4)
  }
  const irisTex = new THREE.DataTexture(iris, W, H)
  irisTex.wrapS = THREE.RepeatWrapping
  irisTex.magFilter = THREE.LinearFilter; irisTex.minFilter = THREE.LinearMipmapLinearFilter; irisTex.generateMipmaps = true
  irisTex.needsUpdate = true
  // white of the eye, seen from the front: grey-pink with fine veins running in from the corners
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')
  g.fillStyle = 'rgb(176,168,164)'; g.fillRect(0, 0, S, S)
  const corner = g.createRadialGradient(S / 2, S / 2, S * .16, S / 2, S / 2, S * .48)
  corner.addColorStop(0, 'rgba(150,120,112,0)'); corner.addColorStop(1, 'rgba(140,88,80,.75)')
  g.fillStyle = corner; g.fillRect(0, 0, S, S)
  seed = 77
  const vein = (x, y, a, w, len, alpha) => {
    for (let s = 0; s < len; s++) {
      const nx = x + Math.cos(a) * 5, ny = y + Math.sin(a) * 5
      g.strokeStyle = `rgba(132,52,48,${alpha * (1 - s / len * .7)})`; g.lineWidth = w * (1 - s / len * .7)
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke()
      x = nx; y = ny; a += jit(.55)
      a += (Math.atan2(S / 2 - y, S / 2 - x) - a) * .06
      if (rand() < .08 && w > .8) vein(x, y, a + jit(1.1), w * .55, len * .5, alpha * .8)
    }
  }
  for (let k = 0; k < 46; k++) {
    const left = k % 2, a = (left ? Math.PI : 0) + jit(1.15), x = S / 2 + Math.cos(a) * S * .47, y = S / 2 + Math.sin(a) * S * .47
    vein(x, y, a + Math.PI + jit(.4), .6 + rand() * 1.5, 12 + rand() * 18, .18 + rand() * .32)
  }
  const sclera = new THREE.CanvasTexture(c)
  sclera.colorSpace = THREE.SRGBColorSpace; sclera.flipY = false; sclera.anisotropy = 4
  // on the head's own layout: R painted lash line to remove, G painted brow to thin, B wet inner lip
  const M = 1024, m = document.createElement('canvas'); m.width = m.height = M
  const k = m.getContext('2d')
  k.fillStyle = '#000'; k.fillRect(0, 0, M, M)
  k.globalCompositeOperation = 'lighter'
  k.lineCap = k.lineJoin = 'round'
  const stroke = (pts, colour, width, blur) => {
    for (const mirror of [false, true]) {
      k.filter = `blur(${blur}px)`; k.strokeStyle = colour; k.lineWidth = width * M
      k.beginPath(); pts.forEach(([u, v], i) => k[i ? 'lineTo' : 'moveTo']((mirror ? 1 - u : u) * M, v * M)); k.stroke()
    }
  }
  stroke(LID_UP.map(([u, v]) => [u, v - .0022]), '#f00', .0062, 2)
  stroke(LID_LO.map(([u, v]) => [u, v + .0022]), '#900', .005, 2)
  stroke(BROW, '#0b0', .0145, 4)
  stroke([[.5, .4065], [.522, .4055], [.546, .409]], '#00f', .006, 3)
  const mask = new THREE.CanvasTexture(m)
  mask.flipY = false
  return (shared = { irisTex, sclera, mask })
}

// lamps behind the head have no shadows of their own: they must not light the inside of a mouth or a socket
const noBacklight = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
    THREE.ShaderChunk.lights_physical_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
      'float dotNL = saturate( dot( geometryNormal, directLight.direction ) ) * smoothstep( -0.25, 0.35, dot( geometryViewDir, directLight.direction ) );'))
}

// Skin keeps this much of a light it is shadowed from (kitSoft, materials.js). The ball in its socket keeps the same:
// without it a face in shade read as dim skin round two black holes.
const eyeShade = () => THREE.ShaderChunk.lights_fragment_begin.replace(/\? (get\w*Shadow\([^;]*\)) : 1\.0;/g,
  '? mix( vec3( $1 ), vec3( 1.0 ), vec3( 0.4, 0.22, 0.14 ) ) : vec3( 1.0 );')

// ---------------------------------------------------------------- the eyeball
function eyeGeometry() {
  const pts = []
  const th0 = Math.asin(LIMBUS / R_EYE), ph0 = Math.asin(LIMBUS / R_CORNEA)
  for (let i = 0; i <= 14; i++) { const a = ph0 * i / 14; pts.push([R_CORNEA * Math.sin(a), Z_CORNEA + R_CORNEA * Math.cos(a)]) }
  for (let i = 1; i <= 22; i++) { const a = th0 + (1.9 - th0) * i / 22; pts.push([R_EYE * Math.sin(a), R_EYE * Math.cos(a)]) }
  const g = new THREE.LatheGeometry(pts.reverse().map(([r, z]) => new THREE.Vector2(r, z)), 48)
  g.rotateX(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

function eyeMaterial(colour, dim = .8) {
  const { irisTex, sclera } = textures()
  const u = {
    eIris: { value: irisTex }, eSclera: { value: sclera }, eColour: { value: new THREE.Color(colour) }, eDim: { value: dim },
    ePupil: { value: .36 }, eUp: { value: new V(.0034, 0, -28) }, eLo: { value: new V(-.0044, 0, 22) }, eWet: { value: 0 },
  }
  const m = new THREE.MeshPhysicalMaterial({ roughness: .045, metalness: 0, specularIntensity: 1, ior: 1.376 })
  m.onBeforeCompile = shader => {
    noBacklight(shader)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', eyeShade())
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 eP; varying vec3 eCam;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\neP = position; eCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        uniform sampler2D eIris; uniform sampler2D eSclera; uniform vec3 eColour; uniform float ePupil; uniform vec3 eUp; uniform vec3 eLo; uniform float eWet; uniform float eDim;
        varying vec3 eP; varying vec3 eCam;
        float eOpen = 1.0, eCornea = 0.0, eUnderUp = 1.0;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          float rs = length( eP.xy ) / ${LIMBUS.toFixed(5)};
          eCornea = 1.0 - smoothstep( 0.93, 1.06, rs );
          vec3 white = texture2D( eSclera, eP.xy / ${(R_EYE * 2).toFixed(5)} + 0.5 ).rgb * 0.92;
          // the limbus is a soft dark band, not a line
          white *= mix( vec3( 1.0 ), vec3( 0.55, 0.51, 0.49 ), 1.0 - smoothstep( 0.95, 1.4, rs ) );
          vec3 col = white;
          if ( rs < 1.08 && eP.z > 0.0 ) {
            vec3 N = normalize( eP - vec3( 0.0, 0.0, ${Z_CORNEA.toFixed(5)} ) );
            vec3 T = refract( normalize( eP - eCam ), N, 1.0 / 1.376 );
            vec3 hit = eP + T * ( ( ${Z_IRIS.toFixed(5)} - eP.z ) / min( T.z, -0.15 ) );
            float r = length( hit.xy ) / ${(LIMBUS * 1.01).toFixed(5)};
            float pr = clamp( ( r - ePupil ) / ( 1.0 - ePupil ), 0.0, 1.0 );
            float ang = atan( hit.y, hit.x ) / 6.28318 + 0.5;
            vec3 t = texture2D( eIris, vec2( ang, pr ) ).rgb;
            vec3 base = eColour * ( 0.22 + 1.5 * t.r * t.r );
            vec3 warm = mix( eColour, vec3( 0.2, 0.11, 0.035 ), 0.45 ) * ( 0.4 + 1.5 * t.r );
            vec3 iris = mix( base, warm, t.g * 0.8 ) * ( 1.0 - 0.6 * t.b );
            // light gathered by the cornea pools on the lower half of the iris
            iris *= 1.15 + 0.55 * clamp( -hit.y / ${LIMBUS.toFixed(5)}, -0.5, 1.0 );
            iris *= 1.0 - 0.82 * smoothstep( 0.7, 1.0, r );                       // limbal ring
            iris *= 1.0 - 0.35 * ( 1.0 - smoothstep( 0.0, 0.12, pr ) );           // pupil ruff
            float pupil = 1.0 - smoothstep( ePupil - 0.025, ePupil + 0.025, r );
            iris = mix( iris, vec3( 0.004, 0.003, 0.003 ), pupil );
            col = mix( iris, white * 0.5, smoothstep( 0.93, 1.14, rs ) );
          }
          // lids: how far this point is inside the opening, from the two lid edges as they are now
          float x = eP.x;
          float du = ( eUp.x + eUp.y * x + eUp.z * x * x ) - eP.y;
          float dl = eP.y - ( eLo.x + eLo.y * x + eLo.z * x * x );
          eUnderUp = smoothstep( -0.0002, 0.0042, du );
          eOpen = ( 0.62 + 0.38 * eUnderUp ) * ( 0.55 + 0.45 * smoothstep( -0.0002, 0.0016, dl ) );
          // corners sit deeper in the socket
          eOpen *= 1.0 - 0.2 * smoothstep( 0.006, 0.0135, abs( x ) );
          diffuseColor.rgb = col * eOpen * eDim;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( 0.2, 0.27, eCornea ) * ( 1.0 - 0.3 * eWet );`)
      // reflections are blocked by the lids: only what the opening can see is mirrored
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
        float eBlock = smoothstep( 0.02, 0.6, eUnderUp );
        reflectedLight.directSpecular *= eBlock * ( 0.35 + 0.65 * eCornea );
        reflectedLight.indirectSpecular *= eBlock * eOpen * ( 0.3 + 3.4 * eCornea );
        reflectedLight.indirectDiffuse *= eOpen;`)
  }
  m.customProgramCacheKey = () => 'kit-eyeball'
  m.eye = u
  return m
}

// ---------------------------------------------------------------- the head's own shader, a little more
function patchHead(material, grey = 0) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material)
  const { mask } = textures()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.fMask = { value: mask }
    shader.uniforms.fBrow = { value: .2 + .55 * grey }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDeep;\nvarying float vDeep;\nattribute float aLid;\nvarying float vLid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = aDeep;\nvLid = aLid;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D fMask;\nuniform float fBrow;\nvarying float vDeep;\nvarying float vLid;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        vec3 fm = texture2D( fMask, vMapUv ).rgb;
        if ( fm.r > 0.0 ) {
          vec3 skin = texture2D( map, vMapUv + vec2( 0.0, vMapUv.y < 0.2835 ? -0.0085 : 0.0095 ) ).rgb;
          diffuseColor.rgb = mix( diffuseColor.rgb, max( diffuseColor.rgb, skin * 0.95 ), fm.r );
        }
        if ( fm.g > 0.0 ) {
          vec3 skin = texture2D( map, vMapUv + vec2( 0.0, -0.019 ) ).rgb;
          diffuseColor.rgb = mix( diffuseColor.rgb, max( diffuseColor.rgb, skin * 0.9 ), fm.g * fBrow );
        }
        // the upper lid: the head paints it on a sliver of texture that a shut eye stretches into streaks, so it takes
        // plain skin instead, with its fold and the dark line the lashes grow from
        if ( vLid > 0.02 ) {
          // (from the top of the cheek: nearer the eye these heads are painted as dark as a socket, or with the eye itself)
          vec3 under = textureLod( map, vec2( vMapUv.x, 0.322 ), 4.5 ).rgb;
          diffuseColor.rgb = mix( diffuseColor.rgb, under * vec3( 0.9, 0.82, 0.81 ), smoothstep( 0.2, 0.46, vLid ) * 0.82 );
          diffuseColor.rgb *= 1.0 - vec3( 0.3, 0.38, 0.4 ) * exp( - pow( ( vLid - 0.42 ) / 0.055, 2.0 ) );
          diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.55, 0.45, 0.42 ), smoothstep( 0.91, 0.985, vLid ) );
        }`)
      // its pores and roughness are stretched the same way: a lid is smooth
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize( mix( normal, nonPerturbedNormal, smoothstep( 0.15, 0.45, vLid ) * 0.85 ) );`)
      .replace('#include <lights_physical_fragment>', `
        roughnessFactor = mix( roughnessFactor, 0.55, smoothstep( 0.15, 0.45, vLid ) * 0.85 );
        // the socket's shade was measured with the eye open: a lid that has come down over it stands in the light
        kitAO = mix( kitAO, 1.0, smoothstep( 0.15, 0.45, vLid ) * 0.85 );
        roughnessFactor = mix( roughnessFactor, 0.14, fm.b * 0.85 );
        diffuseColor.rgb *= vDeep;
        #include <lights_physical_fragment>
        material.specularColorBlended *= vDeep; material.specularF90 *= vDeep;`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= vDeep;\n// a little light always finds the tongue\ntotalEmissiveRadiance += diffuseColor.rgb * max( vDeep - 1.0, 0.0 ) * 0.4;')
  }
  material.customProgramCacheKey = () => key() + '-face'
}

// ---------------------------------------------------------------- lashes and brows
// flip: per blink shape, how far this hair turns over as its lid closes (0 none, 1 fully)
function strand(part, root, dirs, length, width, colour, across, flip) {
  const pts = [new V()]
  const seg = dirs.length
  for (let k = 0; k < seg; k++) pts.push(pts[k].clone().addScaledVector(dirs[k], length / seg))
  let prev = null
  for (let k = 0; k <= seg; k++) {
    const w = width * (1 - .88 * (k / seg) ** 1.5)
    // a lash curls up on an open eye and sweeps down over the lower lid on a shut one
    const extra = flip?.map(f => f ? new V(0, -1.8 * f * pts[k].y, 0) : undefined)
    const a = part.vertex(root, pts[k].clone().addScaledVector(across, -w / 2), colour, extra)
    const b = part.vertex(root, pts[k].clone().addScaledVector(across, w / 2), colour, extra)
    if (prev) part.quad(prev[0], prev[1], b, a)
    prev = [a, b]
  }
}

function lashes(part, H, side, centre, spec, colour) {
  const male = spec.sex === 'm', age = spec.age ?? 30
  const thin = age > 60 ? .7 : 1
  const blinkAt = new Set(Object.entries(H.mesh.morphTargetDictionary ?? {}).filter(([n]) => /eyeBlink/i.test(n)).map(e => e[1]))
  for (const [inner, outer, upper] of [[LID_UP, OUT_UP, true], [LID_LO, OUT_LO, false]]) {
    const a = curve(H, inner, side), b = curve(H, outer, side)
    const count = Math.round((upper ? (male ? 150 : 200) : (male ? 48 : 68)) * thin)
    for (let i = 0; i < count; i++) {
      const t = .07 + .9 * (i + .5 + jit(.8)) / count
      const root = mixSample(along(a, t), along(b, t), (upper ? .22 : .16) + rand() * .12)
      const out = root.p.clone().sub(centre).normalize()
      const sideways = new V(side * (t - .45) * 1.1 + jit(.2) + .22 * Math.sin(t * 61), 0, 0)   // hairs lean into clumps
      const up = new V(0, upper ? 1 : -1, 0)
      const d0 = out.clone().addScaledVector(up, upper ? -.12 : .25).add(sideways).normalize()
      const d1 = out.clone().addScaledVector(up, upper ? .3 : .55).add(sideways).normalize()
      const d2 = out.clone().addScaledVector(up, upper ? .95 : .8).add(sideways).normalize()
      const taper = .55 + .45 * Math.sin(Math.PI * clamp(t * .85 + .12, 0, 1))
      const length = (upper ? (male ? .0072 : .0090) : (male ? .0036 : .0050)) * taper * (.75 + rand() * .45)
      const across = new V().crossVectors(d1, up).normalize()
      const flip = upper ? root.d.map((d, m) => blinkAt.has(m) ? clamp(-d.y / .004, 0, 1) : 0) : undefined
      strand(part, root, [d0, d1, d2], length, (upper ? .00027 : .00018) * (.55 + rand() * .9), colour, across, flip)
    }
  }
}

// Brows: a thin card on the skin over each brow, its hairs drawn once into a picture. Hairs this fine drawn as
// geometry are narrower than a pixel and break into dots; a mipmapped picture of them blurs the way hair does.
const browPictures = new Map()
function browPicture(male, old) {
  const key = `${male}${old}`
  if (browPictures.has(key)) return browPictures.get(key)
  const W = 1024, Hh = 256, c = document.createElement('canvas'); c.width = W; c.height = Hh
  const g = c.getContext('2d'), px = W / .088   // pixels per unit of the head's texture along the brow
  seed = male ? (old ? 131 : 117) : (old ? 209 : 223)
  const count = male ? 640 : 500
  for (let i = 0; i < count; i++) {
    const t = rand() ** .95, s = rand() + rand() - 1
    const taper = smoothstep(t, -.02, .3) * (1 - .65 * smoothstep(t, .62, 1))
    const x = t * W * .94 + W * .02 + (t < .2 ? jit(14) : 0), y = Hh / 2 - s * Hh * .34 * Math.max(.42, taper)
    // inner hairs stand up, the body sweeps out, top hairs tip down and bottom hairs tip up to meet
    const rise = (t < .16 ? 1.5 - t * 5 : t < .65 ? .38 - s * .7 : -.25 - s * .3) + jit(old ? .7 : .28)
    const angle = Math.atan(rise), after = angle * .6
    const length = (male ? .0068 : .0056) / .62 * px * (.5 + rand() * .75) * (old && rand() < .08 ? 1.8 : 1) * lerp(.55, 1, smoothstep(t, 0, .22))
    const mx = x + Math.cos(angle) * length * .55, my = y - Math.sin(angle) * length * .55
    const tx = mx + Math.cos(after) * length * .45, ty = my - Math.sin(after) * length * .45
    const w = (male ? 2.3 : 1.9) * (old ? 1.2 : 1) * (.75 + rand() * .55), nx = Math.sin(angle) * w, ny = Math.cos(angle) * w
    // every hair its own shade, or the brow is a smear of one grey
    const shade = old && rand() < .3 ? 255 : 120 + rand() * 120 | 0
    g.fillStyle = `rgba(${shade},${shade},${shade},${(.38 + rand() * .5) * lerp(.55, 1, taper) * (1 - .65 * smoothstep(t, .66, 1)) * (old ? .85 : .86)})`
    g.beginPath()
    g.moveTo(x - nx, y - ny); g.quadraticCurveTo(mx - nx * .7, my - ny * .7, tx, ty); g.quadraticCurveTo(mx + nx * .7, my + ny * .7, x + nx, y + ny)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.flipY = false; t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  browPictures.set(key, t)
  return t
}

function brows(H, spec, colour) {
  const male = spec.sex === 'm', half = male ? .0105 : .0082, N = 26, M = 4
  const part = new Part(H), uv = [], spine = []
  for (const side of [1, -1]) {
    const ids = []
    for (let j = 0; j <= M; j++) {
      ids.push([])
      for (let i = 0; i <= N; i++) {
        const x = i / N * (BROW.length - 1), k = Math.min(BROW.length - 2, Math.floor(x))
        const u = lerp(BROW[k][0], BROW[k + 1][0], x - k), v = lerp(BROW[k][1], BROW[k + 1][1], x - k), U = side > 0 ? u : 1 - u
        const q = sample(H, U, v + (j / M * 2 - 1) * half)
        ids[j].push(part.vertex(q, q.n.clone().multiplyScalar(.0007), colour))
        uv.push(i / N, j / M); spine.push(U, v)
      }
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = ids[j][i], b = ids[j][i + 1], c = ids[j + 1][i + 1], d = ids[j + 1][i]
      if (side > 0) part.quad(a, b, c, d); else part.quad(b, a, d, c)
    }
  }
  const material = new THREE.MeshStandardMaterial({ color: colour.clone().multiplyScalar(1.3), map: browPicture(male, (spec.age ?? 30) > 60), transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide })
  material.forceSinglePass = true   // thin cards: no second draw for their backs
  const head = { value: H.mesh.material.map }
  material.onBeforeCompile = s => {
    s.uniforms.bHead = head
    s.uniforms.bMix = { value: .4 * (1 - clamp(spec.grey ?? 0, 0, 1)) }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSpine;\nvarying vec2 vSpine;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpine = aSpine;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D bHead;\nuniform float bMix;\nvarying vec2 vSpine;')
      // the colour of the brow this head was painted with, darkened: red, black or grey as the person is
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix( diffuseColor.rgb, textureLod( bHead, vSpine, 3.0 ).rgb * 0.3, bMix );
        diffuseColor.a = min( 1.0, diffuseColor.a * 1.2 );`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular *= 0.15;')
  }
  material.customProgramCacheKey = () => 'kit-brow'
  const mesh = part.mesh(material, 'brows')
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  mesh.geometry.setAttribute('aSpine', new THREE.Float32BufferAttribute(spine, 2))
  mesh.receiveShadow = true
}

// ---------------------------------------------------------------- the wet margin and the tear duct
function lidWet(part, H, side, centre) {
  const red = new THREE.Color(.3, .14, .12), pale = new THREE.Color(.36, .21, .18), tmp = new THREE.Color()
  // both lid edges have thickness: a shelf from the front of the margin down onto the eyeball, so nothing
  // behind the lids ever shows
  for (const [inner, outer, lower] of [[LID_UP, OUT_UP, false], [LID_LO, OUT_LO, true]]) {
    const a = curve(H, inner, side), b = curve(H, outer, side)
    const rows = [0, 1, 2].map(j => Array.from({ length: 33 }, (_, i) => {
      const t = i / 32, q = mixSample(along(a, t), along(b, t), j === 2 ? .18 : 0)
      const from = q.p.clone().sub(centre)
      const on = from.clone().setLength(R_EYE + .00012)
      const offset = j === 0 ? on.sub(from) : j === 1 ? from.clone().multiplyScalar(-.012) : new V()
      return [q, offset]
    }))
    part.sheet(rows, (i, j) => tmp.copy(red).lerp(pale, lower ? .3 + .7 * j : .15 + .45 * j).multiplyScalar(.6 + .4 * smoothstep(Math.min(i, 1 - i), 0, .22)).clone())
  }
  // flesh in the inner corner, low and matte
  const corner = sample(H, side > 0 ? LID_UP[0][0] : 1 - LID_UP[0][0], LID_UP[0][1])
  const at = corner.p.clone().add(new V(side * .0017, -.0002, 0)).sub(centre).setLength(R_EYE + .0003).add(centre)
  const lat = 9, lon = 12, base = []
  for (let j = 0; j <= lat; j++) {
    const a = j / lat * Math.PI - Math.PI / 2, row = []
    for (let i = 0; i <= lon; i++) {
      const b = i / lon * Math.PI * 2
      row.push([{ ...corner, p: at }, new V(Math.sin(a) * .0022 * side, Math.cos(a) * Math.cos(b) * .00125, Math.cos(a) * Math.sin(b) * .0007)])
    }
    base.push(row)
  }
  part.sheet(base, new THREE.Color(.22, .095, .085))
}

// ---------------------------------------------------------------- tears
function tearMaterial() {
  const u = { tWell: { value: 0 }, tRun: { value: 0 } }
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0c0d0e, roughness: .03, specularIntensity: 1, transparent: true, depthWrite: false, vertexColors: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color;\nuniform float tWell; uniform float tRun;\nvarying vec3 tC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntC = color;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float tWell; uniform float tRun;\nvarying vec3 tC;')
      // color: x = along (0 at the lid), y = across 0..1, z = 0 pooled on the lid, 1 running down the cheek
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        float across = tC.y * 2.0 - 1.0;
        float a = 0.0, wetDark = 0.0, tGlint = 0.0;
        vec3 side = normalize( cross( normal, vec3( 0.0, 1.0, 0.0 ) ) + 0.0001 );
        vec3 upward = normalize( cross( side, normal ) );
        if ( tC.z < 0.5 ) { a = tWell; normal = normalize( normal + upward * across * 0.6 ); }
        else if ( tRun > 0.0 ) {
          // the path is about 70 mm long and the ribbon 2.6 mm wide
          float d = ( tC.x - tRun ) * 70.0, x = across * 1.3 + 0.18 * sin( tC.x * 90.0 );
          vec2 q = vec2( x, d < 0.0 ? d * 0.6 : d ) / 1.15;
          float bead = smoothstep( 1.0, 0.7, length( q ) );
          float trail = step( d, 0.0 ) * smoothstep( 0.55, 0.2, abs( x ) ) * ( 0.45 + 0.55 * smoothstep( -30.0, 0.0, d ) );
          a = max( bead, trail * 0.5 );
          tGlint = bead * pow( max( 1.0 - length( q - vec2( -0.35, -0.35 ) ) * 1.6, 0.0 ), 2.0 ) + 0.06 * trail * smoothstep( 0.3, 0.0, abs( x + 0.15 ) );
          wetDark = max( bead * 0.5, trail );
          normal = normalize( normal + bead * ( side * q.x + upward * q.y ) * 1.1 + ( 1.0 - bead ) * side * x * 0.25 );
        }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        float aa = clamp( a, 0.0, 1.0 );
        gl_FragColor = vec4( outgoingLight * aa + tGlint * 0.35 * ( 0.25 + 3.0 * reflectedLight.directDiffuse + 3.0 * reflectedLight.indirectDiffuse ), max( wetDark * 0.14, aa * 0.1 ) );`)
  }
  m.customProgramCacheKey = () => 'kit-tear'
  m.tear = u
  return m
}
function tears(H, side, centre) {
  const part = new Part(H), col = new THREE.Color()
  const lo = curve(H, LID_LO, side)
  part.sheet([0, 1, 2].map(j => Array.from({ length: 25 }, (_, i) => {
    const q = along(lo, .08 + .84 * i / 24), out = q.p.clone().sub(centre).normalize()
    return [q, new V(0, (j - .4) * .00055, 0).addScaledVector(out, j === 1 ? .0007 : .0001)]
  })), (i, j) => col.setRGB(i, j, 0).clone())
  const path = curve(H, CHEEK, side)
  part.sheet([0, 1, 2, 3, 4].map(j => Array.from({ length: 61 }, (_, i) => {
    const q = along(path, i / 60)
    return [q, new V(side * (j - 2) * .00065, 0, 0).addScaledVector(q.n, .0005 + (j === 2 ? .0003 : 0))]
  })).reduce((rows, r) => (rows.push(r), rows), []), (i, j) => col.setRGB(i, j, 1).clone())
  return part.mesh(tearMaterial(), side > 0 ? 'tearL' : 'tearR')
}

// ---------------------------------------------------------------- putting it together
function openLids(head, amount) {
  const { position } = head.geometry.attributes, morphs = head.geometry.morphAttributes.position
  const blink = Object.entries(head.morphTargetDictionary).filter(([n]) => /eyeBlink/i.test(n)).map(([, i]) => morphs[i])
  const p = new V(), d = new V()
  const out = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    for (const b of blink) p.addScaledVector(d.fromBufferAttribute(b, i), -amount)
    p.toArray(out, i * 3)
  }
  head.geometry.setAttribute('position', new THREE.BufferAttribute(out, 3))
  // the lids now rest higher, so a blink has further to travel
  for (const [n, i] of Object.entries(head.morphTargetDictionary)) {
    if (!/eyeBlink/i.test(n)) continue
    const b = morphs[i], far = new Float32Array(b.count * 3)
    for (let v = 0; v < b.count; v++) d.fromBufferAttribute(b, v).multiplyScalar(1 + amount + .06).toArray(far, v * 3)
    morphs[i] = new THREE.BufferAttribute(far, 3)
  }
}

// how much of an upper lid each point is: 1 at its edge, 0 where a blink no longer moves the skin
function lidWeights(H, head, eyes) {
  const out = new Float32Array(H.pos.length)
  const blinks = Object.entries(head.morphTargetDictionary).filter(([n]) => /eyeBlink/i.test(n)).map(e => e[1])
  for (const e of eyes) {
    const moved = H.pos.map((p, i) => p.distanceTo(e.centre) < .03 && p.y > e.centre.y - .001 ? Math.max(0, ...blinks.map(m => H.delta(i, m).length())) : 0)
    const most = Math.max(...moved)
    if (most) moved.forEach((v, i) => { out[i] = Math.max(out[i], v / most) })
  }
  return out
}

export function fitFace(scene, spec, lod = 'hero') {
  const meshes = []
  scene.traverse(o => o.isSkinnedMesh && meshes.push(o))
  const head = meshes.find(m => m.material.name === 'head' && m.morphTargetDictionary)
  // close-ups only: at play distance the fixed eye shading in materials.js does the job and costs nothing
  if (lod !== 'hero' || !head || !head.material.map) return
  scene.updateMatrixWorld(true)
  openLids(head, spec.age > 55 ? .27 : .09)
  const H = reader(head), bones = head.skeleton.bones
  const eyes = [1, -1].map(side => {
    const i = bones.findIndex(b => new RegExp(`${side > 0 ? 'L' : 'R'}Eye$`).test(b.name))
    return { side, bone: bones[i], centre: new V().setFromMatrixPosition(bones[i].matrixWorld) }
  })

  // out with the painted eyeballs (a few triangles at the mouth corners share their patch of the texture: keep those).
  // The teeth and tongue the head came with stay: rebuilt ones were not clearly better.
  const keep = []
  const inSocket = i => eyes.some(e => H.pos[i].distanceTo(e.centre) < .025)
  for (let t = 0; t < H.index.length; t += 3) {
    const tri = [H.index[t], H.index[t + 1], H.index[t + 2]]
    const all = f => tri.every(i => f(H.uv[i]))
    if (all(EYEBALL) && tri.every(inSocket)) continue
    keep.push(...tri)
  }
  head.geometry.setIndex(keep)
  H.index = keep

  // how much light reaches the inside of the mouth
  const lip = sample(H, .5, .41).p
  const TONGUE = uv => uv.x > .04 && uv.x < .098 && uv.y > .745 && uv.y < .89
  // (necklaces and earrings share these patches of the texture, so only what is near the lips counts)
  const deep = Float32Array.from(H.pos, (p, i) => p.distanceTo(lip) > .07 ? 1 : TONGUE(H.uv[i]) ? 1.3 : MOUTH_BAG(H.uv[i]) ? .16 + .6 * (1 - smoothstep(lip.z - p.z, .01, .045)) : 1)
  head.geometry.setAttribute('aDeep', new THREE.BufferAttribute(deep, 1))
  head.geometry.setAttribute('aLid', new THREE.BufferAttribute(lidWeights(H, head, eyes), 1))
  patchHead(head.material, spec.grey ?? 0)

  // the old lash cards
  for (const m of meshes) {
    if (m.material.name !== 'hair') continue
    const g = m.geometry, metres = toMetres(m), p = new V(), ix = g.index.array, out = []
    const near = i => { p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(metres); return eyes.some(e => p.distanceTo(e.centre) < .03 && p.z > e.centre.z + .004) }
    for (let t = 0; t < ix.length; t += 3) if (!(near(ix[t]) && near(ix[t + 1]) && near(ix[t + 2]))) out.push(ix[t], ix[t + 1], ix[t + 2])
    g.setIndex(out)
    g.attributes.aLash?.array.fill(0)    // the cards are gone: no hair left near the eye is a lash
  }

  const male = spec.sex === 'm', grey = spec.grey ?? 0
  const hair = new THREE.Color(.045, .027, .016).lerp(new THREE.Color(.30, .27, .24), grey * .75)
  const lashColour = hair.clone().multiplyScalar(.6)
  const hairs = new Part(H), wet = new Part(H)
  seed = 9
  for (const e of eyes) {
    lashes(hairs, H, e.side, e.centre, spec, lashColour)
    lidWet(wet, H, e.side, e.centre)
    tears(H, e.side, e.centre)

    const ball = new THREE.Mesh(eyeGeometry(), eyeMaterial(spec.eyes ?? '#6b4a2e', spec.eyeDim ?? ((spec.age ?? 30) > 60 ? .65 : .9)))
    ball.name = e.side > 0 ? 'eyeL' : 'eyeR'
    ball.applyMatrix4(e.bone.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(e.centre.x, e.centre.y, e.centre.z)))
    ball.receiveShadow = true
    ball.frustumCulled = false
    // the lid edges at rest and how each face shape moves them, seen from this eye
    const rel = s => [s.p.clone().sub(e.centre).toArray(), s.d.map(d => d.toArray())]
    const names = Object.entries(head.morphTargetDictionary).sort((a, b) => a[1] - b[1]).map(x => x[0])
    const edge = (uvs, f) => curve(H, uvs, e.side).slice(1, -1).map(rel)
    ball.userData = { eyeKit: ball.name, side: e.side, up: edge(LID_UP), lo: edge(LID_LO), names, rest: e.bone.quaternion.toArray() }
    ball.morphTargetDictionary = head.morphTargetDictionary
    ball.morphTargetInfluences = names.map(() => 0)
    e.bone.add(ball)
  }
  brows(H, spec, hair)
  const hairMesh = hairs.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide, transparent: true, opacity: .66, depthWrite: false, forceSinglePass: true }), 'lashes')
  hairMesh.material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular *= 0.15;')
  }
  hairMesh.material.customProgramCacheKey = () => 'kit-facehair'
  const wetMesh = wet.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .07, specularIntensity: 1, side: THREE.DoubleSide }), 'lidwet')
  wetMesh.receiveShadow = true
}

/** y = a + b x + c x^2 through the points, least squares */
function parabola(points, out) {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0
  for (const p of points) {
    const x = p.x * 100, y = p.y * 100, x2 = x * x
    s0++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; t0 += y; t1 += y * x; t2 += y * x2
  }
  const det = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  const D = det(s0, s1, s2, s1, s2, s3, s2, s3, s4)
  return out.set(det(t0, s1, s2, t1, s2, s3, t2, s3, s4) / D / 100, det(s0, t0, s2, s1, t1, s3, s2, t2, s4) / D, det(s0, s1, t0, s1, s2, t1, s2, s3, t2) / D * 100)
}

export function liveFace(model) {
  const eyes = [], tearsList = [], uniforms = [], wet = []   // held here: a game may swap a mesh's material
  model.traverse(o => {
    if (o.userData.eyeKit?.startsWith('eye')) eyes.push(o)
    if (o.userData.eyeKit?.startsWith('tear')) tearsList.push(o)
  })
  for (const ball of eyes) {
    const data = ball.userData
    ball.material = eyeMaterial(ball.material.eye.eColour.value, ball.material.eye.eDim.value)
    const u = ball.material.eye
    uniforms.push(u)
    const rest = new THREE.Quaternion().fromArray(data.rest), frame = ball.quaternion.clone()
    const q = new THREE.Quaternion(), p = new V()
    const pts = [data.up.map(() => new V()), data.lo.map(() => new V())]
    ball.onBeforeRender = () => {
      // gaze: how far the eye has turned from rest, in the eyeball's own axes
      q.copy(rest).invert().multiply(ball.parent.quaternion)
      q.premultiply(frame.clone().invert()).multiply(frame).invert()
      const inf = ball.morphTargetInfluences
      ;[data.up, data.lo].forEach((edge, k) => edge.forEach(([base, deltas], i) => {
        p.fromArray(base)
        for (let m = 0; m < inf.length; m++) if (inf[m] > .001) { p.x += deltas[m][0] * inf[m]; p.y += deltas[m][1] * inf[m]; p.z += deltas[m][2] * inf[m] }
        pts[k][i].copy(p).applyQuaternion(q)
      }))
      parabola(pts[0], u.eUp.value); parabola(pts[1], u.eLo.value)
    }
  }
  for (const t of tearsList) {       // each person cries alone
    t.material = tearMaterial()
    wet.push([t, t.material.tear])
    t.visible = false
  }
  return {
    /** free the per-person materials */
    dispose() { for (const o of [...eyes, ...tearsList]) o.material.dispose() },
    /** pupils: 0 bright day, 1 deep night */
    dark(v) { for (const u of uniforms) u.ePupil.value = lerp(.28, .5, v) },
    /** well: water standing on the lower lid. run: 0..1, a tear on its way down (side 'L' or 'R') */
    tears(well, run = 0, side = 'L') {
      for (const [t, u] of wet) {
        u.tWell.value = well
        u.tRun.value = t.userData.eyeKit === 'tear' + side ? run : 0
        t.visible = u.tWell.value > 0 || u.tRun.value > 0
      }
      for (const u of uniforms) u.eWet.value = well
    },
  }
}
