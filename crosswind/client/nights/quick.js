// Quick match on storm, "Red cloth": three great strike banners across the avenue, sewn from
// bedsheets, painted by hand, soaked. The lamps already there light them, from behind as well.
// Owner: surfaces. PLACES.md has the plan.
import * as THREE from 'three'
import { scanMaps } from '../materials.js'
import { weather } from '../weathering.js'

// A field left out keeps today's value. The plan changes no light here.
export const row = {}

// Loaded with the street's own scans, so the weave is there on the first frame.
const weave = scanMaps('hessian_230')

const TALL = 2.4, SAG = .8, TIE = 16 / 6, WEAVE = .34
// Canvas: one row of 2048 x 320 px per banner, 128 px a metre along.
const WIDE = 2048, HIGH = 1024, BAND = 320, STEP = 336
// The plan's heights would put the near banner over the clock as the south spawn sees it (the clock
// stands at 7.2 to 9.9 m on that line), so it hangs higher and the clock shows between the two.
export const BANNERS = [
  { z: 7, bottom: 10.35, text: 'EIGHT HOURS', right: 8 },
  { z: -5, bottom: 6.9, text: 'BLACKWATER STAYS OUT', right: 7.2 }, // its right end is torn away
  { z: -18, bottom: 6, text: 'NOT ONE MAN BACK', right: 8 }
]

function random(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

// Where the sheets were sewn together, in metres along.
function seams(index) {
  const rng = random(71 + index), list = [-8]
  while (list.at(-1) < 6) list.push(list.at(-1) + 1.7 + rng() * 1.1)
  return [...list.filter(u => u < 6.6), 8]
}

const tieDistance = u => Math.abs(((u + 8 + TIE / 2) % TIE) - TIE / 2)
const topOf = (banner, u) => banner.bottom + TALL + SAG * (u / 8) ** 2

// The cloth at rest: u metres along (-8..8), v 0 at the hem and 1 at the rope.
function rest(banner, index, joins, u, v, out) {
  const d = tieDistance(u), hang = 1 - v
  const dip = -.16 * Math.sin(Math.PI * d / TIE) ** 2 * v ** 3
  const hem = .06 * Math.sin(u * 2.1 + index * 2) * Math.sin(u * .77 + 1) * hang ** 3
  const y = banner.bottom + v * TALL + SAG * (u / 8) ** 2 + dip + hem
  // Heavy folds lower down, gathers that fan out from every tie, a rolled hem.
  let z = .17 * Math.sin(u * 2.35 + 1.4 * Math.sin(u * .6 + index * 2.1)) * (.25 + .75 * hang)
  z += .09 * Math.sin(d * 13 + hang * 3) * Math.exp(-d * 1.7) * v * v
  z += .07 * Math.sin((u * Math.sign(u || 1) + v * TALL * 1.9) * 4.1 + index) * Math.max(0, Math.abs(u) / 8 - .45) * 1.6
  z += .06 * hang ** 6
  for (const s of joins) {
    const off = u - s
    if (Math.abs(off) < .4) z += -.035 * Math.exp(-((off / .07) ** 2)) + .014 * Math.sin(y * 34 + s) * Math.exp(-((off / .16) ** 2))
  }
  return out.set(u, y, banner.z + z)
}

// A grid of the cloth. place(a, b) gives [u, v, x, y, z, phase, kind, down] for a, b in 0..1.
function sheet(columns, rows, index, place) {
  const position = [], uv = [], cloth = [], order = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const [u, v, x, y, z, phase, kind, down] = place(i / columns, j / rows, i, j)
    position.push(x, y, z)
    // In weave tiles, so the hessian normal map lies true; the painted map scales it back.
    const s = (u + 8) / 16, t = 1 - (index * STEP + (1 - v) * BAND) / HIGH
    uv.push(s * 16 / WEAVE, t * (HIGH * TALL / BAND) / WEAVE)
    cloth.push(u, kind ? down : v, phase, kind)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + columns + 1
    order.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4))
  geometry.setIndex(order)
  geometry.computeVertexNormals()
  return geometry
}

