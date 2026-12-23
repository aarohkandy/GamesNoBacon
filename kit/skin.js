// skin.js: film close-up faces for kit/humans GLBs (three r187, WebGL2). Scene must cast shadows.
// const face = createFace(model, {wet: .2, age: 0, seed: 1})   model = a SkeletonUtils.clone of the GLB, after it is in the scene.
// face.update(dt, {mood, mouth: 0..1, look: Vector3 (world), still})   AFTER the mixer. Owns morphs, blinks, gaze.
//   moods: neutral grief rain storm tension machine hush warm dawn fear resolve.  Omit look if something else turns eye bones.
// face.lamp(worldVector3)   where the eyes catch the light (kept by reference). face.set({wet, age, tears}). face.dispose().
// const rig = createLanternRig(parent, {head: Vector3, facing: Vector3})   key/rim/fill portrait light; rig.update(time),
// rig.lamp (world Vector3, feed to face.lamp), rig.group, rig.dispose(). Render with MSAA (kit/lens.js) for soft hair edges.
import * as THREE from 'three'
import { fitCollar } from './collar.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { clamp, smoothstep, damp } = THREE.MathUtils

function random(seed) {
  let s = seed * 2654435761 >>> 0 || 1
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
}

// ---------------------------------------------------------------- pore / mottle texture
// RG = slope of the pore height field, B = fine mottle, A = broad mottle. Tiles.
let detail
function detailTexture() {
  if (detail) return detail
  const N = 512, CELLS = 34, R = random(11)
  const value = cells => {
    const g = Float32Array.from({ length: cells * cells }, R)
    return (x, y) => {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v)
      let fu = u - i, fv = v - j
      fu *= fu * (3 - 2 * fu); fv *= fv * (3 - 2 * fv)
      const at = (a, b) => g[((b % cells + cells) % cells) * cells + (a % cells + cells) % cells]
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
      const dx = a + p[0] % 1 - u, dy = b + p[1] % 1 - v, d = Math.hypot(dx, dy)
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

// ---------------------------------------------------------------- mesh reading (bind space, metres, +Y up, +Z front)
function vectors(attribute) {
  return Array.from({ length: attribute.count }, (_, i) => V().fromBufferAttribute(attribute, i))
}

function anchors(bodies, E, spacing) {
  const pts = bodies.flatMap(m => vectors(m.geometry.attributes.position))
  const best = (test, score) => pts.reduce((b, p) => test(p) && (!b || score(p) > score(b)) ? p : b, null)
  const nose = best(p => Math.abs(p.x - E.x) < .012 && p.y < E.y - .018 && p.y > E.y - .065 && p.z > E.z, p => p.z) ?? V(E.x, E.y - .04, E.z + .04)
  const lipY = nose.y - .029
  const mouth = best(p => Math.abs(p.x - E.x) < .012 && Math.abs(p.y - lipY) < .008 && p.z > E.z, p => p.z) ?? V(E.x, lipY, nose.z - .02)
  const ear = best(p => Math.abs(p.y - E.y + .012) < .03 && p.z < E.z - .04 && p.z > E.z - .16, p => Math.abs(p.x - E.x)) ?? V(.075, E.y, E.z - .09)
  return { E, nose: nose.clone(), mouth: V(E.x, lipY, mouth.z), ear: V(Math.abs(ear.x - E.x), ear.y, ear.z), spacing }
}

// signed curvature per vertex (+ = crease), welded across UV seams, smoothed twice
function cavity(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, index = geometry.index
  const ids = new Map(), weld = new Int32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`
    if (!ids.has(key)) ids.set(key, i)
    weld[i] = ids.get(key)
  }
  const near = Array.from({ length: p.count }, () => new Set())
  const tri = index ? index.array : Array.from({ length: p.count }, (_, i) => i)
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[tri[t + k]], b = weld[tri[t + (k + 1) % 3]]
    near[a].add(b); near[b].add(a)
  }
  let value = new Float32Array(p.count)
  const a = V(), b = V(), sum = V(), normal = V()
  for (const i of ids.values()) {
    a.fromBufferAttribute(p, i)
    normal.fromBufferAttribute(n, i)
    sum.set(0, 0, 0)
    let length = 0
    for (const j of near[i]) { b.fromBufferAttribute(p, j).sub(a); length += b.length(); sum.add(b) }
    value[i] = near[i].size ? clamp(sum.dot(normal) / Math.max(length, 1e-6), -1, 1) : 0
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
  return new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => value[weld[i]]), 1)
}

// Where the skin opens over each eye: rays from the front, lid margin wherever the eyeball shows first.
function lidContour(bodies, centre, radius) {
  const probe = bodies.map(m => new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))
  for (const mesh of probe) { // keep only faces round this eye so the rays are cheap
    const g = mesh.geometry, p = g.attributes.position, src = g.index.array, keep = []
    const a = V()
    for (let t = 0; t < src.length; t += 3) if (a.fromBufferAttribute(p, src[t]).distanceTo(centre) < .045) keep.push(src[t], src[t + 1], src[t + 2])
    const small = new THREE.BufferGeometry()
    small.setAttribute('position', p.clone())
    small.setIndex(keep)
    mesh.geometry = small
  }
  const ray = new THREE.Raycaster(), from = V(), down = V(0, 0, -1), columns = []
  for (let dx = -radius; dx <= radius + 1e-6; dx += radius / 12) {
    let lo = null, hi = null
    for (let dy = -radius * .8; dy <= radius * .8; dy += .0004) {
      const inside = radius * radius - dx * dx - dy * dy
      if (inside <= 0) continue
      ray.set(from.set(centre.x + dx, centre.y + dy, centre.z + .1), down)
      const hit = ray.intersectObjects(probe, false)[0]
      const eyeDepth = .1 - Math.sqrt(inside)
      if (!hit || hit.distance > eyeDepth - .0002) { lo ??= dy; hi = dy }
    }
    if (lo !== null && hi - lo > .0006) columns.push({ x: dx, lo, hi })
  }
  probe.forEach(m => { m.geometry.dispose(); m.material.dispose() })
  return columns
}

// least squares sphere through the eyeball shell
function sphereCentre(geometry) {
  geometry.computeBoundingBox()
  const mid = geometry.boundingBox.getCenter(V()), p = geometry.attributes.position
  const m = new Float64Array(16), r = new Float64Array(4), v = V()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(mid).multiplyScalar(100) // centimetres keep the system well conditioned
    const row = [2 * v.x, 2 * v.y, 2 * v.z, 1], y = v.lengthSq()
    for (let a = 0; a < 4; a++) { r[a] += row[a] * y; for (let b = 0; b < 4; b++) m[a * 4 + b] += row[a] * row[b] }
  }
  const x = new THREE.Vector4(...r).applyMatrix4(new THREE.Matrix4().set(...m).invert())
  return V(x.x, x.y, x.z).multiplyScalar(.01).add(mid)
}

// the lids were modelled to rest on the eyeball: its radius is how close they come
function lidRadius(bodies, centre) {
  const d = [], v = V()
  for (const mesh of bodies) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      if (v.z > centre.z + .004 && v.distanceTo(centre) < .022) d.push(v.distanceTo(centre))
    }
  }
  d.sort((a, b) => a - b)
  return d.length ? clamp(d[Math.floor(d.length * .03)] - .0001, .0105, .0145) : .012
}

// least squares y = a + b x + c x²
function quadratic(points) {
  const s = [0, 0, 0, 0, 0], t = [0, 0, 0]
  for (const [x, y] of points) for (let i = 0; i < 5; i++) { s[i] += x ** i; if (i < 3) t[i] += y * x ** i }
  const m = new THREE.Matrix3().set(s[0], s[1], s[2], s[1], s[2], s[3], s[2], s[3], s[4])
  return V(...t).applyMatrix3(m.invert())
}

// browUp/browDown/smile/frown -> left and right halves, plus the inner brow of grief
function splitMorphs(mesh) {
  const dictionary = mesh.morphTargetDictionary
  if (!dictionary) return
  const g = mesh.geometry = mesh.geometry.clone()
  const p = g.attributes.position
  const make = (name, from, weight) => {
    const i = dictionary[from]
    if (i === undefined || dictionary[name] !== undefined) return
    for (const list of Object.values(g.morphAttributes)) {
      const src = list[i], out = new Float32Array(p.count * 3)
      for (let v = 0; v < p.count; v++) {
        const w = weight(p.getX(v))
        out[v * 3] = src.getX(v) * w; out[v * 3 + 1] = src.getY(v) * w; out[v * 3 + 2] = src.getZ(v) * w
      }
      list.push(new THREE.BufferAttribute(out, 3))
    }
    dictionary[name] = mesh.morphTargetInfluences.length
    mesh.morphTargetInfluences.push(0)
  }
  const left = x => smoothstep(x, -.012, .012), right = x => 1 - left(x)
  for (const base of ['browUp', 'browDown', 'smile', 'frown']) { make(base + 'L', base, left); make(base + 'R', base, right) }
  make('browInner', 'browUp', x => 1 - smoothstep(Math.abs(x), .012, .038))
}

// ---------------------------------------------------------------- shared shader pieces
const patchShadows = (shader, fn) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>',
    THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible[^;]*);/g, `directLight.color *= ${fn}( $1, dot( nonPerturbedNormal, directLight.direction ) );`))
}

// ---------------------------------------------------------------- skin
const SKIN_PARS = /* glsl */`
uniform sampler2D uDetail;
uniform vec3 uEye, uNose, uMouth, uEar;
uniform vec3 uCollar; uniform float uSpace, uAge, uWet, uBrow, uKnit, uFrown, uTears, uFreckle, uFake, uDepth, uLines, uOld, uSpots, uRuddy, uStubble, uThin, uRouge, uBrowPaint; uniform vec3 uBrowLine[5];
#ifdef SKIN_SPEC
uniform sampler2D uSpec;
#endif
#ifdef SKIN_HEIGHT
uniform sampler2D uHeight;
#endif
uniform float uSoft;
uniform vec3 uTint;
varying vec3 vRest, vRestN;
varying float vCav;
float gThin, gSore; vec3 gSmooth;
varying vec3 vRadial; // out from the middle of the head, in view space: a lamp the other way is blocked by the head
float ball(vec3 p, vec3 c, vec3 r){ vec3 d=(p-c)/r; return exp(-dot(d,d)*1.6); }
vec3 mirrored(vec3 p){ return vec3(abs(p.x-uEye.x), p.y, p.z); }
float seg(vec2 p, vec2 a, vec2 b, out float t){ vec2 d=b-a; t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t); }
float line(float d, float w){ return exp(-d*d/(w*w)); }
// creases, metres of height; x,y relative to the point between the eyes
float wrinkles(vec2 q){
  float ax=abs(q.x), h=0., t;
  float forehead=smoothstep(.056,.022,ax)*smoothstep(.02,.03,q.y)*smoothstep(.068,.05,q.y);
  float wob=.0011*sin(q.x*58.+1.3)+.0006*sin(q.x*137.+q.y*90.); // two uneven rows, not three worms
  float rows=line(q.y-.036-wob,.0021)+.7*line(q.y-.05+wob*.8-q.x*.05,.0024)*smoothstep(-.03,.01,q.x);
  h-=forehead*rows*.00017*(uAge*.4+uBrow*.9);
  float glab=smoothstep(.003,.008,q.y)*smoothstep(.028,.016,q.y);
  h-=glab*(1.-.75*uOld)*(line(q.x-.0065-q.y*.12,.0022)+line(q.x+.0075+q.y*.1,.0025))*.0003*(uKnit+uAge*.35);
  vec2 m=vec2(ax,q.y);
  float ny=uNose.y-uEye.y, my=uMouth.y-uEye.y;
  float d=seg(m,vec2(.017,ny+.006),vec2(.031,my+.004),t);
  d=min(d,seg(m,vec2(.031,my+.004),vec2(.033,my-.01+.011*smoothstep(.2,.8,uOld)),t));
  h-=line(d,.0088+.0035*uOld)*.00017*(.35+uAge*.7+uOld*.45)*mix(.3,1.,step(.99,uFake)); // sculpted heads fold by themselves
  float side=(ax-uSpace)/.017, bag=abs(q.y+.0165-.0055*side*side); // not pow(): a negative base gives NaN pixels
  h-=line(bag,.0016)*smoothstep(.022,.008,abs(ax-uSpace))*.00022*(.4+uAge*1.4+uTears*.4);
  for(int k=-1;k<=1;k++){ // crow's feet
    d=seg(m,vec2(uSpace+.018,float(k)*.002),vec2(uSpace+.033,float(k)*.0085-.001),t);
    h-=line(d,.0009)*(1.-t)*.00028*uAge*(1.+uOld);
  }
  d=seg(m,vec2(.022,my-.006),vec2(.028,my-.022),t); // mouth corner to jaw
  h-=line(d,.0064)*.00015*(1.-uOld)*(uFrown*.8+uAge*.5*step(.99,uFake));
  // the old face: furrowed lips and a puffed bag over its crease
  float u=q.x/.0042+.4*sin(q.x*730.)+.2*sin(q.y*900.);
  float lips=smoothstep(.017,.008,abs(q.y-my))*smoothstep(.027,.016,ax);
  h-=smoothstep(.3,0.,abs(fract(u)-.5))*lips*.00022*uOld;
  h+=smoothstep(1.,0.,length((vec2(ax-uSpace,q.y+.0128))/vec2(.015,.0045)))*.0007*uOld;
  float frail = smoothstep(.45,1.,uOld); // only the very old
  if (frail > 0.) {
    // hooded upper lid, jowl beside the chin, two loose rings round the neck
    float u2=(ax-uSpace)/.018;
    h-=line(q.y-(.0112-.004*u2*u2),.0017)*smoothstep(.026,.012,abs(ax-uSpace))*.00045*frail;
    h-=line(length((vec2(ax,q.y)-vec2(.031,my-.024))/vec2(1.,1.7)),.0085)*.0009*frail;
    h+=line(length((vec2(ax,q.y)-vec2(.043,my-.04))/vec2(1.3,1.)),.011)*.001*frail;
    float sag=.004*sin(q.x*70.)+.0025*sin(q.x*190.)-q.x*q.x*4.;
    float neck=smoothstep(my-.07,my-.085,q.y)*smoothstep(.055,.03,ax);
    h-=neck*(line(q.y-(my-.097)-sag,.0022)+.8*line(q.y-(my-.122)+sag*.7,.0026))*.0007*frail;
  }
  return h*uLines;
}
float dots(vec3 p, float cell, float seed, float density){
  vec3 q = p/cell, b = floor(q-.5); float v = 0.;
  for(int i=0;i<8;i++){
    vec3 c = b + vec3(i&1, (i>>1)&1, (i>>2)&1);
    vec4 h = fract(sin(vec4(dot(c,vec3(127.1,311.7,74.7)), dot(c,vec3(269.5,183.3,246.1)), dot(c,vec3(113.5,271.9,124.6)), dot(c,vec3(419.2,371.9,93.7))) + seed) * 43758.5453);
    if(h.w > density*.5) continue;
    float r = mix(.2,.52, fract(h.w*37.)), s = fract(h.w*91.);
    float edge = fract(h.w*53.) < .12 ? .4 : -.7; // a few are crisp, most are blurred
    v = max(v, smoothstep(r, r*edge, length(q - c - .5 - (h.xyz-.5)*.45)) * (.3+.6*s));
  }
  return v;
}
float gHard = 1.; // highlights keep the true shadow even where diffuse ignores it
vec3 skinShadow(float s, float facing){ float soft = mix(1., s, smoothstep(.02,.34,facing)); gHard = s/max(soft,1e-3); return pow(vec3(soft), vec3(.86,1.,1.05)); }
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  ReflectedLight one = ReflectedLight( vec3(0.), vec3(0.), vec3(0.), vec3(0.) );
  IncidentLight hard = directLight;
  hard.color *= gHard; gHard = 1.;
  RE_Direct_Physical( hard, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, one );
  float cav = 1. - clamp(vCav*2.6,0.,.6);
  reflectedLight.directSpecular += one.directSpecular * cav * cav;
  vec3 L = directLight.direction;
  // light scatters sideways: red sees a smooth surface, blue sees the pores
  vec3 ndl = vec3( dot(normalize(mix(geometryNormal,gSmooth,.9)),L), dot(normalize(mix(geometryNormal,gSmooth,.55)),L), dot(normalize(mix(geometryNormal,gSmooth,.2)),L) );
  vec3 w = vec3(.18,.11,.08) * (1. + gThin);
  vec3 d = pow( clamp((ndl+w)/(1.+w), 0., 1.), 1.+w );
  // a warm lamp on the reddest skin (lips, end of the nose) burned orange: there, a third of the way to plain skin colour.
  // the albedo moves, not the lit result, which turned the lips grey-lilac
  float warm = saturate( 2.*(directLight.color.r - directLight.color.b) / max(directLight.color.r, 1e-5) );
  vec3 albedo = material.diffuseContribution;
  albedo = mix( albedo, dot(albedo, vec3(.3,.59,.11)) * vec3(1.35,.88,.74), .3*warm*gSore );
  reflectedLight.directDiffuse += directLight.color * d * BRDF_Lambert( albedo ) * .97 * mix(1.,cav,.6);
  float back = pow( saturate( dot(geometryViewDir, -L) ), 2. );
  float open = smoothstep(-.55, -.15, dot(normalize(vRadial), L)); // nothing comes through the whole head
  reflectedLight.directDiffuse += directLight.color * open * gThin * (.25+.75*back) * saturate(.55-dot(gSmooth,L)) * vec3(.045,.029,.023) * (.25+back);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`

const SKIN_ENV = /* glsl */`
{ float keep = mix(.2, .75, saturate(dot(normal, geometryViewDir)));
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(.3,.59,.11))), .7) * keep;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, vec3(dot(clearcoatSpecularIndirect, vec3(.3,.59,.11))), .7) * keep;
  clearcoatSpecularIndirect = min(clearcoatSpecularIndirect, vec3(.25));
  clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(.4));
  #endif
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.4));
  reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(.25));
  // contact shadow: the underside of the jaw and the throat behind it, and the neck just above the collar
  float back = uMouth.z - vRest.z;
  float jawline = uMouth.y - .041 + .034*clamp(back/.075, 0., 1.);
  float under = smoothstep(-.002, .011, jawline - vRest.y) * smoothstep(.008, .03, back) * (1. - smoothstep(.085, .115, back));
  under *= 1. - .35*smoothstep(.018, .06, jawline - vRest.y);
  under = max(under, smoothstep(-.25, -.8, vRestN.y) * smoothstep(.012, .03, uMouth.y - vRest.y) * (1. - smoothstep(.085, .115, back)));
  float facing = clamp(.5 + .5*(vRest.z - uMouth.z + .09)/length(vec2(vRest.x, vRest.z - uMouth.z + .09)), 0., 1.);
  float edge = uCollar.z * (1. - smoothstep(.002, .022, vRest.y - mix(uCollar.y, uCollar.x, facing*sqrt(facing))));
  vec3 occ = min(mix(vec3(1.), vec3(.60,.55,.54), under), mix(vec3(1.), vec3(.66,.62,.61), edge));
  reflectedLight.directDiffuse *= occ;
  // from behind, the unlit side of Oda's jaw read as a brown beard: the contact shadow was stacked on a surface
  // no lamp reached anyway. There the fill keeps only a fifth of it, and loses some of its red.
  float aged = saturate(uOld);
  reflectedLight.indirectDiffuse *= mix(occ, vec3(1.), .8*aged);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, dot(reflectedLight.indirectDiffuse, vec3(.3,.59,.11)) * vec3(1.06,.98,.95), .4*aged);
  reflectedLight.directSpecular *= occ; reflectedLight.indirectSpecular *= occ;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect *= occ; clearcoatSpecularIndirect *= occ;
  #endif
}
`

const SKIN_ALBEDO = /* glsl */`
vec4 paint = texture2D(map, vMapUv, uFreckle*1.6*step(.99, uFake)); // MakeHuman's baked dots are all one size: blur them away
{ // rest-space distance above or below the brow line, then the UV step that goes 2 cm up the face
  vec3 mm = mirrored(vRest); float best = 1e3, dy = 1e3;
  for(int i=0;i<4;i++){
    vec2 a = uBrowLine[i].xy, e = uBrowLine[i+1].xy - a;
    float t = clamp(dot(mm.xy-a, e)/dot(e,e), 0., 1.); vec2 d = mm.xy - a - e*t;
    if(dot(d,d) < best){ best = dot(d,d); dy = d.y; }
  }
  float band = smoothstep(.0085,.0055, -dy) * smoothstep(.016,.012, dy) * smoothstep(.019,.013, sqrt(max(best - dy*dy, 0.))) * step(uBrowLine[2].z-.035, vRest.z);
  vec2 px = dFdx(vRest.xy), py = dFdy(vRest.xy); float det = px.x*py.y - px.y*py.x;
  if(abs(det) > 1e-14){
    vec2 k = vec2(-py.x, px.x) * .021 / det;
    vec4 above = textureGrad(map, vMapUv + k.x*dFdx(vMapUv) + k.y*dFdy(vMapUv), dFdx(vMapUv), dFdy(vMapUv));
    paint = mix(paint, above, band*uBrowPaint);
  }
}
diffuseColor *= paint;
vec3 q = vRest - uEye, m = mirrored(vRest);
vec3 bw = pow(abs(normalize(vRestN)), vec3(4.)); bw /= bw.x+bw.y+bw.z;
#define TRI(s) (texture(uDetail,vRest.zy*(s))*bw.x + texture(uDetail,vRest.xz*(s))*bw.y + texture(uDetail,vRest.xy*(s))*bw.z)
vec4 broad = TRI(8.), mid = TRI(31.);
float noseRed = ball(vRest, uNose, vec3(.021,.017,.022));
float cheek = ball(m, vec3(uSpace+.014,uNose.y+.012,uNose.z-.038), vec3(.028,.022,.03));
float ear = smoothstep(uEar.x-.026,uEar.x-.012,m.x) * ball(m, vec3(uEar.x,uEar.y,uEar.z), vec3(.05,.042,.038));
float lid = ball(m, vec3(uSpace,uEye.y+.004,uEye.z+.006), vec3(.019,.011,.02));
float under = ball(m, vec3(uSpace-.004,uEye.y-.0145,uEye.z+.006), vec3(.017,.0075,.022));
float brow = smoothstep(.02,.06,q.y) * smoothstep(.09,.05,abs(q.x));
float chin = ball(vRest, vec3(uEye.x,uMouth.y-.032,uMouth.z-.008), vec3(.022,.018,.03));
vec3 lipQ = (vRest - uMouth) / vec3(.028,.0135,.025);
lipQ.y += .25*lipQ.x*lipQ.x; // corners drop
float lip = smoothstep(1.15,.72,length(lipQ)) * smoothstep(.17,.3,(diffuseColor.r-diffuseColor.g)/max(diffuseColor.r,.01));
vec3 base = diffuseColor.rgb * uTint;
float g = dot(base, vec3(.3,.59,.11));
base = mix(vec3(g), base, mix(.8,.84,uFake));
vec3 plain = base;
// blood and pigment unevenness, the thing flat skin lacks
base *= mix(vec3(1.), vec3(1.07,.88,.86), smoothstep(.45,.75,mid.b) * .8);
base *= mix(vec3(1.), vec3(.95,1.,.9), smoothstep(.5,.75,broad.a) * .8);
base *= .86 + .28*mix(broad.a, mid.b, .5);
base *= mix(vec3(1.), vec3(1.1,.77,.76), clamp(noseRed*(.22+uTears*.8) + cheek*.4 + ear*.18 + chin*.15,0.,1.));
base *= mix(vec3(1.), vec3(1.01,.91,.91), lid*(.45+uTears*1.2));
base *= mix(vec3(1.), vec3(.88,.82,.88), under*(.55+uAge*.4));
base *= mix(vec3(1.), vec3(1.02,1.,.9), brow*.7);
base = mix(base, base*vec3(.93,.66,.68), lip*.55);
base = mix(base, base*vec3(1.04,.68,.72), lip*uRouge);
// moles, age spots, broken capillaries
float spots = smoothstep(.72,.86,TRI(9.1).b) * smoothstep(.55,.75,TRI(57.).b);
base *= mix(vec3(1.), vec3(.74,.6,.5), spots*(.15+uAge*.3));
base *= mix(vec3(1.), vec3(1.05,.78,.76), smoothstep(.66,.82,TRI(73.).b)*(noseRed*.4+cheek)*(.3+uAge*.6));
base *= 1. + .3*(TRI(93.).b-.5) + .16*(TRI(37.).b-.5); // pigment grain
float front = smoothstep(uEye.z-.07, uEye.z-.02, vRest.z);
base = mix(plain, base, uFake); // a scan already carries its own variation
if(uFreckle>0.){
  float fx = length(vec2(m.x/.052, (vRest.y - (uNose.y+.022))/.028));
  float where = (exp(-fx*fx*.8) + .12*smoothstep(uEye.y+.018, uEye.y+.04, vRest.y)) * smoothstep(uEye.z-.075, uEye.z-.03, vRest.z) * (1.-lip) * (1.-lid*.7);
  float dot1 = dots(vRest, .0036, 3., where), dot2 = dots(vRest, .0022, 17., where*.9);
  base = mix(base, base*vec3(.66,.45,.31), saturate(max(dot1, dot2*.85) * uFreckle * 1.75));
}
base *= mix(vec3(1.), vec3(.8,.66,.55), smoothstep(.6,.85,TRI(11.3).b) * smoothstep(.4,.75,TRI(29.).a) * uSpots * (1.-lip));
base *= mix(vec3(1.), vec3(1.14,.8,.74), saturate(noseRed*.25 + cheek) * uRuddy * (.4 + 1.2*smoothstep(.35,.7,TRI(29.).b)));
base *= mix(vec3(1.), vec3(.88,.9,1.02), under*uThin);
base *= mix(vec3(1.), vec3(.9,.94,1.04), smoothstep(.6,.78,TRI(11.).b) * uThin*.6);
float beard = smoothstep(uNose.y-.006, uNose.y-.02, vRest.y) * smoothstep(uMouth.y-.085, uMouth.y-.06, vRest.y) * (1.-lip) * (1.-ear);
if (uStubble>0.) {
  float grown = beard * uStubble * (.3 + .7*smoothstep(.066,.024,m.x)) * smoothstep(uMouth.y-.082, uMouth.y-.048, vRest.y);
  float tache = smoothstep(.03,.015,m.x) * smoothstep(uMouth.y+.004, uMouth.y+.008, vRest.y) * smoothstep(uNose.y-.006, uNose.y-.012, vRest.y) * (1.-lip) * smoothstep(uEye.z-.06, uEye.z-.02, vRest.z);
  grown = max(grown, tache*uStubble);
  base *= mix(vec3(1.), vec3(.68,.72,.79), saturate(grown*(.85+.5*TRI(23.).b)));
  float near = 1. - smoothstep(.0006,.0014, fwidth(vRest.x)); // hairs under a pixel would only sparkle
  float hairs = dots(vec3(vRest.x, vRest.y*.42, vRest.z), .0013, 41., grown*2.);
  base = mix(base, base*vec3(.34,.32,.31), saturate(hairs*near));
}
if (uOld>0.) { // age spots: a few broad soft patches on forehead, temples and cheeks
  float where = max(max(smoothstep(uEye.y+.016, uEye.y+.04, vRest.y), smoothstep(.042,.062,m.x)), cheek) * (1.-lip) * (1.-lid);
  base = mix(base, base*vec3(.73,.57,.44), dots(vRest, .011, 29., where*.9) * uSpots * .75);
}
base = mix(base, vec3(dot(base, vec3(.3,.59,.11))), uOld*.12);
base *= mix(vec3(1.), vec3(.94,1.035,1.045), saturate(noseRed + ear)*.85); // nose tip and ears: no clown, no cold
base *= 1. + ear*(.26*(TRI(57.).b-.5) + .2*(TRI(23.).b-.5));
float bowl = ball(m, vec3(uEar.x-.011, uEar.y-.006, uEar.z+.009), vec3(.011,.015,.012));
base *= 1. - max(bowl*.42, clamp(vCav*2.6,0.,.4)*ear); // shadow inside the bowl of the ear
base *= 1. - clamp(vCav*2.2,0.,.4)*saturate(ear*1.5);
base *= 1. + .08*(TRI(93.).b-.5) + .05*(TRI(41.).b-.5); // pore speckle survives a smooth albedo
base *= 1. - clamp(vCav*1.3,0.,.3) * vec3(.55,1.,1.05);
base *= 1. + (.16*(TRI(57.).b-.5) + .1*(TRI(23.).b-.5)) * smoothstep(uEye.y+.02, uEye.y+.045, vRest.y); // forehead grain
diffuseColor.rgb = base;
// light only passes where the head is a thin sheet: the rim of the ear and the edge of the nostril, never the tip or the lips
gThin = .35 * clamp(ear*smoothstep(uEar.x-.012, uEar.x-.005, m.x) + ball(m, vec3(.015,uNose.y-.002,uNose.z-.016), vec3(.008,.01,.012)), 0., 1.);
gThin *= (1. - ball(vRest, uNose, vec3(.011,.012,.013))) * (1. - lip);
gSore = saturate(lip + noseRed);
`

const SKIN_ROUGH = /* glsl */`
float oil = clamp(noseRed*.9 + brow*.15 + chin*.3 + cheek*.2, 0., 1.);
float speck = TRI(57.).b - .5, patchy = TRI(17.).b - .5;
float roughnessFactor = .64 - .12*oil + .75*speck + .08*patchy + .16*smoothstep(.25,.0,length(diffuseColor.rgb)) + uAge*.05;
roughnessFactor = mix(roughnessFactor, .36 + .7*speck, lip);
roughnessFactor += .24*(TRI(23.).b-.5) + ear*.5*(TRI(41.).b-.5); // shine broken at a scale the camera sees
roughnessFactor -= uWet*.08;
#ifdef SKIN_SPEC
roughnessFactor += .27 - .4*texture2D(uSpec, vMapUv).r;
#endif
roughnessFactor = clamp(roughnessFactor, .42, .9); // below this a rim light makes sparks
`

const SKIN_BUMP = /* glsl */`
// sculpted heads carry hard baked creases: read those maps blurred, so folds come out wide, soft and shallow
float lipEdge = saturate(4.*lip*(1.-lip)); // the border sparkled while she spoke: smoother there
float foldSoft = mix(uSoft*(1.-lip), max(uSoft, 2.), lipEdge);
#include <normal_fragment_maps>
gSmooth = nonPerturbedNormal;
{
  vec3 grad = vec3(0.);
  #define SLOPE(s,k) { vec2 ax=texture(uDetail,vRest.zy*(s)).rg*2.-1., ay=texture(uDetail,vRest.xz*(s)).rg*2.-1., az=texture(uDetail,vRest.xy*(s)).rg*2.-1.; \
    grad += (k)*(bw.x*vec3(0.,ax.y,ax.x) + bw.y*vec3(ay.x,0.,ay.y) + bw.z*vec3(az.x,az.y,0.)); }
  float forehead = smoothstep(uEye.y+.026, uEye.y+.042, vRest.y);
  float pore = .55 + .3*noseRed + .18*cheek + .75*forehead + .15*uAge - .45*lip - .3*lid;
  pore *= .35 + 1.3*smoothstep(.3,.7,mid.a);
  SLOPE(37., pore)
  SLOPE(113., .34)
  { // crow's feet and the creases under the lower lid
    float fine = texture(uDetail, vRest.xy*vec2(24.,31.)).a;
    vec2 cu = texture(uDetail, vRest.xy*vec2(38.,190.) + fine*.35).rg*2.-1.;
    grad.y += under*(.55+.7*uAge)*cu.y;
  }
  SLOPE(13., .07+.08*uAge)
  SLOPE(21., .36*(.6+.6*noseRed+.5*cheek+.5*forehead) * (1.-lip) * (1.-lid)) // pores big enough to survive 3 px per mm
  // fine skin lines: stretched sideways, stronger on lips (vertical) and with age
  vec2 cr = texture(uDetail, vRest.xy*vec2(70.,9.)).rg*2.-1.;
  grad += lip*1.25*vec3(cr.x*1.5, cr.y*.15, 0.);
  // shallow broken furrows across the forehead
  float wob = texture(uDetail, vRest.xy*11.).a - .5, fy = vRest.y - uEye.y - .046 + .012*vRest.x*vRest.x/.0016*.12 + .006*wob;
  float furrow = forehead * smoothstep(.06,.02,abs(vRest.x)) * smoothstep(.34,.66,texture(uDetail, vRest.xy*vec2(17.,29.)).b+.12);
  for (float k=0.; k<2.; k++) { float t = (fy - k*.0125 - .002*wob*k) / .0018; grad.y += furrow*(.16+.34*uAge)*(1.-.25*k)*(-t)*exp(-t*t); }
  float e=.0004, h0=wrinkles(q.xy);
  grad += front*vec3(wrinkles(q.xy+vec2(e,0.))-h0, wrinkles(q.xy+vec2(0.,e))-h0, 0.)/e;
  vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition);
  float hx=dot(grad,dFdx(vRest)), hy=dot(grad,dFdy(vRest));
