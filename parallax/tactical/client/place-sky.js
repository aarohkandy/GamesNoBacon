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
    ring: { at: [-90, 30, -380], radius: 260, tilt: [0, .42, 0], edge: 0xc4d0ea, gap: .11, haze: .1 },
    moon: { colour: 0xaebbd8, intensity: .7, dir: dir(-.34, .6, -.72) }, fog: 0x232a3c, density: .022,
  },
  'orchid-row': {
    sky: { zenith: 0x03100e, horizon: 0x1d5142, glow: 0x6fbf98, glowDir: dir(-.96, .12, -.25), stars: 0, cloud: .7, scroll: .8 },
    // Three quarters on, so it is plainly a wheel: edge-on it read as a tower.
    ring: { at: [-400, 60, 130], radius: 300, tilt: [0, 1.15, -.12], edge: 0x8fe0b4, gap: .08, haze: .08 },
    moon: { colour: 0x9fe0c0, intensity: .55, dir: dir(-.8, .55, .2) }, fog: 0x0c201c, density: .024,
  },
  'needle-lane': {
    sky: { zenith: 0x0a0c12, horizon: 0x253048, glow: 0x6a4632, glowDir: dir(.96, .2, .2), stars: 0, cloud: .7, scroll: .9 },
    ring: { at: [420, 160, 60], radius: 230, tilt: [0, -1.45, .2], edge: 0xd8a27c, gap: .1, haze: .08 },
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
    sky: { zenith: 0x08090f, horizon: 0x2d3350, glow: 0xff7a1e, glowDir: dir(0, .05, -1), stars: 0, cloud: .8, scroll: 1.6 },
    ring: { at: [-140, 40, -380], radius: 220, tilt: [0, .3, 0], edge: 0xffa060, gap: .2, haze: .7 },
    moon: { colour: 0x9db2ff, intensity: .3, dir: dir(.3, .7, -.65) }, fog: 0x191722, density: .018,
  },
  club: {
    sky: { zenith: 0x09080b, horizon: 0x2b202c, glow: 0x553052, glowDir: dir(.2, .35, 1), stars: 0, cloud: .74, scroll: 2.2, soft: 1.3 },
    ring: { at: [100, 60, 380], radius: 240, tilt: [0, 2.9, 0], edge: 0xb060a0, gap: .2, haze: .82 },
    moon: { colour: 0xb060a0, intensity: .2, dir: dir(.3, .7, .65) }, fog: 0x1a0d1c, density: .022,
  },
  concourse: {
    sky: { zenith: 0x0d0d18, horizon: 0x2d3052, glow: 0x54598a, glowDir: dir(.93, .2, .12), stars: 1, cloud: .12, scroll: .15 },
    // A halo round the clock dial as the first stop sees it.
    ring: { at: [361, 138, 49], radius: 78, tilt: [0, -1.71, 0], edge: 0xdaddff, gap: 0, face: .16, haze: .08, bold: 2.3 },
    moon: { colour: 0xbcc2ff, intensity: .5, dir: dir(.85, .5, .15) }, fog: 0x1a1b2e, density: .016,
  },
  turbine: {
    sky: { zenith: 0x1c2d31, horizon: 0x6e4f3e, glow: 0xff6a20, glowDir: dir(0, .42, -1), stars: 0, cloud: .82, scroll: 1.2, land: .6,
      // Stacks burning beyond the roofs to the west: smoke first, the fire behind it.
      smoke: { dir: [-.93, -.37], fire: 0x96603a } },
    ring: { at: [240, 40, -390], radius: 220, tilt: [0, -.5, .1], edge: 0xff8040, gap: .2 },
    moon: { colour: 0x9fc8bc, intensity: .5, dir: dir(.75, .55, -.35) }, fog: 0x16181a, density: .016,
  },
  // A low moon in the gap left of the deckhouse, and one leg of the ring rising out of the cloud
  // (never the whole arch: that is the finale's).
  'flight-deck': {
    // A few torn high veils: a clear gradient from rim to zenith reads as a gradient.
    sky: { zenith: 0x070d24, mid: 0x192c52, horizon: 0x506c9c, glow: 0x93abe0, glowDir: dir(-.442, .225, -.868), stars: .85, cloud: .24, soft: 1.8, scroll: 1.2, land: 0, sea: 0x9fb4dc, disc: 3 },
    ring: { at: [-330, -60, -265], radius: 230, tilt: [0, 0, 0], edge: 0xdbe6ff, gap: .1, haze: .12 },
    moon: { colour: 0xb8ccff, intensity: 1.4, dir: dir(-.442, .45, -.868) }, fog: 0x16233f, density: .004,
  },
  // No ring in this sky: the sea stands up where it would be (places-art/port-meridian.js).
  'port-meridian': {
    sky: { zenith: 0x10151e, horizon: 0x3a4658, glow: 0x8796ac, glowDir: dir(.68, .16, -.72), stars: 0, cloud: .9, scroll: 6, land: 0, tear: dir(.3, .47, -.83) },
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

// Tileable value noise, 0..1 about .5, stretched so a threshold has something to bite on.
function fbm(size, from, to, random) {
  const field = new Float32Array(size * size)
  let weight = 1, sum = 0
  for (let n = from; n <= to; n *= 2) {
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
  for (let i = 0; i < field.length; i++) field[i] = Math.max(0, Math.min(1, .5 + (field[i] / sum - .5) * 1.72))
  return field
}
// Bilinear and wrapping; u and v in turns of the tile.
function tap(field, size, u, v) {
  const x = (u - Math.floor(u)) * size, y = (v - Math.floor(v)) * size, i = x | 0, j = y | 0, a = x - i, b = y - j
  const r0 = j * size, r1 = (j + 1) % size * size, k = (i + 1) % size
  return (field[r0 + i] * (1 - a) + field[r0 + k] * a) * (1 - b) + (field[r1 + i] * (1 - a) + field[r1 + k] * a) * b
}
// Height, its slope along x and y (so one look in the shader also says where the light falls), and breakup.
function reliefMap(size, height, breakup, reach) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    const row = y * size, up = (y + reach) % size * size, down = (y - reach + size) % size * size
    for (let x = 0; x < size; x++) {
      const i = row + x
      data[i * 4] = Math.max(0, Math.min(255, height[i] * 255))
      data[i * 4 + 1] = Math.max(0, Math.min(255, (.5 + (height[row + (x + reach) % size] - height[row + (x - reach + size) % size]) * 1.2) * 255))
      data[i * 4 + 2] = Math.max(0, Math.min(255, (.5 + (height[up + x] - height[down + x]) * 1.2) * 255))
      data[i * 4 + 3] = breakup[i] * 255
    }
  }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
const seeded = seed => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

// The overcast, warped and torn once while loading instead of on every pixel of every frame.
function deckMap() {
  const random = seeded(90210), size = 1024
  const r = fbm(512, 4, 256, random), g = fbm(512, 4, 128, random), b = fbm(512, 16, 64, random)
  const height = new Float32Array(size * size), fine = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size, i = y * size + x
      const wu = tap(r, 512, u + .37, v + .61) - .5, wv = tap(g, 512, u + .13, v + .29) - .5
      const body = tap(r, 512, u + wu * .16, v + wv * .16), tear = tap(g, 512, u * 3 + wv * .5, v * 3 + wu * .5)
      fine[i] = tap(b, 512, u * 7, v * 7)
      height[i] = body * .65 + tear * .28 + fine[i] * .1 - .015
    }
  }
  return reliefMap(size, height, fine, 16)
}