// Geometries with the same attributes, joined so the three banners are one draw.
function join(list) {
  const out = new THREE.BufferGeometry(), order = []
  let base = 0
  for (const g of list) {
    for (const i of g.index.array) order.push(base + i)
    base += g.attributes.position.count
  }
  for (const [name, attribute] of Object.entries(list[0].attributes)) {
    const size = attribute.itemSize, array = new Float32Array(base * size)
    let at = 0
    for (const g of list) { array.set(g.attributes[name].array, at); at += g.attributes[name].array.length }
    out.setAttribute(name, new THREE.BufferAttribute(array, size))
  }
  out.setIndex(order)
  for (const g of list) g.dispose()
  return out
}

function banners() {
  const point = new THREE.Vector3(), list = []
  BANNERS.forEach((banner, index) => {
    const joins = seams(index), rng = random(400 + index)
    const fray = Array.from({ length: 29 }, () => rng()), hem = Array.from({ length: 225 }, () => rng())
    list.push(sheet(224, 28, index, (a, b, i, j) => {
      let u = -8 + a * (banner.right + 8)
      if (i === 224 && banner.right < 8) u += (fray[j] - .5) * .45 // torn, not cut
      const v = b
      rest(banner, index, joins, u, v, point)
      if (j === 0) point.y += (hem[i] - .5) * .035
      return [u, v, point.x, point.y, point.z, index * 2.1, 0, 0]
    }))
    if (banner.right >= 8) return
    // The torn end: still tied at its top corner, hanging and snapping.
    // Rows run upward here too, so that its face looks the same way as the rest.
    list.push(sheet(10, 30, index, (a, b, i, j) => {
      const down = 1 - b
      const narrow = 1 - .35 * down * down
      const u = 7.25 + a * .75
      const x = 8 - (1 - a) * .75 * narrow - .12 * down + (i === 0 ? (fray[j % 29] - .5) * .2 : 0)
      const y = topOf(banner, 8) - down * 2 - (j === 0 ? (hem[i] - .3) * .3 : 0)
      const z = banner.z + .03 + .1 * Math.sin(down * 7 + a * 2) * down
      return [u, 1 - down * 2 / TALL, x, y, z, 1.3, 1, down]
    }))
  })
  return join(list)
}

// Letters as brush strokes on a 4 x 6 grid.
const LETTERS = {
  A: ['0,6 2,0 4,6', '.8,4 3.2,4'],
  B: ['0,0 0,6', '0,0 3,0 3.8,.8 3.8,2.2 3,3 0,3', '3,3 4,3.8 4,5.2 3,6 0,6'],
  C: ['4,1 3,0 1,0 0,1.2 0,4.8 1,6 3,6 4,5'],
  E: ['4,0 0,0 0,6 4,6', '0,3 3,3'],
  G: ['4,1 3,0 1,0 0,1.2 0,4.8 1,6 3,6 4,5 4,3.3 2.2,3.3'],
  H: ['0,0 0,6', '4,0 4,6', '0,3 4,3'],
  I: ['2,0 2,6'],
  K: ['0,0 0,6', '4,0 .2,3.6', '1.4,2.7 4,6'],
  L: ['0,0 0,6 3.8,6'],
  M: ['0,6 .1,0 2,3.4 3.9,0 4,6'],
  N: ['0,6 0,0 4,6 4,0'],
  O: ['1,0 3,0 4,1.3 4,4.7 3,6 1,6 0,4.7 0,1.3 1,0'],
  R: ['0,6 0,0 3,0 4,1 4,2.3 3,3.2 0,3.2', '2,3.2 4,6'],
  S: ['4,.9 3,0 1,0 0,1 0,2.1 1,3 3,3.1 4,4 4,5.1 3,6 1,6 0,5.1'],
  T: ['0,0 4,0', '2,0 2,6'],
  U: ['0,0 0,4.7 1,6 3,6 4,4.7 4,0'],
  W: ['0,0 1,6 2,2.4 3,6 4,0'],
  Y: ['0,0 2,3 4,0', '2,3 2,6']
}

