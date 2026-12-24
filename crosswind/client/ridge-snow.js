// The station yard has been walked and driven on all day. A control map says where
// (trodden lanes along the walkable routes, grit at the doors), a tiling sheet of
// boot prints gives it its grain up close, and ribbons lay down lorry ruts and
// sledge runners.
import * as THREE from 'three'
import { boxes, nav, sites, spawns } from '../shared/ridge.js'
import { northern } from './scenery-mesh.js'

const generator = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

function data(pixels, width, height, name, colour = false, repeatS = true) {
  const map = new THREE.DataTexture(pixels, width, height)
  map.name = 'Frostline / ' + name
  map.wrapS = repeatS ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  if (colour) map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

// Slopes of a wrapping height field, in metres per metre.
function slopes(height, width, rows, dx, dy, x, y) {
  const at = (i, j) => height[((j + rows) % rows) * width + (i + width) % width]
  return [(at(x + 1, y) - at(x - 1, y)) / (2 * dx), (at(x, y + 1) - at(x, y - 1)) / (2 * dy)]
}

export const PRINT_METRES = 2.6

// Boot prints on packed snow: normal in rgb (x and z slope), shade in alpha.
export function bootSheet(low) {
  const size = low ? 256 : 512, step = PRINT_METRES / size
  const random = generator(9071)
  const height = new Float32Array(size * size)
  const lumps = Float32Array.from({ length: 64 * 64 }, random)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x * 64 / size, v = y * 64 / size, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
      const cell = (p, q) => lumps[(q % 64) * 64 + p % 64]
      height[y * size + x] = ((cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b - .5) * .014
    }
  }
  for (let n = 0; n < 150; n++) {
    const cx = random() * PRINT_METRES, cy = random() * PRINT_METRES, turn = random() * Math.PI * 2
    const cos = Math.cos(turn), sin = Math.sin(turn), deep = .014 + random() * .016
    for (let y = Math.floor((cy - .2) / step); y <= (cy + .2) / step; y++) {
      for (let x = Math.floor((cx - .2) / step); x <= (cx + .2) / step; x++) {
        const dx = x * step - cx, dy = y * step - cy
        const along = dx * cos + dy * sin, across = -dx * sin + dy * cos
        // A sole, a gap under the instep, and a heel.
        const sole = Math.hypot((along - .045) / .09, across / .058)
        const heel = Math.hypot((along + .09) / .048, across / .047)
        const d = Math.min(sole, heel)
        if (d > 1.45) continue
        const i = ((y % size + size) % size) * size + (x % size + size) % size
        if (d < 1) {
          const bar = Math.sin(along * 260) > .3 ? .0035 : 0
          height[i] = Math.min(height[i], -deep * (1 - d ** 6 * .45) + bar)
        } else if (height[i] > -.006) height[i] = Math.max(height[i], .006 * (1 - Math.abs(d - 1.2) / .25))
      }
    }
  }
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, [sx, sz] = slopes(height, size, size, step, step, x, y)
      const length = Math.hypot(sx, 1, sz)
      pixels[i * 4] = 127.5 - 127 * sx / length
      pixels[i * 4 + 1] = 127.5 - 127 * sz / length
      pixels[i * 4 + 2] = 127.5 + 127 / length
      pixels[i * 4 + 3] = clamp(218 + height[i] * 3600 + (random() - .5) * 34, 0, 255)
    }
  }
  return data(pixels, size, size, 'boot prints')
}

// Does a walker of this radius get from one point to the other without meeting a box?
function open(a, b, radius) {
  return !boxes.some(o => {
    if (o.y > 1.8) return false
    let t0 = 0, t1 = 1
    for (const [from, to, mid, half] of [[a.x, b.x, o.x, o.w / 2 + radius], [a.z, b.z, o.z, o.d / 2 + radius]]) {
      const d = to - from
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(from - mid) > half) return false
        continue
      }
      const p = (mid - half - from) / d, q = (mid + half - from) / d
      t0 = Math.max(t0, Math.min(p, q))
      t1 = Math.min(t1, Math.max(p, q))
    }
    return t0 < t1
  })
}