// The top of the cloud seen from above: round heads of every size, and deep lanes between them.
function swellMap() {
  const random = seeded(4471), size = 512
  const height = new Float32Array(size * size)
  for (const [cells, weight] of [[6, .55], [13, .3], [29, .15]]) {
    const px = Float32Array.from({ length: cells * cells }, random), py = Float32Array.from({ length: cells * cells }, random)
    const tall = Float32Array.from({ length: cells * cells }, () => .45 + .55 * random())
    for (let y = 0; y < size; y++) {
      const fy = y * cells / size, j = fy | 0
      for (let x = 0; x < size; x++) {
        const fx = x * cells / size, i = fx | 0
        let top = 0
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const a = (i + di + cells) % cells, c = (j + dj + cells) % cells * cells + a
          const dx = i + di + px[c] - fx, dy = j + dj + py[c] - fy, round = 1 - (dx * dx + dy * dy) * .8
          if (round > 0) top = Math.max(top, Math.sqrt(round) * tall[c])
        }
        height[y * size + x] += top * weight
      }
    }
  }
  // Long valleys under the heads, and a ragged edge on them.
  const broad = fbm(size, 3, 24, random), ragged = fbm(size, 24, 192, random)
  for (let i = 0; i < height.length; i++) height[i] = Math.max(0, Math.min(1, height[i] * .72 + broad[i] * .52 + (ragged[i] - .5) * .16 - .14))
  return reliefMap(size, height, broad, 3)
}