function canvas(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height })
}

function lettering(ctx, text, width, rng) {
  const tall = 1.3 * 133, unit = tall / 6
  const span = letter => letter === ' ' ? 2.6 : letter === 'I' ? 2 : 5.3
  const units = [...text].reduce((n, letter) => n + span(letter), 0)
  const step = Math.min(unit, width * .9 / units), brush = Math.min(21, step * 1.05)
  let x = (width - units * step) / 2
  const top = (BAND - tall) / 2 + 4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const letter of text) {
    const lean = (rng() - .5) * .05, drop = (rng() - .5) * 9, grow = .96 + rng() * .08
    for (const stroke of LETTERS[letter] ?? []) {
      const points = stroke.split(' ').map(pair => {
        const [a, b] = pair.split(',').map(Number)
        const across = (letter === 'I' ? a - 1.7 : a) + .4
        return [x + across * step + (3 - b) * unit * lean + (rng() - .5) * 4, top + b * unit * grow + drop + (rng() - .5) * 4]
      })
      const bristles = 9
      for (let n = 0; n <= bristles; n++) {
        const off = n === bristles ? 0 : (n / (bristles - 1) - .5) * brush
        ctx.lineWidth = n === bristles ? brush * .72 : 2 + rng() * 3.2
        ctx.strokeStyle = 'rgba(' + [216 - rng() * 22 | 0, 207 - rng() * 22 | 0, 184 - rng() * 22 | 0] + ',' + (n === bristles ? .88 : .45 + rng() * .5) + ')'
        ctx.beginPath()
        points.forEach(([px, py], i) => {
          const jx = off * .9 + (rng() - .5) * 2.4, jy = off * .5 + (rng() - .5) * 2.4
          if (!i) ctx.moveTo(px + jx, py + jy)
          else ctx.lineTo(px + jx, py + jy)
        })
        ctx.stroke()
      }
      // Too much paint on the brush: it ran before it dried.
      if (rng() < .3) {
        const [px, py] = points.at(-1)
        ctx.strokeStyle = 'rgba(208,198,174,.75)'
        ctx.lineWidth = 2 + rng() * 2.5
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + (rng() - .5) * 3, py + 14 + rng() * 55)
        ctx.stroke()
      }
    }
    x += span(letter) * step
  }
}

