// Atmospheric layers share a clock and a wind field. All moving particles are
// evaluated on the GPU, including their position in the reflected camera.
import * as T from 'three'

function rng(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

// Three independently seeded octaves of periodic value noise. Interpolate on
// the CPU once so the mist shaders require only a pair of texture samples.
function vaporTexture() {
  const random = rng(99707)
  const n = 128
  const pixels = new Uint8Array(n * n * 4)
  const fade = t => t * t * (3 - 2 * t)
  for (let channel = 0; channel < 3; ++channel) {
    const count = 8 << channel
    const grid = Float32Array.from({ length: count * count }, () => random())
    const get = (x, y) => grid[(y % count) * count + (x % count)]
    for (let y = 0; y < n; ++y) {
      const v = y * count / n
      const iy = Math.floor(v), fy = fade(v - iy)
      for (let x = 0; x < n; ++x) {
        const u = x * count / n
        const ix = Math.floor(u), fx = fade(u - ix)
        const a = get(ix, iy) * (1 - fx) + get(ix + 1, iy) * fx
        const b = get(ix, iy + 1) * (1 - fx) + get(ix + 1, iy + 1) * fx
        pixels[4 * (y * n + x) + channel] = Math.round((a * (1 - fy) + b * fy) * 255)
      }
    }
  }
  const map = new T.DataTexture(pixels, n, n, T.RGBAFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// One screen-facing quad per sample, with stable random seeds in weather.
function field(count, point) {
  const p = [], data = [], uv = [], indices = []
  const random = rng(15979)
  for (let i = 0; i < count; i++) {
    const position = point(i, random)
    const seeds = [random(), random(), random(), random()]
    for (let v = 0; v < 4; v++) {
      p.push(...position)
      data.push(...seeds)
    }
    const a = i * 4
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('weather', new T.Float32BufferAttribute(data, 4))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}

const shared = /* glsl */ `
  uniform float seconds;
  uniform float illumination;
  uniform vec3 vessel;
  uniform vec3 fogTint;
  uniform float fogDensity;
`
const vertex = shared + /* glsl */ `
  attribute vec4 weather;
  varying vec2 coords;
  varying vec4 color;
`
const pixel = shared + /* glsl */ `
  varying vec2 coords;
  varying vec4 color;
`
const output = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const skyVertex = /* glsl */ `
  varying vec3 direction;
  void main(){
    direction = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = p.xyww;
  }
`
const skyFragment = shared + /* glsl */ `
  varying vec3 direction;
  uniform sampler2D sky;
  uniform sampler2D vapor;
  void main(){
    vec3 d = normalize(direction);
    float yaw = atan(d.x, -d.z);
    float pitch = asin(clamp(d.y, -1., 1.));
    vec2 st = vec2(.386 + yaw * .298, .099 + pitch * 1.04);
    vec3 drift = texture2D(vapor, st * .87 + vec2(seconds * .001,0.)).rgb;
    st.x += sin(seconds * .018) * .041;
    st.y += (drift.g - .5) * .009;
    vec3 cloud = texture2D(sky, st).rgb;
    cloud *= vec3(.74,.93,.91) * (.92 + drift.r * .14);
    float glow = max(0.,dot(d, normalize(vec3(-.25,.41,-1.))));
    cloud += illumination * pow(glow, 10.) * (.12 + .88 * drift.r)
           * (vec3(.029,.042,.049) + cloud * .55);
    cloud = mix(cloud, vec3(.011,.019,.029), smoothstep(.66,1.24,pitch));
    gl_FragColor = vec4(cloud, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Three applies surface fog in output space. Match that at sea level
    // in both the reflected linear view and the tone-mapped main camera.
    vec3 horizon = linearToOutputTexel(vec4(fogTint,1.)).rgb;
    float lift = smoothstep(.0,.115,pitch);
    float opening = 1. - smoothstep(.0,.52,abs(d.x));
    horizon *= 1. + lift * (vec3(-.13,-.055,.025) + opening * (.07 + .16 * drift.b));
    float clarity = smoothstep(.018, .335, pitch + .047 * (drift.g - .5));
    gl_FragColor.rgb = mix(horizon, gl_FragColor.rgb, clarity);
  }
`

const mistVertex = vertex + /* glsl */ `
  varying vec2 scroll;
  void main() {
    coords = uv * 2. - 1.;
    vec3 p = position;
    float bank = step(4., p.y);
    p.x += sin(seconds * .13 + 37. * weather.x) * 4.;
    float width = 17. + 29. * weather.w + 46. * bank;
    float height = 1.8 + 3.7 * weather.y + 12. * bank;
    p.xy += coords * vec2(width, height) * .5;
    scroll = vec2(weather.z * 2., weather.x) + uv * vec2(.83, .36);
    float dist = length(cameraPosition - p);
    float a = smoothstep(7. + 45. * bank,26. + 66. * bank,dist)
            * (1. - smoothstep(95. + 87. * bank,165. + 102. * bank,dist)) * (1. - .56 * bank);
    color = vec4(mix(fogTint,vec3(.27,.39,.43),.73), a * (.12 + .17 * weather.y));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`
const mistFragment = pixel + /* glsl */ `
  varying vec2 scroll;
  uniform sampler2D vapor;
  void main() {
    vec3 a = texture2D(vapor, scroll + vec2(seconds * .028, seconds * -.005)).rgb;
    vec3 b = texture2D(vapor, scroll * 1.71 + vec2(seconds * .038, seconds * .006)).rgb;
    float veil = dot(a, vec3(.39,.23,.13)) + dot(b, vec3(.17,.065,.015));
    float edge = 1.-smoothstep(.08, 1., dot(coords, coords));
    float streak = smoothstep(.19,.83,veil + .13 * cos(coords.y * 4.7 + 3. * b.g));
    gl_FragColor = vec4(color.rgb, color.a * edge * streak);
` + output

const rainVertex = vertex + /* glsl */ `
  void main() {
    coords = uv * 2. - 1.;
    // Advect a repeating world-space volume. Boat travel reveals new drops
    // rather than dragging a fixed screen of streaks along with the camera.
    float fall = 13.5 + weather.x * 8.;
    float wind = -3.9 - .86 * sin(seconds * .63);
    vec3 delta = vec3(wind, -fall, 1.55);
    vec3 p = mod(position + delta * seconds - vec3(vessel.x, 0., vessel.y),
        vec3(51., 22., 49.)) + vec3(vessel.x - 25.5, 0., vessel.y - 47.);
    float range = distance(cameraPosition, p);
    float band = abs(p.z + 100.);
    float dry = (1. - smoothstep(2.85, 4.08, band)) * (1. - smoothstep(15., 16., p.y));
    float visible = smoothstep(3.2, 7., range) * (1. - smoothstep(32., 47., range)) * (1. - dry);
    visible *= smoothstep(2.5, 4.9, vessel.y - p.z);
    float lampDistance = length(vec3(abs(p.x) - 17.8, p.y - 6.1, mod(p.z+5.,22.)-11.));
    float gold = 1.-smoothstep(.5, 5.7, lampDistance);
    float lengthM = .017 + weather.y * .012;
    p += delta * (.5 - uv.y) * lengthM;
    vec4 eye = viewMatrix * vec4(p, 1.);
    eye.x += coords.x * (.0049 + .00062 * range);
    gl_Position = projectionMatrix * eye;
    vec3 tint = mix(vec3(.42,.62,.73), vec3(1.1,.66,.24), gold);
    color = vec4(tint, visible * (.105 + weather.z * .158 + gold * .26));
  }
`
const rainFragment = pixel + /* glsl */ `
  void main() {
    float strength = (1. - coords.x*coords.x) * (1. - coords.y*coords.y);
    gl_FragColor = vec4(color.rgb, strength * color.a);
` + output

const sprayVertex = vertex + /* glsl */ `
  void main() {
    coords = uv * 2. - 1.;
    float side = position.x;
    float v = clamp(vessel.z, .0, 1.26);
    float ttl = .52 + weather.y * .54;
    float t = fract(seconds/ttl + weather.x);
    float age = ttl * t;
    float h = .04 + (3.46 + 2.16 * weather.w) * age * v - 5.35 * age * age;
    vec3 p = vec3(vessel.x + side * (1.43 + (2.32 + weather.z) * age + .34 * weather.y),
      h, vessel.y - 9.88 + 5.8 * age * v + 1.31 * weather.y);
    vec4 eye = viewMatrix * vec4(p, 1.);
    eye.xy += coords * (.011 + .031 * weather.z) * vec2(1.,1.5);
    gl_Position = projectionMatrix * eye;
    float fade = (1. - smoothstep(.31, 1., t)) * smoothstep(.0,.08,h);
    color = vec4(.59,.8,.91, v * fade * (.29 + .34 * weather.z));
  }
`
const sprayFragment = pixel + /* glsl */ `
  void main(){
    gl_FragColor = vec4(color.rgb, color.a * (1. - smoothstep(.04,1.,dot(coords,coords))));
` + output

// A real signal lantern on the west bridge turret. The shaft is a tapered
// view-facing strip, so opaque geometry can interrupt it at the right depth.
const beaconVertex = vertex + /* glsl */ `
  uniform vec3 beacon;
  void main() {
    float angle = .78 + .69 * sin(seconds * .49 + .43);
    vec3 axis = normalize(vec3(sin(angle), -.155, cos(angle)));
    vec3 view = normalize(cameraPosition - beacon);
    float face = pow(max(.0, dot(view, axis)), 69.);
    vec3 p = beacon;
    coords = uv * 2. - 1.;
    if (position.x > .5) {
      float d = distance(cameraPosition, beacon) * fogDensity;
      vec4 eye = viewMatrix * vec4(p, 1.);
      eye.xy += coords * vec2(9.3 + 14. * face, 8.5);
      color = vec4(1.36, 1.2, .81, exp(-.61*d*d) * (.96 + face * .39));
      gl_Position = projectionMatrix * eye;
    } else {
      float f = uv.y;
      vec3 edge = normalize(cross(axis, view) + vec3(.00001,0.,0.));
      p += axis * (f * 65.) + edge * coords.x * (.71 + 5.47 * f);
      float d = distance(cameraPosition, p) * fogDensity;
      color = vec4(1.,.96,.79, exp(-.58*d*d) * (.54 + .18 * face) * pow(1.-f, 1.48));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  }
`
const beaconFragment = pixel + /* glsl */ `
  void main(){
    float glow = 1. - smoothstep(.0, 1., abs(coords.x));
    #ifdef BEACON_FLARE
      float r = length(coords);
      glow = (.74 * exp(-4.8 * r) + .35 * exp(-21.6 * abs(coords.y) - 2.8 * abs(coords.x)))
        * (1.-smoothstep(.59,1.,r));
    #endif
    gl_FragColor = vec4(color.rgb, color.a * glow);
` + output

/** @param {import('three').Scene} scene
 * @param {{camera: import('three').Camera, quality: string, motion: boolean, sound?: {cue: (name: string) => void}}} options
 */
export function createStorm(scene, { camera, quality, motion, sound }) {
  const high = quality === 'high'
  const animated = motion !== false
  const root = new T.Group()
  root.name = 'Bellweather / coastal squall'
  const squall = new T.TextureLoader().load(new URL('../../assets/models/city-squall.jpg', import.meta.url).href)
  squall.colorSpace = T.SRGBColorSpace
  squall.wrapS = T.MirroredRepeatWrapping
  const vapor = vaporTexture()
  const beacon = new T.Vector3(-19.83, 24.14, -100)
  const uniforms = {
    seconds: { value: 0 },
    illumination: { value: 0 },
    vessel: { value: new T.Vector3(0, 8, 0) },
    sky: { value: squall },
    vapor: { value: vapor },
    beacon: { value: beacon },
    fogTint: { value: scene.fog?.color || new T.Color(0x314d56) },
    fogDensity: { value: scene.fog instanceof T.FogExp2 ? scene.fog.density : .0098 },
  }
  function layer(name, geometry, vertexShader, fragmentShader, order, extras = {}) {
    const material = new T.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
      ...extras,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = order
    mesh.matrixAutoUpdate = false
    root.add(mesh)
    return mesh
  }
  // A far-depth sky draws after the city. Hidden pixels fail the depth test.
  layer('Squall line', new T.SphereGeometry(1, 36, 16), skyVertex, skyFragment, 900, {
    side: T.BackSide, transparent: false,
  })
  const lowMist = high ? 23 : 13
  layer('Sea fret', field(lowMist + 8, (i, rand) => {
    if (i < lowMist) return [(rand() - .5) * 29, .63 + rand() * 1.07, -8 - i * (high ? 11.4 : 20.27)]
    // Long skeins of rain between the mills, clear of the navigation lights.
    const j = i - lowMist
    return [(j % 2 ? -1 : 1) * 36, 13 + rand() * 8, -92 - j * 27]
  }), mistVertex, mistFragment, 1)
  if (animated) {
    layer('Wind-driven rain', field(high ? 2220 : 910, (_, rand) => [
      rand() * 51, rand() * 22, rand() * 49,
    ]), rainVertex, rainFragment, 4)
    layer('Bow spray', field(high ? 288 : 104, i => [i % 2 ? -1 : 1, 0, 0]),
      sprayVertex, sprayFragment, 5)
  }
  const beam = layer('Signal beam', field(1, () => [0, 0, 0]), beaconVertex, beaconFragment, 2, {
    blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
  })
  const flare = layer('Signal flare', field(1, () => [1, 0, 0]), beaconVertex, beaconFragment, 3, {
    blending: T.AdditiveBlending, defines: { BEACON_FLARE: 1 },
  })
  for (const [y, top, bottom, h, lit] of [
    [-.89, .81, 1.17, .72, false],
    [0, .59, .59, 1.13, true],
    [.81, .29, .97, .52, false],
  ]) {
    const geometry = new T.CylinderGeometry(Number(top), Number(bottom), Number(h), 12)
    const material = lit
      ? new T.MeshBasicMaterial({ color: new T.Color(2.23, 1.87, 1.22) })
      : new T.MeshStandardMaterial({ color: 0x43504c, roughness: .48, metalness: .65 })
    const fixture = new T.Mesh(geometry, material)
    fixture.name = 'Signal lantern'
    fixture.position.copy(beacon)
    fixture.position.y += Number(y)
    root.add(fixture)
  }
  scene.add(root)
  let disposed = false
  let last = -1
  let nextThunder = 0
  let start = null
  return {
    update(timeSec, boatZ, boatX = 0, speed = 0) {
      if (disposed) return
      if (start === null) start = timeSec
      const age = Math.max(0, timeSec - start)
      const time = animated ? age : 0
      uniforms.seconds.value = time
      uniforms.vessel.value.set(boatX, boatZ, Math.min(1.26, Math.abs(speed) / 5))
      if (scene.fog instanceof T.FogExp2) uniforms.fogDensity.value = scene.fog.density
      // A broad, soft cloud pulse only, with a delayed roll of thunder. Do
      // not strobe, modulate the whole scene or replay cues after a tab sleep.
      const cycle = Math.floor(time / 24.6)
      const phase = time - cycle * 24.6
      const peak = 6.42 + 2.41 * Math.sin(cycle * 7.64)
      const ageOfPulse = phase - peak
      uniforms.illumination.value = animated ? Math.exp(-ageOfPulse * ageOfPulse * .98) : 0
      if (animated && cycle >= nextThunder && ageOfPulse > 2.06) {
        if (last >= 0 && time - last < 1 && ageOfPulse < 3.5) sound?.cue('thunder')
        nextThunder = cycle + 1
      }
      last = time
      const near = boatZ > -157 && camera.visible
      beam.visible = near
      flare.visible = near
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      for (const child of root.children) {
        if (!(child instanceof T.Mesh)) continue
        child.geometry.dispose()
        child.material.dispose()
      }
      root.clear()
      vapor.dispose()
      squall.dispose()
    },
  }
}
