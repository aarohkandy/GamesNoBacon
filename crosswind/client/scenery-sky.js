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
    // A harbour dawn: the horizon is all mist, pale blue only overhead.
    vec3 overhead = vec3(.17, .24, .34);
    vec3 sky = mix(mist, overhead, smoothstep(.04, .62, height));
    // The sun behind the mist lights a wide warm patch and barely shows its disc.
    sky += vec3(.34, .17, .055) * pow(facing, 7.);
    sky += vec3(.55, .34, .16) * pow(facing, 55.);
    vec2 uv = d.xz * .2 / (height + .1) + vec2(.00072, -.00019) * time;
    float broad = texture2D(weather, uv * vec2(.6, 1.5)).r;
    float detail = texture2D(weather, uv * 2.9 - vec2(.00027 * time, 0.)).r;
    float cloud = .7 * broad + .3 * detail;
    float mask = smoothstep(.47, .66, cloud) * smoothstep(.06, .2, height);
    vec3 cloudTone = mix(vec3(.25, .28, .34), vec3(.78, .58, .44), pow(facing, 3.));
    sky = mix(sky, cloudTone, mask * .7);
    sky += vec3(1., .78, .5) * .5 * smoothstep(.99982, .99995, facing) * (1. - mask * .8);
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
