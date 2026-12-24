// Dirt, uneven shine and standing water for any standard material. Both functions work from world
// position (no new UVs), keep whatever onBeforeCompile is already there, and take their amounts as
// uniforms, so every wall shares one program and every road another, whatever the numbers are.
// Call them once, when a material is made; patches that come later (bake, lamps) sit on top.
import * as THREE from 'three'

const SIZE = 256
let pixels, noise
// Shared by every patched material.
const full = { value: 1 }
const clock = { get value() { return (globalThis.performance?.now() ?? 0) / 1000 % 1000 } }

export function setWeatherQuality(quality) {
  full.value = quality === 'low' ? 0 : 1
}

function random(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

// Tiling value noise. R and G: broad fields, mean .5. B and A: the slope of a finer one.
function noiseData() {
  if (pixels) return pixels
  const rng = random(19470223)
  function field(cells) {
    const out = new Float32Array(SIZE * SIZE)
    for (let n = cells, power = 1; n <= SIZE / 2; n *= 2, power *= .6) {
      const grid = Float32Array.from({ length: n * n }, rng)
      for (let j = 0; j < SIZE; j++) {
        const y = j * n / SIZE, a = Math.floor(y), b = (a + 1) % n, fy = (y - a) * (y - a) * (3 - 2 * (y - a))
        for (let i = 0; i < SIZE; i++) {
          const x = i * n / SIZE, c = Math.floor(x), d = (c + 1) % n, fx = (x - c) * (x - c) * (3 - 2 * (x - c))
          const top = grid[a * n + c] + (grid[a * n + d] - grid[a * n + c]) * fx
          const low = grid[b * n + c] + (grid[b * n + d] - grid[b * n + c]) * fx
          out[j * SIZE + i] += power * (top + (low - top) * fy)
        }
      }
    }
    return out
  }
  const fine = field(8)
  const slope = (step) => Float32Array.from(fine, (_, k) => {
    const i = k % SIZE, j = k / SIZE | 0
    return step === 1 ? fine[j * SIZE + (i + 1) % SIZE] - fine[j * SIZE + (i + SIZE - 1) % SIZE]
      : fine[(j + 1) % SIZE * SIZE + i] - fine[(j + SIZE - 1) % SIZE * SIZE + i]
  })
  const channels = [field(4), field(6), slope(1), slope(SIZE)]
  pixels = new Uint8Array(SIZE * SIZE * 4)
  channels.forEach((values, channel) => {
    let mean = 0, spread = 0
    for (const v of values) mean += v / values.length
    for (const v of values) spread += (v - mean) ** 2 / values.length
    const gain = .15 / Math.sqrt(spread)
    values.forEach((v, k) => { pixels[k * 4 + channel] = Math.max(0, Math.min(255, Math.round((.5 + (v - mean) * gain) * 255))) })
  })
  return pixels
}

function noiseTexture() {
  if (noise) return noise
  noise = new THREE.DataTexture(noiseData(), SIZE, SIZE)
  noise.name = 'Weathering noise'
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.generateMipmaps = true
  noise.minFilter = THREE.LinearMipmapLinearFilter
  noise.magFilter = THREE.LinearFilter
  noise.anisotropy = 4
  noise.needsUpdate = true
  return noise
}

// The same lookup the GPU makes, to place the water level on the CPU.
function sample(u, v, channel) {
  const data = noiseData()
  const x = u * SIZE - .5, y = v * SIZE - .5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
  const at = (a, b) => data[((b & SIZE - 1) * SIZE + (a & SIZE - 1)) * 4 + channel]
  return ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy) / 255
}

// Ruts are cart tracks. A number is a distance either side of the middle of a road that runs along z;
// { z: 2 } is a track along x; width and depth in metres may be given.
function rutList(ruts) {
  const list = (Array.isArray(ruts) ? ruts : []).slice(0, 4).map(rut => {
    const r = typeof rut === 'number' ? { x: rut } : rut ?? {}
    const along = r.z === undefined ? 0 : 1
    return new THREE.Vector4(along, Math.abs(r.z ?? r.x ?? 0), r.width ?? .4, r.depth ?? .01)
  })
  while (list.length < 4) list.push(new THREE.Vector4(0, 0, 1, 0))
  return list
}

