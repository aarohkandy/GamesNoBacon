import * as THREE from 'three'

export const ridgeSun = new THREE.Vector3(-44, 9, 28)

// Air between the eye and a far thing: shared with the village, so both sit in one dusk.
export const aerial = `
  vec3 aerial(vec3 colour, vec3 at, vec3 mist, vec3 sun) {
    vec3 view = at - cameraPosition;
    float d = length(view);
    float veil = 1. - exp(-max(0., d - 45.) * .0022);
    veil += (1. - veil) * .5 * (1. - smoothstep(-22., 8., at.y)) * smoothstep(50., 150., d);
    vec3 haze = mist * 1.3 + vec3(.2, .09, .045) * pow(max(0., dot(view / d, sun)), 5.);
    return mix(colour, haze, min(veil, .9));
  }
`

// The same seamless fractal field gives the clouds their silhouette and
// breaks up the snow line on the cliffs. No image or network fetches.
function alpineNoise(size) {
  let seed = 8305559
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const field = new Float32Array(size * size)
  const smooth = x => x * x * (3 - 2 * x)
  for (let n = 4, amplitude = .5; n <= size; n *= 2, amplitude *= .54) {
    const cells = Float32Array.from({ length: n * n }, random)
    for (let i = 0; i < size; i++) {
      const y = i * n / size, v = smooth(y % 1)
      const row0 = Math.floor(y) * n, row1 = (row0 + n) % cells.length
      for (let j = 0; j < size; j++) {
        const x = j * n / size, u = smooth(x % 1)
        const left = Math.floor(x), right = (left + 1) % n
        const top = cells[row0 + left] * (1 - u) + cells[row0 + right] * u
        const bottom = cells[row1 + left] * (1 - u) + cells[row1 + right] * u
        field[i * size + j] += (top * (1 - v) + bottom * v) * amplitude
      }
    }
  }
  const texture = new THREE.DataTexture(Uint8Array.from(field, v => Math.min(255, 243 * v)), size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const skyFragment = `
  varying vec3 ray;
  uniform float time;
  uniform vec3 mist;
  uniform vec3 sunPosition;
  uniform sampler2D weather;
  uniform float skyLight;
  uniform float nightMix;
  uniform vec3 nightZenith;
  uniform vec3 nightHorizon;
  uniform vec3 glowAt;
  uniform vec3 glowColour;
  void main() {
    vec3 d = normalize(ray);
    vec3 sun = normalize(sunPosition);
    float face = max(0., dot(d, sun));
    float h = max(0., d.y);
    vec3 amber = vec3(.52, .24, .11);
    vec3 horizon = mix(mist * 1.3, vec3(.42, .23, .14), .75 * pow(face, 4.));
    vec3 zenith = mix(vec3(.042, .1, .195), vec3(.01, .028, .072), smoothstep(.16, .92, h));
    vec3 sky = mix(horizon, zenith, smoothstep(.015, .58, h));
    sky += amber * (.29 * pow(face, 6.) + .41 * pow(face, 26.));
    vec2 p = d.xz * vec2(.24, .36) / (h + .095);
    vec2 drift = vec2(.0009, -.00034) * time;
    vec2 uv = p + drift;
    float warp = texture2D(weather, uv * .72 - .41).r;
    uv += vec2(warp * .12, warp * .038);
    float broad = texture2D(weather, uv).r;
    float bright = texture2D(weather, uv + vec2(-.015, .011)).r;
    float fold = texture2D(weather, uv * 4.5 - drift).r;
    float density = .84 * broad + .16 * fold;
    float mask = smoothstep(.508, .587, density) * smoothstep(.065, .235, h);
    float lighting = clamp(.765 + (broad - bright) * 3.85 - (density - .53) * 2.4, .05, 1.);
    vec3 shade = mix(vec3(.035, .065, .11), vec3(.19, .1, .08), pow(face, 4.));
    vec3 cloud = mix(shade, vec3(.15, .215, .31), lighting);
    cloud += amber * pow(face, 9.) * (.44 + (1. - mask) * .64);
    float cirrus = texture2D(weather, p * vec2(.58, 3.85) + drift * .78).r;
    sky = mix(sky, vec3(.15, .2, .3), smoothstep(.522, .742, cirrus) * .32 * h);
    sky = mix(sky, cloud, mask * .95);
    sky += amber * (.37 * pow(face, 80.) + .83 * pow(face, 860.) );
    // A row's own evening, in its two colours and the colour of its light.
    float toward = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(glowAt.xz + 1e-5));
    vec3 eve = mix(nightHorizon, nightZenith, pow(smoothstep(0., .62, h), .6));
    // The air lying on the ridges is always paler than the sky over it.
    eve = mix(eve, nightHorizon * 1.12 + .025, pow(1. - smoothstep(.02, .3, h), 2.) * .75);
    // The light that falls on the snow: low behind the ridge, on its own side of the sky.
    eve += glowColour * (pow(toward, 14.) * exp(-h * 6.5) * .85 + pow(toward, 4.) * exp(-h * 2.6) * .22);
    // Thin high cloud drawn out by the wind, lit from below on the side of the glow.
    float streak = texture2D(weather, vec2(p.x * .36 + p.y * .14, p.y * 2.1) + drift * .8).r;
    float wisp = texture2D(weather, p * 1.9 + drift * 1.4 + .31).r;
    float high = smoothstep(.49, .72, streak * .68 + wisp * .32) * smoothstep(.05, .17, h) * (1. - smoothstep(.5, .95, h));
    vec3 caught = mix(nightHorizon * .9 + nightZenith * .5, glowColour * .85 + nightHorizon * .45, pow(toward, 2.));
    eve = mix(eve, caught, high * .8);
    // A few heavier banks over the ridges: shadow on top, a bright lip toward the light.
    vec3 bank = mix(mix(nightZenith, nightHorizon, .45), caught * 1.1, lighting * pow(toward, 1.5));
    eve = mix(eve, bank, mask * .55 * (1. - smoothstep(.25, .6, h)));
    gl_FragColor = vec4(mix(sky * skyLight, eve, nightMix), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// The near slopes and the boulders in them. The far range is ridge-peaks.js.
const rockFragment = `
  varying vec3 world;
  varying float ridge;
  varying vec3 normalWorld;
  uniform vec3 mist;
  uniform vec3 sunPosition;
  uniform sampler2D weather;
  uniform sampler2D shadeMap;
  uniform vec3 nightDim;
  ${aerial}
  void main() {
    vec3 flatN = normalize(cross(dFdx(world), dFdy(world)));
    vec3 n = normalize(mix(flatN, normalize(normalWorld), .8));
    vec3 sun = normalize(sunPosition);
    float drift = texture2D(weather, world.xz * .013).r;
    float grit = texture2D(weather, world.xz * .11).r;
    float fine = texture2D(weather, world.xz * .53 + world.y * .21).r;
    vec3 albedo = vec3(.68, .73, .8) * (.8 + .3 * drift + .12 * grit);
    float shade = 0.;
    if (ridge < -.5) {
      shade = texture2D(shadeMap, world.xz / 500. + .5).r;
      // Scrub and dead grass standing through the thin snow of the slopes.
      float scrub = smoothstep(.6, .82, fine + (grit - .5) * .5 + (drift - .5) * .6);
      albedo = mix(albedo, vec3(.1, .09, .075), scrub * smoothstep(40., 70., length(world.xz)) * .4);
      albedo *= mix(vec3(1.), vec3(.36, .46, .62), shade);
    } else {
      // The boulders: under the winter's snow, with cold dark stone in ledges where it is too steep to lie.
      float strata = texture2D(weather, vec2(world.y * .9 + drift * .6, (world.x + world.z) * .045)).r;
      vec3 rock = mix(vec3(.018, .024, .036), vec3(.085, .095, .115), strata) * (.45 + 1.1 * fine);
      float bare = 1. - smoothstep(.08, .34, n.y + (grit - .5) * .7 + (fine - .5) * .45 + (strata - .5) * .4);
      n = normalize(mix(n, flatN, bare));
      albedo = mix(albedo, rock, bare);
    }
    vec3 sky = mix(vec3(.12, .14, .19), vec3(.26, .4, .65), .5 + .5 * n.y);
    vec3 colour = albedo * (sky + vec3(1.7, .78, .42) * max(0., dot(n, sun)) * (1. - shade * .85));
    gl_FragColor = vec4(aerial(colour * nightDim, world, mist, sun), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function buildSky(scene, quality) {
  const uniforms = {
    sunPosition: { value: ridgeSun },
    weather: { value: alpineNoise(quality === 'low' ? 256 : 512) },
    mist: { value: scene.fog?.color ?? new THREE.Color(0xb9cfdf) },
    time: { value: 0 },
    skyLight: { value: 1 },
    nightMix: { value: 0 },
    nightZenith: { value: new THREE.Color(0x0a1230) },
    nightHorizon: { value: new THREE.Color(0x3a5080) },
    // Where a row's light comes from, and its colour: the glow behind the ridge.
    glowAt: { value: ridgeSun.clone() },
    glowColour: { value: new THREE.Color(0xffb07e) },
    // The low sun's colour times its strength, for the scenery that paints its own light.
    sunLight: { value: new THREE.Color(0xffb07e).multiplyScalar(2.4) },
    // What a night leaves of the light that the far scenery paints on itself.
    nightDim: { value: new THREE.Color(1, 1, 1) }
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: skyFragment
  }))
  sky.name = 'Alpine afternoon'
  sky.frustumCulled = false
  sky.renderOrder = 20
  scene.add(sky)
  const stone = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float layer;
      varying float ridge;
      varying vec3 world;
      varying vec3 normalWorld;
      void main() {
        ridge = layer;
        normalWorld = normal;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: rockFragment
  })
  return { uniforms, stone }
}

export function buildSnow(scene, quality, random, boxes, uniforms) {
  const count = quality === 'high' ? 2250 : quality === 'medium' ? 1320 : 460
  const positions = [], floors = [], speeds = []
  for (let i = 0; i < count; i++) {
    const x = random() * 91 - 45.5, z = random() * 91 - 45.5
    let floor = .06
    for (const b of boxes) {
      // Wind adds a little horizontal movement. Expand the roof by its full
      // excursion so even the edges of covered rooms stay dry.
      if (Math.abs(x - b.x) < b.w * .5 + .83 && Math.abs(z - b.z) < b.d * .5 + .48) {
        floor = Math.max(floor, (b.y || 0) + b.h + .12)
      }
    }
    positions.push(x, random(), z)
    floors.push(floor)
    speeds.push(.68 + random() * .99)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('floorY', new THREE.Float32BufferAttribute(floors, 1))
  geo.setAttribute('speed', new THREE.Float32BufferAttribute(speeds, 1))
  const flakes = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute float floorY;
      attribute float speed;
      varying float intensity;
      void main() {
        float phase = position.x * 3. + position.z;
        float height = max(2., 16. - floorY);
        float y = fract(position.y - time * speed / height);
        vec3 flutter = vec3(.78 * sin(time * .55 + phase), 0., .44 * sin(time * 1.18 + phase));
        vec3 p = vec3(position.x, floorY + y * height, position.z) + flutter;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        intensity = smoothstep(0., .13, y) * (1. - smoothstep(.83, 1., y));
        intensity *= smoothstep(.44, 1.6, -eye.z) * (1. - smoothstep(12., 46., -eye.z));
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((8. + 11. * speed) / max(-eye.z, .3), 1., 3.3);
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        float alpha = 1. - smoothstep(.185, .5, length(gl_PointCoord - .5));
        gl_FragColor = vec4(.97, .975, 1., .66 * alpha * intensity);
        #include <colorspace_fragment>
      }
    `
  }))
  flakes.name = 'Windblown snow'
  flakes.frustumCulled = false
  scene.add(flakes)
}