// The far hills and the nearer roofs and cranes, one column each: r and g are their heights, tenths of a radian.
function landMap() {
  const random = seeded(771), size = 2048
  const hills = fbm(64, 4, 64, random), lumps = fbm(64, 4, 32, random)
  const data = new Uint8Array(size * 4)
  let block = 0, tall = 0, house = 0, roof = 0
  for (let x = 0; x < size; x++) {
    const a = x / size
    if (x >= block) { block = x + 6 + random() * 18; tall = random() ** 2 * .04 }
    if (x >= house) { house = x + 3 + random() * 6; roof = random() * .012 }
    const mast = random() > .985 ? .028 : 0
    data[x * 4] = (.012 + tap(hills, 64, a * 3, .21) * .04 + roof) * 2550
    data[x * 4 + 1] = (.004 + tall * tap(lumps, 64, a * 5, .63) * 1.6 + mast) * 2550
    data[x * 4 + 3] = 255
  }
  const map = new T.DataTexture(data, size, 1)
  map.wrapS = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

// Stars as a long exposure has them: a few bright, very many faint, in drifts and along one pale band,
// none of them two alike in colour. Points, so each is a pixel or two however wide the screen.
const BAND = dir(.62, .34, .7)
function starField() {
  const random = seeded(12007), count = 14000
  const at = new Float32Array(count * 3), tint = new Float32Array(count * 3), size = new Float32Array(count)
  const around = dir(BAND[2], 0, -BAND[0]), over = [BAND[1] * around[2] - BAND[2] * around[1], BAND[2] * around[0] - BAND[0] * around[2], BAND[0] * around[1] - BAND[1] * around[0]]
  const bell = () => Math.sqrt(-2 * Math.log(1 - random() * .999)) * Math.cos(random() * Math.PI * 2)
  const anywhere = () => { const y = random() * 2 - 1, a = random() * Math.PI * 2, q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a)] }
  const drifts = Array.from({ length: 190 }, anywhere)
  for (let i = 0; i < count; i++) {
    let p
    for (let tries = 0; tries < 8; tries++) {
      const kind = random()
      if (kind < .3) { const a = random() * Math.PI * 2, w = bell() * .11, c = Math.cos(a), s = Math.sin(a); p = dir(...[0, 1, 2].map(k => around[k] * c + over[k] * s + BAND[k] * w)) }
      else if (kind < .55) { const c = drifts[random() * drifts.length | 0]; p = dir(c[0] + bell() * .045, c[1] + bell() * .045, c[2] + bell() * .045) }
      else p = anywhere()
      if (p[1] > .02) break
    }
    at.set(p, i * 3)
    const bright = .055 + .13 * random() ** 3 + 1.7 * random() ** 30
    const heat = random()
    const colour = heat < .1 ? [1, .83, .68] : heat < .3 ? [1, .93, .83] : heat < .75 ? [.93, .95, 1] : [.72, .82, 1]
    tint.set(colour.map(c => c * bright), i * 3)
    size[i] = 1.35 + Math.min(1.4, bright * 1.2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(at, 3))
  g.setAttribute('tint', new T.BufferAttribute(tint, 3))
  g.setAttribute('wide', new T.BufferAttribute(size, 1))
  return g
}

// Shared by the dome, the ring and the stars, so all stand in the same air and behind the same cloud.
const SKY = `
uniform vec3 zenith, mid, horizon, glow, glowDir, seaColour;
uniform float stars, cover, drift, land, sea, disc, flash, soft;
uniform sampler2D deck;
float h21(vec2 p){ p = fract(p*vec2(234.34, 435.35)); p += dot(p, p + 34.23); return fract(p.x*p.y); }
#ifdef STARS
#define LOOK(uv) texture2D(deck, uv)
#else
#define LOOK(uv) texture2D(deck, uv, soft)
#endif
vec4 weather(vec3 d){
  float up = max(d.y, 0.);
  vec2 q = d.xz/(up + .16);
  vec2 wind = vec2(drift*.0004, drift*.00011);
  vec4 body = LOOK(q*.14 + wind);
  // A second, broader sheet sliding the other way, so the weather changes shape and not only place.
  float roll = LOOK(q.yx*.071 - wind*.45 + .5).r;
  float t = body.r + (roll - .5)*.46;
  float edge = .82 - cover*.56;
  float a = smoothstep(edge - .03, edge + .27, t) * smoothstep(.005, .09, up) * step(.001, cover);
  // The side of a cloud towards the glow is lit: it falls away that way.
  vec2 to = normalize(glowDir.xz/(max(glowDir.y, 0.) + .16) - q + 1e-4);
  float lit = clamp(dot((.5 - body.gb)/1.2, to)*5.5, 0., 1.);
  float near = pow(max(dot(d, glowDir), 0.), 3.);
  float deep = smoothstep(edge + .1, edge + .42, t);
  vec3 body3 = mix(mix(zenith, horizon, .5), zenith*.72, deep*.8);
  body3 += glow*(lit*(.07 + .66*near) + (1. - deep)*.5*pow(near, 3.)) + flash*vec3(.55, .66, .9)*(.02 + .5*pow(max(dot(d, glowDir), 0.), 3.)*(.12 + lit + .5*(1. - deep)*roll*roll))*(1. - deep*.6);
  return vec4(body3, a);
}
vec3 clearSky(vec3 d){
  float up = max(d.y, 0.);
  vec3 c = up < .16 ? mix(horizon, mid, smoothstep(0., .16, up)) : mix(mid, zenith, smoothstep(.16, .75, up));
  float g = max(dot(d, glowDir), 0.);
  vec2 flat2 = normalize(d.xz + 1e-5);
  float side = max(dot(flat2, normalize(glowDir.xz + 1e-5)), 0.);
  c += glow*(pow(g, 6.)*.3 + pow(g, 40.)*.35 + pow(side, 4.)*exp(-up*9.)*.45);
  return c + flash*vec3(.06, .075, .11);
}
`
// Under one step of the screen in light and dark alike, so no gradient ever bands.
const DITHER = `
vec3 dithered(vec3 c){ return max(c + (h21(gl_FragCoord.xy + fract(drift)) - .5)*(.0004 + .007*sqrt(max(c, 0.))), 0.); }
`