// Sunken places where water gathers: [x, z, radius, depth] in world metres, up to four.
function dipList(dips) {
  const list = (Array.isArray(dips) ? dips : []).slice(0, 4).map(([x, z, radius = 1.2, depth = .022]) => new THREE.Vector4(x, z, radius, depth))
  while (list.length < 4) list.push(new THREE.Vector4(0, 0, 1, 0))
  return list
}

// Height below which `cover` of the ground lies, taking stones, sags and ruts together.
const levels = new Map()
function waterLevel(cover, ruts, middle, relief, sag) {
  const key = [cover, middle, relief, sag, ...ruts.map(r => r.toArray().join())].join('|')
  if (levels.has(key)) return levels.get(key)
  const rng = random(2300), heights = new Float32Array(6000)
  for (let n = 0; n < heights.length; n++) {
    const x = rng() * 12 - 6 + middle, z = rng() * 60 - 30
    const bell = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
    let h = ((sample(x * .13, z * .13, 0) - .5) * .05 + (sample(x * .45 + .37, z * .45 + .37, 1) - .5) * .022) * sag
      + Math.max(-2.5, Math.min(2, bell)) * relief
    for (const r of ruts) h -= r.w * Math.exp(-(((Math.abs(r.x ? z : x - middle) - r.y) / r.z) ** 2))
    heights[n] = h
  }
  heights.sort()
  const level = heights[Math.max(0, Math.min(heights.length - 1, Math.round(cover * heights.length)))]
  levels.set(key, cover <= 0 ? -1 : level)
  return levels.get(key)
}

const wallHead = /* glsl */ `
  uniform vec4 wxAmount; // splash, streak, crevice, patches
  uniform vec4 wxMore;   // wet, roughness spread, soot, broken surface
  uniform vec4 wxShape;  // splash height, patch size, soot from and to (metres above the floor)
  uniform vec4 wxBase;   // floor heights
  uniform float wxTint, wxChips;
  uniform vec3 wxSplashColor, wxStreakColor, wxGrimeColor, wxSootColor;
`

const waterHead = /* glsl */ `
  uniform vec4 wxPool;   // water level, sett tile, rain, stone relief
  uniform vec4 wxSheet;  // water roughness from, to, muddiness, how much the stone darkens under it
  uniform vec4 wxRim;    // damp: roughness cut, darkening; mud in the joints; dirt patches
  uniform float wxSag, wxSoaked, wxMirror;
  uniform vec4 wxDips[4]; // x, z, radius, depth
  vec2 wxBreak = vec2(0.);
  uniform vec3 wxMud, wxJointColor, wxFilthColor;
  uniform vec4 wxRuts[4]; // along x or z, offset, width, depth
  uniform float wxMiddle;
  uniform float wxHeight; // 1: the ORM's blue channel is the stone height
  float wxWater = 0.;
  float wxDamp = 0.;
  float wxStone = 0.;
  vec2 wxRing(vec2 p) {
    vec2 cell = mod(floor(p), 256.);
    vec3 h = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 4375.85);
    float life = fract(h.z + wxTime * (1.15 + h.x * .66));
    vec2 d = fract(p) - .5 - .33 * (h.xy - .5);
    float r = length(d), ring = r - .24 * life;
    return d / max(r, .001) * sin(ring * 120.) * (1. - smoothstep(0., .06, abs(ring))) * (1. - life) * smoothstep(0., .08, life);
  }
`

