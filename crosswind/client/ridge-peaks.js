// The range round the pass. A height field over bearing and distance is raised
// from the authored skyline, broken into ridges, cut into gullies by simulated
// rain, and lit once at load: its own shadows from the low sun, and where snow
// can lie. Nothing here is painted in bands by height.
import * as THREE from 'three'
import { aerial, ridgeSun } from './alpine-weather.js'

const tau = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const generator = seed => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

// Bearing in degrees clockwise from north, summit height in metres.
const summits = [
  [0, 38], [7, 51], [17, 43], [25, 73], [28, 65], [35, 91], [48, 48],
  [61, 63], [72, 33], [86, 71], [89, 64], [94, 77], [110, 40], [116, 56],
  [130, 40], [140, 62], [149, 45], [159, 84], [168, 100], [178, 44],
  [191, 33], [200, 40], [209, 24], [225, 52], [230, 46], [244, 77],
  [257, 46], [271, 26], [283, 42], [295, 89], [302, 108], [306, 85],
  [313, 96], [325, 41], [339, 54], [352, 28], [360, 38]
]
function summit(degrees) {
  const d = ((degrees % 360) + 360) % 360
  const i = Math.max(1, summits.findIndex(([a]) => a > d))
  const [a, h0] = summits[i - 1], [b, h1] = summits[i]
  return mix(h0, h1, (d - a) / (b - a))
}

const lattice = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  return mix(mix(lattice(i, j), lattice(i + 1, j), u), mix(lattice(i, j + 1), lattice(i + 1, j + 1), u), v)
}
// Sharp crests where the noise folds back on itself; finer folds only near them.
function ridged(x, y) {
  let sum = 0, weight = 1, amplitude = .55
  for (let octave = 0; octave < 5; octave++) {
    const n = (1 - Math.abs(noise(x, y) * 2 - 1)) ** 2
    sum += n * amplitude * weight
    weight = clamp(n * 1.7, .25, 1)
    amplitude *= .52
    const turned = x * 1.62 + y * 1.21
    y = y * 1.62 - x * 1.21 + 7.3
    x = turned + 3.1
  }
  return sum
}

// The village slope lies to the west: the range stands back there.
const westness = bearing => 1 - smooth(32, 62, Math.abs(((bearing % 360) + 360) % 360 - 270))
export const inner = bearing => mix(128, 232, westness(bearing))
const outer = 352

function raise(width, height) {
  const field = new Float32Array(width * height)
  for (let i = 0; i < width; i++) {
    const bearing = i * 360 / width, angle = i * tau / width
    const r0 = inner(bearing), west = westness(bearing), base = mix(-20, 4, west)
    const top = (summit(bearing) * .5 + (summit(bearing - 3) + summit(bearing + 3)) * .25) * .98 + 14
    for (let j = 0; j < height; j++) {
      const t = j / (height - 1), r = mix(r0, outer, t)
      const x = Math.sin(angle) * r, z = -Math.cos(angle) * r
      const wx = x + 34 * (noise(x / 63, z / 63) - .5), wz = z + 34 * (noise(x / 63 + 9, z / 63 + 4) - .5)
      const crest = .56 + .18 * (noise(angle * 7, 3.5) - .5)
      const rise = t < crest ? (t / crest) ** 1.55 : 1 - .5 * smooth(0, 1, (t - crest) / (1 - crest))
      const spur = ridged(wx / 74, wz / 74)
      const relief = (spur - .46) * top * .74 * smooth(0, .2, t)
      field[j * width + i] = base + (top - base) * rise * .93 + relief + (noise(x / 9, z / 9) - .5) * 2.4 * t
    }
  }
  return field
}

// Droplets run downhill, take earth where they speed up and drop it where they
// slow, which is what gives real slopes their branching gullies.
function erode(field, width, height, drops) {
  const random = generator(48611)
  const add = (i, j, v) => {
    if (j >= 0 && j < height) field[j * width + (i + width) % width] += v
  }
  for (let n = 0; n < drops; n++) {
    let x = random() * width, y = random() * (height - 1), dx = 0, dy = 0
    let speed = 1, water = 1, load = 0
    for (let step = 0; step < 36; step++) {
      const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j
      if (j < 0 || j >= height - 1) break
      const row = j * width, left = (i + width) % width, right = (i + 1 + width) % width
      const h00 = field[row + left], h10 = field[row + right], h01 = field[row + width + left], h11 = field[row + width + right]
      const gx = (h10 - h00) * (1 - b) + (h11 - h01) * b, gy = (h01 - h00) * (1 - a) + (h11 - h10) * a
      dx = dx * .12 - gx * .88
      dy = dy * .12 - gy * .88
      const length = Math.hypot(dx, dy)
      if (length < 1e-6) break
      dx /= length
      dy /= length
      const nx = x + dx, ny = y + dy
      const ni = Math.floor(nx), nj = Math.floor(ny)
      if (nj < 0 || nj >= height - 1) break
      const na = nx - ni, nb = ny - nj
      const l = (ni + width) % width, r = (ni + 1 + width) % width
      const before = (h00 * (1 - a) + h10 * a) * (1 - b) + (h01 * (1 - a) + h11 * a) * b
      const after = (field[nj * width + l] * (1 - na) + field[nj * width + r] * na) * (1 - nb) +
        (field[(nj + 1) * width + l] * (1 - na) + field[(nj + 1) * width + r] * na) * nb
      const drop = after - before
      const carry = Math.max(-drop, .05) * speed * water * 3
      if (load > carry || drop > 0) {
        const settle = drop > 0 ? Math.min(drop, load) : (load - carry) * .25
        load -= settle
        add(i, j, settle * (1 - a) * (1 - b))
        add(i + 1, j, settle * a * (1 - b))
        add(i, j + 1, settle * (1 - a) * b)
        add(i + 1, j + 1, settle * a * b)
      } else {
        const take = Math.min((carry - load) * .32, -drop, 1.2)
        load += take
        for (let u = -1; u <= 2; u++) {
          for (let v = -1; v <= 2; v++) add(i + u, j + v, -take * ((u === 0 || u === 1 ? 2 : 1) * (v === 0 || v === 1 ? 2 : 1)) / 36)
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed - drop * .5))
      water *= .975
      x = nx
      y = ny
    }
  }
}

