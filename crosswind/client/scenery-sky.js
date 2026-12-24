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
  uniform vec3 horizon;
  uniform vec3 zenith;
  uniform vec3 cloudShade;
  uniform vec3 cloudLit;
  uniform float glow;
  uniform float wind;
  uniform vec3 sun;
  varying vec3 ray;
  void main() {
    vec3 d = normalize(ray);
    float height = max(0., d.y);
    float facing = max(0., dot(d, sun));
    // A harbour dawn: the horizon is all mist, pale blue only overhead.
    vec3 sky = mix(horizon, zenith, smoothstep(.04, .62, height));
    // The sun behind the mist lights a wide warm patch and barely shows its disc.
    sky += glow * vec3(.34, .17, .055) * pow(facing, 7.);
    sky += glow * vec3(.55, .34, .16) * pow(facing, 55.);
    vec2 uv = d.xz * .2 / (height + .1) + vec2(.00072, -.00019) * time * wind;
    float broad = texture2D(weather, uv * vec2(.6, 1.5)).r;
    float detail = texture2D(weather, uv * 2.9 - vec2(.00027 * time * wind, 0.)).r;
    float cloud = .7 * broad + .3 * detail;
    float mask = smoothstep(.47, .66, cloud) * smoothstep(.06, .2, height);
    vec3 cloudTone = mix(cloudShade, cloudLit, pow(facing, 3.));
    sky = mix(sky, cloudTone, mask * .7);
    sky += glow * vec3(1., .78, .5) * .5 * smoothstep(.99982, .99995, facing) * (1. - mask * .8);
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`

const raw = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)

// The harbour dawn. A night hands `setSky` its own; the horizon otherwise is the fog itself.
const dawn = () => ({ zenith: raw(.17, .24, .34), cloudShade: raw(.25, .28, .34), cloudLit: raw(.78, .58, .44), seaHigh: raw(.12, .16, .22), glow: 1, wind: 1, seaLight: 1 })

/** look: { zenith, horizon, cloud: [shade, lit] as sRGB hex; glow (the sun), wind (cloud speed),
 *  seaLight; lamps: [{ at: Vector3, color: Color }] up to 4 that streak the water }. No look: dawn again. */
export function setSky(scene, look) {
  const sky = /** @type {THREE.Mesh | undefined} */ (scene.getObjectByName('High pressure'))
  if (!sky) return
  const u = /** @type {THREE.ShaderMaterial} */ (sky.material).uniforms, base = dawn()
  u.zenith.value.copy(base.zenith); u.cloudShade.value.copy(base.cloudShade); u.cloudLit.value.copy(base.cloudLit); u.seaHigh.value.copy(base.seaHigh)
  u.glow.value = look?.glow ?? 1
  u.wind.value = look?.wind ?? 1
  u.seaLight.value = look?.seaLight ?? 1
  if (look?.zenith !== undefined) {
    u.zenith.value.setHex(look.zenith)
    u.seaHigh.value.setHex(look.zenith)
  }
  u.horizon.value = look?.horizon !== undefined ? new THREE.Color(look.horizon) : u.mist.value
  if (look?.cloud) { u.cloudShade.value.setHex(look.cloud[0]); u.cloudLit.value.setHex(look.cloud[1]) }
  for (let i = 0; i < 4; i++) {
    const lamp = look?.lamps?.[i]
    if (lamp) { u.lampAt.value[i].copy(lamp.at); u.lampTint.value[i].copy(lamp.color) } else u.lampTint.value[i].setScalar(0)
  }
}

export function buildWeather(scene, quality, seaLevel) {
  const mist = scene.fog?.color ?? new THREE.Color(0xc0d9e3), base = dawn()
  const uniforms = {
    horizon: { value: mist },
    zenith: { value: base.zenith },
    cloudShade: { value: base.cloudShade },
    cloudLit: { value: base.cloudLit },
    seaHigh: { value: base.seaHigh },
    glow: { value: 1 },
    wind: { value: 1 },
    seaLight: { value: 1 },
    lampAt: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    lampTint: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
    weather: { value: weatherMap(quality === 'low' ? 256 : 512) },
    time: { value: 0 },
    sun: { value: capeSun.clone().normalize() },
    mist: { value: mist }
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
