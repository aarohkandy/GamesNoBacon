import * as THREE from 'three'
import { capeSun } from './arena-light.js'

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

const seaFragment = `
  uniform sampler2D weather;
  uniform float time;
  uniform vec3 mist;
  varying vec3 world;
  void main() {
    float distanceToEye = length(cameraPosition - world);
    vec2 p = world.xz;
    vec2 flow = vec2(.002, -.005) * time;
    float swell = texture2D(weather, p * vec2(.022, .011) + flow).r;
    float chop = texture2D(weather, p * vec2(.17, .046) + vec2(-flow.y, flow.x) + swell * .055).r;
    float shimmer = texture2D(weather, p * vec2(.232, .072) - flow * 1.3).r;
    float pier = length(p - vec2(-48., -26.5)) - 8.05;
    float quay = length(max(abs(p) - vec2(36.), vec2(0.))) - 1.6;
    float shore = min(pier, quay);
    float shallows = (1. - smoothstep(.5, 17., shore)) * (.57 + swell * .47);
    float grazing = 1. - clamp((cameraPosition.y - world.y) / distanceToEye, 0., 1.);
    vec3 sea = mix(vec3(.008, .181, .267), vec3(.019, .512, .421), shallows);
    sea += vec3(.035, .108, .15) * swell;
    sea += vec3(.093, .246, .28) * ((chop + shimmer) * .5 - .47);
    sea += vec3(.11, .138, .175) * pow(grazing, 4.);
    float flecks = smoothstep(.648, .786, .63 * shimmer + .37 * chop);
    sea += vec3(.55, .62, .57) * flecks;
    float front = abs(shore - .68 - (swell - .5) * 2.4 - sin(shore * 2.2 - time * .93) * .33);
    float foam = (1. - smoothstep(.04, 1.22, front)) * smoothstep(.24, .64, chop);
    sea = mix(sea, vec3(.8, .94, .87), foam * .83);
    sea = mix(sea, mist, smoothstep(44., 231., distanceToEye));
    gl_FragColor = vec4(sea, 1.);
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
  const water = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: seaFragment
  }))
  water.name = 'The strait'
  water.rotation.x = -Math.PI / 2
  water.position.y = seaLevel
  scene.add(sky, water)
  return t => { uniforms.time.value = t }
}
