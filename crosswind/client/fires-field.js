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

// Each tongue is a camera-turned sheet. Its outline is eroded by two octaves of
// the 3D field, sampled where the pixel sits beside the car, so the pattern
// belongs to the fire and not to the sheet as the viewer walks around it.
export const flameVertex = /* glsl */`
  attribute vec4 spot;
  attribute vec3 form;
  uniform float uTime, uSize;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vSeed, vHeat, vFade;
  void main() {
    float s = mix(1., uSize, .72);
    vec3 base = (modelMatrix * vec4(spot.xyz, 1.)).xyz;
    vec3 toEye = cameraPosition - base;
    vec3 right = normalize(vec3(toEye.z, 0., -toEye.x) + vec3(1.e-5, 0., 0.));
    vec3 up = normalize(mix(vec3(0., 1., 0.), normalize(cross(toEye, right)), .45));
    float seed = spot.w;
    float breathe = 1. + .17 * sin(uTime * (4.3 + seed) + seed * 7.) +
      .11 * sin(uTime * (9.7 + seed * 2.) + seed * 3.);
    float y = mix(-.12, 1., position.y + .5);
    vec3 world = base + right * (position.x * form.x * s * 1.3) + up * (y * form.y * s * breathe);
    vCoord = vec2(position.x * 2., y);
    vPoint = world - modelMatrix[3].xyz;
    vSeed = seed + uSize * 3.1;
    vHeat = form.z;
    vFade = smoothstep(.25, 1.25, length(toEye));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`

export const flameFragment = /* glsl */`
  uniform highp sampler3D uFlow;
  uniform float uTime, uFlicker;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vSeed, vHeat, vFade;
  void main() {
    float y = max(0., vCoord.y);
    // Cheap rejection of the sheet corners before any texture reads.
    float frame = (1. - smoothstep(.7, .98, abs(vCoord.x))) *
      (1. - smoothstep(.8, 1., vCoord.y)) * smoothstep(-.12, .05, vCoord.y);
    if (frame <= 0. || abs(vCoord.x) > 1.02 - .28 * y) discard;
    vec3 q = vPoint * vec3(.66, .36, .66) + vSeed * .173;
    q.y -= uTime * .93;
    vec3 a = texture(uFlow, q).rgb - .5;
    vec3 r = vPoint * vec3(1.85, 1.02, 1.85) + a * .3 + vSeed * .41;
    r.y -= uTime * 2.25;
    vec3 b = texture(uFlow, r).rgb - .5;
    float x = vCoord.x + a.g * (.55 + 1.6 * y) + b.g * (.25 + .7 * y);
    float core = max(-1.5, 1. - abs(x) / mix(.66, .08, y));
    float d = core * .48 + (1. - y) * .5 - .45 + a.r * (.8 + 1.5 * y) + b.r * (.75 + 1.1 * y);
    float edge = smoothstep(0., .06, d) * frame;
    if (edge < .01) discard;
    // Dark red at the torn rim, orange through the body, and a yellow to
    // near-white throat only low down where the fuel is.
    float fuel = 1. - smoothstep(.02, .34, y);
    float heat = d * .9 + .2 * (1. - y) - .28 * y + b.b * .9 + (vHeat - 1.) * .5 + .17 * fuel;
    vec3 color = mix(vec3(.16, .007, .001), vec3(.95, .12, .003), smoothstep(.02, .3, heat));
    color = mix(color, vec3(2.5, .62, .018), smoothstep(.34, .66, heat));
    color = mix(color, vec3(8.5, 5.6, 2.3), smoothstep(.66, .96, heat) * (1. - smoothstep(.1, .46, y)));
    // Folds in the burning sheet read as dark lanes between bright tongues.
    float lane = smoothstep(.11, .0, abs(b.b + a.b * .7));
    color *= (1. - .72 * lane) * (.62 + .36 * uFlicker);
    float alpha = edge * vFade;
    // The cool torn rim stays thin, so it never reads as a dark red cut-out.
    gl_FragColor = vec4(color * alpha * vHeat * .84, alpha * mix(.2, .82, smoothstep(.0, .42, heat)));
  }
`
