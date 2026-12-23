import * as THREE from 'three'
import { capeSun } from './arena-light.js'
import { buildSea } from './scenery-sea.js'

// Periodic noise is baked once, so clouds and water need only a few filtered
// texture reads per pixel. Both layers share the same texture and time uniform.
function weatherMap(size) {
  let state = 354997
  const field = new Float32Array(size * size)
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
        field[i * size + j] += amplitude * (a + (b - a) * sy)
      }
    }
    sum += amplitude
    amplitude *= 0.56
  }
  const data = Uint8Array.from(field, v => Math.round(255 * v / sum))
  const map = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipMapLinearFilter
  map.magFilter = THREE.LinearFilter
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
    vec3 nearSun = vec3(1., .56, .3);
    vec3 overcast = mix(vec3(.2, .245, .31), vec3(.075, .105, .17), smoothstep(.2, .9, height));
    vec3 sky = mix(mist, overcast, smoothstep(.02, .3, height));
    sky += vec3(.2, .08, .028) * pow(facing, 5.) * (1. - smoothstep(.0, .5, height));
    sky += nearSun * .2 * pow(facing, 40.);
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
    vec3 cloudTone = mix(vec3(.13, .16, .21), vec3(.42, .37, .36), lighting * (.35 + .65 * facing));
    sky = mix(sky, cloudTone, mask * .8);
    sky += nearSun * (.3 * pow(facing, 440.) + .7 * smoothstep(.99989, .99997, facing) * (1. - mask));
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