// Scree slides off anything too steep to stand.
function relax(field, width, height, passes) {
  const move = new Float32Array(width * height)
  for (let pass = 0; pass < passes; pass++) {
    move.fill(0)
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const at = j * width + i
        const r0 = inner(i * 360 / width), r = mix(r0, outer, j / (height - 1))
        for (const [other, run] of [[j * width + (i + 1) % width, tau * r / width],
          [j + 1 < height ? at + width : at, (outer - r0) / (height - 1)]]) {
          const d = field[at] - field[other]
          const excess = Math.abs(d) - run * 2.1
          if (excess > 0) {
            move[at] -= Math.sign(d) * excess * .22
            move[other] += Math.sign(d) * excess * .22
          }
        }
      }
    }
    for (let i = 0; i < field.length; i++) field[i] += move[i]
  }
}

export function massif(quality = 'high') {
  const low = quality === 'low'
  const width = low ? 512 : 1024, height = low ? 72 : 128
  const field = raise(width, height)
  erode(field, width, height, low ? 14000 : 52000)
  relax(field, width, height, 14)

  // Height anywhere: bearing in turns, t from the inner to the outer edge.
  const sample = (turn, t) => {
    const x = ((turn % 1) + 1) % 1 * width, y = clamp(t, 0, 1) * (height - 1)
    const i = Math.floor(x) % width, j = Math.min(height - 2, Math.floor(y)), a = x - Math.floor(x), b = y - j
    const k = (i + 1) % width, row = j * width
    return mix(mix(field[row + i], field[row + k], a), mix(field[row + width + i], field[row + width + k], a), b)
  }
  const at = (x, z) => {
    const r = Math.hypot(x, z), turn = (Math.atan2(x, -z) / tau + 1) % 1
    const r0 = inner(turn * 360)
    return r < r0 || r > outer ? -40 : sample(turn, (r - r0) / (outer - r0))
  }

  const sun = ridgeSun.clone().normalize()
  const flat = Math.hypot(sun.x, sun.z)
  const pixels = new Uint8Array(width * height * 4)
  const normal = new THREE.Vector3(), east = new THREE.Vector3(), away = new THREE.Vector3()
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const turn = i / width, angle = turn * tau, t = j / (height - 1)
      const r0 = inner(turn * 360), r = mix(r0, outer, t), h = field[j * width + i]
      const x = Math.sin(angle) * r, z = -Math.cos(angle) * r
      const across = (field[j * width + (i + 1) % width] - field[j * width + (i - 1 + width) % width]) / (2 * tau * r / width)
      const lo = Math.max(0, j - 1), hi = Math.min(height - 1, j + 1)
      const along = (field[hi * width + i] - field[lo * width + i]) / ((hi - lo) * (outer - r0) / (height - 1))
      // Gradient in the local frame (round the ring, outward), turned into world x and z.
      east.set(Math.cos(angle), 0, Math.sin(angle))
      away.set(Math.sin(angle), 0, -Math.cos(angle))
      normal.set(0, 1, 0).addScaledVector(east, -across).addScaledVector(away, -along).normalize()
      let lit = 1
      for (let d = 4; d < 150 && lit > 0; d += 3.5 + d * .06) {
        const px = x + sun.x / flat * d, pz = z + sun.z / flat * d
        lit = Math.min(lit, clamp((h + sun.y / flat * d - at(px, pz)) / (d * .06) + .6, 0, 1))
      }
      const spread = 6 / (tau * r / width)
      const around = (sample(turn - spread / width, t) + sample(turn + spread / width, t) +
        sample(turn, t - 6 / (outer - r0)) + sample(turn, t + 6 / (outer - r0))) / 4
      pixels.set([127.5 + 127 * normal.x, 127.5 + 127 * normal.z, 255 * lit, clamp(128 + (around - h) * 46, 0, 255)],
        (j * width + i) * 4)
    }
  }
  const map = new THREE.DataTexture(pixels, width, height)
  map.name = 'Frostline / massif light'
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true

  const around = low ? 220 : quality === 'medium' ? 320 : 400
  const rings = low ? 18 : quality === 'medium' ? 25 : 30
  const position = [], uv = [], index = []
  for (let j = 0; j <= rings; j++) {
    const t = j / rings
    for (let i = 0; i <= around; i++) {
      const turn = i / around, angle = turn * tau, r = mix(inner(turn * 360), outer, t)
      position.push(Math.sin(angle) * r, sample(turn, t), -Math.cos(angle) * r)
      uv.push(turn, t)
      if (i === around || j === rings) continue
      const p = j * (around + 1) + i, q = p + around + 1
      index.push(p, p + 1, q, p + 1, q + 1, q)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return { geometry, map }
}

export function massifMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'Frostline / rock and snow',
    uniforms,
    vertexShader: `
      varying vec3 world;
      varying vec2 sheet;
      void main() {
        sheet = uv;
        world = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 world;
      varying vec2 sheet;
      uniform vec3 mist;
      uniform vec3 sunPosition;
      uniform sampler2D weather;
      uniform sampler2D massifMap;
      uniform vec3 nightDim;
      // Noise laid on from the side that faces each axis, so cliffs do not smear.
      float grain(vec3 p, vec3 n, float scale) {
        vec3 w = n * n;
        return (texture2D(weather, p.zy * scale).r * w.x + texture2D(weather, p.xz * scale).r * w.y +
          texture2D(weather, p.xy * scale + .37).r * w.z) / (w.x + w.y + w.z);
      }
      ${aerial}
      void main() {
        vec4 baked = texture2D(massifMap, sheet);
        vec2 xz = baked.rg * 2. - 1.;
        vec3 n = normalize(vec3(xz.x, sqrt(max(.04, 1. - dot(xz, xz))), xz.y));
        float broad = grain(world, n, .011), middle = grain(world, n, .047), fine = grain(world, n, .19);
        // Broken rock: push the normal about with the gradient of the fine noise.
        float e = .9;
        vec3 bump = vec3(grain(world + vec3(e, 0, 0), n, .083) - grain(world - vec3(e, 0, 0), n, .083),
          grain(world + vec3(0, e, 0), n, .083) - grain(world - vec3(0, e, 0), n, .083),
          grain(world + vec3(0, 0, e), n, .083) - grain(world - vec3(0, 0, e), n, .083));
        vec3 rough = normalize(n - bump * 1.9);
        float gully = baked.a * 2. - 1.;
        float lie = n.y + gully * .42 + (middle - .5) * .62 + (fine - .5) * .34 + smoothstep(10., 110., world.y) * .1;
        // Snow lies on in the couloirs that run down the faces, and the wind strips the ribs.
        // The rock bends them, and they come and go: none runs straight from top to foot.
        float couloir = texture2D(weather, vec2(atan(world.x, world.z) * 16.2338 + middle * .75 + broad * .9,
          world.y * .0055 + middle * .12)).r;
        lie += (couloir - .5) * .72 * smoothstep(.34, .62, broad) + (broad - .5) * .3 + (grain(world, n, .61) - .5) * .42;
        float snow = smoothstep(.6, .76, lie);
        float woods = (1. - smoothstep(-2., 30., world.y + (broad - .5) * 46.)) * smoothstep(.55, .72, n.y) *
          smoothstep(.4, .56, broad + (fine - .5) * .5);
        vec3 rock = mix(vec3(.052, .05, .052), vec3(.145, .125, .108), smoothstep(.36, .66, broad));
        rock *= .45 + 1.15 * middle * (.55 + .9 * fine);
        // Tilted beds of rock, a few metres thick.
        rock *= .78 + .44 * texture2D(weather, vec2((world.y + world.x * .12 + middle * 9.) * .045, broad)).r;
        vec3 albedo = mix(rock, vec3(.7, .74, .8) * (.93 + .14 * fine), snow);
        albedo = mix(albedo, vec3(.012, .02, .022) * (.6 + fine), woods);
        vec3 normalLit = normalize(mix(rough, n, snow * .6));
        vec3 sun = normalize(sunPosition);
        // The last sun only reaches the high ground: alpenglow.
        float reach = smoothstep(8., 70., world.y);
        vec3 direct = vec3(1.9, 1.08, .72) * max(0., dot(normalLit, sun)) * baked.b * (.22 + .78 * reach);
        vec3 sky = mix(vec3(.11, .14, .2), vec3(.23, .36, .6), .5 + .5 * normalLit.y) * clamp(1. - gully * .6, .55, 1.15);
        vec3 colour = albedo * (direct + sky);
        // Miles of cold air stand between the station and the far side of the valley.
        colour = aerial(colour * nightDim, world, mist, sun);
        colour = mix(colour, mist * 1.35, .34 * smoothstep(110., 340., length(world - cameraPosition)));
        gl_FragColor = vec4(colour, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}
