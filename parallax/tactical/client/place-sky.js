// The sky of the night the grid went down: one dome of photographed-looking weather and one broken
// ring, 520 m across, seen differently from every place. Also puts the place's fog and moon on the
// scene, so blackout.js and night.js only say which mood is up.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const dir = (x, y, z) => { const n = Math.hypot(x, y, z); return [x / n, y / n, z / n] }

// Used until a place file's mood has its own sky / ring / moon / fog. Vectors are directions (x east,
// -z north); ring.at is from the eye. land = a city on the horizon, sea = cloud below it (flight deck).
export const SKIES = {
  'south-quay': {
    sky: { zenith: 0x171a2b, horizon: 0x8f9db0, glow: 0xaebbd8, glowDir: dir(-.38, .14, -.91), stars: 0, cloud: .62, scroll: 1 },
    ring: { at: [-90, 30, -380], radius: 260, tilt: [0, .12, 0], edge: 0xc4d0ea, gap: .2 },
    moon: { colour: 0xaebbd8, intensity: .7, dir: dir(-.34, .6, -.72) }, fog: 0x232a3c, density: .022,
  },
  'orchid-row': {
    sky: { zenith: 0x03100e, horizon: 0x1d5142, glow: 0x6fbf98, glowDir: dir(-.96, .12, -.25), stars: 0, cloud: .7, scroll: .8 },
    ring: { at: [-400, 70, -90], radius: 300, tilt: [0, 2.92, 0], edge: 0x8fe0b4, gap: .06, face: .06 },
    moon: { colour: 0x9fe0c0, intensity: .55, dir: dir(-.8, .55, .2) }, fog: 0x0c201c, density: .024,
  },
  'needle-lane': {
    sky: { zenith: 0x07080a, horizon: 0x1a2233, glow: 0x3a2a20, glowDir: dir(.96, .06, .28), stars: 0, cloud: .75, scroll: .7 },
    ring: { at: [420, 0, 130], radius: 200, tilt: [0, -1.55, 0], edge: 0xb9785a, gap: .1 },
    moon: { colour: 0xc4d6ff, intensity: .35, dir: dir(.7, .65, .3) }, fog: 0x0b0c10, density: .014,
  },
  'north-quay': {
    // Fog is the sky here: the dome takes the fog's colour at the horizon.
    sky: { zenith: 0x54696e, horizon: 0x6f8a8c, glow: 0x8fa9a8, glowDir: dir(.94, .25, .34), stars: 0, cloud: .3, scroll: 2.5, land: 0 },
    ring: { at: [380, 0, 60], radius: 220, tilt: [0, -1.4, 0], edge: 0x54696e, gap: .14, haze: .66 },
    moon: { colour: 0xcfe2e6, intensity: 0, dir: dir(.8, .6, .2) }, fog: 0x6f8a8c, density: .075, litDensity: .045,
  },
  // Stops 0 and 1: the night market, under tarps.
  'relay-club': {
    sky: { zenith: 0x05060f, horizon: 0x1b2450, glow: 0xff7a1e, glowDir: dir(0, .05, -1), stars: 0, cloud: .8, scroll: 1.6 },
    ring: { at: [-140, 40, -380], radius: 220, tilt: [0, .3, 0], edge: 0xffa060, gap: .2, haze: .7 },
    moon: { colour: 0x6c8cff, intensity: .3, dir: dir(.3, .7, -.65) }, fog: 0x151222, density: .018,
  },
  club: {
    sky: { zenith: 0x07040b, horizon: 0x241026, glow: 0x6a2a62, glowDir: dir(.2, .1, 1), stars: 0, cloud: .85, scroll: .6 },
    ring: { at: [100, 60, 380], radius: 240, tilt: [0, 2.9, 0], edge: 0xb060a0, gap: .2, haze: .82 },
    moon: { colour: 0xb060a0, intensity: .2, dir: dir(.3, .7, .65) }, fog: 0x1a0d1c, density: .022,
  },
  concourse: {
    sky: { zenith: 0x070818, horizon: 0x1b1f52, glow: 0x39418a, glowDir: dir(.93, .2, .12), stars: 1, cloud: .12, scroll: .15 },
    // A halo round the clock dial as the first stop sees it.
    ring: { at: [361, 138, 49], radius: 78, tilt: [0, -1.71, 0], edge: 0xc8ccff, gap: 0, face: .5, haze: .1 },
    moon: { colour: 0x9aa4ff, intensity: .5, dir: dir(.85, .5, .15) }, fog: 0x10122e, density: .016,
  },
  turbine: {
    sky: { zenith: 0x1c2d31, horizon: 0x6e4f3e, glow: 0xff6a20, glowDir: dir(0, .42, -1), stars: 0, cloud: .82, scroll: 1.2, land: .6 },
    ring: { at: [240, 40, -390], radius: 220, tilt: [0, -.5, .1], edge: 0xff8040, gap: .2 },
    moon: { colour: 0x9fc8bc, intensity: .5, dir: dir(.75, .55, -.35) }, fog: 0x16181a, density: .016,
  },
  // A low moon in the gap left of the deckhouse, and one leg of the ring rising out of the cloud
  // (never the whole arch: that is the finale's).
  'flight-deck': {
    sky: { zenith: 0x0a1230, mid: 0x24406e, horizon: 0x7d9ccc, glow: 0xb8ccff, glowDir: dir(-.442, .225, -.868), stars: .8, cloud: 0, scroll: .5, land: 0, sea: 0x9fb4dc, disc: 3 },
    ring: { at: [-330, -60, -265], radius: 230, tilt: [0, 0, 0], edge: 0xdbe6ff, gap: .1, haze: .12 },
    moon: { colour: 0xb8ccff, intensity: 1.4, dir: dir(-.442, .45, -.868) }, fog: 0x16233f, density: .004,
  },
  // No ring in this sky: the sea stands up where it would be (places-art/port-meridian.js).
  'port-meridian': {
    sky: { zenith: 0x10151e, horizon: 0x3a4658, glow: 0x8796ac, glowDir: dir(.68, .16, -.72), stars: 0, cloud: .9, scroll: 6, land: 0 },
    ring: null,
    moon: { colour: 0x9fb0cc, intensity: .7, dir: dir(.55, .55, -.63) }, fog: 0x0e1a20, density: .0075,
  },
  // Title and 5v5.
  ridge: {
    sky: { zenith: 0x060a15, horizon: 0x2a3854, glow: 0x7d92ba, glowDir: dir(-.38, .2, -.9), stars: .15, cloud: .66, scroll: 1 },
    ring: { at: [-90, 30, -380], radius: 260, tilt: [0, .12, 0], edge: 0xaec0e8, gap: .2 },
    moon: { colour: 0x9db4e6, intensity: .5, dir: dir(-.47, .78, .4) },
  },
  cape: {
    sky: { zenith: 0x0a101d, horizon: 0x37445a, glow: 0x8796ac, glowDir: dir(-.35, .3, -.85), stars: .25, cloud: .7, scroll: 1.4, land: .5 },
    ring: { at: [-60, 10, -400], radius: 250, tilt: [0, .2, .05], edge: 0xaec0e8, gap: .2 },
    moon: { colour: 0xaab4c8, intensity: .7, dir: dir(-.35, .55, -.76) },
  },
}