const DOME = SKY + DITHER + `
uniform sampler2D swell, skyline;
uniform vec3 moonDir, smokeFire;
uniform vec2 smokeTo;
uniform float smoke, tear;
uniform vec3 tearDir;
varying vec3 ray;
void main(){
  vec3 d = normalize(ray);
  vec3 c = clearSky(d);
  float up = d.y;
  if (stars > .3 && up > 0.) {
    // The pale band the thickest stars lie in, broken by dust.
    float off = dot(d, vec3(${BAND.map(v => v.toFixed(4)).join(', ')}));
    vec4 dust = texture2D(deck, d.xz*.55 + d.y*.21);
    float band = exp(-off*off*22.)*smoothstep(.34, .72, dust.r + (dust.a - .5)*.35);
    c += vec3(.03, .035, .052)*stars*band*smoothstep(.08, .4, up);
  }
  if (disc > 0.) {
    float away = acos(clamp(dot(d, glowDir), -1., 1.));
    float r = disc*.72;
    if (away < r*1.1) {
      vec2 face = vec2(d.x - glowDir.x, d.y - glowDir.y)/r;
      float marks = smoothstep(.3, .75, texture2D(deck, face*.09 + .31).r)*.7 + texture2D(deck, face*.3 + .7).a*.3;
      // Darker towards its own rim, as a round thing is.
      vec3 moon = vec3(1.5, 1.55, 1.68)*(.55 + .6*marks)*(1. - .35*pow(away/r, 4.));
      c = mix(c, moon, smoothstep(r, r*.94, away));
    }
    c += glow*(exp(-away*30.)*.3 + exp(-away*7.)*.07);
  }
  vec4 cloud = weather(d);
  c = mix(c, cloud.rgb, cloud.a*.94);
  if (tear > 0. && dot(d, tearDir) > .5) {
    vec2 off = vec2(dot(d, normalize(vec3(-tearDir.z, 0., tearDir.x))), d.y - tearDir.y);
    vec4 rag = texture2D(deck, off*.9 + vec2(drift*.0006, .4), .5);
    float line = off.y - off.x*.22 + (rag.r - .5)*.2 + (rag.a - .5)*.05;
    // Bright along the slit, with its lips of cloud lit from behind.
    float wide = exp(-off.x*off.x*9.);
    float slit = exp(-line*line*1400.)*wide*smoothstep(.25, .6, rag.a);
    float lips = exp(-line*line*90.)*wide*(.3 + .7*rag.g);
    c += glow*(slit*6. + lips*1.1) + flash*vec3(.9, 1.05, 1.4)*(slit*1.6 + lips*.45);
  }
  // The air low down holds what light there is, so the horizon sits far behind everything.
  float low = exp(-max(up, 0.)*16.);
  if (low > .02) c = mix(c, clearSky(vec3(d.x, 0., d.z)), low*.7);
  if (smoke > 0. && up < .75) {
    vec2 h = normalize(d.xz + 1e-5);
    float side = dot(h, smokeTo);
    float most = smoothstep(-.15, .8, side)*smoke;
    if (most > 0.) {
      float a = atan(h.x*smokeTo.y - h.y*smokeTo.x, side);
      // Rising and leaning downwind: broad heads, and smaller ones turning inside them.
      vec2 uv = vec2(a*.2 - up*.1, up*.34 - drift*.0021);
      vec4 s1 = texture2D(deck, uv, 1.6);
      vec4 s2 = texture2D(deck, uv*2.7 + vec2(.4, -drift*.0026) + (s1.gb - .5)*.3, 1.4);
      // Columns: taller over some stacks than over others, narrow at the foot and spreading.
      float stacks = texture2D(deck, vec2(a*.37 + .2 - up*.12, .37), 3.).r;
      float body = s1.r*.75 + (s2.r - .5)*.75 + (stacks - .5)*.7;
      float thickness = smoothstep(.43, .72, body + (.24 - up*.6))*most;
      // The furnaces behind: low, unevenly, and only between the billows.
      float fire = exp(-max(up, 0.)*9.)*smoothstep(.35, .78, stacks)*most;
      c += smokeFire*(fire*1.25 + exp(-max(up, 0.)*3.2)*.26*most);
      // Each head catches the fire on its underside (where it thickens upwards) and is black on top.
      float under = clamp((s2.b - .5)*3. + (s1.b - .5)*2.5, 0., 1.);
      vec3 dirty = mix(zenith, horizon, .3)*(.3 + .7*s2.r) + smokeFire*under*(.1 + .9*exp(-max(up, 0.)*4.5)*(.35 + stacks));
      c = mix(c, dirty, thickness*.93);
    }
  }
  if (land > 0. && up < .12) {
    float a = atan(d.x, -d.z)/6.28318;
    vec3 air = clearSky(normalize(vec3(d.x, .02, d.z)));
    // Far hills and city, then a nearer row of blocks and cranes, both only shapes in the haze.
    vec2 top = texture2D(skyline, vec2(a, .5)).rg*.1;
    float w = fwidth(up) + 1e-5;
    c = mix(c, mix(air, zenith, .5)*.82, land*smoothstep(top.r + w, top.r - w, up));
    c = mix(c, mix(air, zenith, .72)*.55, land*smoothstep(top.g + w, top.g - w, up));
  }
  if (sea > 0. && up > -.05 && up < .27) {
    // Past the rail only the far edge of the floor shows, so it must stand up: two ranks of cumulus heads,
    // moonlit on their crowns and shoulders, dark in the clefts, sliding by at two speeds.
    float a = atan(d.x, -d.z)/6.28318;
    float towards = pow(max(dot(normalize(d.xz), normalize(moonDir.xz)), 0.), 3.);
    for (int k = 0; k < 2; k++) {
      float near = float(k);
      float u = a*(7. - near*3.) + drift*(.0004 + near*.0008) + near*.37;
      float ridge = texture2D(swell, vec2(u*.5, .17 + near*.43)).a;
      vec4 puff = texture2D(swell, vec2(u, up*(9. - near*3.5) + near*.2));
      float crest = -.008 - near*.02 + max(ridge - .34, 0.)*(.5 - near*.3) + (puff.r - .5)*.04;
      float w = fwidth(up) + .0015;
      float body = smoothstep(crest + w, crest - w, up);
      float deepIn = clamp((crest - up)/.06, 0., 1.);
      vec3 nn = normalize(vec3((.5 - puff.g)*6., (.5 - puff.b)*6. + .35, 1.));
      float sun = max(dot(nn, normalize(vec3(-.55, .7, .45))), 0.);
      vec3 heap = seaColour*(.035 + .03*near) + zenith*.25
        + seaColour*sun*sun*(.85 - .55*deepIn)*(.8 + .5*towards)*(.3 + puff.r)
        + seaColour*pow(1. - deepIn, 5.)*(.16 + .2*towards)
        + glow*(1. - deepIn)*(1. - deepIn)*(.04 + .2*towards);
      // The feet stand in the haze of the floor.
      heap = mix(heap, horizon, (.28 - near*.2) + smoothstep(.03, -.02, up)*.35);
      c = mix(c, heap, body);
    }
  }
  if (up < 0.) {
    if (sea > 0.) {
      // Above the weather: a floor of cloud to the horizon. Its heads stand up out of their own shadow.
      float down = -up;
      vec2 q = d.xz/(down + .045);
      vec2 wind = vec2(drift*.0022, drift*.0008);
      // Tall things are met sooner: look twice, the second time where the height found really is.
      float h = texture2D(swell, q*.062 + wind).r;
      h = texture2D(swell, q*(1. - .2*h)*.062 + wind).r;
      vec4 top = texture2D(swell, q*(1. - .2*h)*.062 + wind);
      vec3 n = normalize(vec3((.5 - top.g)*7., 1., (.5 - top.b)*7.));
      float sun = max(dot(n, moonDir), 0.);
      float high = smoothstep(.24, .82, top.r);
      float towards = pow(max(dot(normalize(d.xz), normalize(moonDir.xz)), 0.), 5.);
      vec3 under = seaColour*(.018 + .07*high) + zenith*.25*high
        + seaColour*sun*sun*(.08 + .92*high)*(.62 + .5*towards)*(.5 + top.a)
        + glow*towards*pow(high, 3.)*.16;
      // Distance takes the form away into one silver haze.
      under = mix(under, mix(horizon, seaColour*.34, .5), exp(-down*11.)*.85);
      c = mix(c, under, smoothstep(.012, .06, down));
    } else c = mix(c, mix(horizon, zenith, .6)*.5, smoothstep(0., .07, -up)*.85);
  }
  gl_FragColor = vec4(dithered(c), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const STARS = '#define STARS\n' + SKY + `