export function lanes() {
  const points = [...nav, ...spawns.a, ...spawns.b]
  const list = []
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i], b = points[j], d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d < 9.5 && open(a, b, .55)) list.push([a, b])
    }
  }
  return list
}

// The ways men have walked all week: the shortest way over the lanes from each start
// to each site.
export function routes() {
  const next = new Map()
  const list = lanes()
  // The same point is one object in every lane that uses it.
  for (const [a, b] of list) {
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    for (const [from, to] of [[a, b], [b, a]]) {
      if (!next.has(from)) next.set(from, [])
      next.get(from).push([to, d])
    }
  }
  const nearest = p => [...next.keys()].reduce((best, q) => Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z) ? q : best)
  return [spawns.a[0], spawns.b[0]].flatMap(start => {
    const from = nearest(start), cost = new Map([[from, 0]]), came = new Map(), open = new Set([from])
    while (open.size) {
      const at = [...open].reduce((a, b) => cost.get(b) < cost.get(a) ? b : a)
      open.delete(at)
      for (const [to, d] of next.get(at)) {
        const through = cost.get(at) + d
        if (through >= (cost.get(to) ?? Infinity)) continue
        cost.set(to, through)
        came.set(to, at)
        open.add(to)
      }
    }
    return sites.map(site => {
      const path = [nearest(site)]
      while (came.has(path[0])) path.unshift(came.get(path[0]))
      return [start, ...path]
    })
  })
}

// Doorways: the snow there is trodden to slush and grit is thrown down.
const doors = [[-3.2, 7.7], [4.4, 7.7], [-1.7, -4.7], [8.7, 1.3], [-8.7, 1.3], [20.7, .6], [13.6, -10.5], [25.6, -18.6], [30.4, -4.1],
  [-20, 23.4], [13.8, 24.4], [-13.3, 20.8], [20.1, 9], [-19.2, 3]]

// Red: how trodden. Green: how much grit. One texel is about 7 cm.
export function groundControl() {
  const size = 1024, scale = size / 76
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  const random = generator(5519)
  const x = v => (v + 38) * scale
  g.fillStyle = '#000000'
  g.fillRect(0, 0, size, size)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = 'round'
  for (const [a, b] of lanes()) {
    for (const [width, style] of [[2.1, 'rgba(255,0,0,.045)'], [1.05, 'rgba(255,0,0,.09)'], [.5, 'rgba(255,0,0,.06)']]) {
      const bend = (random() - .5) * 1.1
      g.strokeStyle = String(style)
      g.lineWidth = Number(width) * scale
      g.beginPath()
      g.moveTo(x(a.x), x(a.z))
      g.quadraticCurveTo(x((a.x + b.x) / 2 + bend), x((a.z + b.z) / 2 - bend), x(b.x), x(b.z))
      g.stroke()
    }
  }
  // From start to site: a broad beaten path, the grooves of two runners, ash and grit.
  g.lineJoin = 'round'
  for (const path of routes()) {
    for (const [width, style, shift] of [[2.6, 'rgba(255,0,0,.1)', 0], [1.3, 'rgba(255,0,0,.17)', 0],
      [.1, 'rgba(255,0,0,.4)', .36], [.1, 'rgba(255,0,0,.4)', -.36], [.7, 'rgba(0,255,0,.06)', 0]]) {
      g.strokeStyle = String(style)
      g.lineWidth = Number(width) * scale
      g.beginPath()
      path.forEach((p, i) => {
        const before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)]
        const run = Math.hypot(after.x - before.x, after.z - before.z) || 1
        const at = [x(p.x - (after.z - before.z) / run * Number(shift)), x(p.z + (after.x - before.x) / run * Number(shift))]
        if (i) g.lineTo(at[0], at[1])
        else g.moveTo(at[0], at[1])
      })
      g.stroke()
    }
  }
  for (const [px, pz] of doors) {
    for (const [radius, style] of [[1.8, 'rgba(255,0,0,.45)'], [1.5, 'rgba(0,255,0,.45)'], [.8, 'rgba(0,255,0,.3)']]) {
      const spot = g.createRadialGradient(x(px), x(pz), 0, x(px), x(pz), Number(radius) * scale)
      spot.addColorStop(0, String(style))
      spot.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = spot
      g.fillRect(x(px - 2), x(pz - 2), 4 * scale, 4 * scale)
    }
  }
  // Cinders thrown along the carriage lanes.
  for (let i = 0; i < 90; i++) {
    const px = -30 + random() * 60, pz = [27.1, -28.3, 27.1, -28.3, 14][i % 5] + (random() - .5) * 2
    g.fillStyle = 'rgba(0,255,0,' + (.12 + random() * .2).toFixed(2) + ')'
    g.beginPath()
    g.ellipse(x(px), x(pz), (.3 + random() * 1.3) * scale, (.2 + random() * .6) * scale, random() * 3, 0, 7)
    g.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.name = 'Frostline / ground control'
  map.anisotropy = 4
  return map
}