#ifdef SKIN_HEIGHT
  float h = texture2D(uHeight, vMapUv, foldSoft).r;
  hx += (texture2D(uHeight, vMapUv+dFdx(vMapUv), foldSoft).r - h)*uDepth*1.3;
  hy += (texture2D(uHeight, vMapUv+dFdy(vMapUv), foldSoft).r - h)*uDepth*1.3;
#endif
  hx *= 1. - .75*lipEdge; hy *= 1. - .75*lipEdge;
  vec3 r1=cross(dpy,normal), r2=cross(normal,dpx);
  float det=dot(dpx,r1);
  normal = normalize(abs(det)*normal - sign(det)*(hx*r1+hy*r2));
}
`

const SKIN_LOBES = /* glsl */`
#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
{
  // second, tighter lobe: sweat, oil, rain
  material.clearcoat = saturate((.04 + .12*oil + .2*lip + uWet*.3) * saturate(.5 + 3.5*speck + 2.*patchy));
#ifdef SKIN_SPEC
  material.clearcoat *= .55; // the spec map already places the shine
#endif
  material.clearcoatRoughness = clamp(.3 - .14*uWet - .1*lip + .1*(mid.b-.5), .16, 1.);
  material.clearcoatRoughness = max(material.clearcoatRoughness, .35*smoothstep(0., .25, lip));
  vec3 bend = max(abs(dFdx(normal)), abs(dFdy(normal)));
  float alias = saturate(max(bend.x, max(bend.y, bend.z)));
  material.roughness = min(1., material.roughness + .3*alias);
  material.clearcoatRoughness = min(1., material.clearcoatRoughness + .5*alias);
  float tear = uTears * ball(m, vec3(uSpace,uEye.y-.011,uEye.z+.012), vec3(.014,.004,.02));
  material.clearcoat = saturate(material.clearcoat + tear);
  material.clearcoatRoughness = mix(material.clearcoatRoughness, .07, tear);
}
#endif
`

const SKIN_COAT_NORMAL = /* glsl */`
#ifdef USE_CLEARCOAT
{
  clearcoatNormal = normalize(mix(clearcoatNormal, normal, .65));
  // standing raindrops
  vec3 cell = vRest*190.;
  vec3 id = floor(cell), f = fract(cell)-.5;
  float n = fract(sin(dot(id, vec3(12.9898,78.233,37.719)))*43758.5453);
  float r = .16+.2*fract(n*7.3);
  vec3 jit = (vec3(fract(n*13.1),fract(n*31.7),fract(n*57.3))-.5)*.4;
  vec3 off = f - jit;
  off -= normalize(vRestN)*dot(off, normalize(vRestN));
  float drop = step(1.-uWet*.16, n) * step(length(off), r) * step(length(fwidth(cell)), r*.5); // under 4 px a drop is a white speck
  if(drop>0.){
    vec3 bend = normalize(vec3(off.x, off.y, 0.)+1e-4) * (length(off)/r);
    clearcoatNormal = normalize(clearcoatNormal + bend*.9);
    material.clearcoat = .7; material.clearcoatRoughness = .2;
  }
}
#endif
`

function skinMaterial(source, shared) {
  const material = new THREE.MeshPhysicalMaterial({
    map: source.map, normalMap: source.normalMap, normalScale: source.normalScale.clone().multiplyScalar(.6),
    roughness: .5, clearcoat: .2, clearcoatRoughness: .3, ior: 1.4, side: THREE.FrontSide, envMapIntensity: .6
  })
  material.name = source.name
  const { specMap, heightMap, heightDepth = .0015 } = source.userData
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, { uSpec: { value: specMap }, uHeight: { value: heightMap }, uDepth: { value: heightDepth }, uSoft: { value: heightMap ? 3.2 - .9*(shared.uOld.value ** 2) : 0 } })
    if (specMap) shader.fragmentShader = '#define SKIN_SPEC\n' + shader.fragmentShader
    if (heightMap) shader.fragmentShader = '#define SKIN_HEIGHT\n' + shader.fragmentShader
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCav; uniform vec3 uEye; varying vec3 vRest, vRestN, vRadial; varying float vCav;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRest = position; vRestN = normal; vCav = aCav;
{ vec3 out_ = normalize(position - vec3(0., uEye.y, uEye.z - .08));
#ifdef USE_SKINNING
  out_ = (skinMatrix * vec4(out_, 0.)).xyz;
#endif
  vRadial = normalMatrix * out_; }`)
    // drops change the coat's material, so they run after the physical fragment
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SKIN_PARS)
      .replace('#include <map_fragment>', SKIN_ALBEDO)
      .replace('#include <roughnessmap_fragment>', SKIN_ROUGH)
      .replace('#include <normal_fragment_maps>', SKIN_BUMP.replace('#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv )', 'vNormalMapUv, foldSoft )')))
      .replace('#include <lights_physical_fragment>', SKIN_LOBES + SKIN_COAT_NORMAL)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + SKIN_ENV)
    patchShadows(shader, 'skinShadow')
  }
  material.customProgramCacheKey = () => 'face-skin-2' + !!specMap + !!heightMap
  return material
}

