import * as THREE from 'three'

export const ridgeSun = new THREE.Vector3(-44, 32, 28)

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
  void main() {
    vec3 d = normalize(ray);
    vec3 sun = normalize(sunPosition);
    float face = max(0., dot(d, sun));
    float h = max(0., d.y);
    vec3 amber = vec3(1., .654, .305);
    vec3 horizon = mix(mist, vec3(.994, .785, .62), .34 + .52 * pow(face, 4.));
    vec3 zenith = mix(vec3(.19, .395, .615), vec3(.038, .148, .323), smoothstep(.16, .92, h));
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
    vec3 shade = mix(vec3(.475, .54, .655), vec3(.849, .673, .592), pow(face, 4.));
    vec3 cloud = mix(shade, vec3(1., .93, .844), lighting);
    cloud += amber * pow(face, 9.) * (.44 + (1. - mask) * .64);
    float cirrus = texture2D(weather, p * vec2(.58, 3.85) + drift * .78).r;
    sky = mix(sky, vec3(.83, .86, .942), smoothstep(.522, .742, cirrus) * .32 * h);
    sky = mix(sky, cloud, mask * .95);
    sky += amber * (.37 * pow(face, 80.) + .83 * pow(face, 860.) + 2. * smoothstep(.99985, .99996, face));
    gl_FragColor = vec4(sky, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// Project the grain in world space so it continues over the radial mesh seam.
// Screen derivatives recover a surface gradient from the same weather
// taps that place snow, without a second noise atlas or extra geometry.
const rockFragment = `
  varying vec3 world;
  varying float ridge;
  varying vec3 normalWorld;
  uniform vec3 mist;
  uniform vec3 sunPosition;
  uniform sampler2D weather;
  uniform sampler2D shadeMap;
  void main() {
    vec3 dx = dFdx(world), dy = dFdy(world);
    vec3 n = normalize(normalWorld);
    vec3 sun = normalize(sunPosition);
    float fold = texture2D(weather, world.xz * .011).r - .5;
    vec2 bed = vec2(dot(world.xz, vec2(.76, .65)),
                    world.y + dot(world.xz, vec2(.21, -.31)));
    float seam = texture2D(weather, bed * vec2(.022, .083) + fold * .28).r - .5;
    // Cross-cutting ledges catch snow on otherwise sheer, windswept faces.
    vec2 ledges = vec2(dot(world.xz, vec2(.67, -.74)), world.y + .2 * bed.x);
    float shelf = texture2D(weather, ledges * vec2(.037, .114) + vec2(.19 * seam, .52 * fold)).r - .5;
    vec2 joints = world.xz + vec2(.28, -.14) * world.y + fold * 3.2;
    float crack = abs(texture2D(weather, joints * .057).r - .49);
    float grit = texture2D(weather, joints * .165 + seam * .14).r - .5;
    float relief = fold * 1.8 + seam * .6 + crack * .83 + grit * .25 + shelf * .38;
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    vec3 gradient = (dFdx(relief) * r1 + dFdy(relief) * r2) * sign(det) / max(abs(det), .0001);
    vec3 crag = normalize(n - gradient * .68);
    float elevation = smoothstep(5., 82., world.y + fold * 21.);
    float cover = mix(n.y, crag.y, .5) + .52 * fold + .53 * seam - .46 * crack + .25 * grit;
    float snow = smoothstep(.717, .859, cover + elevation * .392 + .73 * shelf);
    vec3 crust = normalize(n - gradient * .13);
    float light = smoothstep(-.22, .81, dot(mix(crag, crust, snow), sun));
    float cleft = smoothstep(.015, .095, crack);
    vec3 slate = mix(vec3(.046, .075, .128), vec3(.322, .274, .234), light);
    slate *= max(.36, .71 + .44 * cleft + .82 * seam + .52 * fold + grit + .86 * shelf);
    vec3 ice = mix(vec3(.238, .374, .587), vec3(1.08, .944, .808), light);
    ice *= .95 + .15 * fold + .17 * seam + .12 * grit;
    vec3 albedo = mix(slate, ice, snow);
    float heightFog = 1. - smoothstep(-12., 54., world.y);
    float distanceFog = smoothstep(52., 266., length(cameraPosition - world));
    vec3 haze = mix(mist, vec3(.97, .755, .572), .12 + .3 *
      pow(max(0., dot(normalize(world - cameraPosition), sun)), 8.));
    float veil = min(.84, ridge * .16 + .39 * distanceFog + .25 * heightFog);
    if (ridge < -.5) {
      float shade = texture2D(shadeMap, world.xz / 280. + .5).r;
      float drift = texture2D(weather, world.xz * .067).r - .5;
      light = smoothstep(-.37, .82, dot(normalize(n - gradient * .048), sun));
      vec3 snowfield = mix(vec3(.37,.505,.679), vec3(.965,.904,.816), light);
      float bank = smoothstep(.46, .81, n.y + .26 * fold + .19 * drift);
      albedo = mix(albedo, snowfield, .37 + .61 * bank);
      albedo *= .95 + .24 * drift + .15 * grit + .13 * fold;
      albedo *= mix(vec3(1.), vec3(.226, .343, .519), shade);
      veil = .49 * distanceFog + .115 * heightFog;
    }
    gl_FragColor = vec4(mix(albedo, haze, veil), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function buildSky(scene, quality) {
  const uniforms = {
    sunPosition: { value: ridgeSun },
    weather: { value: alpineNoise(quality === 'low' ? 256 : 512) },
    mist: { value: scene.fog?.color ?? new THREE.Color(0xb9cfdf) },
    time: { value: 0 }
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