function paintBanner(ctx, banner, index) {
  const rng = random(1900 + index * 13), m = WIDE / 16
  const top = index * STEP
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, top - 8, WIDE, BAND + 16)
  ctx.clip()
  ctx.translate(0, top)
  const joins = seams(index)
  // Sheets from different beds, dyed in different baths.
  for (let i = 0; i + 1 < joins.length; i++) {
    const shade = .8 + rng() * .36, brown = rng() < .2 ? 1 : 0
    const colour = [140 * shade - brown * 26, 28 * shade + brown * 10, 20 * shade + brown * 6]
    ctx.fillStyle = 'rgb(' + colour.map(c => Math.round(c)) + ')'
    ctx.fillRect((joins[i] + 8) * m - 1, -8, (joins[i + 1] - joins[i]) * m + 2, BAND + 16)
  }
  const blot = (x, y, r, colour) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r)
    fill.addColorStop(0, colour)
    fill.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'))
    ctx.fillStyle = fill
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // Uneven dye.
  for (let i = 0; i < 240; i++) blot(rng() * WIDE, rng() * BAND, 16 + rng() ** 2 * 120, rng() < .62 ? 'rgba(30,2,2,.16)' : 'rgba(196,74,52,.09)')
  // Patches sewn over holes.
  for (let i = 0; i < 3; i++) {
    const x = rng() * (WIDE - 200), y = 30 + rng() * 180, w = 60 + rng() * 110, h = 46 + rng() * 80
    ctx.fillStyle = rng() < .5 ? 'rgb(112,30,22)' : 'rgb(96,24,26)'
    ctx.fillRect(x, y, w, h)
    ctx.setLineDash([7, 6])
    ctx.strokeStyle = 'rgba(214,190,160,.45)'
    ctx.lineWidth = 2
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8)
    ctx.setLineDash([])
  }
  // The words, on their own layer so they can be worn without wearing the cloth.
  const layer = canvas(WIDE, BAND), paint = layer.getContext('2d')
  lettering(paint, banner.text, (banner.right + 8) * m, rng)
  paint.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 2600; i++) {
    paint.fillStyle = 'rgba(0,0,0,' + (.3 + rng() * .6) + ')'
    paint.fillRect(rng() * WIDE, rng() * BAND, 1 + rng() * 4, 1 + rng() * 7)
  }
  for (let i = 0; i < 90; i++) {
    const x = rng() * WIDE, y = rng() * BAND, r = 12 + rng() * 46
    const fill = paint.createRadialGradient(x, y, 0, x, y, r)
    fill.addColorStop(0, 'rgba(0,0,0,' + (.2 + rng() * .45) + ')')
    fill.addColorStop(1, 'rgba(0,0,0,0)')
    paint.fillStyle = fill
    paint.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.globalAlpha = .94
  ctx.drawImage(layer, 0, 0)
  ctx.globalAlpha = 1
  // Seams: the overlap casts a line, the edge above it catches light, the stitches show.
  for (const s of joins.slice(1, -1)) {
    const x = (s + 8) * m
    for (const [dx, width, colour] of [[-5, 7, 'rgba(24,0,0,.5)'], [2, 3, 'rgba(225,120,90,.3)'], [9, 4, 'rgba(24,0,0,.25)']]) {
      ctx.strokeStyle = colour
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x + dx, -8)
      ctx.bezierCurveTo(x + dx + 6, BAND * .33, x + dx - 6, BAND * .66, x + dx + 2, BAND + 8)
      ctx.stroke()
    }
    ctx.setLineDash([9, 7])
    ctx.strokeStyle = 'rgba(218,196,168,.32)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x - 1, 0)
    ctx.lineTo(x + 1, BAND)
    ctx.stroke()
    ctx.setLineDash([])
  }
  // Water: runs from the rope, tide marks where it stood, the soaked heavy foot.
  for (let i = 0; i < 170; i++) {
    const x = rng() * WIDE, y = rng() * BAND * .5, length = 30 + rng() * 260
    const run = ctx.createLinearGradient(0, y, 0, y + length)
    run.addColorStop(0, 'rgba(20,0,0,0)')
    run.addColorStop(.7, 'rgba(20,0,0,' + (.12 + rng() * .22) + ')')
    run.addColorStop(1, 'rgba(20,0,0,0)')
    ctx.fillStyle = run
    ctx.fillRect(x, y, 2 + rng() ** 3 * 16, length)
  }
  for (let i = 0; i < 14; i++) {
    const x = rng() * WIDE, y = 60 + rng() * 260, r = 22 + rng() * 90
    ctx.strokeStyle = rng() < .5 ? 'rgba(20,4,0,.28)' : 'rgba(196,150,120,.17)'
    ctx.lineWidth = 1.5 + rng() * 2
    ctx.beginPath()
    for (let k = 0; k <= 24; k++) {
      const a = k / 24 * Math.PI * 2, wob = .7 + rng() * .5
      const px = x + Math.cos(a) * r * wob, py = y + Math.sin(a) * r * .6 * wob
      if (k) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    }
    ctx.stroke()
  }
  const foot = ctx.createLinearGradient(0, BAND * .55, 0, BAND)
  foot.addColorStop(0, 'rgba(14,0,2,0)')
  foot.addColorStop(1, 'rgba(14,0,2,.55)')
  ctx.fillStyle = foot
  ctx.fillRect(0, BAND * .55, WIDE, BAND * .45 + 8)
  // Coal smoke and hands: under the rope and at the ends.
  for (let i = 0; i < 60; i++) blot(rng() * WIDE, rng() * 40, 20 + rng() * 60, 'rgba(8,4,2,.3)')
  for (const x of [0, WIDE]) for (let i = 0; i < 16; i++) blot(x + (rng() - .5) * 180, rng() * BAND, 30 + rng() * 80, 'rgba(10,4,2,.28)')
  // Doubled hems, and the eyelets the ties go through.
  for (const [y, height] of [[0, 20], [BAND - 24, 24]]) {
    ctx.fillStyle = 'rgba(20,0,0,.42)'
    ctx.fillRect(0, y, WIDE, height)
    ctx.setLineDash([10, 8])
    ctx.strokeStyle = 'rgba(214,188,160,.34)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, y + height - 5)
    ctx.lineTo(WIDE, y + height - 5)
    ctx.stroke()
    ctx.setLineDash([])
  }
  for (let u = -8; u <= 8.01; u += TIE) {
    const x = Math.max(14, Math.min(WIDE - 14, (u + 8) * m))
    blot(x, 18, 30, 'rgba(34,14,4,.6)')
    ctx.strokeStyle = 'rgb(62,48,36)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(x, 13, 8, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function painted() {
  if (typeof document === 'undefined') return null
  const picture = canvas(WIDE, HIGH), ctx = picture.getContext('2d')
  BANNERS.forEach((banner, index) => paintBanner(ctx, banner, index))
  const map = new THREE.CanvasTexture(picture)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.repeat.set(WEAVE / 16, WEAVE / (HIGH * TALL / BAND))
  return map
}