// ---------------------------------------------------------------- eyes
const LIMBUS = .5 // radians from the gaze axis to the edge of the iris
function eyeGeometry(R) {
  const g = new THREE.SphereGeometry(R, 72, 56)
  g.rotateX(Math.PI / 2) // pole forward
  const p = g.attributes.position, v = V()
  const rc = R * .66, zc = R * Math.cos(LIMBUS) - Math.sqrt(rc * rc - (R * Math.sin(LIMBUS)) ** 2)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const a = Math.acos(clamp(v.z / v.length(), -1, 1))
    if (a >= LIMBUS) continue
    v.normalize()
    const b = v.z * zc, t = b + Math.sqrt(Math.max(0, b * b - zc * zc + rc * rc))
    v.multiplyScalar(Math.max(R, t))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function eyeMaterial(uniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    roughness: .5, specularIntensity: .12, clearcoat: 1, clearcoatRoughness: .025, ior: 1.38, envMapIntensity: .7
  })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat3 uGaze; uniform vec3 uCatch; varying vec3 vEye, vFixed, vCam, vCatch;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vEye = position; vFixed = uGaze*position;
vCam = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
vCatch = (viewMatrix*vec4(uCatch,1.)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uDetail; uniform float uR, uBlink, uPupil, uRed; uniform vec3 uIris, uTop, uBottom, uCatchColor;
varying vec3 vEye, vFixed, vCam, vCatch; float gLid;`)
      .replace('#include <map_fragment>', `
{
  vec3 n = normalize(vEye);
  float irisR = uR*${Math.sin(LIMBUS).toFixed(4)};
  vec3 V = normalize(vEye - vCam);
  vec3 cn = normalize(vEye - vec3(0.,0.,uR*.45));
  vec3 r = refract(V, cn, .73);
  float plane = uR*${Math.cos(LIMBUS).toFixed(4)} - .0009;
  vec3 hit = vEye + r*max(0., (plane - vEye.z)/min(r.z,-.05));
  float rr = length(hit.xy)/irisR, a = atan(hit.y, hit.x)/6.2831853;
  float fibre = texture(uDetail, vec2(a*9., rr*.35)).b*.6 + texture(uDetail, vec2(a*23.+.3, rr*.9)).b*.4;
  vec3 iris = uIris * (.75 + 2.4*smoothstep(.3,.72,fibre));
  iris = mix(iris, vec3(.2,.11,.035)*(.5+fibre), smoothstep(.62,.38,rr)*.6); // amber collar round the pupil
  iris *= 1. + .5*line2(rr-.46,.05);
  iris *= mix(1., .16, smoothstep(.74,1.,rr)); // limbal ring
  iris *= smoothstep(uPupil-.035, uPupil+.035, rr);
  iris *= 1. + .55*clamp(dot(hit.xy/irisR, vec2(-.35,-.8)),-1.,1.); // light pools opposite the source
  // brown eyes glowed orange in warm light: darker, greyer, with a heavier ring
  float brown = step(3.*uIris.b, uIris.r);
  iris = mix(iris, vec3(dot(iris, vec3(.3,.59,.11))), .35*brown) * mix(1., .45, brown) * mix(1., .4, brown*smoothstep(.68,.92,rr));
  float side = abs(vEye.x)/uR;
  vec3 white = vec3(.56,.54,.53) * (.82 + .3*texture(uDetail, vEye.xy*37.).a);
  white = mix(white, vec3(.36,.2,.16), smoothstep(.45,.95,side)*.6);
  float v1 = texture(uDetail, vec2(vEye.x*26., vEye.y*95.)+vec2(texture(uDetail,vEye.xy*55.).a*.35)).b;
  white = mix(white, vec3(.3,.07,.055), smoothstep(.028,.0, abs(v1-.5)) * smoothstep(.35,.9,side) * (.3+uRed));
  white = mix(white, white*vec3(1.,.72,.7), uRed*.7);
  white *= mix(1., .6, smoothstep(.72,.45,n.z));
  float isIris = smoothstep(1.07,.93, length(vEye.xy)/irisR) * step(0., vEye.z);
  white *= mix(1., .55, smoothstep(1.3,1.0, length(vEye.xy)/irisR)); // soft limbus on the white side
  diffuseColor.rgb = mix(white, iris, isIris);
  // shade cast by the lids, fixed to the face while the ball turns under it
  float x = vFixed.x;
  float top = uTop.x + uTop.y*x + uTop.z*x*x, bottom = uBottom.x + uBottom.y*x + uBottom.z*x*x;
  float lidY = mix(top, bottom, uBlink);
  gLid = mix(.34, 1., smoothstep(-.001, .0062, lidY - vFixed.y)) * mix(.82, 1., smoothstep(-.0003,.0016, vFixed.y - bottom));
  gLid *= mix(1., .7, smoothstep(.55,1., abs(x)/uR));
  diffuseColor.rgb *= gLid;
}`)
      .replace('#include <opaque_fragment>', `
{
  vec3 L = normalize(vCatch + vViewPosition);
  vec3 R = reflect(-normalize(vViewPosition), normal);
  float d = dot(R, L);
  vec3 right = normalize(cross(L, vec3(0.,1.,0.))), up = cross(right, L);
  vec2 w = vec2(dot(R, right), dot(R, up));
  float pane = smoothstep(.13,.085, abs(w.x)) * smoothstep(.17,.12, abs(w.y)) * step(0., d); // the window the key stands for
  pane *= 1. - .6*smoothstep(.018,.006, abs(w.x)); // its bar
  // lamps and reflections are not mirrored in the eye: only this one shape, over matte colour
  outgoingLight = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse)*1.15*mix(.45,1.,gLid)
    + (uCatchColor*(.42*pane + .012*smoothstep(.9,.999,d)))*mix(.45,1.,gLid);
}
#include <opaque_fragment>`)
      .replace('void main() {', 'float line2(float d,float w){ return exp(-d*d/(w*w)); }\nvoid main() {')
  }
  material.customProgramCacheKey = () => 'face-eye-2'
  return material
}