// Where the water lies is worked out first, so an older puddle patch can use it (see compile()).
const waterFind = /* glsl */ `
  {
    vec3 face = normalize(cross(dFdx(wxAt), dFdy(wxAt)));
    float flat_ = smoothstep(.9, .98, face.y);
    wxStone = (texture2D(wxNoise, wxAt.xz / max(wxPool.y, .1)).g - .5) * 3. * wxPool.w;
    #ifdef USE_AOMAP
      wxStone = mix(-1.7, .45, smoothstep(.55, .9, texture2D(aoMap, vAoMapUv).r)) * wxPool.w;
    #endif
    #ifdef USE_ROUGHNESSMAP
      if (wxHeight > .5) wxStone = clamp((texture2D(roughnessMap, vRoughnessMapUv).b - .5) / .15, -2.5, 2.) * wxPool.w;
    #endif
    float high = wxStone + ((texture2D(wxNoise, wxAt.xz * .13).r - .5) * .05
      + (texture2D(wxNoise, wxAt.xz * .45 + .37).g - .5) * .022) * wxSag;
    for (int i = 0; i < 4; i++) {
      float off = (abs(mix(wxAt.x - wxMiddle, wxAt.z, wxRuts[i].x)) - wxRuts[i].y) / wxRuts[i].z;
      high -= wxRuts[i].w * exp(-off * off);
    }
    for (int i = 0; i < 4; i++) {
      vec2 off = (wxAt.xz - wxDips[i].xy) / wxDips[i].z;
      high -= wxDips[i].w * exp(-dot(off, off));
    }
    float deep = wxPool.x - high;
    wxWater = clamp(deep / .004 + .25, 0., 1.) * flat_;
    wxDamp = clamp((deep + .011) / .012, 0., 1.) * flat_;
  }
`

const wallLay = /* glsl */ `
  {
    float wall = 1. - smoothstep(.3, .6, abs(wxN.y));
    vec4 broad = texture2D(wxNoise, wxFlat * .137 / max(wxShape.y, .05));
    vec4 spot = texture2D(wxNoise, wxFlat * .87 + .31);
    float rise = 1000.;
    for (int i = 0; i < 4; i++) {
      float above = wxAt.y - wxBase[i];
      if (above > -.35) rise = min(rise, above);
    }
    // Splash and soot on the lowest 75 cm, uneven at the top, with thrown drops above.
    float top = max(wxShape.x, .01);
    float splash = smoothstep(top, top * .07, rise + (spot.r - .5) * top * 1.2);
    splash = max(splash, smoothstep(.66, .76, texture2D(wxNoise, wxFlat * 2.9 + .57).r) * smoothstep(top * 1.7, top * .4, rise) * .75);
    splash *= wall * wxAmount.x;
    // Large soft patches, lighter and darker, warmer and colder.
    diffuseColor.rgb *= 1. + wxAmount.w * (-.3 + .52 * smoothstep(.33, .68, broad.r));
    diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.08, 1., .9), vec3(.92, 1., 1.08), smoothstep(.35, .65, broad.g)), wxTint);
    if (wxFull > .5) {
      vec4 mid = texture2D(wxNoise, wxFlat * .55 + .73);
      // Rain runs down upright faces: long narrow streaks, read across whichever way the wall faces.
      vec2 facing = wxN.xz * wxN.xz;
      float onX = facing.x / max(facing.x + facing.y, .0001);
      float along = mix(wxAt.x, wxAt.z, onX);
      // Two widths of run at unrelated spacings, so that neither is seen to repeat.
      vec4 run = texture2D(wxNoise, vec2(along * .37, wxAt.y * .047) + vec2(.5, onX * .5));
      vec4 drip = texture2D(wxNoise, vec2(along * .91, wxAt.y * .11) + .21);
      float streak = smoothstep(.53, .73, drip.r * .55 + run.r * .35 + mid.g * .1) * wall * wxAmount.y;
      // Grime packed into the joints the scan's occlusion marks.
      float joint = 0.;
      #ifdef USE_AOMAP
        joint = smoothstep(.94, .55, texture2D(aoMap, vAoMapUv).r) * wxAmount.z;
      #endif
      // Coal smoke stays where rain cannot wash it: under ledges, and high up in patches.
      // Under paint: a rim of old primer, then rust. It goes where things knock and where it turns.
      float turn = smoothstep(.01, .12, length(fwidth(nonPerturbedNormal)));
      if (wxChips > 0.) {
        float worn = texture2D(wxNoise, wxFlat * 1.1 + .37).r * .55 + texture2D(wxNoise, wxFlat * 5.3 + .63).g * .45
          + .07 * smoothstep(1.3, 0., rise) + .06 * turn + .08 * joint - (.73 - .12 * wxChips);
        float chip = smoothstep(0., .012, worn), rim = smoothstep(-.022, 0., worn) - chip;
        float dirt = smoothstep(.42, .66, texture2D(wxNoise, vec2(along * 2.3, wxAt.y * .31) + .8).r) * wxChips;
        diffuseColor.rgb *= 1. - .34 * dirt;
        roughnessFactor = max(roughnessFactor, .5 * wxChips) + .18 * dirt;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.11, .075, .05), rim * .8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052, .022, .010) * (.6 + spot.r * .9), chip);
        roughnessFactor = mix(roughnessFactor, .62, chip);
        metalnessFactor *= 1. - .7 * max(chip, rim);
      }
      float soot = wxMore.z * max(smoothstep(-.2, -.7, wxN.y),
        smoothstep(.38, .68, broad.g * .5 + run.g * .5) * (.45 + .55 * smoothstep(wxShape.z, wxShape.w, rise < 999. ? rise : wxAt.y)) * step(wxN.y, .85));
      float film = max(smoothstep(.52, .66, run.g * .75 + mid.r * .25) * wall, smoothstep(.75, .95, wxN.y)) * wxMore.x;

      diffuseColor.rgb *= mix(vec3(1.), wxStreakColor, min(streak, 1.));
      diffuseColor.rgb = mix(diffuseColor.rgb, wxGrimeColor, min(joint * .8, 1.));
      diffuseColor.rgb = mix(diffuseColor.rgb, wxSootColor, min(soot, 1.) * .85);
      float soak = min(max(film, streak * .8), 1.);
      diffuseColor.rgb *= 1. - .26 * soak;
      // No two hand spans with the same shine; wet runs halve it in places.
      roughnessFactor += (mid.r - .5) * wxMore.y * 1.5 + (spot.g - .5) * wxMore.y * .6 + max(splash, joint) * .12;
      roughnessFactor *= 1. - .68 * soak;
      roughnessFactor = clamp(roughnessFactor, .045, 1.);
      metalnessFactor *= 1. - .85 * clamp(max(splash, max(joint, soot * .6)), 0., 1.);
      // Nothing is ruled straight or dead flat: more so where the surface turns an edge.
      vec4 grain = texture2D(wxNoise, wxFlat * 3.1 + .11);
      vec3 lean = vec3(grain.b - .5, grain.a - .5, mid.a - .5) + vec3(mid.b - .5, spot.b - .5, spot.a - .5) * .6;
      normal = normalize(normal + mat3(viewMatrix) * lean * wxMore.w * (.45 + 1.4 * turn));
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, wxSplashColor, min(splash, 1.) * .85);
  }
`