uniform float px;
attribute vec3 tint;
attribute float wide;
varying vec3 shine;
void main(){
  vec3 d = position;
  // None in the thick air low down, none through cloud, fewer beside the moon.
  float seen = smoothstep(.09, .36, d.y);
  if (stars <= 0. || seen <= 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; shine = vec3(0.); return; }
  seen *= (1. - weather(d).a)*(disc > 0. ? smoothstep(.02, .3, 1. - dot(d, glowDir)) : 1.);
  // A faint night shows only its brightest.
  float lum = max(tint.r, max(tint.g, tint.b));
  shine = tint*seen*smoothstep((1. - stars)*.14, (1. - stars)*.14 + .03, lum)*(.55 + .45*stars);
  gl_PointSize = wide*px;
  vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*d, 1.);
  gl_Position = p.xyww;
}
`
const STAR = `
varying vec3 shine;
void main(){
  vec2 p = gl_PointCoord*2. - 1.;
  gl_FragColor = vec4(shine*exp(-dot(p, p)*2.2)*1.7, 0.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const RING = SKY + DITHER + `
uniform vec3 edge, keyDir, spin;
uniform float gap, haze, face, bold, clock, halo;
uniform vec2 litAt;
varying vec3 ray, n, at3, n3;
varying vec2 at;
void main(){
  vec3 d = normalize(ray);
  float angle = at.x, part = at.y;
  float seg = floor(angle*90./6.28318 + .5);
  // Broken at the crown, raggedly, and missing lengths of rail and spokes elsewhere.
  float top = abs(atan(sin(angle - 1.5708), cos(angle - 1.5708)));
  if (part < 4.5) {
    if (top < gap*(.6 + .8*h21(vec2(seg, 5.)) + (part > 1.5 ? .4 : 0.) - (part < .5 ? .25 : 0.))) discard;
    if ((part > 1.5 && part < 2.5 && h21(vec2(seg, floor(at3.z*.2) + 9.)) < .09) || (part > .5 && part < 1.5 && h21(vec2(floor(angle*14.), 8.)) < .09)) discard;
  }
  vec3 nn = normalize(n);
  if (dot(nn, d) > 0.) nn = -nn;
  float diff = max(dot(nn, keyDir), 0.);
  diff *= diff;
  // Half of the wheel stands in the world's shadow: the side turned from the moon.
  float day = smoothstep(-.5, .6, cos(angle - litAt.x) + .25*(h21(vec2(floor(angle*40.), 3.)) - .5)*litAt.y);
  // What is on the far face of the truss is in the shade of what is on the near one.
  float back = step(at3.z*dot(spin, -d), -1.)*step(part, 2.5);
  float panel = h21(vec2(floor(angle*140.), floor(part) + floor(at3.z*.13)));
  float plate = .45 + .55*panel;
  plate *= 1. - .35*step(.9, fract(angle*170.)) - .2*step(.93, fract(length(at3.xy)*.21 + at3.z*.17));
  vec3 air = clearSky(d);
  if (part > 2.5 && part < 3.5) plate *= .62;
  vec3 c = mix(zenith, horizon, .2)*(.1 + .14*max(nn.y, 0.))*plate;
  c += edge*plate*(diff*(.03 + .55*day) + pow(1. - abs(dot(nn, d)), 3.)*.07*day + face*abs(dot(nn, d))*(.12 + .5*panel*panel));
  c *= 1. - .55*back;
  vec3 lamp = vec3(0.);
  if (part > 2.5 && part < 3.5) {
    // Rows of windows: the one thing up there whose size everybody knows. Nearly all dark.
    vec2 g = vec2(angle*256./3.4, (abs(n3.z) > .6 ? length(at3.xy) : at3.z + 40.)/4.1);
    vec2 cell = floor(g), f = fract(g);
    float pane = step(.22, f.x)*step(f.x, .74)*step(.3, f.y)*step(f.y, .74);
    // Too far to tell one from the next: then only the lit ones, not a moire of panes.
    float fine = smoothstep(.7, .3, fwidth(g.x) + fwidth(g.y));
    c *= 1. - .6*pane*fine;
    float home = h21(cell + floor(at3.z*.1));
    float lit = step(.988, home) + step(.86, h21(floor(cell/vec2(7., 2.)) + 3.))*step(.82, home);
    lamp = mix(vec3(1., .56, .2), vec3(.95, .82, .6), h21(cell + 5.))*min(lit, 1.)*pane*(.45 + .9*h21(cell + 11.));
  }
  if (part > 3.5 && part < 4.5) {
    float own = h21(vec2(seg, 17.));
    lamp = (own < .35 ? vec3(2.4, .14, .07) : vec3(1.6, 1.05, .55))*(own < .35 ? .25 + .75*step(.62, fract(clock*.37 + own*7.)) : 1.);
  }
  // Seen as a halo, its inner rail still carries a string of small lamps, some of them out.
  if (halo > 0. && part > .5 && part < 1.5) {
    float k = angle*84./6.28318;
    lamp = vec3(1.5, .92, .42)*smoothstep(.34, .08, abs(fract(k) - .5))*step(.3, h21(vec2(floor(k), 41.)));
  }
  c += flash*vec3(.2, .23, .3);
  // Air in front of it: thickest at its feet, and in banks, not in one smooth wash.
  float banks = texture2D(deck, vec2(angle*.4, d.y*1.7) + drift*.0002).r - .5;
  float low = 1. - smoothstep(-.02, .36, d.y + banks*.14);
  float h = clamp(haze*.55 + low*.72 + back*.12, 0., .98);
  c = mix(c, air, h);
  vec4 cloud = weather(d);
  float veil = cloud.a*cloud.a*.6;
  c = mix(c, cloud.rgb, veil);
  // A lamp carries through air that hides the steel.
  c += lamp*(1. - h*.6)*(1. - veil*.7);
  gl_FragColor = vec4(dithered(c), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// One sky, so one set of values: the far city (citysky-horizon.js) takes its haze from the same ones.
export const skyUniforms = {
  zenith: { value: new T.Color() }, mid: { value: new T.Color() }, horizon: { value: new T.Color() }, glow: { value: new T.Color() },
  glowDir: { value: new T.Vector3(0, 1, 0) }, seaColour: { value: new T.Color() }, edge: { value: new T.Color() },
  moonDir: { value: new T.Vector3(0, 1, 0) }, keyDir: { value: new T.Vector3(0, 1, 0) }, halo: { value: 0 }, spin: { value: new T.Vector3(0, 0, 1) }, litAt: { value: new T.Vector2() },
  smokeFire: { value: new T.Color() }, tear: { value: 0 }, tearDir: { value: new T.Vector3(0, 1, 0) }, smokeTo: { value: new T.Vector2(-1, 0) }, smoke: { value: 0 },
  stars: { value: 0 }, cover: { value: .5 }, soft: { value: .7 }, drift: { value: 0 }, clock: { value: 0 }, land: { value: 1 }, sea: { value: 0 }, disc: { value: 0 }, flash: { value: 0 },
  gap: { value: 0 }, haze: { value: .3 }, face: { value: 0 }, bold: { value: 1 }, px: { value: 1 },
  deck: { value: /** @type {T.Texture|null} */ (null) }, swell: { value: /** @type {T.Texture|null} */ (null) }, skyline: { value: /** @type {T.Texture|null} */ (null) },
}
const uniforms = skyUniforms

// In metres for a wheel of radius 260: a truss with two faces (outer and inner chords, spokes, braces and
// ties), long drums people lived in, lamps, and what hangs from the torn ends.
function ringShape() {
  const parts = [], random = seeded(5150)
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
  const box = (w, h, d) => new T.BoxGeometry(w, h, d)
  for (const z of [-9, 9]) {
    add(new T.TorusGeometry(268, 3.3, 4, 270).translate(0, 0, z), 0)
    add(new T.TorusGeometry(244, 2.2, 4, 240).translate(0, 0, z), 1)
  }
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2, half = a + Math.PI / 90
    for (const z of [-9, 9]) {
      add(box(24, 1.8, 1.8).translate(256, 0, z).rotateZ(a), 2)
      add(box(30, 1.1, 1.1).rotateZ((i + (z > 0 ? 1 : 0)) % 2 ? .64 : -.64).translate(256, 0, z).rotateZ(half), 2)
    }
    // Skin still on the far face, here and there: something solid for the light to lie on.
    if (random() < .3) add(box(17 + random() * 7, 17, .8).translate(256, 0, random() > .7 ? 9 : -9).rotateZ(half), 2)
    for (const r of [244, 268]) add(box(1, 1, 18).translate(r, 0, 0).rotateZ(a), 2)
    if (i % 6 === 0) add(box(13, 11, 24).translate(270, 0, 0).rotateZ(a), 3)
    if (i % 6 === 3) add(box(14, .9, .9).translate(276, 0, 0).rotateZ(a), 2)
    if (i % 10 === 4) add(box(2.6, 2.6, 2.6).translate(i % 20 === 4 ? 284 : 237, 0, i % 3 ? 10 : -10).rotateZ(a), 4)
  }
  // The drums: where the hull is still whole.
  for (const [from, length] of [[1.83, .82], [3.45, 1.15], [5.15, .6], [.38, .72]]) {
    add(new T.TorusGeometry(256, 9.5, 7, Math.ceil(length * 44), length).scale(1, 1, 1.3).rotateZ(from), 3)
    for (const end of [from, from + length]) add(box(21, 3, 27).translate(256, 0, 0).rotateZ(end), 3)
    for (let k = .08; k < length; k += .17) {
      add(box(7 + random() * 12, 6 + random() * 9, 14 + random() * 12).translate(random() > .5 ? 268 : 245, 0, 0).rotateZ(from + k), 3)
      if (random() > .5) add(box(1.6, 1.6, 1.6).translate(280 + random() * 8, 0, 8).rotateZ(from + k), 4)
    }
  }
  // Cables and broken lengths at the two torn ends. Built about the origin; the shader hangs them where the
  // break is, whichever place widens or narrows it (turn.x says which end).
  for (const end of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const long = 12 + random() ** 2 * 70
      add(box(.55, long, .55).translate((random() - .5) * 8, -long / 2, random() * 20 - 10).translate(end * random() * 9, random() * 20 - 14, 0), 5)
    }
    for (let i = 0; i < 9; i++) add(box(1 + random() * 3, 3 + random() * 16, 1 + random() * 3).rotateZ(random() * 3).rotateX(random() * 3)
      .translate(-end * (4 + random() ** 2 * 46), (random() - .65) * 46, random() * 30 - 15), 5)
    const tail = parts.length
    for (let i = tail - 18; i < tail; i++) { const turn = parts[i].attributes.turn; for (let k = 0; k < turn.count; k++) turn.setX(k, end) }
  }
  return mergeGeometries(parts)
}

/** @param {T.Scene} scene */
export function createPlaceSky(scene) {
  if (scene.userData.placeSky) return scene.userData.placeSky
  uniforms.deck.value ||= deckMap()
  uniforms.swell.value ||= swellMap()
  uniforms.skyline.value ||= landMap()
  const dome = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 ray; void main(){ ray = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); gl_Position = p.xyww; }',
    fragmentShader: DOME,
  }))
  const ring = new T.Mesh(ringShape(), new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: `attribute vec2 turn; uniform float gap, bold; varying vec3 ray, n, at3, n3; varying vec2 at;
      void main(){
        vec3 p = position;
        at = turn;
        if (turn.y > 4.5) {
          // Hung from whichever end of the break it belongs to; a whole wheel has none.
          float a = 1.5708 + turn.x*gap*1.05;
          p = gap < .02 ? vec3(0.) : vec3(cos(a), sin(a), 0.)*256. + p;
          at.x = a;
        } else {
          // A small wheel far off is built stouter, or it is a thread.
          float r = length(p.xy);
          p.xy *= (260. + (r - 260.)*bold)/r;
          p.z *= bold;
        }
        vec4 w = modelMatrix*vec4(p, 1.);
        ray = w.xyz - cameraPosition; n = normalize(mat3(modelMatrix)*normal); at3 = position; n3 = normal;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: RING,
  }))
  // Added, not blended over, and not as AdditiveBlending: frame.js would redraw that over the finished frame.
  const starry = new T.Points(starField(), new T.ShaderMaterial({
    uniforms, vertexShader: STARS, fragmentShader: STAR, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
  }))
  const drawn = new T.Vector2()
  starry.onBeforeRender = renderer => {
    const target = renderer.getRenderTarget()
    uniforms.px.value = Math.max(1, (target ? target.height : renderer.getDrawingBufferSize(drawn).y) / 900)
  }
  dome.name = 'Night sky'
  ring.name = 'Night sky / Aphelion ring'
  starry.name = 'Night sky / stars'
  for (const m of [dome, ring, starry]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false }
  // Solid things first, so only the sky that shows is worked out.
  ring.renderOrder = 4
  dome.renderOrder = 5
  starry.renderOrder = -20
  scene.add(dome, ring, starry)

  const away = new T.Vector3(), eyeAt = new T.Vector3(0, 1.55, 0), local = new T.Vector3(), turned = new T.Quaternion()
  let scroll = 0, moonBase = 0, moonLight = null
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
    // A place file's ring says where it hangs; what it leaves out stays as written here.
    const hoop = mood && 'ring' in mood ? mood.ring && { ...own.ring, ...mood.ring } : own.ring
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
    uniforms.soft.value = sky.soft ?? own.sky.soft ?? .7
    uniforms.land.value = sky.land ?? 1
    uniforms.sea.value = sky.sea ? 1 : 0
    if (sky.sea) GAIN(uniforms.seaColour.value, sky.sea)
    uniforms.disc.value = (sky.disc ?? 0) * Math.PI / 360
    const smoke = sky.smoke ?? own.sky.smoke
    uniforms.smoke.value = smoke ? 1 : 0
    if (smoke) {
      GAIN(uniforms.smokeFire.value, smoke.fire)
      uniforms.smokeTo.value.fromArray(smoke.dir).normalize()
    }
    const tear = sky.tear ?? own.sky.tear
    uniforms.tear.value = tear ? 1 : 0
    if (tear) uniforms.tearDir.value.fromArray(tear).normalize()
    scroll = sky.scroll ?? 1
    if (moon) uniforms.moonDir.value.fromArray(moon.dir).normalize()
    ring.visible = !!hoop
    if (hoop) {
      away.fromArray(hoop.at)
      ring.scale.setScalar(hoop.radius / 260)
      const [rx = 0, ry = 0, rz = 0] = hoop.tilt || []
      ring.rotation.set(rx, ry, rz)
      uniforms.spin.value.set(0, 0, 1).applyQuaternion(ring.quaternion)
      // The light that models it: the moon's side, a little from above, hardly from here. A moon behind the
      // watcher or behind the wheel would leave it a flat cut-out, and it is the one big shape in the sky.
      const across = local.set(-hoop.at[2], 0, hoop.at[0]).normalize()
      across.multiplyScalar(across.dot(uniforms.moonDir.value) < 0 ? -1 : 1)
      uniforms.keyDir.value.set(across.x, .55, across.z).addScaledVector(away.clone().normalize(), -.12).normalize()
      uniforms.halo.value = hoop.radius < 110 ? 1 : 0
      // Where on the wheel the moon falls, and how sharply its shadow side is told (none on a halo).
      local.copy(uniforms.moonDir.value).applyQuaternion(turned.copy(ring.quaternion).invert())
      uniforms.litAt.value.set(Math.atan2(local.y, local.x), hoop.gap ? 1 : 0)
      GAIN(uniforms.edge.value, hoop.edge)
      // A strongly coloured moon tint reads as paint: hold it towards its own grey.
      const e = uniforms.edge.value, grey = e.r * .3 + e.g * .55 + e.b * .15
      e.lerp(new T.Color(grey, grey, grey), .3)
      uniforms.gap.value = hoop.gap ?? 0
      uniforms.haze.value = hoop.haze ?? .3
      uniforms.face.value = hoop.face ?? 0
      uniforms.bold.value = hoop.bold ?? (hoop.radius < 110 ? 2 : 1.5)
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
    uniforms.clock.value = performance.now() / 1000 % 4000
    uniforms.drift.value = uniforms.clock.value * scroll
    if (eye) { eyeAt.set(eye.x, eye.y, eye.z); if (ring.visible) place() }
    if (uniforms.flash.value > 0) {
      uniforms.flash.value = Math.max(0, uniforms.flash.value - (dt || .016) * 8)
      if (moonLight) moonLight.intensity = moonBase + uniforms.flash.value * (3 - Math.min(3, moonBase))
    }
  }
  function flash(k = 1) { uniforms.flash.value = k }
  return scene.userData.placeSky = { show, frame, flash, dome, ring, stars: starry }
}