// ---------------------------------------------------------------- hair
export function hairMaterial(source, color, strands, eye, hd = false, aux = null, cap = false) {
  const material = new THREE.MeshStandardMaterial({
    map: strands ? null : source.map, color: strands ? 0xffffff : source.color, vertexColors: strands,
    roughness: .6, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: .15
  })
  material.userData = source.userData
  material.name = source.name
  material.onBeforeCompile = shader => {
    shader.uniforms.uFringe = { value: eye ?? V(0, -99, 0) }
    if (aux) { shader.uniforms.uAux = { value: aux }; shader.fragmentShader = '#define HAIR_AUX\nuniform sampler2D uAux;\n' + shader.fragmentShader }
    if (hd) shader.fragmentShader = '#define HAIR_HD\n' + shader.fragmentShader
    if (cap) {
      shader.vertexShader = 'attribute float aEdge; varying float vEdge;\n' + shader.vertexShader.replace('void main() {', 'void main() { vEdge = aEdge;')
      shader.fragmentShader = '#define HAIR_CAP\nvarying float vEdge;\n' + shader.fragmentShader
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFlow; varying vec3 vFlow; varying vec3 vHairRest;')
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
vec3 flow = aFlow;
#ifdef USE_SKINNING
  flow = mat3(skinMatrix)*flow;
#endif
vFlow = normalMatrix*flow; vHairRest = position;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
varying vec3 vFlow; varying vec3 vHairRest; uniform vec3 uFringe; float gStrand;
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 N = geometryNormal, L = directLight.direction, H = normalize(L + geometryViewDir);
  vec3 T = normalize(vFlow - N*dot(vFlow,N));
  float ndl = dot(N,L), lit = saturate(ndl*.7+.3);
  float s1 = dot(normalize(T + N*(.12 + .35*(gStrand-.5))), H), s2 = dot(normalize(T + N*(-.14 + .5*(gStrand-.5))), H);
  float sharp = pow(sqrt(saturate(1.-s1*s1)), 160.), soft = pow(sqrt(saturate(1.-s2*s2)), 22.);
  vec3 c = material.diffuseColor;
#ifdef HAIR_MATTE
  sharp = 0.; soft *= .25;
#endif
  vec3 light = mix(directLight.color, vec3(dot(directLight.color, vec3(.3,.59,.11))), .65); // coloured rims must not dye it
  light *= 1. - .5*smoothstep(-.1, .4, -dot(L, geometryViewDir)); // a lamp behind the head counts half on hair: less mauve sheen
  reflectedLight.directSpecular += light * lit * (sharp*(c*.2+.003) + soft*(c*.55+.004)*smoothstep(.3,.8,gStrand));
  reflectedLight.directDiffuse += light * lit * c * .24;
  // light coming through the edge of the hair from behind
  reflectedLight.directDiffuse += light * pow(saturate(dot(-L, geometryViewDir)),4.) * (c*1.4+.004) * .5;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
gStrand = .5;
#ifdef USE_MAP
{
  float a = fract(sin(floor(vMapUv.x*900.)*91.7)*4375.5), b = fract(sin(floor(vMapUv.x*310.)*37.3)*9871.3);
  gStrand = mix(a,b,.5);
  float level = max(0., log2(length(fwidth(vMapUv*vec2(textureSize(map,0))))));
  float solid = smoothstep(.55,.98,diffuseColor.a);
#ifdef HAIR_HD
  diffuseColor.a = saturate(diffuseColor.a*(1.+level*.12));
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .7) * .62; // night hair, not copper wire
  #ifdef HAIR_AUX
    vec4 extra = texture2D(uAux, vMapUv);
    gStrand = extra.b; // the colour map already carries occlusion
  #endif
#else
  diffuseColor.a = saturate(diffuseColor.a*(1.+level*.18) * mix(.25+1.5*a, 1., solid));
  diffuseColor.rgb *= .6 + .8*gStrand;
#endif
#ifdef HAIR_CAP
  { float n = fract(sin(dot(floor(vHairRest*1100.), vec3(12.99,78.23,37.72)))*43758.5453);
    diffuseColor.a *= smoothstep(0., .016, vEdge - .007*n) ; }
#endif
  vec3 f = vHairRest - uFringe; // ragged ends where the fringe was cut
  float infront = smoothstep(-.016,-.004,f.z) * smoothstep(.068,.05,abs(f.x)) * step(-.1,f.y);
  diffuseColor.a *= 1. - infront*smoothstep(.031+.012*a, .026+.012*a, f.y);
#if defined(HAIR_HD) && !defined(HAIR_CAP)
  diffuseColor.a *= smoothstep(.06, .34, diffuseColor.a); // faint ends stood off the crown as dark specks
#endif
}
#endif`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (dot(normal, vViewPosition) < 0.) normal = -normal;')
  }
  material.customProgramCacheKey = () => 'face-hair-1' + strands + hd + !!aux + cap
  return material
}

// a close-up must see both eyes: drop hair cards hanging below the brows in front of the face
function trimFringe(geometry, E) {
  const p = geometry.attributes.position, src = geometry.index.array, keep = [], a = V(), sum = V()
  for (let t = 0; t < src.length; t += 3) {
    sum.set(0, 0, 0)
    for (let k = 0; k < 3; k++) sum.add(a.fromBufferAttribute(p, src[t + k]))
    sum.divideScalar(3)
    if (!(sum.z > E.z - .006 && Math.abs(sum.x - E.x) < .056 && sum.y < E.y + .019 && sum.y > E.y - .1)) keep.push(src[t], src[t + 1], src[t + 2])
  }
  geometry.setIndex(keep)
}

