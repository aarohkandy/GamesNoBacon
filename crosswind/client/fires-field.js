import * as THREE from 'three'

// A periodic octave field. Offset copies pack the lateral and vertical motion
// into one trilinear read so the fire may be inspected from either side.
export function turbulentField(side = 64) {
  let seed = 0xe02b387d
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const size = side ** 3
  const field = new Float32Array(size)
  let amplitude = 1, total = 0
  for (let n = 4; n <= side; n *= 2) {
    const grid = Float32Array.from({ length: n ** 3 }, random)
    const low = new Uint16Array(side), high = new Uint16Array(side), blend = new Float32Array(side)
    for (let i = 0; i < side; ++i) {
      const v = n * i / side
      const f = v - Math.floor(v)
      low[i] = v
      high[i] = (low[i] + 1) % n
      blend[i] = f * f * (3 - 2 * f)
    }
    let index = 0
    for (let z = 0; z < side; ++z) {
      for (let y = 0; y < side; ++y) {
        const a = (low[z] * n + low[y]) * n
        const b = (low[z] * n + high[y]) * n
        const c = (high[z] * n + low[y]) * n
        const d = (high[z] * n + high[y]) * n
        const fy = blend[y], fz = blend[z]
        for (let x = 0; x < side; ++x) {
          const l = low[x], h = high[x], fx = blend[x]
          const z0 = (grid[a + l] * (1 - fx) + grid[a + h] * fx) * (1 - fy) +
            (grid[b + l] * (1 - fx) + grid[b + h] * fx) * fy
          const z1 = (grid[c + l] * (1 - fx) + grid[c + h] * fx) * (1 - fy) +
            (grid[d + l] * (1 - fx) + grid[d + h] * fx) * fy
          field[index++] += (z0 * (1 - fz) + z1 * fz) * amplitude
        }
      }
    }
    total += amplitude
    amplitude *= .56
  }
  const bytes = new Uint8Array(size * 4)
  const pack = v => Math.round(255 * THREE.MathUtils.clamp(.5 + (v / total - .5) * 1.26, 0, 1))
  const dy = Math.floor(side * .33), dz = Math.floor(side * .57)
  for (let i = 0; i < size; ++i) {
    const x = i % side, y = Math.floor(i / side) % side, z = Math.floor(i / (side * side))
    bytes[i * 4] = pack(field[i])
    bytes[i * 4 + 1] = pack(field[((x + dy) % side * side + (z + dz) % side) * side + y])
    bytes[i * 4 + 2] = pack(field[((y + dz) % side * side + x) * side + (z + dy) % side])
    bytes[i * 4 + 3] = Math.floor(random() * 256)
  }
  const texture = new THREE.Data3DTexture(bytes, side, side, side)
  texture.name = 'Fire / advected turbulence'
  texture.format = THREE.RGBAFormat
  texture.type = THREE.UnsignedByteType
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

// The convex proxy bounds a participating medium. Integrate from the first
// intersection to the last, terminating as soon as the hot core is opaque.
// Local coordinates are in metres at the reference vehicle's scale.
export const flameVertex = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

export const flameFragment = /* glsl */`
  uniform highp sampler3D uFlow;
  uniform vec3 uCenter;
  uniform float uTime, uSize, uSeed, uFlicker;
  uniform int uSteps;
  varying vec3 vWorld;
  const vec3 cellMin = vec3(-1.94, -.12, -2.03);
  const vec3 cellMax = vec3( 1.94, 4.72,  2.03);
  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    vec3 eye = (cameraPosition - uCenter) / uSize;
    vec3 inverseRay = 1. / (ray + vec3(1.e-6));
    vec3 lo = (cellMin - eye) * inverseRay;
    vec3 hi = (cellMax - eye) * inverseRay;
    vec3 front = min(lo, hi);
    vec3 back = max(lo, hi);
    float entry = max(max(front.x, front.y), front.z);
    float leave = min(min(back.x, back.y), back.z);
    if ((entry > .045) != gl_FrontFacing || leave <= max(entry, .0)) discard;
    entry = max(entry, .0);
    float stride = (leave - entry) / float(uSteps);
    vec3 p = eye + ray * (entry + stride * .5);
    vec3 stepRay = ray * stride;
    float time = uTime * (1.02 + .03 * uSeed) + uSeed;
    float pulse = .995 + .22 * (uFlicker - 1.);
    vec3 sum = vec3(0.);
    float alpha = 0.;
    for (int i = 0; i < STEPS; ++i) {
      if (i >= uSteps) break;
      float y = max(0., p.y);
      float h = y * .216;
      // Slowly swaying convection cells carry much finer, faster filaments.
      vec3 cell = p * vec3(.325, .141, .30);
      cell.y -= time * .242;
      cell.x -= time * .041;
      vec3 flow = texture(uFlow, cell + uSeed * .079).rgb - .5;
      vec3 filament = p * vec3(1.02, .422, .728) + flow * .61;
      filament.y -= time * .63;
      filament.z += time * .071;
      vec3 fleck = texture(uFlow, filament).rgb - .5;
      vec2 lane = p.xz + flow.gb * (.81 + 1.46 * h) + fleck.gb * .26;
      lane.x += -h * h * .41 + .33 * sin(2.74 * y - 4.2 * time + p.z) * h;
      lane.y += h * .18;
      // Three unequal lobes emerge between the bonnet, seats and windows.
      float mainCore = length(lane * vec2(1.14, .91)) + h * .74;
      float leftCore = length((lane - vec2(-.53, .48)) * vec2(1.83, 1.18)) + h * .99 + .045;
      float rearCore = length((lane - vec2(.42, -.67)) * vec2(1.91, 1.06)) + h * 1.09 + .075;
      float contour = min(mainCore, min(leftCore, rearCore));
      float turbulence = flow.r * .97 + fleck.r * .604 + fleck.g * .332;
      // Colliding streams along the bonnet split the base into
      // intermittent hot sheets and darker spaces between them.
      float voids = smoothstep(.042, .31, abs(flow.g + .47 * fleck.r));
      float wake = .18 * voids * (1. - smoothstep(.1, .7, h));
      float flame = .815 * pulse - contour - h * h * .274 + turbulence - wake;
      float edge = smoothstep(-.042, .133, flame);
      edge *= (1. - smoothstep(.865, 1., h)) * smoothstep(-.12, .10, p.y);
      float heat = clamp(.058 + .998 * flame + flow.b * .78 + fleck.b * .64 - .165 * h, 0., 1.);
      // Linear radiance. Thin outer sheets are red, deeper regions orange,
      // and small oxygen-rich pockets have a near-white core.
      vec3 ember = vec3(.92, .004, .0001);
      vec3 gold = vec3(3.64, .397, .001);
      vec3 core = vec3(8.1, 4.4, .41);
      vec3 color = mix(ember, gold, smoothstep(.115, .72, heat));
      color = mix(color, core, smoothstep(.58, .889, heat));
      color *= (.59 + .39 * uFlicker) * (.73 + .27 * edge);
      float optical = 1. - exp(-edge * (1.54 + 3.91 * heat) * stride);
      sum += color * (1. - alpha) * optical;
      alpha += (1. - alpha) * optical;
      if (alpha > .991) break;
      p += stepRay;
    }
    if (alpha < .009) discard;
    float nearFade = smoothstep(.12, .94, length(eye.xz));
    float distanceFade = 1. - .38 * smoothstep(24., 74., length(cameraPosition - uCenter));
    gl_FragColor = vec4(sum / alpha, alpha * nearFade * distanceFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