// The wind, shared by the cloth and the water falling off it. cloth: u, height (or how far down a
// torn end), phase, kind.
const wind = /* glsl */ `
  uniform float clothTime;
  vec3 clothMove(vec4 c, out vec2 slope) {
    float t = clothTime;
    float gust = .7 + .3 * sin(t * .37 + c.z) * sin(t * .53 + 1.7);
    slope = vec2(0.);
    if (c.w > .5) {
      float d = c.y, a = t * 6.5 - d * 5.;
      float snap = gust * gust;
      return vec3(-.22 * d * d * (.6 + .4 * sin(t * 2.7)) * snap, .1 * d * d * sin(a * .7),
                  (.42 * pow(d, 1.6) * sin(a) + .11 * d * sin(t * 11. - d * 9.)) * snap);
    }
    float pin = max(0., 1. - c.x * c.x / 64.), hang = 1. - c.y;
    float w = .1 + .9 * hang * sqrt(hang);
    float a = .9 * c.x - 1.9 * t + c.z, b = 2.3 * c.x - 3.3 * t + c.y * 1.5;
    float s = .65 * sin(a) + .35 * sin(b);
    float A = .24 * gust;
    slope.x = A * w * (-c.x / 32. * s + pin * (.585 * cos(a) + .805 * cos(b)));
    slope.y = A * pin * (-1.35 * sqrt(max(hang, 0.)) * s + w * .525 * cos(b)) / ${TALL.toFixed(2)};
    return vec3(0., 0., A * pin * w * s);
  }
`

function clothMaterial(uniforms) {
  const map = painted()
  const material = new THREE.MeshStandardMaterial({
    name: 'Red cloth', map, color: map ? 0xffffff : 0x8c1c14, normalMap: weave.normalMap,
    normalScale: new THREE.Vector2(.8, .8), roughness: .92, metalness: 0, side: THREE.DoubleSide
  })
  // The shared dirt: rain runs, blotches, a wet film.
  weather(material, { splash: 0, crevice: 0, streak: .45, patches: .7, wet: .75, broken: .12, tint: .5, base: -100 })
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec4 cloth;\nvarying vec4 vCloth;\n' + wind + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec2 clothSlope;
        vec3 clothShift = clothMove(cloth, clothSlope);
        objectNormal = normalize(objectNormal - vec3(clothSlope, 0.) * objectNormal.z);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += clothShift;\n vCloth = cloth;')
    // Light from behind comes through the dye: every lamp, the moon and the sky, never the paint.
    shader.fragmentShader = 'varying vec4 vCloth;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        // From behind, the words only ghost through.
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .012, .007), .7);`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        vec3 clothThrough(vec3 colour) {
          return colour * (1. - smoothstep(.06, .3, colour.g)) * 1.25;
        }
        void RE_Direct_Cloth(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          reflectedLight.directDiffuse += saturate(-dot(geometryNormal, directLight.direction)) * directLight.color * RECIPROCAL_PI * clothThrough(material.diffuseContribution);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Cloth`)
      .replace('#include <lights_physical_fragment>', `// The foot holds the water: it shines.
        roughnessFactor = clamp(roughnessFactor * mix(.5, 1., smoothstep(.0, .4, vCloth.w > .5 ? 1. - vCloth.y : vCloth.y)), .12, 1.);
        #include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
          reflectedLight.indirectDiffuse += getIBLIrradiance(-geometryNormal) * RECIPROCAL_PI * clothThrough(material.diffuseContribution);
        #endif`)
  }
  material.customProgramCacheKey = () => key + '|cloth'
  return material
}