// how far each vertex is from the open edge of a shell, in metres
function edgeDistance(geometry) {
  const p = geometry.attributes.position, index = geometry.index.array, id = [], seen = new Map(), used = new Map()
  for (let i = 0; i < p.count; i++) { // seams split vertices: weld by position
    const key = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`
    if (!seen.has(key)) seen.set(key, i)
    id.push(seen.get(key))
  }
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = id[index[t + k]], b = id[index[t + (k + 1) % 3]], key = a < b ? a + ':' + b : b + ':' + a
    used.set(key, (used.get(key) ?? 0) + 1)
  }
  const rim = new Set()
  for (const [key, n] of used) if (n === 1) key.split(':').forEach(v => rim.add(+v))
  const edge = [...rim].map(i => V().fromBufferAttribute(p, i)), out = new Float32Array(p.count).fill(1), v = V()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const e of edge) out[i] = Math.min(out[i], v.distanceTo(e)) }
  return new THREE.BufferAttribute(out, 1)
}

// strand direction = the V axis of the card UVs
function flowAttribute(geometry) {
  const p = geometry.attributes.position, uv = geometry.attributes.uv, index = geometry.index.array
  const flow = Array.from({ length: p.count }, () => V())
  const a = V(), e1 = V(), e2 = V(), dir = V()
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]]
    a.fromBufferAttribute(p, i)
    e1.fromBufferAttribute(p, j).sub(a)
    e2.fromBufferAttribute(p, k).sub(a)
    const du1 = uv.getX(j) - uv.getX(i), dv1 = uv.getY(j) - uv.getY(i), du2 = uv.getX(k) - uv.getX(i), dv2 = uv.getY(k) - uv.getY(i)
    const det = du1 * dv2 - du2 * dv1
    if (Math.abs(det) < 1e-12) continue
    dir.copy(e2).multiplyScalar(du1).addScaledVector(e1, -du2).divideScalar(det).normalize()
    flow[i].add(dir); flow[j].add(dir); flow[k].add(dir)
  }
  const out = new Float32Array(p.count * 3)
  flow.forEach((f, i) => f.normalize().toArray(out, i * 3))
  return new THREE.BufferAttribute(out, 3)
}

function pixelsOf(texture) {
  const image = texture.image, canvas = document.createElement('canvas')
  canvas.width = image.width; canvas.height = image.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0)
  const data = context.getImageData(0, 0, image.width, image.height).data
  return (u, v) => {
    const x = Math.floor((u - Math.floor(u)) * image.width), y = Math.floor((v - Math.floor(v)) * image.height)
    const o = (y * image.width + x) * 4
    return [data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, data[o + 3] / 255]
  }
}

// area-weighted random points on a mesh's opaque texels
export function scatter(mesh, count, alphaMin, R, sample) {
  const g = mesh.geometry, p = g.attributes.position, uv = g.attributes.uv, index = g.index.array
  const areas = [], a = V(), b = V(), c = V()
  let total = 0
  for (let t = 0; t < index.length; t += 3) {
    a.fromBufferAttribute(p, index[t]); b.fromBufferAttribute(p, index[t + 1]).sub(a); c.fromBufferAttribute(p, index[t + 2]).sub(a)
    areas.push(total += b.cross(c).length())
  }
  const out = []
  for (let tries = 0; out.length < count && tries < count * 8; tries++) {
    const at = R() * total
    let lo = 0, hi = areas.length - 1
    while (lo < hi) { const m = lo + hi >> 1; if (areas[m] < at) lo = m + 1; else hi = m }
    const s = Math.sqrt(R()), t = R(), w = [1 - s, s * (1 - t), s * t], ids = [0, 1, 2].map(k => index[lo * 3 + k])
    const mix = (attribute, size) => ids.reduce((sum, id, k) => { for (let d = 0; d < size; d++) sum[d] += attribute.getComponent(id, d) * w[k]; return sum }, Array(size).fill(0))
    const [u, v] = mix(uv, 2), texel = sample(u, v)
    if (texel[3] < alphaMin) continue
    out.push({ point: V(...mix(p, 3)), ids, w, texel })
  }
  return out
}

// thin ribbons: root, direction, sag -> triangles tapering to nothing
export function ribbons(list, width, segments = 4, pointed = false) {
  const position = [], normal = [], color = [], flow = [], index = [], side = V(), point = V(), next = V(), tangent = V()
  for (const s of list) {
    const base = position.length / 3
    side.crossVectors(s.dir, s.normal).normalize()
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, w = (s.thin ?? 1) * width * (pointed ? Math.sin(Math.PI * (.1 + .88 * t)) : 1 - t * .85) * .5
      point.copy(s.root).addScaledVector(s.dir, s.length * t).addScaledVector(s.bend, t * t * s.length)
      tangent.copy(s.dir).addScaledVector(s.bend, 2 * t).normalize()
      for (const k of [-1, 1]) {
        next.copy(point).addScaledVector(side, k * w)
        position.push(next.x, next.y, next.z)
        normal.push(s.normal.x, s.normal.y, s.normal.z)
        color.push(...s.color)
        flow.push(tangent.x, tangent.y, tangent.z)
      }
      if (i < segments) { const o = base + i * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3))
  g.setIndex(index)
  return g
}

// ---------------------------------------------------------------- expression
// name -> [target, seconds of delay]. Names a mesh lacks fall back or are skipped.
const FALLBACK = { browInnerUp: 'browInner', browOuterUpLeft: 'browUpL', browOuterUpRight: 'browUpR', browDownLeft: 'browDownL',
  browDownRight: 'browDownR', mouthSmileLeft: 'smileL', mouthSmileRight: 'smileR', mouthFrownLeft: 'frownL', mouthFrownRight: 'frownR',
  eyeBlinkLeft: 'blinkL', eyeBlinkRight: 'blinkR' }
const MOODS = {
  neutral: { browInnerUp: .05, browOuterUpRight: .12, browDownLeft: .05, mouthSmileLeft: .02, mouthFrownRight: .04, eyeSquintRight: .08 },
  grief: { browInnerUp: 1, browDownLeft: .12, browDownRight: .2, mouthFrownLeft: .55, mouthFrownRight: .4, mouthShrugLower: .5,
    mouthPressLeft: .25, mouthPressRight: .15, mouthPucker: .1, eyeSquintLeft: .35, eyeSquintRight: .25, lids: .16, down: .09, jawOpen: .035, tears: 1 },
  rain: { browDownLeft: .1, browDownRight: .16, eyeSquintLeft: .25, eyeSquintRight: .3, lids: .07 },
  storm: { browDownLeft: .45, browDownRight: .35, mouthFrownLeft: .12, mouthFrownRight: .18, eyeSquintLeft: .4, eyeSquintRight: .4, lids: .1 },
  tension: { browDownLeft: .35, browDownRight: .5, browInnerUp: .25, mouthPressLeft: .5, mouthPressRight: .4, mouthFrownRight: .12 },
  machine: { browDownLeft: .2, browDownRight: .2 },
  hush: { browInnerUp: .3, mouthFrownRight: .1, lids: .12, down: .05 },
  warm: { mouthSmileLeft: .34, mouthSmileRight: .22, browInnerUp: .12, eyeSquintLeft: .2, eyeSquintRight: .15, cheekSquintLeft: .25 },
  dawn: { mouthSmileLeft: .12, mouthSmileRight: .2, browInnerUp: .08 },
  fear: { browInnerUp: .8, browOuterUpLeft: .35, browOuterUpRight: .25, eyeWideLeft: .6, eyeWideRight: .55, jawOpen: .12, mouthStretchRight: .2 },
  resolve: { browDownLeft: .28, browDownRight: .22, mouthPressLeft: .35, mouthPressRight: .35, lids: .04 }
}

function expression(meshes, R) {
  const names = new Set(meshes.flatMap(m => Object.keys(m.morphTargetDictionary ?? {})))
  const value = {}, real = name => names.has(name) ? name : names.has(FALLBACK[name]) ? FALLBACK[name] : null
  const set = (name, v) => {
    for (const mesh of meshes) {
      const i = mesh.morphTargetDictionary?.[name]
      if (i !== undefined) mesh.morphTargetInfluences[i] = v
    }
  }
  let mood = 'neutral', since = 9, blinkIn = 1.2 + R() * 2, blinkT = 9, saccadeIn = .5, time = R() * 10
  const jump = { x: 0, y: 0 }
  let jaw = 0
  return {
    value, jump,
    update(dt, { mood: next = 'neutral', mouth = 0, still = false, nod = 0 }) {
      time += dt
      if (next !== mood) { mood = next; since = 0 }
      since += dt
      const target = MOODS[mood] ?? MOODS.neutral
      const keys = new Set([...Object.keys(value), ...Object.keys(target)])
      for (const key of keys) {
        // brows lead, lids follow, the mouth gives way last
        const late = key.startsWith('brow') ? 0 : key === 'lids' || key.startsWith('eye') ? .12 : .3
        if (since < late && !still) continue
        value[key] = damp(value[key] ?? 0, target[key] ?? 0, key.startsWith('brow') ? 4 : 2.4, dt)
      }
      blinkIn -= dt
      if (blinkIn < 0) { blinkT = 0; blinkIn = R() < .15 ? .28 : 1.8 + R() * 4.5 }
      blinkT += dt
      const blink = still ? 0 : blinkT < .075 ? blinkT / .075 : clamp(1 - (blinkT - .11) / .17, 0, 1)
      saccadeIn -= dt
      if (saccadeIn < 0) { saccadeIn = .25 + R() * R() * 2.4; jump.x = (R() - .5) * .07; jump.y = (R() - .5) * .04 }
      if (still) { jump.x = .006; jump.y = 0 }
      jaw = damp(jaw, mouth, 26, dt)
      const tremble = (mood === 'grief' && !still) ? Math.max(0, Math.sin(time * 23)) * Math.max(0, Math.sin(time * 1.3)) * .07 : 0
      const lids = (value.lids ?? 0) + (value.down ?? 0) * 1.5
      const shown = {}
      for (const [key, v] of Object.entries(value)) {
        const name = real(key)
        if (name) shown[name] = Math.max(shown[name] ?? 0, v)
      }
      for (const name of names) {
        let v = shown[name] ?? 0
        // a face tipped down reads as a smirk (the corners sit further back, so they rise): hold the mouth level
        if (name === 'mouthFrownLeft' || name === 'mouthFrownRight') v = Math.min(1, v + .24 * nod)
        if (name === 'mouthSmileLeft' || name === 'mouthSmileRight') v *= 1 - .7 * nod
        if (name === 'blinkL' || name === 'eyeBlinkLeft') v = clamp(lids + blink * (1 - lids), 0, 1)
        if (name === 'blinkR' || name === 'eyeBlinkRight') v = clamp(lids * .9 + blink * (1 - lids * .9) * .97, 0, 1)
        if (name === 'jawOpen') v = Math.max(v, jaw * .6)
        if (name === 'mouthWide') v = Math.max(v, jaw * .2 * (.5 + .5 * Math.sin(time * 11)))
        if (name === 'mouthClose') v = jaw > .04 ? clamp(.25 - jaw, 0, .25) : v
        if (name === 'mouthPucker' || name === 'mouthShrugLower') v += tremble
        if (name === 'browUp' || name === 'browDown' || name === 'smile' || name === 'frown') v = 0
        set(name, v)
      }
      return clamp(lids + blink * (1 - lids), 0, 1)
    }
  }
}

// ---------------------------------------------------------------- face
// opts.eyes (when the GLB has no eye meshes): [{centre, radius, columns:[{x, lo, hi}]}], +x eye first, bind space.
// createFace(model, { who: 'oda', base }) wears that person's skin; any option passed beside `who` wins.
// age 0..1 wrinkle depth, lines extra crease gain, old lip lines + eye bags, spots age spots, ruddy wind burn, stubble jaw shadow,
// thin veined see-through skin, tint skin tone (linear multiplier), brow strand colour (linear), fake procedural albedo variation.
const person = { fake: .35, wet: .06, lines: 1, old: 0, spots: 0, ruddy: 0, stubble: 0, thin: 0, freckles: 0 }
export const CAST = {
  sil: { ...person, age: .28, lines: 1.25, freckles: .9, ruddy: .35, iris: 0x383a2a, tint: [1, .92, .84], seed: 7, brow: [.062, .032, .016], browCount: .85 },
  mara: { ...person, age: .2, wet: .12, ruddy: .15, thin: .35, iris: 0x342114, tint: [.99, .94, .9], seed: 3, brow: [.036, .023, .015], browCount: .75, browWidth: .8 },
  teo: { ...person, age: .08, stubble: .85, ruddy: .3, iris: 0x3b2715, tint: [.82, .74, .65], seed: 5, brow: [.026, .017, .011], browCount: .8, browWidth: .9 },
  ines: { ...person, age: .45, lines: .8, old: .3, spots: .2, thin: .3, ruddy: .15, rouge: .6, iris: 0x3e4b53, tint: [1.02, .96, .94], seed: 11, brow: [.055, .04, .03], browWidth: .42, browCount: .8 },
  oda: { ...person, age: 1, lines: 1.8, old: 1, spots: 1, ruddy: .95, thin: 1, watery: .4, rouge: .3, iris: 0x3a2a1a, tint: [1, .9, .82], seed: 9, brow: [.2, .155, .12], browWidth: .7, browCount: .4 }
}

// [colour, normal, height, spec] edge in pixels, per material; a close-up reads normals and heights blurred anyway
const SIZES = [[/^skin_face$/, [2048, 1024, 1024, 512]], [/^skin_head$/, [1024, 512, 512, 256]], [/^skin_/, [1024, 512, 512, 256]], [/./, [512, 256, 256, 128]]]
function slim(texture, size, grey) {
  const image = texture?.image
  if (!image?.width || texture.isCompressedTexture || texture.isDataTexture || texture.userData.slim || (Math.max(image.width, image.height) <= size && !grey)) return texture
  const k = Math.min(1, size / Math.max(image.width, image.height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k)
  const c = canvas.getContext('2d')
  c.imageSmoothingQuality = 'high'
  c.drawImage(image, 0, 0, canvas.width, canvas.height)
  const out = texture.clone()
  out.source = new (THREE.TextureSource ?? THREE.Source)(canvas)
  out.userData = { slim: true }
  if (grey) out.format = THREE.RedFormat // one byte a texel: the shader only reads red
  out.needsUpdate = true
  return out
}
// every texture a person owns, shrunk; returns them so dispose() can free them when the person leaves
function slimPerson(model) {
  const textures = new Set()
  model.traverse(o => {
    if (!o.isMesh) return
    const m = o.material, [, [colour, normal, height, spec]] = SIZES.find(([name]) => name.test(m.name ?? ''))
    if (/hair|brows|lashes/.test(m.name)) { if (m.map) textures.add(m.map); return } // alpha cut-outs keep their own maps
    for (const [key, size] of [['map', colour], ['normalMap', normal], ['roughnessMap', normal], ['metalnessMap', normal], ['aoMap', normal]]) {
      if (!m[key]) continue
      m[key] = slim(m[key], size)
      textures.add(m[key])
    }
    for (const [key, size] of [['heightMap', height], ['specMap', spec]]) {
      if (!m.userData[key]) continue
      m.userData = { ...m.userData, [key]: slim(m.userData[key], size, true) }
      textures.add(m.userData[key])
    }
  })
  return textures
}

// Mara's oilskin: a real yellow (about .62/.40/.09 linear), rubbed, streaked and wet. The map only gives its wear.
function oilskin(material) {
  if (material.userData.oiled) return
  material.userData = { ...material.userData, oiled: true }
  material.color.setRGB(1, 1, 1)
  material.roughness = .5
  material.metalness = 0
  material.envMapIntensity = .5
  // mean brightness of the map, so that wear stays and the hue is ours
  let mean = .25
  const image = material.map?.image
  if (image?.width) {
    const c = document.createElement('canvas'); c.width = c.height = 32
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, 32, 32)
    const px = g.getImageData(0, 0, 32, 32).data, lin = v => (v / 255) ** 2.2
    let sum = 0
    for (let i = 0; i < px.length; i += 4) sum += .3 * lin(px[i]) + .59 * lin(px[i + 1]) + .11 * lin(px[i + 2])
    mean = Math.max(.02, sum / 1024)
  }
  const woven = material.onBeforeCompile, key = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    woven?.call(material, shader, renderer)
    shader.uniforms.uMean = { value: mean }
    shader.vertexShader = 'varying vec3 vOil;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOil = position;')
    shader.fragmentShader = `varying vec3 vOil; uniform float uMean;
float oHash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float oNoise(vec3 p){ vec3 i=floor(p), f=fract(p); f*=f*(3.-2.*f);
  return mix(mix(mix(oHash(i),oHash(i+vec3(1,0,0)),f.x), mix(oHash(i+vec3(0,1,0)),oHash(i+vec3(1,1,0)),f.x), f.y),
    mix(mix(oHash(i+vec3(0,0,1)),oHash(i+vec3(1,0,1)),f.x), mix(oHash(i+vec3(0,1,1)),oHash(i+vec3(1,1,1)),f.x), f.y), f.z); }
` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
float oWet = smoothstep(.42, .72, oNoise(vOil*13.) * .65 + oNoise(vOil*vec3(70.,9.,70.)) * .35);
{ float wear = clamp(dot(diffuseColor.rgb, vec3(.3,.59,.11)) / uMean, .55, 1.45);
  float rub = smoothstep(.6, .82, oNoise(vOil*31.)), grime = smoothstep(.55, .8, oNoise(vOil*7. + 3.));
  vec3 yellow = vec3(.64, .40, .075) * (.45 + .55*wear);
  yellow = mix(yellow, vec3(.52, .42, .2), rub*.45);    // rubbed pale
  yellow *= 1. - .34*grime;                               // ground in salt and oil
  diffuseColor.rgb = yellow * (1. - .2*oWet); }`)
      .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(clamp(roughnessFactor, .42, .62), .24, oWet);\n#include <lights_physical_fragment>')
  }
  material.customProgramCacheKey = () => (key?.call(material) ?? '') + 'oil'
  material.needsUpdate = true
}