const waterLay = /* glsl */ `
  {
    float flat_ = smoothstep(.9, .98, wxN.y);
    #ifndef WX_OWN
      // Mud and grit in the joints, dirt patches, a damp rim half as rough as the dry stone.
      float joint = smoothstep(-.001, -.010, wxStone) * flat_;
      float filth = smoothstep(.55, .72, texture2D(wxNoise, wxAt.xz * .4 + .19).g) * flat_;
      diffuseColor.rgb = mix(diffuseColor.rgb, wxJointColor, min(joint * wxRim.z, 1.));
      diffuseColor.rgb = mix(diffuseColor.rgb, wxFilthColor, min(filth * wxRim.w, 1.));
      diffuseColor.rgb *= 1. - wxSoaked * flat_;
      diffuseColor.rgb *= mix(1., 1. - wxRim.y, wxDamp) * mix(1., 1. - wxSheet.w, wxWater);
      roughnessFactor = clamp(roughnessFactor + joint * .25, .045, 1.) * (1. - wxRim.x * wxDamp);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, wxMud, wxWater * wxSheet.z);
    float away = length(vViewPosition);
    float still = mix(wxSheet.x, wxSheet.y, smoothstep(.45, .7, texture2D(wxNoise, wxAt.xz * .75).r));
    roughnessFactor = mix(roughnessFactor, still + .08 * smoothstep(8., 40., away), wxWater);
    metalnessFactor *= 1. - wxWater;
    normal = normalize(mix(normal, nonPerturbedNormal, wxWater * .93));
    if (wxFull > .5 && wxPool.z > 0.) {
      // Rain rings and a slow chop: a lamp breaks into pieces instead of standing in a mirror.
      vec2 rings = (wxRing(wxAt.xz * 3.1) + wxRing(wxAt.xz * 1.9 + 7.3)) * (1. - smoothstep(5., 16., away));
      vec2 chop = texture2D(wxNoise, wxAt.xz * .9 + wxTime * vec2(.061, .043)).ba
        + texture2D(wxNoise, wxAt.xz * 1.7 - wxTime * vec2(.037, .071)).ba - 1.;
      vec2 lean = (rings * .6 + chop * .24) * wxPool.z * wxWater;
      // The same broken water for a street shader that reflects through its own mirror.
      wxBreak = (rings * .035 + chop * .016) * wxPool.z;
      normal = normalize(normal + mat3(viewMatrix) * vec3(lean.x, 0., lean.y));
    }
  }
`