// Tileable value noise: r and g cloud bodies, b their fine breakup.
function noiseMap() {
  const size = 512, data = new Uint8Array(size * size * 4)
  let seed = 90210
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  for (let c = 0; c < 3; c++) {
    const field = new Float32Array(size * size)
    let weight = 1, sum = 0
    for (let n = c === 2 ? 16 : 4; n <= 256; n *= 2) {
      const grid = Float32Array.from({ length: n * n }, random)
      for (let y = 0; y < size; y++) {
        const fy = y * n / size, j = fy | 0, b = fy - j, v = b * b * (3 - 2 * b), r0 = j * n, r1 = (j + 1) % n * n
        for (let x = 0; x < size; x++) {
          const fx = x * n / size, i = fx | 0, a = fx - i, u = a * a * (3 - 2 * a), k = (i + 1) % n
          field[y * size + x] += weight * ((grid[r0 + i] * (1 - u) + grid[r0 + k] * u) * (1 - v) + (grid[r1 + i] * (1 - u) + grid[r1 + k] * u) * v)
        }
      }
      sum += weight
      weight *= .55
    }
    // Stretched about the middle, so a threshold has something to bite on.
    for (let i = 0; i < field.length; i++) data[i * 4 + c] = Math.max(0, Math.min(255, 128 + (field[i] / sum - .5) * 440))
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Shared by the dome and the ring, so the ring stands in the same air and behind the same cloud.
const SKY = `
uniform vec3 zenith, mid, horizon, glow, glowDir, seaColour;
uniform float stars, cover, drift, land, sea, disc, flash;
uniform sampler2D field;
float h21(vec2 p){ p = fract(p*vec2(234.34, 435.35)); p += dot(p, p + 34.23); return fract(p.x*p.y); }
// Cloud thickness along a ray: a deck overhead, seen flatter and longer towards the horizon.
float thick(vec2 q){
  vec2 wind = vec2(drift*.0021, drift*.0006);
  vec4 warp = texture2D(field, q*.11 + wind*.5);
  float body = texture2D(field, q*.19 + wind + (warp.rg - .5)*.16).r;
  float tear = texture2D(field, q*.53 - wind*1.4 + (warp.gr - .5)*.2).g;
  float fine = texture2D(field, q*1.3 + wind*2.).b;
  return body*.62 + tear*.3 + fine*.16 - .04;
}
vec4 weather(vec3 d){
  float up = max(d.y, 0.);
  vec2 q = d.xz/(up + .16);
  float t = thick(q);
  float edge = .82 - cover*.56;
  float a = smoothstep(edge, edge + .22, t) * smoothstep(.005, .09, up) * step(.001, cover);
  // The side of a cloud towards the glow is lit: less cloud that way than here.
  vec2 to = normalize(glowDir.xz/(max(glowDir.y, 0.) + .16) - q + 1e-4);
  float lit = clamp((t - thick(q + to*.16))*5.5, 0., 1.);
  float near = pow(max(dot(d, glowDir), 0.), 3.);
  float deep = smoothstep(edge + .1, edge + .42, t);
  vec3 body = mix(mix(zenith, horizon, .5), zenith*.55, deep);
  body += glow*(lit*(.1 + .75*near) + (1. - deep)*.5*pow(near, 3.)) + flash*vec3(.4, .46, .6)*(1. - deep*.7);
  return vec4(body, a);
}
vec3 clearSky(vec3 d){
  float up = max(d.y, 0.);
  vec3 c = up < .16 ? mix(horizon, mid, smoothstep(0., .16, up)) : mix(mid, zenith, smoothstep(.16, .75, up));
  float g = max(dot(d, glowDir), 0.);
  vec2 flat2 = normalize(d.xz + 1e-5);
  float side = max(dot(flat2, normalize(glowDir.xz + 1e-5)), 0.);
  c += glow*(pow(g, 6.)*.3 + pow(g, 40.)*.35 + pow(side, 4.)*exp(-up*9.)*.45);
  return c + flash*vec3(.42, .5, .66);
}
`

const DOME = SKY + `
varying vec3 ray;
void main(){
  vec3 d = normalize(ray);
  vec3 c = clearSky(d);
  float up = d.y;
  vec4 cloud = weather(d);
  if (stars > 0. && up > .03) {
    vec2 q = d.xz/(up + .6)*190.;
    vec2 cell = floor(q);
    float s = h21(cell);
    float point = smoothstep(.26, .03, length(fract(q) - .5 - (vec2(h21(cell + 7.), h21(cell + 13.)) - .5)*.5));
    float bright = (s - .962)*26.;
    c += mix(vec3(1., .86, .7), vec3(.7, .8, 1.), h21(cell + 3.))*stars*step(.962, s)*point*(bright*bright*1.6 + .12)*smoothstep(.03, .2, up);
  }
  if (disc > 0.) {
    float away = acos(clamp(dot(d, glowDir), -1., 1.));
    vec2 face = vec2(d.x - glowDir.x, d.y - glowDir.y)/disc;
    float marks = texture2D(field, face*.11 + .3).r;
    c = mix(c, vec3(1.5, 1.6, 1.85)*(.62 + .55*marks), smoothstep(disc, disc*.92, away));
    c += glow*exp(-away*22.)*.5;
  }
  c = mix(c, cloud.rgb, cloud.a*.94);
  // The air low down holds what light there is, so the horizon sits far behind everything.
  float low = exp(-max(up, 0.)*16.);
  c = mix(c, clearSky(vec3(d.x, 0., d.z)), low*.7);
  if (land > 0.) {
    float a = atan(d.x, -d.z)/6.28318;
    vec3 air = clearSky(normalize(vec3(d.x, .02, d.z)));
    // Far hills and city, then a nearer row of blocks and cranes, both only shapes in the haze.
    float n1 = texture2D(field, vec2(a*3., .21)).r, h1 = .012 + n1*.04 + h21(vec2(floor(a*420.), 2.))*.012;
    float w = fwidth(up) + 1e-5;
    c = mix(c, mix(air, zenith, .5)*.82, land*smoothstep(h1 + w, h1 - w, up));
    float cell = floor(a*150.), r = h21(vec2(cell, 9.));
    float h2 = .004 + r*r*.04*texture2D(field, vec2(a*5., .63)).g;
    float mast = step(.93, h21(vec2(floor(a*900.), 4.)))*.03;
    c = mix(c, mix(air, zenith, .72)*.55, land*smoothstep(h2 + mast + w, h2 + mast - w, up));
  }
  if (up < 0.) {
    vec3 under = mix(horizon, zenith, .6)*.5;
    if (sea > 0.) {
      // Above the weather: a floor of cloud to the horizon, lit on the moon's side.
      vec2 q = d.xz/(-up + .035);
      float t = thick(q*.35 + 3.), to = thick(q*.35 + 3. + normalize(glowDir.xz)*.09);
      float lit = clamp((t - to)*5. + .25, 0., 1.);
      under = mix(seaColour*.16, seaColour*.62, smoothstep(.28, .72, t)) + glow*lit*(.1 + .35*pow(max(dot(normalize(d.xz), normalize(glowDir.xz)), 0.), 6.));
    }
    c = mix(c, under, smoothstep(0., sea > 0. ? .12 : .07, -up)*(sea > 0. ? 1. : .85));
    if (sea > 0.) c = mix(c, horizon, exp(up*14.)*.5);
  }
  // Grain below one step of the screen, so a dark gradient never bands.
  c += (h21(gl_FragCoord.xy) - .5)*.0022;
  gl_FragColor = vec4(max(c, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const RING = SKY + `
uniform vec3 edge;
uniform float gap, haze, face;
varying vec3 ray, n;
varying vec2 at;
void main(){
  vec3 d = normalize(ray);
  float angle = at.x, part = at.y;
  // Broken at the crown, raggedly, and missing lengths of rail and spokes elsewhere.
  float top = abs(atan(sin(angle - 1.5708), cos(angle - 1.5708)));
  float seg = floor(angle*90./6.28318 + .5);
  float r = h21(vec2(seg, part));
  if (top < gap*(.6 + .8*h21(vec2(seg, 5.)) + (part > 1.5 ? .5 : 0.) - (part < .5 ? .25 : 0.))) discard;
  if ((part > 1.5 && part < 2.5 && r < .07) || (part > .5 && part < 1.5 && h21(vec2(floor(angle*14.), 8.)) < .09)) discard;
  vec3 air = clearSky(d);
  float panel = h21(vec2(floor(angle*360./6.28318), floor(part) + 2.));
  // Plates, seams and open bays, so it reads as something bolted together and not a drawn arc.
  float seam = step(.9, fract(angle*180./3.14159*.5)) + step(.8, fract(angle*97.))*step(.6, h21(vec2(seg, 3.)));
  float bay = step(.82, h21(vec2(floor(angle*720./6.28318), floor(part)*7.)));
  vec3 c = mix(zenith, horizon, .15)*(.12 + .45*panel)*(1. - .4*bay);
  vec3 nn = normalize(n);
  if (dot(nn, d) > 0.) nn = -nn;
  // Lit from one side: the glow, taken round far enough that the faces turned to us can catch it.
  vec3 key = normalize(cross(vec3(0., 1., 0.), glowDir)*.8 + vec3(0., .25, 0.) - d*.35 + glowDir*.3);
  float facing = pow(max(dot(nn, key), 0.), 2.);
  float rim = pow(1. - abs(dot(nn, d)), 3.);
  c += edge*(facing*(.16 + .5*panel)*(1. - .7*bay) + rim*(.05 + .12*max(dot(d, glowDir), 0.)) + face*abs(dot(nn, d))*(.2 + .8*panel*panel));
  c *= 1. - .45*min(seam, 1.);
  c += flash*vec3(.2, .23, .3);
  // Air in front of it: thickest at its feet.
  float h = clamp(haze + (1. - smoothstep(.0, .2, d.y))*.55, 0., .97);
  c = mix(c, air, h);
  vec4 cloud = weather(d);
  c = mix(c, cloud.rgb, cloud.a*smoothstep(.2, .9, cloud.a)*.45);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// One sky, so one set of values: the far city (citysky-horizon.js) takes its haze from the same ones.
export const skyUniforms = {
  zenith: { value: new T.Color() }, mid: { value: new T.Color() }, horizon: { value: new T.Color() }, glow: { value: new T.Color() },
  glowDir: { value: new T.Vector3(0, 1, 0) }, seaColour: { value: new T.Color() }, edge: { value: new T.Color() },
  stars: { value: 0 }, cover: { value: .5 }, drift: { value: 0 }, land: { value: 1 }, sea: { value: 0 }, disc: { value: 0 }, flash: { value: 0 },
  gap: { value: 0 }, haze: { value: .3 }, face: { value: 0 }, field: { value: /** @type {T.Texture|null} */ (null) },
}
const uniforms = skyUniforms

// Unit of 260 m: two rails, ninety spokes between them, heavier modules every tenth, and a thin outer guide.
function ringShape() {
  const parts = []
  const add = (g, part) => {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    const p = g.attributes.position, at = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i += 3) {
      // One angle per face, so no triangle wraps from a full turn back to nothing.
      let a = Math.atan2(p.getY(i) + p.getY(i + 1) + p.getY(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2))
      for (let k = i; k < i + 3; k++) {
        const own = Math.atan2(p.getY(k), p.getX(k))
        at[k * 2] = (own + Math.round((a - own) / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2) % (Math.PI * 2)
        at[k * 2 + 1] = part
      }
    }
    g.setAttribute('turn', new T.BufferAttribute(at, 2))
    parts.push(g)
  }
  add(new T.TorusGeometry(260, 6.5, 6, 360), 0)
  add(new T.TorusGeometry(241, 2.2, 4, 300), 1)
  add(new T.TorusGeometry(273, .9, 3, 240), 1)
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2
    add(new T.BoxGeometry(19, 1.7, 2.4).translate(250, 0, 0).rotateZ(a), 2)
    add(new T.BoxGeometry(25, .7, .7).rotateZ(i % 2 ? .75 : -.75).translate(250, 0, 0).rotateZ(a + Math.PI / 90), 2)
    if (i % 6 === 0) add(new T.BoxGeometry(17, 15, 17).translate(262, 0, 0).rotateZ(a), 3)
    if (i % 6 === 3) add(new T.BoxGeometry(12, 1.1, 1.1).translate(279, 0, 0).rotateZ(a), 3)
  }
  return mergeGeometries(parts)
}

/** @param {T.Scene} scene */
export function createPlaceSky(scene) {
  if (scene.userData.placeSky) return scene.userData.placeSky
  uniforms.field.value ||= noiseMap()
  const dome = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 ray; void main(){ ray = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); gl_Position = p.xyww; }',
    fragmentShader: DOME,
  }))
  const ring = new T.Mesh(ringShape(), new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: `attribute vec2 turn; varying vec3 ray, n; varying vec2 at;
      void main(){
        vec4 w = modelMatrix*vec4(position, 1.);
        ray = w.xyz - cameraPosition; n = normalize(mat3(modelMatrix)*normal); at = turn;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: RING,
  }))
  dome.name = 'Night sky'
  ring.name = 'Night sky / Aphelion ring'
  for (const m of [dome, ring]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false }
  // Solid things first, so only the sky that shows is worked out.
  ring.renderOrder = 4
  dome.renderOrder = 5
  scene.add(dome, ring)

  const away = new T.Vector3(), eyeAt = new T.Vector3(0, 1.55, 0)
  let drift = 0, moonBase = 0, moonLight = null
  // frame.js draws rain and halos with no background: keep the colour object, never replace it.
  const backdrop = /** @type {any} */ (scene.background)
  // The colours above are what should be seen; the night's exposure would lift them by half again.
  const GAIN = (colour, value) => colour.set(value).multiplyScalar(.62)
  function place() {
    ring.position.set(eyeAt.x + away.x, away.y, eyeAt.z + away.z)
    ring.updateMatrixWorld()
  }
  function show(mood, { woken = false, id = '', map = 'ridge', stop = 0 } = {}) {
    const key = id === 'relay-club' && stop >= 2 ? 'club' : id
    const own = SKIES[key] || SKIES[map] || SKIES.ridge
    const pick = name => (mood?.[name] && typeof mood[name] === 'object' ? mood[name] : own[name])
    const sky = (woken && mood?.litSky && typeof mood.litSky === 'object' ? mood.litSky : null) || pick('sky')
    const hoop = mood && 'ring' in mood ? mood.ring : own.ring
    const moon = pick('moon')
    GAIN(uniforms.zenith.value, sky.zenith)
    GAIN(uniforms.horizon.value, sky.horizon)
    GAIN(uniforms.glow.value, sky.glow)
    if (sky.mid !== undefined) GAIN(uniforms.mid.value, sky.mid)
    else uniforms.mid.value.copy(uniforms.zenith.value).lerp(uniforms.horizon.value, .42)
    // A place whose lamp is lit warms its own sky a little, without a sky of its own.
    if (woken && sky !== mood?.litSky) uniforms.horizon.value.lerp(GAIN(new T.Color(), 0x6a4a3a), .14)
    uniforms.glowDir.value.fromArray(sky.glowDir).normalize()
    uniforms.stars.value = sky.stars ?? 0
    uniforms.cover.value = sky.cloud ?? .5
    uniforms.land.value = sky.land ?? 1
    uniforms.sea.value = sky.sea ? 1 : 0
    if (sky.sea) GAIN(uniforms.seaColour.value, sky.sea)
    uniforms.disc.value = (sky.disc ?? 0) * Math.PI / 360
    drift = sky.scroll ?? 1
    ring.visible = !!hoop
    if (hoop) {
      away.fromArray(hoop.at)
      ring.scale.setScalar(hoop.radius / 260)
      const [rx = 0, ry = 0, rz = 0] = hoop.tilt || []
      ring.rotation.set(rx, ry, rz)
      GAIN(uniforms.edge.value, hoop.edge)
      uniforms.gap.value = hoop.gap ?? 0
      uniforms.haze.value = hoop.haze ?? .3
      uniforms.face.value = hoop.face ?? 0
      place()
    }
    // Fog: the mood's own once the place file has written its sky, else the plan's.
    const written = mood?.sky && typeof mood.sky === 'object'
    const tint = written ? woken ? mood.litFog ?? mood.fog : mood.fog : own.fog ?? (woken ? mood?.litFog : mood?.fog)
    const thickness = written ? mood.density * (woken ? .8 : 1) : own.density !== undefined ? woken ? own.litDensity ?? own.density * .85 : own.density : null
    if (scene.fog) {
      if (tint !== undefined) scene.fog.color.set(tint)
      else scene.fog.color.copy(uniforms.horizon.value)
      if (thickness !== null) /** @type {any} */ (scene.fog).density = thickness
      else if (map === 'cape') /** @type {any} */ (scene.fog).density = .012
      else /** @type {any} */ (scene.fog).density = .018
    }
    backdrop?.copy(uniforms.horizon.value)
    moonLight ||= scene.children.find(o => /** @type {any} */ (o).isDirectionalLight && o.castShadow)
    if (moonLight && moon) {
      moonLight.color.set(moon.colour)
      moonBase = moonLight.intensity = moon.intensity
      const [x, y, z] = moon.dir
      // Never so low that one roof's shadow crosses the whole map.
      const low = Math.max(y, .38), flat = Math.sqrt((1 - low * low) / Math.max(1e-4, x * x + z * z))
      moonLight.position.set(x * flat, low, z * flat).multiplyScalar(100)
      moonLight.updateMatrixWorld()
      moonLight.shadow.needsUpdate = true
    }
  }
  /** @param {number} dt @param {{x:number,y:number,z:number}=} eye */
  function frame(dt, eye) {
    // A step of time is the same whoever asks, so two callers cannot speed the weather up.
    uniforms.drift.value = performance.now() / 1000 % 4000 * drift
    if (eye) { eyeAt.set(eye.x, eye.y, eye.z); if (ring.visible) place() }
    if (uniforms.flash.value > 0) {
      uniforms.flash.value = Math.max(0, uniforms.flash.value - (dt || .016) * 8)
      if (moonLight) moonLight.intensity = moonBase + uniforms.flash.value * (3 - Math.min(3, moonBase))
    }
  }
  function flash(k = 1) { uniforms.flash.value = k }
  return scene.userData.placeSky = { show, frame, flash, dome, ring }
}