// wool and waxed cotton, not wet vinyl: matte, no clear highlight, colours a little faded
function dull(material) {
  if (material.userData.dulled) return
  material.userData = { ...material.userData, dulled: true }
  if (material.roughness !== undefined) material.roughness = Math.max(material.roughness, .86)
  if (material.metalness !== undefined) material.metalness = 0
  if (material.clearcoat !== undefined) material.clearcoat = 0
  if (material.sheen !== undefined) material.sheen = 0
  material.envMapIntensity = .2
  const woven = material.onBeforeCompile, key = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    woven?.call(material, shader, renderer)
    shader.vertexShader = 'varying vec3 vWeave;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWeave = position;')
    shader.fragmentShader = 'varying vec3 vWeave;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float l = dot(diffuseColor.rgb, vec3(.3,.59,.11));
  diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, .86) * .92;
  vec3 t = vWeave*2600.; float fine = 1. - smoothstep(1.2, 3., length(fwidth(t)));
  diffuseColor.rgb *= 1. + fine*.075*sin(t.x + t.z + 1.7*sin(t.y*.27))*sin(t.y + 1.7*sin((t.x - t.z)*.21)); } // uneven, or it reads as a printed grid`)
      .replace('#include <lights_physical_fragment>', 'roughnessFactor = max(roughnessFactor, .84);\n#include <lights_physical_fragment>')
  }
  material.customProgramCacheKey = () => (key?.call(material) ?? '') + 'dull'
  material.needsUpdate = true
}

// The inside of the mouth. The lining takes no light at all (a rim lamp or the sky turned it blue-grey);
// gums arch over the teeth, and both fall into shadow toward the back. The head's teeth have no gums of
// their own, so the arches are joined to the teeth mesh: same draw, same jaw, same morphs.
function dressMouth(mesh, own) {
  const g = mesh.geometry, P = g.attributes.position, count = P.count, index = g.index.array
  const at = i => V(P.getX(i), P.getY(i), P.getZ(i))
  const box = new THREE.Box3()
  for (let i = 0; i < count; i++) box.expandByPoint(at(i))
  const mid = (box.min.y + box.max.y) / 2, centre = (box.min.x + box.max.x) / 2, half = (box.max.x - box.min.x) / 2
  // each tooth is an island of triangles
  const parent = Array.from({ length: count }, (_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  const same = new Map()
  for (let i = 0; i < count; i++) {
    const key = at(i).toArray().map(v => Math.round(v * 1e5)).join()
    if (same.has(key)) parent[find(i)] = find(same.get(key))
    else same.set(key, i)
  }
  for (let t = 0; t < index.length; t += 3) { parent[find(index[t + 1])] = find(index[t]); parent[find(index[t + 2])] = find(index[t]) }
  const teeth = new Map()
  for (let i = 0; i < count; i++) { const k = find(i); if (!teeth.has(k)) teeth.set(k, new THREE.Box3()); teeth.get(k).expandByPoint(at(i)) }
  const arches = [1, -1].map(up => {
    const row = [...teeth.values()].filter(b => ((b.min.y + b.max.y) / 2 - mid) * up > 0)
    if (row.length < 4) return null
    const points = row.map(b => V((b.min.x + b.max.x) / 2, up > 0 ? b.max.y - .0035 : b.min.y + .0035, (b.min.z + b.max.z) / 2))
    points.sort((a, b) => Math.atan2(a.x - centre, a.z - box.min.z + .02) - Math.atan2(b.x - centre, b.z - box.min.z + .02))
    return own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, .0038, 8))
  }).filter(Boolean)
  const added = arches.reduce((n, a) => n + a.attributes.position.count, 0), total = count + added
  // which tooth vertex each gum vertex rides with
  const near = []
  for (const arch of arches) {
    const Q = arch.attributes.position
    for (let v = 0; v < Q.count; v++) {
      const x = Q.getX(v), y = Q.getY(v), z = Q.getZ(v)
      let best = 0, d = 1e9
      for (let i = 0; i < count; i++) { const e = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (e < d) { d = e; best = i } }
      near.push(best)
    }
  }
  const out = own(new THREE.BufferGeometry())
  const grow = (attribute, fill, Type = Float32Array) => {
    const size = attribute.itemSize, array = new Type(total * size)
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) array[i * size + k] = attribute.getComponent(i, k)
    for (let j = 0; j < added; j++) for (let k = 0; k < size; k++) array[(count + j) * size + k] = fill(j, k)
    return new THREE.BufferAttribute(array, size)
  }
  const flat = name => { const list = arches.map(a => a.attributes[name]); return (j, k) => { for (const a of list) { if (j < a.count) return a.getComponent(j, k); j -= a.count } return 0 } }
  out.setAttribute('position', grow(P, flat('position')))
  out.setAttribute('normal', grow(g.attributes.normal, flat('normal')))
  for (const name of ['uv', 'skinWeight']) if (g.attributes[name]) out.setAttribute(name, grow(g.attributes[name], (j, k) => g.attributes[name].getComponent(near[j], k)))
  if (g.attributes.skinIndex) out.setAttribute('skinIndex', grow(g.attributes.skinIndex, (j, k) => g.attributes.skinIndex.getComponent(near[j], k), Uint16Array))
  for (const [name, list] of Object.entries(g.morphAttributes)) out.morphAttributes[name] = list.map(a => grow(a, (j, k) => name === 'position' ? a.getComponent(near[j], k) : 0))
  out.morphTargetsRelative = g.morphTargetsRelative
  const triangles = Array.from(index)
  let offset = count
  for (const arch of arches) { for (const i of arch.index.array) triangles.push(i + offset); offset += arch.attributes.position.count }
  out.setIndex(triangles)
  const colour = new Float32Array(total * 3)
  for (let i = 0; i < total; i++) {
    const x = out.attributes.position.getX(i), y = out.attributes.position.getY(i), z = out.attributes.position.getZ(i)
    const depth = THREE.MathUtils.smoothstep(z, box.max.z - .022, box.max.z - .002)
    const corner = THREE.MathUtils.smoothstep(Math.abs(x - centre) / half, .35, .85)
    const light = (.05 + .95 * depth) * (1 - .6 * corner) * (y > mid ? 1 : .5)
    colour.set((i < count ? [.34, .29, .22] : [.16, .042, .038]).map(c => c * light), i * 3)
  }
  out.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  mesh.geometry = out
  const old = mesh.material
  mesh.material = own(new THREE.MeshStandardMaterial({ map: old.map, vertexColors: true, roughness: .42, metalness: 0, envMapIntensity: .04 }))
  mesh.material.name = 'my' + old.name // 'myteeth_': cast.js's own teeth pass leaves it alone
  // the blue rim lamp reaches through the head: enamel takes its brightness, not its colour
  mesh.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directDiffuse = vec3(dot(reflectedLight.directDiffuse, vec3(.3,.59,.11))) * vec3(1.12,1.,.84);