function compile(material, state, shader) {
  let code = shader.fragmentShader
  const anchor = '#include <lights_physical_fragment>'
  if (!code.includes(anchor)) return // only the standard and physical materials
  const { wall, water, uniforms } = state
  Object.assign(shader.uniforms, uniforms)
  let head = 'uniform sampler2D wxNoise;\nuniform float wxFull, wxTime;\nuniform vec2 wxRange;\nvec3 wxAt = vec3(0.);\n'
  // baked.js puts its occlusion on top of this patch; its cache key says which kind.
  const key = material.customProgramCacheKey()
  if (wall && key.includes('|occ')) head += '#define WX_BAKE_OCC\n'
  else if (wall && /\|(bake|shade)/.test(key)) head += '#define WX_BAKE_MAP\n'
  let find = 'wxAt = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;\n'
  if (water) {
    head += waterHead
    find += waterFind
    // The street shaders already work out puddles for their mirror (rainstreet-reflection.js,
    // arena-light.js). Hand them these, so the mirror lies in this water and nowhere else.
    if (/float puddle = [^;]+;/.test(code)) {
      head += '#define WX_OWN\n'
      const sheltered = /float outside = /.test(code) && /float dry = /.test(code)
      code = code.replace(/float puddle = [^;]+;/, (sheltered ? 'wxWater *= outside * (1. - dry); wxDamp *= outside * (1. - dry);\n  ' : '') + 'float puddle = wxWater;')
        .replace(/float damp = [^;]+;/, 'float damp = wxDamp;')
        // Wet stone that holds no water gets a fraction of the mirror, and rain breaks up the water's.
        .replace('float gloss = seen', 'float gloss = wxMirror * seen')
        .replace('uvReflect + ripple * .008', 'uvReflect + ripple * .008 + wxBreak')
    }
  }
  if (wall) head += wallHead
  const lay = `
    #ifndef WX_OWN
      #ifdef USE_ROUGHNESSMAP
        if (wxRange.x >= 0.) roughnessFactor = mix(wxRange.x, wxRange.y, clamp((texelRoughness.g - .15) / .8, 0., 1.));
      #endif
    #endif
    {
      vec3 wxN = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);
      vec2 wxFlat = wxAt.xz + wxAt.y * vec2(.73, -.53);
      ${wall ? wallLay : ''}
      ${water ? waterLay : ''}
    }
  `
  const after = `
    #if defined( WX_BAKE_OCC ) || defined( WX_BAKE_MAP )
    {
      #ifdef WX_BAKE_OCC
        float open_ = bakeOpen;
      #else
        float open_ = texture2D(bakeAO, vLightMapUv).r;
      #endif
      // Real crevices, from the path-traced occlusion: grime gathers where the sky does not reach.
      vec3 grime = mix(vec3(1.), vec3(.16, .13, .11), smoothstep(.95, .35, open_) * min(wxAmount.z, 1.));
      reflectedLight.directDiffuse *= grime;
      reflectedLight.indirectDiffuse *= grime;
    }
    #endif
  `
  code = code.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + find)
    .replace(anchor, lay + anchor)
  // The scan's joints must not show through standing water.
  code = water
    ? code.replace('#include <aomap_fragment>', `vec3 wxLit = reflectedLight.indirectSpecular;
      #include <aomap_fragment>
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, wxLit, wxWater);
      ${wall ? after : ''}`)
    : code.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + after)
  shader.fragmentShader = head + code
}

