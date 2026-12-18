import * as THREE from 'three'
import { capeSun } from './arena-light.js'
import { buildSea } from './scenery-sea.js'

// Periodic noise is baked once, so clouds and water need only a few filtered
// texture reads per pixel. Both layers share the same texture and time uniform.
function weatherMap(size) {
  let state = 354997
  const field = new Float32Array(size * size)
  const chop = new Float32Array(size * size)
  const smooth = t => t * t * (3 - 2 * t)
  let amplitude = 1
  let sum = 0
  for (let n = 8; n <= size; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0
      return state / 4294967296
    })
    for (let i = 0; i < size; i++) {
      const y = (i * n) / size
      const top = Math.floor(y) * n
      const bottom = (top + n) % (n * n)
      const sy = smooth(y % 1)
      for (let j = 0; j < size; j++) {
        const x = (j * n) / size
        const left = Math.floor(x)
        const right = (left + 1) % n
        const sx = smooth(x % 1)
        const a = grid[top + left] * (1 - sx) + grid[top + right] * sx
        const b = grid[bottom + left] * (1 - sx) + grid[bottom + right] * sx
        const value = a + (b - a) * sy
        field[i * size + j] += amplitude * value
        // Keep the ripples in the midrange. Fine detail disappears at a
        // grazing angle and the cloud banks would make the sea look oily.
        if (n >= 32 && n <= 128) chop[i * size + j] += (n === 64 ? 1 : .5) * value
      }
    }
    sum += amplitude
    amplitude *= 0.56
  }
  // Red stores cloud density. Green and blue carry periodic slopes for the
  // strait. Wrap at both edges so the scrolling ripples have no tile seams.
  const data = new Uint8Array(size * size * 4)
  const gain = size === 256 ? .83 : 1.54
  const slope = delta => Math.round(255 * Math.max(0, Math.min(1, .5 + delta * gain)))
  for (let y = 0; y < size; y++) {
    const row = y * size
    const above = ((y + size - 1) % size) * size, below = ((y + 1) % size) * size
    for (let x = 0; x < size; x++) {
      const i = 4 * (row + x)
      data[i] = Math.round(255 * field[row + x] / sum)
      data[i + 1] = slope(chop[row + (x + 1) % size] - chop[row + (x + size - 1) % size])
      data[i + 2] = slope(chop[below + x] - chop[above + x])
      data[i + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipMapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = size === 256 ? 2 : 4
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const skyVertex = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
  }
`

const skyFragment = `
  uniform sampler2D weather;
  uniform float time;
  uniform vec3 mist;
  uniform vec3 sun;
  varying vec3 ray;
  void main() {
    vec3 d = normalize(ray);
    float height = max(0., d.y);
    float facing = max(0., dot(d, sun));
    vec3 nearSun = vec3(1., .85, .57);
    vec3 horizon = mist + vec3(.095, .055, .012) * smoothstep(.0, .095, height);
    vec3 blue = mix(vec3(.073, .375, .668), vec3(.031, .194, .395), smoothstep(.21, .93, height));
    vec3 sky = mix(horizon, blue, smoothstep(.0, .34, height));
    sky += vec3(.051, .043, .032) * exp(-145. * (height - .085) * (height - .085));
    sky += nearSun * (.16 * pow(facing, 6.) + .45 * pow(facing, 44.));
    // Perspective projects the clouds onto a single high, windswept deck.
    vec2 uv = d.xz * .18 / (height + .115) + vec2(.00072, -.00019) * time;
    vec2 warp = vec2(texture2D(weather, uv * .63).r, texture2D(weather, uv * .63 + .35).r);
    uv += warp * .056;
    float broad = texture2D(weather, uv).r;
    float detail = texture2D(weather, uv * 3.72 - vec2(.00027 * time, 0.)).r;
    float cloud = .76 * broad + .24 * detail;
    float mask = smoothstep(.523, .606, cloud) * smoothstep(.04, .21, height);
    float rim = texture2D(weather, uv + vec2(.008, .006)).r;
    float lighting = clamp(.62 + (broad - rim) * 3. - (cloud - .55) * 1.2, .0, 1.);
    vec3 cotton = mix(vec3(.54, .665, .773), vec3(1., .971, .886), lighting);
    sky = mix(sky, cotton, mask * .94);
    sky += nearSun * (.8 * pow(facing, 440.) + 1.1 * smoothstep(.99989, .99997, facing));
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`

export function buildWeather(scene, quality, seaLevel) {
  const uniforms = {
    weather: { value: weatherMap(quality === 'low' ? 256 : 512) },
    time: { value: 0 },
    sun: { value: capeSun.clone().normalize() },
    mist: { value: scene.fog?.color ?? new THREE.Color(0xc0d9e3) }
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: skyVertex, fragmentShader: skyFragment
  }))
  sky.name = 'High pressure'
  sky.frustumCulled = false
  sky.renderOrder = 20
  scene.add(sky)
  buildSea(scene, quality, seaLevel, uniforms)
  return t => { uniforms.time.value = t }
}