// Snow in shade is lit by the sky alone, so it goes blue; the sun and the lamps that
// reach it directly stay warm.
const SHADE = `
  #if defined( RE_IndirectDiffuse )
    irradiance *= vec3(.78, .93, 1.26);
    #if defined( USE_ENVMAP )
      iblIrradiance *= vec3(.78, .93, 1.26);
    #endif
  #endif`

export function shadeSnow(paint) {
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `${SHADE}
      #include <lights_fragment_end>`)
  }
  paint.customProgramCacheKey = () => 'frostline-shaded-snow'
}

export function treadSnow(paving, low) {
  const uniforms = { frostGround: { value: groundControl() }, frostPrints: { value: bootSheet(low) } }
  const paint = paving.material
  paint.userData.ground = uniforms
  paint.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 frostW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfrostW = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 frostW;
        uniform sampler2D frostGround;
        uniform sampler2D frostPrints;
        float frostHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4371.7); }
        float frostNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(frostHash(i), frostHash(i + vec2(1, 0)), f.x), mix(frostHash(i + vec2(0, 1)), frostHash(i + 1.), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 frostAt = texture2D(frostGround, vec2(frostW.x + 38., 38. - frostW.y) / 76.).rgb;
        float frostRag = frostNoise(frostW * 1.9) * .6 + frostNoise(frostW * 6.1) * .4;
        float frostTrod = smoothstep(.04, .55, frostAt.r + (frostRag - .5) * .34);
        // Turn every other patch of prints so the tile does not repeat in rows.
        vec2 frostUv = frostW / ${PRINT_METRES.toFixed(2)};
        vec4 frostPrint = texture2D(frostPrints, frostUv);
        diffuseColor.rgb *= .9 + .17 * frostNoise(frostW * .21) + .05 * frostNoise(frostW * .9);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.56, .58, .62) * (.38 + .78 * frostPrint.a), frostTrod);
        float frostGrit = frostAt.g * smoothstep(.42, .8, frostNoise(frostW * 13.) * .55 + frostNoise(frostW * 3.3) * .25 + frostAt.g * .42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.1, .085, .066), frostGrit * .8);
        float frostSpeck = step(.93, frostHash(floor(frostW * 45.))) * min(1., frostAt.g * 2. + frostTrod * .35);
        diffuseColor.rgb *= 1. - .6 * frostSpeck;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .7, frostTrod * frostAt.g);`)
      .replace('#include <lights_fragment_end>', `${SHADE}
        #include <lights_fragment_end>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, frostTrod * .7) +
          (viewMatrix * vec4(frostPrint.r * 2. - 1., 0., frostPrint.g * 2. - 1., 0.)).xyz * frostTrod * 1.35);`)
  }
  paint.customProgramCacheKey = () => 'frostline-trodden'
}

// One stretch of rut, 2.2 m across and 6 m along, wrapping end to end.
export function rutSheet(kind, low) {
  const width = low ? 128 : 256, rows = low ? 512 : 1024
  const random = generator(kind === 'lorry' ? 733 : 1291)
  const height = new Float32Array(width * rows), cover = new Float32Array(width * rows)
  const lorry = kind === 'lorry'
  const centres = lorry ? [-.74, .74] : [-.34, .34], half = lorry ? .14 : .045, deep = lorry ? .045 : .022
  for (let y = 0; y < rows; y++) {
    const z = y * 6 / rows
    const wander = .025 * Math.sin(z * Math.PI / 3) + .012 * Math.sin(z * Math.PI)
    for (let x = 0; x < width; x++) {
      const u = (x + .5) * 2.2 / width - 1.1, i = y * width + x
      let h = 0, a = 0
      for (const c of centres) {
        const d = u - c - wander, e = Math.abs(d) / half
        if (e < 1) {
          // Chevron tread in the lorry rut, a glassy groove under a runner.
          const tread = lorry && (((z + Math.abs(d) * .7) / .14) % 1) < .45 ? .014 : 0
          h = Math.min(h, -deep * Math.min(1, (1 - e) * 4) + tread)
          a = Math.max(a, .92)
        } else if (e < 1.75) {
          const berm = Math.sin((e - 1) / .75 * Math.PI)
          h = Math.max(h, berm * deep * .5 * (.6 + .8 * random()))
          a = Math.max(a, berm * .6)
        }
      }
      // Hooves and boots between the grooves.
      a = Math.max(a, .3 * Math.max(0, 1 - Math.abs(u) / (lorry ? .9 : .5)) * random())
      height[i] = h + (random() - .5) * .006
      cover[i] = a * Math.min(1, (1.1 - Math.abs(u)) * 5)
    }
  }
  const colour = new Uint8Array(width * rows * 4), relief = new Uint8Array(width * rows * 4)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, [sx, sz] = slopes(height, width, rows, 2.2 / width, 6 / rows, x, y)
      const length = Math.hypot(sx, sz, 1)
      // Packed snow is greyer; the bottom of a rut shows the cinders underneath.
      const shade = clamp(212 + height[i] * 1100 + (random() - .5) * 36, 0, 255)
      const dirt = height[i] < -deep * .6 && random() < (lorry ? .18 : .04) ? .55 : 1
      colour.set([shade * dirt, shade * dirt, (shade + 5) * dirt, cover[i] * 255], i * 4)
      relief.set([127.5 - 127 * sx / length, 127.5 - 127 * sz / length, 127.5 + 127 / length, 255], i * 4)
    }
  }
  return {
    map: data(colour, width, rows, kind + ' ruts', true, false),
    normalMap: data(relief, width, rows, kind + ' ruts relief', false, false)
  }
}

export const tracks = {
  lorry: [
    [[-24, 27.4], [-14, 26.4], [-4, 27.2], [6, 27.6], [14, 26.6], [19, 27]],
    [[-26, -28.4], [-14, -28], [-4, -28.6], [8, -28], [17, -30], [23, -30.3], [29, -29.4]],
    [[31.6, 17.6], [31.2, 11], [31.7, 4], [31.3, -2], [31.5, -6.4]],
    [[19, 27], [20.6, 23], [20.2, 19], [20.6, 15], [20, 10]]
  ],
  sledge: [
    [[-31.6, 23], [-32, 17], [-31.7, 11], [-32, 5]],
    [[-30.6, -23.5], [-29.2, -17], [-29.4, -11], [-28.8, -5]],
    [[-3.6, 29], [-4.1, 22], [-3.4, 16], [-3.2, 10.5], [-3.2, 8]],
    [[-21.5, 26.2], [-23.2, 22], [-23, 17], [-21, 12.6], [-19.3, 8], [-19.4, 3.5], [-19.4, 1]],
    [[7.5, 23], [7.6, 17], [8.9, 12], [9.8, 8], [9.6, 3], [11, -2], [12, -6], [12.2, -12], [13.6, -19], [18.4, -20.8]]
  ]
}

function ribbon(line, width, y) {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, y, z)))
  const count = Math.max(2, Math.ceil(curve.getLength() / .6)), length = curve.getLength()
  const position = [], normal = [], uv = [], uv1 = [], index = []
  for (let i = 0; i <= count; i++) {
    const at = curve.getPointAt(i / count), way = curve.getTangentAt(i / count)
    for (const side of [-1, 1]) {
      const px = at.x - way.z * side * width / 2, pz = at.z + way.x * side * width / 2
      position.push(px, y, pz)
      normal.push(0, 1, 0)
      uv.push(side < 0 ? 0 : 1, i / count * length / 6)
      uv1.push((px + 38) / 76, (38 - pz) / 76)
    }
    if (i < count) {
      const p = i * 2
      index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2))
  geometry.setIndex(index)
  return geometry
}

export function layTracks(scene, paving, low) {
  const ground = paving.material
  for (const [kind, lines] of Object.entries(tracks)) {
    const merged = lines.map(line => ribbon(line, 2.2, kind === 'lorry' ? .007 : .009))
    const parts = { position: [], normal: [], uv: [], uv1: [], index: [] }
    let offset = 0
    for (const geometry of merged) {
      for (const name of ['position', 'normal', 'uv', 'uv1']) parts[name].push(...geometry.getAttribute(name).array)
      parts.index.push(...Array.from(geometry.index.array, i => i + offset))
      offset += geometry.getAttribute('position').count
    }
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2]]) {
      geometry.setAttribute(String(name), new THREE.Float32BufferAttribute(parts[name], Number(size)))
    }
    geometry.setIndex(parts.index)
    const material = new THREE.MeshStandardMaterial({
      ...rutSheet(kind, low), color: new THREE.Color(.63, .65, .7), roughness: kind === 'lorry' ? .85 : .55,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      aoMap: ground.aoMap, aoMapIntensity: .93
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'Frostline / ' + kind + ' tracks'
    mesh.receiveShadow = true
    scene.add(mesh)
  }
}

// Snow as it lies: a thick cushion with rounded shoulders, sagging past the edge it
// rests on and lumpy from the wind. Flat slabs gave every roof and wall a ruled edge.
export function snowCaps() {
  const positions = [], colours = [], uvs = [], indices = []
  const tone = northern(new THREE.Color(0xf7fbff))
  const lumps = (x, z) => Math.sin(x * 2.3 + Math.sin(z * 1.7) * 1.9) * .55 +
    Math.sin(z * 3.7 - x * 1.3 + Math.sin(x * 5.1)) * .3 + Math.sin(x * 9.7 + z * 8.3) * .15
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  // Stations along one side, close together where the shoulder turns.
  function stations(length, radius, from, to, step, fine) {
    const turn = fine ? [0, .1, .42, 1] : [0, .35, 1]
    const set = [0, length]
    if (from) set.push(...turn.map(t => t * radius))
    if (to) set.push(...turn.map(t => length - t * radius))
    const lo = from ? radius : 0, hi = length - (to ? radius : 0)
    const n = Math.ceil((hi - lo) / step)
    for (let i = 1; i < n; i++) set.push(lo + (hi - lo) * i / n)
    return set.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > .004)
  }
  // Corners run round the patch: u goes p00 to p10, v goes p00 to p01. `round` says
  // which of the edges u=0, u=1, v=0, v=1 are free to hang.
  function add(p00, p10, p11, p01, thick, { round = [1, 1, 1, 1], step = 1.25 } = {}) {
    const span = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const lu = span(p00, p10), lv = span(p00, p01)
    const radius = Math.min(thick * 1.5, lu * .45, lv * .45)
    const fine = thick > .1
    const as = stations(lu, radius, round[0], round[1], step, fine), bs = stations(lv, radius, round[2], round[3], step, fine)
    const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l] }
    const du = unit(p00, p10), dv = unit(p00, p01)
    const shoulder = d => d >= radius ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / radius) ** 2))
    // How far past the edge the lowest rows hang.
    const hang = d => d < radius * .02 ? 1 : d < radius * .2 ? .7 : d < radius * .45 ? .2 : 0
    const base = positions.length / 3
    for (const b of bs) {
      for (const a of as) {
        const p = mix(mix(p00, p10, a / lu), mix(p01, p11, a / lu), b / lv)
        const eu = Math.min(round[0] ? a : Infinity, round[1] ? lu - a : Infinity)
        const ev = Math.min(round[2] ? b : Infinity, round[3] ? lv - b : Infinity)
        const wave = lumps(p[0], p[2])
        const h = thick * shoulder(eu) * shoulder(ev) * (1 + .55 * wave)
        const ou = (round[1] && lu - a < a ? hang(lu - a) : round[0] ? -hang(a) : 0) * thick * (.3 + .12 * wave)
        const ov = (round[3] && lv - b < b ? hang(lv - b) : round[2] ? -hang(b) : 0) * thick * (.3 + .12 * wave)
        const x = p[0] + du[0] * ou + dv[0] * ov, z = p[2] + du[1] * ou + dv[1] * ov
        positions.push(x, p[1] + h - Math.max(hang(eu), hang(ev)) * thick * .25 + .004, z)
        // Old snow is never one white: soot and grit lie in the hollows.
        const dirt = 1 - .2 * Math.max(0, lumps(x * .31 + 9, z * .31)) - .1 * Math.max(0, -wave) - (p[1] < 2 ? .1 : 0)
        colours.push(tone.r * dirt, tone.g * dirt, tone.b * dirt)
        uvs.push(x * .25, -z * .25)
      }
    }
    const up = (p10[2] - p00[2]) * (p01[0] - p00[0]) - (p10[0] - p00[0]) * (p01[2] - p00[2]) > 0
    for (let j = 0; j + 1 < bs.length; j++) {
      for (let i = 0; i + 1 < as.length; i++) {
        const a = base + j * as.length + i, b = a + 1, c = b + as.length, d = a + as.length
        if (up) indices.push(a, b, c, a, c, d)
        else indices.push(a, c, b, a, d, c)
      }
    }
  }
  // Snow banked against a footing: deepest at the wall, easing into the ground, its
  // crest swelling and its toe wandering. `f.p(0, 0, v)` runs out from the wall.
  function bank(f, width, height, reach, step) {
    const n = Math.max(4, Math.ceil(width / step)), base = positions.length / 3
    const section = [[-.01, 1], [.17, .96], [.36, .78], [.58, .48], [.81, .19], [1.1, 0]]
    for (let i = 0; i <= n; i++) {
      const u = (i / n - .5) * width
      const tail = .1 + .9 * Math.min(1, Math.min(i, n - i) * width / n / .5) ** .5
      const at = f.p(u, 0, 0)
      const swell = Math.max(.35, 1 + .7 * lumps(at[0] * .55, at[2] * .55))
      for (const [out, up] of section) {
        const p = f.p(u, 0, out * Math.min(.95, reach * (.55 + .45 * swell)) * (out > 0 ? tail : 1))
        positions.push(p[0], p[1] + .003 + Math.min(.42, height * swell) * up * tail, p[2])
        const dirt = 1 - .16 * Math.max(0, lumps(p[0] * .31 + 9, p[2] * .31)) - .12 * (1 - up)
        colours.push(tone.r * dirt, tone.g * dirt, tone.b * dirt)
        uvs.push(p[0] * .25, -p[2] * .25)
      }
    }
    const o = f.p(0, 0, 0), a1 = f.p(1, 0, 0), a2 = f.p(0, 0, 1)
    const up = (a1[2] - o[2]) * (a2[0] - o[0]) - (a1[0] - o[0]) * (a2[2] - o[2]) > 0
    for (let i = 0; i < n; i++) {
      for (let j = 0; j + 1 < section.length; j++) {
        const a = base + i * section.length + j, b = a + section.length, c = b + 1, d = a + 1
        if (up) indices.push(a, b, c, a, c, d)
        else indices.push(a, c, b, a, d, c)
      }
    }
  }
  // A cushion on a level rectangle of the local frame `f`.
  const top = (f, u, y, v, w, depth, thick, options) => add(f.p(u - w / 2, y, v - depth / 2), f.p(u + w / 2, y, v - depth / 2),
    f.p(u + w / 2, y, v + depth / 2), f.p(u - w / 2, y, v + depth / 2), thick, options)
  function mesh(material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const out = new THREE.Mesh(geometry, material)
    out.name = 'Frostline / snow cushions'
    out.castShadow = out.receiveShadow = true
    return out
  }
  return { add, top, bank, mesh }
}