const states = new WeakMap()
const v2 = (x, y) => new THREE.Vector2(x, y), v3 = (...v) => new THREE.Vector3(...v), v4 = (...v) => new THREE.Vector4(...v)
function patch(material) {
  let state = states.get(material)
  if (state) return state
  state = {
    wall: false, water: false, cover: .07,
    uniforms: {
      wxNoise: { value: noiseTexture() }, wxFull: full, wxTime: clock,
      wxRange: { value: v2(-1, -1) },
      wxAmount: { value: v4(1, .7, .7, 1) }, wxMore: { value: v4(0, .35, 0, .3) },
      wxShape: { value: v4(.75, 1, 1.5, 6) }, wxBase: { value: v4(0, 1e5, 1e5, 1e5) }, wxTint: { value: .5 }, wxChips: { value: 0 },
      wxSplashColor: { value: v3(.022, .017, .012) }, wxStreakColor: { value: v3(.40, .41, .43) },
      wxGrimeColor: { value: v3(.010, .008, .006) }, wxSootColor: { value: v3(.012, .011, .010) },
      wxPool: { value: v4(0, 2, 1, .0065) }, wxSheet: { value: v4(.015, .10, .5, .65) },
      wxRim: { value: v4(.55, .32, .6, .5) }, wxSag: { value: 1 }, wxSoaked: { value: .25 }, wxMirror: { value: .3 }, wxDips: { value: dipList([]) },
      wxMud: { value: v3(.010, .008, .006) }, wxJointColor: { value: v3(.034, .026, .017) },
      wxFilthColor: { value: v3(.030, .022, .014) },
      wxRuts: { value: rutList([]) }, wxMiddle: { value: 0 }, wxHeight: { value: 0 }
    }
  }
  states.set(material, state)
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    compile(this, state, shader)
  }
  material.customProgramCacheKey = () => key + '|wx' + (state.wall ? 'w' : '') + (state.water ? 'p' : '')
  return state
}

// Put the options that were given into their places: [uniform, component] or [uniform] for a colour.
function set(uniforms, options, places) {
  for (const [name, [uniform, part]] of Object.entries(places)) {
    const value = options[name]
    if (value === undefined) continue
    const target = uniforms[uniform]
    if (part === undefined) {
      if (typeof target.value === 'number') target.value = value
      // A colour: linear [r, g, b], or a hex number as written in an art plan (sRGB).
      else if (typeof value === 'number') target.value.set(...new THREE.Color(value).toArray())
      else target.value.set(...value)
    } else target.value[part] = value
  }
}

const wallPlaces = {
  splash: ['wxAmount', 'x'], streak: ['wxAmount', 'y'], crevice: ['wxAmount', 'z'], patches: ['wxAmount', 'w'],
  wet: ['wxMore', 'x'], rough: ['wxMore', 'y'], soot: ['wxMore', 'z'], broken: ['wxMore', 'w'],
  splashHeight: ['wxShape', 'x'], patchSize: ['wxShape', 'y'], sootFrom: ['wxShape', 'z'], sootTo: ['wxShape', 'w'],
  tint: ['wxTint'], chips: ['wxChips'], splashColor: ['wxSplashColor'], streakColor: ['wxStreakColor'],
  creviceColor: ['wxGrimeColor'], sootColor: ['wxSootColor']
}
const waterPlaces = {
  tile: ['wxPool', 'y'], rain: ['wxPool', 'z'], relief: ['wxPool', 'w'],
  glassy: ['wxSheet', 'x'], choppy: ['wxSheet', 'y'], murk: ['wxSheet', 'z'], darken: ['wxSheet', 'w'],
  mirror: ['wxMirror'], soaked: ['wxSoaked'], damp: ['wxRim', 'x'], dampDarken: ['wxRim', 'y'], joints: ['wxRim', 'z'], filth: ['wxRim', 'w'],
  sag: ['wxSag'], mud: ['wxMud'], jointColor: ['wxJointColor'], filthColor: ['wxFilthColor'], middle: ['wxMiddle']
}