function tube(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', .15)
  return new THREE.TubeGeometry(curve, points.length * 8, radius, 5, false)
}

// The cable each banner hangs from, its foot lashings, and the iron on the house fronts.
function ropes() {
  const list = [], v = (x, y, z) => new THREE.Vector3(x, y, z)
  for (const banner of BANNERS) {
    const z = banner.z, high = banner.bottom + 4.2
    const cable = [v(-8.5, high, z)]
    for (let u = -8; u <= 8.01; u += TIE) cable.push(v(u, topOf(banner, u) + .02, z))
    cable.push(v(8.5, high, z))
    list.push(tube(cable, .024))
    for (const side of [-1, 1]) {
      list.push(tube([v(side * 8, banner.bottom + SAG, z), v(side * 8.5, banner.bottom + SAG - .55, z)], .018))
      for (const y of [high, banner.bottom + SAG - .55]) list.push(new THREE.BoxGeometry(.08, .22, .22).translate(side * 8.46, y, z))
    }
  }
  return join(list)
}

// Water running off the hems: short falling threads, most where the cloth sags lowest.
function water(uniforms) {
  const position = [], cloth = [], drop = [], point = new THREE.Vector3(), rng = random(88)
  BANNERS.forEach((banner, index) => {
    const joins = seams(index)
    for (let n = 0; n < 150; n++) {
      // Half fall anywhere, half from where the folds and seams gather it.
      let u = -7.9 + rng() * (banner.right + 7.8)
      if (n % 2) u = n % 6 === 1 ? joins[1 + Math.floor(rng() * (joins.length - 2))] : (rng() + rng() - 1) * 3.2
      rest(banner, index, joins, u, 0, point)
      const seed = rng(), rate = .9 + rng() * 1.1
      for (const end of [0, 1]) {
        position.push(point.x, point.y - .02, point.z)
        cloth.push(u, 0, index * 2.1, 0)
        drop.push(seed, rate, end)
      }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4))
  geometry.setAttribute('drop', new THREE.Float32BufferAttribute(drop, 3))
  const material = new THREE.LineBasicMaterial({ color: 0x7d8796, transparent: true, opacity: .42, depthWrite: false })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec4 cloth;\nattribute vec3 drop;\n' + wind + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 unused;
        float life = fract(clothTime * drop.y + drop.x);
        // A bead swells on the hem, then lets go and falls.
        float fall = max(0., life - .25) / drop.y;
        transformed += clothMove(cloth, unused);
        transformed.y -= 4.9 * fall * fall + drop.z * (.035 + .9 * fall * step(.25, life));`)
  }
  material.customProgramCacheKey = () => 'cloth-water'
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false
  return lines
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(_ctx) {
  const group = new THREE.Group()
  const uniforms = { clothTime: { value: 0 } }
  const cloth = new THREE.Mesh(banners(), clothMaterial(uniforms))
  cloth.name = 'Red cloth'
  const hemp = new THREE.Mesh(ropes(), new THREE.MeshStandardMaterial({ name: 'Banner rope', color: 0x2b2117, roughness: .95 }))
  hemp.name = 'Banner ropes'
  group.add(cloth, hemp, water(uniforms))
  return { group, update(time, _game) { uniforms.clothTime.value = time % 600 } }
}