reflectedLight.indirectDiffuse = vec3(dot(reflectedLight.indirectDiffuse, vec3(.3,.59,.11))) * vec3(1.1,1.,.86);
reflectedLight.indirectSpecular *= 0.;
reflectedLight.directSpecular = min(vec3(dot(reflectedLight.directSpecular, vec3(.3,.59,.11))), vec3(.05));`)
  }
  mesh.material.customProgramCacheKey = () => 'enamel-1'
}

// the tongue takes no lamp either: a dark warm red, falling to black at the back
function dressTongue(mesh, own) {
  const g = mesh.geometry = own(mesh.geometry.clone()), P = g.attributes.position
  let front = -1e9
  for (let i = 0; i < P.count; i++) front = Math.max(front, P.getZ(i))
  const colour = new Float32Array(P.count * 3)
  for (let i = 0; i < P.count; i++) {
    const light = .12 + .88 * THREE.MathUtils.smoothstep(P.getZ(i), front - .045, front)
    colour.set([.085 * light, .022 * light, .018 * light], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  const name = 'my' + mesh.material.name
  mesh.material = own(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))
  mesh.material.name = name
}

export function createFace(model, options = {}) {
  const { wet = .15, age = 0, seed = 1, base = null, eyes: given = null, fake = 1, iris: irisColor = null, freckles = null,
    lines = 1, old = 0, spots = 0, ruddy = 0, stubble = 0, thin = 0, watery = 0, rouge = 0, browWidth = 1, browCount = 1, tint = [1, 1, 1], brow: browColor = null } = { ...CAST[options.who], ...options }
  const R = random(seed)
  model.updateMatrixWorld(true)
  const skinned = [], bones = {}
  model.traverse(o => {
    if (o.isBone && /^(head|eye_?[LR])$/i.test(o.name)) bones[o.name.toLowerCase().replace('_', '')] = o
    if (o.isMesh) skinned.push(o)
  })
  const textures = options.fullSize ? new Set() : slimPerson(model)
  for (const mesh of skinned) {
    const name = mesh.material.name ?? ''
    if (/^oilskin(_sleeves)?_mara/.test(name)) oilskin(mesh.material)
    else if (!/^(skin_|eyes_|hair_|brows_|lashes_|teeth_|tongue_|mouth|my)/.test(name)) dull(mesh.material)
  }
  // one closed collar, scarf or shawl over the neckline (kit/collar.js), fitted to this head and body
  const collar = fitCollar(model, options.who)
  const named = prefix => skinned.filter(m => m.material.name?.startsWith(prefix))
  const bodies = named('skin_'), eyes = named('eyes_'), hairs = named('hair_')
  const made = [], added = []
  const own = x => { made.push(x); return x }
  const tag = bodies[0].material.name

  // a holder under a bone whose local axes are the bind-space axes, origin at `at`
  function holder(mesh, bone, at) {
    if (!bone) {
      const g = new THREE.Group()
      g.position.copy(at)
      mesh.add(g)
      added.push(g)
      return g
    }
    const i = mesh.skeleton.bones.indexOf(bone)
    const m = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[i], mesh.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(at.x, at.y, at.z))
    const g = new THREE.Group()
    m.decompose(g.position, g.quaternion, g.scale)
    bone.add(g)
    added.push(g)
    return g
  }

  const centres = [], radii = []
  const eyeSides = eyes.slice().sort((a, b) => {
    a.geometry.computeBoundingBox(); b.geometry.computeBoundingBox()
    return b.geometry.boundingBox.min.x - a.geometry.boundingBox.min.x
  })
  for (const mesh of eyeSides) {
    const c = sphereCentre(mesh.geometry)
    centres.push(c); radii.push(lidRadius(bodies, c))
  }
  for (const eye of given ?? []) { centres.push(eye.centre); radii.push(eye.radius) }
  const E = centres[0].clone().add(centres[1]).multiplyScalar(.5)
  const spacing = Math.abs(centres[0].x - centres[1].x) / 2
  const A = anchors(bodies, E, spacing)

  const shared = {
    uDetail: { value: detailTexture() }, uEye: { value: A.E }, uNose: { value: A.nose }, uMouth: { value: A.mouth }, uEar: { value: A.ear },
    uSpace: { value: spacing }, uAge: { value: age }, uWet: { value: wet }, uBrow: { value: 0 }, uKnit: { value: 0 }, uFrown: { value: 0 },
    uTears: { value: watery }, uFake: { value: fake }, uFreckle: { value: freckles ?? (/sil/i.test(tag) ? (fake < 1 ? .22 : 1) : 0) }, uTint: { value: new THREE.Color(...tint) },
    uLines: { value: lines }, uOld: { value: old }, uSpots: { value: spots }, uRuddy: { value: ruddy }, uStubble: { value: stubble }, uThin: { value: thin }, uRouge: { value: rouge }, uBrowPaint: { value: 0 }, uCollar: { value: new THREE.Vector3() }, uBrowLine: { value: [0, 1, 2, 3, 4].map(() => V(0, 9, 9)) }
  }
  if (collar) { // its height in the head mesh's own space
    const face = bodies.find(m => /skin_(\w+_)?(face|head)/.test(m.material.name)) ?? bodies[0]
    const lift = V().applyMatrix4(face.bindMatrix).applyMatrix4(model.matrixWorld.clone().invert()).y
    shared.uCollar.value.set(collar.userData.edge.front - lift, collar.userData.edge.back - lift, 1)
  }
  for (const mesh of bodies) {
    splitMorphs(mesh)
    mesh.geometry.setAttribute('aCav', cavity(mesh.geometry))
    mesh.material = own(skinMaterial(mesh.material, shared))
    mesh.castShadow = mesh.receiveShadow = true
  }
  const rest = skinned.filter(m => /^((my)?(brows|lashes)_|teeth_|tongue_)/.test(m.material.name))
  rest.forEach(splitMorphs)
  for (const mesh of rest) {
    if (/^teeth_/.test(mesh.material.name)) dressMouth(mesh, own)
    else if (/^tongue_/.test(mesh.material.name)) dressTongue(mesh, own)
  }
  for (const mesh of skinned) if (/^mouth_/.test(mesh.material.name ?? '')) {
    const name = mesh.material.name
    mesh.material = own(new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(.03, .0065, .005), side: THREE.DoubleSide, fog: false }))
    mesh.material.name = name
    mesh.material.userData.dim = true // finished: no light, no sky
  }

  // ---- eyes
  const catchPoint = V(.6, 1.9, 1)
  const catchUniform = { value: catchPoint }
  const iris = new THREE.Color(irisColor ?? (/sil/i.test(tag) ? 0x3d5a3c : /mara/i.test(tag) ? 0x57666e : 0x4a2c17))
  const eyeState = centres.map((c, side) => {
    const bone = bones[side === 0 ? 'eyel' : 'eyer']
    const mesh0 = eyeSides[side] ?? bodies[0]
    const R0 = radii[side]
    const columns = given?.[side].columns ?? lidContour(bodies, c, R0)
    const top = columns.length > 4 ? quadratic(columns.map(k => [k.x, k.hi])) : V(.0045, 0, -40)
    const bottom = columns.length > 4 ? quadratic(columns.map(k => [k.x, k.lo])) : V(-.004, 0, 30)
    const uniforms = {
      uDetail: shared.uDetail, uR: { value: R0 }, uBlink: { value: 0 }, uPupil: { value: .34 }, uRed: { value: 0 },
      uIris: { value: iris }, uTop: { value: top }, uBottom: { value: bottom }, uGaze: { value: new THREE.Matrix3() },
      uCatch: catchUniform, uCatchColor: { value: new THREE.Color(3., 3., 3.) }
    }
    const h = holder(mesh0, bone, c)
    const ball = new THREE.Mesh(own(eyeGeometry(R0)), own(eyeMaterial(uniforms)))
    ball.receiveShadow = true
    h.add(ball)
    if (eyeSides[side]) mesh0.visible = false
    // the wet line where the ball meets the lower lid
    if (columns.length > 4) {
      const pts = columns.map(k => {
        const y = k.lo + .00025
        return V(k.x, y, Math.sqrt(Math.max(0, R0 * R0 - k.x * k.x - y * y)) + .00035)
      })
      const tube = own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .0003, 6))
      const wetLine = new THREE.Mesh(tube, own(new THREE.MeshStandardMaterial({
        color: 0x000000, roughness: .35, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: .4 })))
      h.add(wetLine)
    }
    return { holder: h, ball, uniforms }
  })

  // ---- hair, lashes, brows
  const head = bones.head
  for (const mesh of hairs) {
    const g = mesh.geometry = mesh.geometry.clone()
    g.setAttribute('aFlow', flowAttribute(g))
    const source = mesh.material, hd = !!source.userData.hdHair
    if (!hd) trimFringe(g, A.E)
    let aux = null
    if (hd && base && source.userData.hdMaps?.aux) {
      aux = own(new THREE.TextureLoader().load(new URL(source.userData.hdMaps.aux, new URL(base, globalThis.location?.href)).href))
      aux.flipY = false
    }
    const cap = hd && /scalp/.test(source.name)
    if (cap) g.setAttribute('aEdge', edgeDistance(g))
    mesh.material = own(hairMaterial(source, source.color, false, hd ? undefined : A.E, hd, aux, cap))
    mesh.receiveShadow = true
    mesh.castShadow = !hd // thin cards speckle the temples, and the soft cap's alpha-tested shadow drew a dotted line on the forehead
    if (hd) continue
    const sample = pixelsOf(source.map)
    // flyaways: single hairs leaving the surface, what breaks the helmet
    const h = holder(mesh, head, A.E)
    const flow = g.attributes.aFlow, normals = g.attributes.normal
    const list = scatter(mesh, 900, .8, R, sample).map(s => {
      const dir = V(), n = V()
      s.ids.forEach((id, k) => {
        dir.addScaledVector(V().fromBufferAttribute(flow, id), s.w[k])
        n.addScaledVector(V().fromBufferAttribute(normals, id), s.w[k])
      })
      dir.normalize(); n.normalize()
      const outward = s.point.clone().sub(V(A.E.x, A.E.y + .02, A.E.z - .08)).normalize()
      if (n.dot(outward) < 0) n.negate()
      if (dir.y > 0) dir.negate()
      dir.addScaledVector(n, .05 + R() * R() * .35).add(V(R() - .5, R() - .5, R() - .5).multiplyScalar(.35)).normalize()
      const c = new THREE.Color().setRGB(s.texel[0], s.texel[1], s.texel[2], THREE.SRGBColorSpace).multiply(source.color)
      return { root: s.point.clone().addScaledVector(n, .0004).sub(A.E), normal: n, dir, length: .012 + R() * .026,
        bend: V((R() - .5) * .35, -.22 * R(), (R() - .5) * .35), color: [c.r, c.g, c.b] }
    }).filter(s => !(s.root.z > -.04 && s.root.y < .085 && Math.abs(s.root.x) < .072)) // never across the face
    const fly = new THREE.Mesh(own(ribbons(list, .00016, 5)), own(hairMaterial(source, null, true)))
    h.add(fly)
  }
  for (const mesh of named('lashes_')) {
    const m = mesh.material
    mesh.material = own(new THREE.MeshStandardMaterial({ map: m.map, color: 0x201612, roughness: .55, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: .2 }))
    mesh.material.name = m.name
  }
  for (const mesh of named('mylashes_')) { // no lower lashes (they read as dots); uppers doubled, finer and uneven
    const g = own(mesh.geometry.clone()), p = g.attributes.position, src = g.index.array, keep = []
    for (let t = 0; t < src.length; t += 3) if (p.getY(src[t]) + p.getY(src[t + 1]) + p.getY(src[t + 2]) > A.E.y * 3) keep.push(src[t], src[t + 1], src[t + 2])
    g.setIndex(keep)
    mesh.geometry = g
    mesh.material = own(mesh.material.clone())
    Object.assign(mesh.material, { alphaToCoverage: true, opacity: .8, envMapIntensity: .2 })
  }
  // each strand takes its root's blend of the source mesh's morph deltas
  const ride = (geometry, list, g) => {
    const per = geometry.attributes.position.count / list.length
    geometry.morphAttributes.position = (g.morphAttributes.position ?? []).map(m => {
      const out = new Float32Array(geometry.attributes.position.count * 3)
      list.forEach((s, i) => {
        const d = [0, 0, 0]
        s.source.ids.forEach((id, k) => { d[0] += m.getX(id) * s.source.w[k]; d[1] += m.getY(id) * s.source.w[k]; d[2] += m.getZ(id) * s.source.w[k] })
        for (let v = 0; v < per; v++) out.set(d, (i * per + v) * 3)
      })
      return new THREE.BufferAttribute(out, 3)
    })
    geometry.morphTargetsRelative = true
    return geometry
  }
  const browStrands = []
  for (const mesh of [...named('brows_'), ...named('mybrows_')]) {
    const source = mesh.material, ribbon = !source.map, sample = ribbon ? () => [1, 1, 1, 1] : pixelsOf(source.map), g = mesh.geometry
    let picked = scatter(mesh, Math.round((ribbon ? 3900 : 2200) * browCount), .4, R, sample)
    if (!picked.length) continue
    const normals = g.attributes.normal
    const innerMost = ribbon ? picked.reduce((m, s) => Math.min(m, Math.abs(s.point.x - A.E.x)), 1) : 0
    const outerMost = ribbon ? picked.reduce((m, s) => Math.max(m, Math.abs(s.point.x - A.E.x)), 0) : 0
    const fade = s => ribbon ? smoothstep(Math.abs(s.point.x - A.E.x) - innerMost, -.003, .022) * smoothstep(outerMost - Math.abs(s.point.x - A.E.x), -.004, .026) : 1
    if (ribbon && browWidth < 1) { // tidy: keep only the middle of the brow, column by column
      const columns = new Map(), at = s => Math.round(s.point.x / .004)
      for (const s of picked) (columns.get(at(s)) ?? columns.set(at(s), []).get(at(s))).push(s.point.y)
      const shape = new Map([...columns].map(([k, ys]) => {
        const lo = Math.min(...ys), hi = Math.max(...ys)
        return [k, [(lo + hi) / 2, (hi - lo) / 2]]
      }))
      picked = picked.filter(s => { const [mid, half] = shape.get(at(s)); return Math.abs(s.point.y - mid) <= half * browWidth })
    }
    if (ribbon) picked = picked.filter(s => R() < .1 + .9 * fade(s))
    const c = new THREE.Color()
    for (const s of picked) { c.r += s.texel[0]; c.g += s.texel[1]; c.b += s.texel[2] }
    c.multiplyScalar(1 / picked.length).convertSRGBToLinear().multiply(source.color).multiplyScalar(ribbon ? 1.5 : 1.15).add(new THREE.Color(.022, .012, .006))
    const top = Math.max(...picked.map(s => s.point.y))
    const list = picked.map(s => {
      const n = V()
      s.ids.forEach((id, k) => n.addScaledVector(V().fromBufferAttribute(normals, id), s.w[k]))
      n.normalize()
      if (n.z < 0) n.negate()
      const sx = Math.sign(s.point.x - A.E.x), ax = Math.abs(s.point.x - A.E.x)
      const inner = 1 - smoothstep(ax, .012, .03)
      const dir = ribbon ? V(sx * (1 - inner * .7), .42 + inner * .65 - smoothstep(ax, .035, .056) * .55 + (R() - .5) * .45, 0)
        : V(sx * (1 - inner * .75), inner * .9 + (top - s.point.y) * 20 - .12 + (R() - .5) * .75, 0)
      dir.addScaledVector(n, -dir.dot(n)).normalize().addScaledVector(n, .12).normalize()
      const shade = .55 + R() * R() * 1.3
      const tail = smoothstep(ax, .04, .058)
      return { root: s.point.clone().addScaledVector(n, .0005).sub(A.E), normal: n, dir, length: (.0018 + R() * .0058) * (1 - inner * .25) * (1 - tail * .55) * (.4 + .6 * fade(s)), thin: .45 + .55 * fade(s),
        bend: V(0, -.18 * R(), 0), color: [c.r * shade, c.g * shade, c.b * shade], source: s }
    })
    if (browColor) for (const s of list) { const k = s.color[0] / Math.max(c.r, 1e-4); s.color = browColor.map(v => v * clamp(k, .6, 1.7)) }
    const geometry = own(ribbons(list, ribbon ? .000125 : .00011, ribbon ? 4 : 3, ribbon))
    const strands = new THREE.Mesh(ride(geometry, list, g), own(hairMaterial(source, null, true)))
    Object.assign(strands.material.defines, { HAIR_MATTE: '' }) // no sheen: it turns brows into blue-grey stripes
    strands.material.envMapIntensity = .05
    strands.material.opacity = .88 // skin shows between the hairs
    strands.updateMorphTargets()
    strands.morphTargetDictionary = { ...mesh.morphTargetDictionary }
    holder(mesh, head, A.E).add(strands)
    browStrands.push(strands)
    if (ribbon) {
      mesh.visible = false
      // where these brows sit, so the shader can lift the painted ones out from under them
      const side = picked.filter(s => s.point.x > A.E.x).map(s => s.point).sort((a, b) => a.x - b.x)
      if (side.length > 20) {
        shared.uBrowLine.value.forEach((v, i) => {
          const part = side.slice(Math.floor(i * (side.length - 1) / 5), Math.floor((i + 1) * (side.length - 1) / 5) + 1)
          v.set(0, 0, 0); part.forEach(p => v.add(p)); v.divideScalar(part.length)
          v.x = Math.abs(v.x - A.E.x)
        })
        shared.uBrowPaint.value = .92
      }
      continue
    }
    // the card stays as soft under-colour
    mesh.material = own(new THREE.MeshStandardMaterial({ map: source.map, color: source.color.clone().multiplyScalar(.8), roughness: .8,
      transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide }))
    mesh.material.name = source.name
  }

  // ---- lashes: one even row of real strands along the upper lid, out, curling up, fine at the tips
  for (const mesh of named('mylashes_')) {
    const g = mesh.geometry
    if (!g.attributes.uv) continue
    const picked = scatter(mesh, 5000, .4, R, () => [1, 1, 1, 1])
    const centre = s => V(A.E.x + Math.sign(s.point.x - A.E.x) * spacing, A.E.y, A.E.z - .012)
    const list = []
    for (const sx of [-1, 1]) {
      const side = picked.filter(s => Math.sign(s.point.x - A.E.x) === sx)
      if (side.length < 50) continue
      const xs = side.map(s => (s.point.x - A.E.x) * sx), x0 = Math.min(...xs), x1 = Math.max(...xs), N = 96
      // in each step along the lid, the point nearest the eyeball: that is the rim the lashes grow from
      const rim = Array.from({ length: N }, () => null)
      side.forEach((s, i) => {
        const k = Math.min(N - 1, Math.floor((xs[i] - x0) / (x1 - x0) * N)), d = s.point.distanceTo(centre(s))
        if (!rim[k] || d < rim[k].d) rim[k] = { s, d }
      })
      rim.forEach((r, k) => {
        if (!r) return
        const s = r.s, u = (k + .5) / N // 0 at the nose, 1 at the temple
        const n = s.point.clone().sub(centre(s)).normalize(), out = (s.point.x - centre(s).x) * sx
        const dir = n.clone().multiplyScalar(.55).add(V(sx * (.08 + Math.max(0, out) * 34) + (R() - .5) * .1, -.05, .8)).normalize()
        const shape = .45 + .55 * Math.sin(Math.PI * Math.min(.92, .1 + .82 * u)) // short at both corners
        list.push({ root: s.point.clone().sub(A.E), normal: n, dir, length: (.0062 + R() * .0012) * shape,
          thin: .7 + .3 * shape, bend: V(0, .5 + R() * .1, 0), color: [.008, .005, .004], source: s })
      })
    }
    if (!list.length) continue
    mesh.visible = false // only our row draws
    const lashes = new THREE.Mesh(ride(own(ribbons(list, .0003, 5)), list, g), own(hairMaterial(mesh.material, null, true)))
    Object.assign(lashes.material.defines, { HAIR_MATTE: '' })
    lashes.material.envMapIntensity = .05
    lashes.updateMorphTargets()
    lashes.morphTargetDictionary = { ...mesh.morphTargetDictionary }
    holder(mesh, head, A.E).add(lashes)
    browStrands.push(lashes)
  }

  // ---- mouth: wet and in shadow
  for (const mesh of [...named('teeth_'), ...named('tongue_')]) {
    mesh.material = mesh.material.clone()
    own(mesh.material)
    mesh.material.color.setRGB(...(mesh.material.name.startsWith('tongue_') ? [.11, .028, .026] : [.45, .4, .32]))
    mesh.material.roughness = .4
    mesh.material.envMapIntensity = .15
  }

  const turned = new THREE.Quaternion(), upright = bones.head ? bones.head.getWorldQuaternion(new THREE.Quaternion()).invert() : null
  const drive = expression([...bodies, ...rest, ...browStrands], R)
  const tmp = V(), turn = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ')
  let pupilTime = 0
  return {
    anchors: A,
    lamp(v) { catchUniform.value = v },
    set({ wet: w, age: a, tint } = {}) {
      if (w !== undefined) shared.uWet.value = w
      if (a !== undefined) shared.uAge.value = a
      if (tint !== undefined) shared.uTint.value.set(tint)
    },
    update(dt, options = {}) {
      // how far the chin is down, 0 level .. 1 at 25 degrees
      if (bones.head) {
        const ahead = V(0, 0, 1).applyQuaternion(bones.head.getWorldQuaternion(turned).multiply(upright))
        options = { ...options, nod: clamp(-ahead.y / .42, 0, 1) }
      }
      const blink = drive.update(dt, options)
      const v = drive.value
      shared.uBrow.value = Math.max(v.browInnerUp ?? 0, v.browOuterUpLeft ?? 0) * .7
      shared.uKnit.value = Math.max(v.browDownRight ?? 0, (v.browInnerUp ?? 0) * .8)
      shared.uFrown.value = v.mouthFrownLeft ?? 0
      shared.uTears.value = Math.max(watery, v.tears ?? 0)
      pupilTime += dt
      for (const eye of eyeState) {
        let yaw = drive.jump.x, pitch = drive.jump.y + (v.down ?? 0)
        if (options.look) {
          eye.holder.updateWorldMatrix(true, false)
          eye.holder.worldToLocal(tmp.copy(options.look))
          yaw += clamp(Math.atan2(tmp.x, tmp.z), -.5, .5)
          pitch += clamp(-Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -.3, .3)
        }
        euler.set(pitch, yaw, 0)
        eye.ball.quaternion.copy(turn.setFromEuler(euler))
        eye.ball.updateMatrix()
        eye.uniforms.uGaze.value.setFromMatrix4(eye.ball.matrix)
        eye.uniforms.uBlink.value = blink
        eye.uniforms.uPupil.value = .34 + .015 * Math.sin(pupilTime * 1.7)
        eye.uniforms.uRed.value = (v.tears ?? 0) * .8
      }
    },
    dispose() {
      added.forEach(g => g.removeFromParent())
      made.forEach(o => o.dispose())
      textures.forEach(t => t.dispose())
      collar?.removeFromParent()
      collar?.geometry.dispose()
      collar?.skeleton.dispose()
    }
  }
}

// ---------------------------------------------------------------- lantern portrait light
// The film look: one large soft key from the front right, a quiet fill so the shadow side reads, a neutral top-back
// light for hair and shoulders. No coloured rims. const look = createLookLight(scene, { head }); face.lamp(look.lamp)
// `head` is the point between the eyes. lite: three lights and one 512 shadow, for faces that are not the close-up.
// Use with renderer exposure 1.15, scene.environmentIntensity .45, lens bloom { strength: .02, threshold: 1.2 }.
// Inside a warm lit set (the wheelhouse): intensity .9, color 0xd4deee, exposure .75, and dim the set's lamps to half
// for the close-up, or its tungsten paints the whole face orange.
export function createLookLight(parent, { head = V(0, 1.6, 0), facing = V(0, 0, 1), side = 1, intensity = 1, lite = false, shadows = true, color = 0xf0e4d4 } = {}) {
  const group = new THREE.Group(), spots = [], lamp = V()
  parent.add(group)
  const spot = (color, power, azimuth, distance, height, angle = .5, shadow = false) => {
    const l = new THREE.SpotLight(color, 0, 6, angle, 1, 2)
    if (shadow && shadows) {
      l.castShadow = true
      l.shadow.mapSize.setScalar(lite ? 512 : 1024)
      l.shadow.radius = lite ? 3 : 5
      l.shadow.bias = -.0002; l.shadow.normalBias = .004
      l.shadow.camera.near = .4; l.shadow.camera.far = 2.6
    }
    group.add(l, l.target)
    spots.push({ l, power, azimuth, distance, height })
    return l
  }
  const key = spot(color, lite ? 4.6 : 2.7, .98, 1.15, .4, .45, true)
  if (!lite) { spot(color, 1, .7, 1.15, .58); spot(color, 1, 1.25, 1.15, .2) } // widen the source
  spot(0xb4bac4, 1.15, -.75, 1.25, .02, .6) // shadow side
  spot(0xc6c4c0, 1.1, 2.55, 1.0, .6, .45) // hair and shoulders, from above, not an outline
  const sky = lite ? null : new THREE.HemisphereLight(0x8d94a0, 0x2a221c, 0)
  if (sky) group.add(sky)
  // Move the light to another face, or switch it off with intensity 0. Never add or remove it on a cut:
  // a change in the number of lights recompiles every material in the scene.
  const aim = (at, toCamera, power = intensity, s = side) => {
    const yaw = Math.atan2(toCamera.x, toCamera.z)
    for (const p of spots) {
      const a = yaw + p.azimuth * s
      p.l.position.set(at.x + Math.sin(a) * p.distance, at.y + p.height, at.z + Math.cos(a) * p.distance)
      p.l.target.position.copy(at)
      p.l.intensity = p.power * power
    }
    if (sky) sky.intensity = .3 * power
    key.shadow.autoUpdate = power > 0 // dark lights need no shadow pass
    key.shadow.needsUpdate = true
    group.updateMatrixWorld(true)
    key.getWorldPosition(lamp)
  }
  aim(head, facing)
  return { group, key, lamp, aim, update() { key.getWorldPosition(lamp) },
    dispose() { group.removeFromParent(); spots.forEach(p => p.l.dispose()) } }
}

export function createLanternRig(parent, { head = V(0, 1.6, 0), facing = V(0, 0, 1), side = 1, intensity = 1, fill = true, city = false } = {}) {
  const group = new THREE.Group()
  parent.add(group)
  const yaw = Math.atan2(facing.x, facing.z)
  const place = (light, azimuth, distance, height) => {
    const a = yaw + azimuth * side
    light.position.set(head.x + Math.sin(a) * distance, head.y + height, head.z + Math.cos(a) * distance)
    light.target?.position.copy(head)
    group.add(light)
    if (light.target) group.add(light.target)
    return light
  }
  const key = place(new THREE.SpotLight(0xffd0a8, 4.6 * intensity, 4, .22, .6, 2), .68, 1.15, .24)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = .5
  key.shadow.camera.far = 2.2
  key.shadow.bias = -.0002
  key.shadow.normalBias = .007
  key.shadow.radius = 3.2
  const rim = place(new THREE.SpotLight(0x8fb4d4, 2.4 * intensity, 4, .4, .9, 2), -2.55, 1.0, .25)
  rim.castShadow = true
  rim.shadow.mapSize.set(512, 512)
  rim.shadow.camera.near = .4
  rim.shadow.camera.far = 2
  rim.shadow.normalBias = .004
  const extras = []
  if (fill) {
    extras.push(place(new THREE.PointLight(0x8aa6c6, .5 * intensity, 4, 2), -.9, 1.2, -.05))
    const sky = new THREE.HemisphereLight(0x5c7690, 0x1a130e, .42 * intensity)
    group.add(sky)
    extras.push(sky)
  }
  if (city) { // the key goes pale, weak and nearly frontal; both edges get a cool rim
    key.color.set(0xd9dee6)
    key.intensity = 2.7 * intensity
    key.angle = .3; key.penumbra = 1
    key.shadow.radius = 9
    place(key, .52, 1.15, .42)
    rim.color.set(0x5b93c4); rim.intensity = 1.7 * intensity
    for (const l of extras) l.intensity *= 1.4
    const other = place(new THREE.SpotLight(0x8ea6b6, 1.15 * intensity, 4, .4, .9, 2), 2.3, 1.0, .12)
    extras.push(other)
  }
  const lamp = V()
  const base = key.intensity
  return {
    group, key, rim, lamp,
    update(time = 0) {
      key.intensity = city ? base : base * (1 + .035 * Math.sin(time * 9.7) + .02 * Math.sin(time * 23.1))
      key.getWorldPosition(lamp)
    },
    dispose() { group.removeFromParent(); key.dispose(); rim.dispose(); extras.forEach(l => l.dispose()) }
  }
}