function scanned(material, state, options) {
  const range = options.range ?? material.roughnessMap?.userData?.roughRange
  if (range) state.uniforms.wxRange.value.set(range[0], range[1])
}

/**
 * Splash, soot, rain streaks, grime, large patches, uneven shine and a broken surface on a wall or prop.
 * Changes `material` and returns it. Every option is a uniform; a second call changes only what it names.
 * Amounts, 0..1: splash, streak, crevice, patches, tint (.5), wet (rain film), soot.
 * chips: paint dulled, grimed and chipped to rust (0; .6 on the painted scans; for any painted surface).
 * rough: how uneven the shine is (.35). broken: how broken the normal is (.3).
 * Metres above the floor: splashHeight (.75), sootFrom and sootTo (1.5, 6). patchSize: scale of the patches (1).
 * base: floor height in world metres, or up to four for a mesh that spans several.
 * Colours, a hex number (sRGB) or linear [r,g,b]: splashColor, streakColor (multiplies), creviceColor, sootColor.
 * range: [from, to] roughness for the roughness map (the new scans bring their own).
 * @param {any} material @param {Record<string, any>} [options]
 */
export function weather(material, options = {}) {
  if (!material?.isMeshStandardMaterial) return material
  const state = patch(material), u = state.uniforms
  // A painted scan (materials.js) chips and dulls unless the caller says otherwise.
  if (!state.wall && material.userData.painted) u.wxChips.value = .6
  set(u, options, wallPlaces)
  if (options.base !== undefined) {
    const floors = [options.base].flat()
    u.wxBase.value.set(...[0, 1, 2, 3].map(i => floors[i] ?? 1e5))
  }
  scanned(material, state, options)
  if (!state.wall) {
    state.wall = true
    material.needsUpdate = true
  }
  return material
}

/**
 * Water standing in the joints, ruts and dips of a road or yard, rippled by rain, with a damp rim and
 * mud. Changes `material` and returns it. Every option is a uniform.
 * cover: share of the ground under water (.07: only where it gathers). rain: rings and chop, 0 stills them.
 * dips: sunken places, [x, z, radius, depth], up to four.
 * mirror: how much of a street shader's mirror stone without water keeps (.3).
 * ruts: distances either side of `middle` (world x) of a road along z, or { x | z, width, depth }.
 * relief: height of the stones in metres (.0065). sag: size of the shallow dips (1).
 * tile: metres of one repeat of the stones, only used by a ground with neither height nor occlusion map.
 * Water: glassy and choppy (its roughness from and to), mud (colour), murk (how much of it), darken.
 * soaked: how much the rain darkens every stone, wet or not (.25).
 * Around it: damp (how much smoother the rim is), dampDarken, joints and jointColor, filth and filthColor.
 * range: [from, to] roughness of the dry stone.
 * @param {any} material @param {Record<string, any>} [options]
 */
export function standingWater(material, options = {}) {
  if (!material?.isMeshStandardMaterial) return material
  const state = patch(material), u = state.uniforms
  set(u, options, waterPlaces)
  if (options.ruts !== undefined) u.wxRuts.value = rutList(options.ruts)
  if (options.dips !== undefined) u.wxDips.value = dipList(options.dips)
  if (options.cover !== undefined) state.cover = options.cover
  u.wxPool.value.x = waterLevel(state.cover, u.wxRuts.value, u.wxMiddle.value, u.wxPool.value.w, u.wxSag.value)
  u.wxHeight.value = material.roughnessMap?.userData?.heightInBlue ? 1 : 0
  scanned(material, state, options)
  if (!state.water) {
    state.water = true
    material.needsUpdate = true
  }
  return material
}
