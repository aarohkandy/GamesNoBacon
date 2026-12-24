// The waterfront is measured in metres. The channel runs north along -Z.
// Build once, batching by district and surface so whole districts can be culled.
import * as T from 'three'

function randomStream(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

function paintedMap(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'), size)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A single atlas of rooms. Mullions, curtains and objects are deliberately
// asymmetric so the lit interiors read as occupied from an oblique angle.
function roomAtlas(size) {
  const random = randomStream(923101)
  return paintedMap(size, (ctx, pixels) => {
    ctx.scale(pixels / 1024, pixels / 1024)
    const rect = (c, x, y, w, h) => {
      ctx.fillStyle = c
      ctx.fillRect(x, y, w, h)
    }
    for (let i = 0; i < 16; i++) {
      ctx.save()
      ctx.translate(i % 4 * 256, (i >> 2) * 256)
      rect('#090e11', 0, 0, 256, 256)
      const g = ctx.createRadialGradient(55 + random() * 120, 62, 0, 130, 108, 180)
      g.addColorStop(0, '#fffefd')
      g.addColorStop(.48, '#d4c8b8')
      g.addColorStop(1, '#645347')
      rect(g, 12, 10, 232, 236)
      if (i % 3 !== 0) {
        const shade = 16 + random() * 128
        rect('rgba(40,26,19,.56)', 12, 10, 232, shade)
        for (let y = 12; y < shade; y += 7) rect('#392d26a8', 12, y, 232, 2)
      }
      if (i < 9) {
        const edge = i % 2 ? 14 : 176
        rect('#402f2480', edge, 10, 66, 235)
        for (let j = 0; j < 8; j++) rect('#1c151148', edge + j * 8, 10, random() * 7, 235)
      }
      for (let j = 0; j < 8; j++) {
        const h = 8 + random() ** 3 * 79
        rect('#291e17aa', 10 + random() * 188, 245 - h, 5 + random() * 35, h)
      }
      const divisions = i < 12 ? 2 : 4
      for (let j = 1; j < divisions; j++) rect('#111617', 256 * j / divisions - 4, 10, 8, 236)
      rect('#121616', 10, i % 2 ? 68 : 138, 236, 9)
      if (i >= 10) rect('#1a1b1b', 10, 184, 236, 5)
      rect('#050808', 0, 240, 256, 16)
      rect('#797169', 0, 242, 256, 4)
      ctx.restore()
    }
  })
}

const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const along = (a, b, f) => plus(a, times(minus(b, a), f))
const vertical = [0, 1, 0]
const east = [1, 0, 0]
const south = [0, 0, 1]
const iron = 0x374246
const zinc = 0x798585
const copper = 0x985833
const ledge = 0xbdb4a5
const tar = 0x161e22
const ember = [5.7, 1.47, .195]
const scarlet = [3.9, .055, .012]

// Salt spray sits low in the channel. Above the eaves the air is clearer
// and bluer. A longer extinction tail retains the shapes of the far wharf
// and the lights behind the bridge without clearing the foreground mist.
function seaFret(shader) {
  shader.vertexShader = 'varying float seaAltitude;\n' + shader.vertexShader
    .replace('#include <project_vertex>', `
      #include <project_vertex>
      seaAltitude = cameraPosition.y + dot(mvPosition.xyz, viewMatrix[1].xyz);
    `)
  shader.fragmentShader = 'varying float seaAltitude;\n' + shader.fragmentShader
    .replace('#include <fog_fragment>', `
      #if defined(USE_FOG) && defined(FOG_EXP2)
        float aboveQuay = smoothstep(3., 39., seaAltitude);
        float opticalDepth = fogDensity * vFogDepth * (1. - .18 * aboveQuay);
        float extinction = opticalDepth * opticalDepth;
        float transmission = exp(-extinction / (1. + .185 * extinction));
        vec3 salt = fogColor * mix(vec3(1.), vec3(.67,.82,.93), aboveQuay);
        gl_FragColor.rgb = mix(salt, gl_FragColor.rgb, transmission);
      #else
        #include <fog_fragment>
      #endif
    `)
}

class Surface {
  positions = []
  colors = []
  uvs = []
  indices = []
  quad(a, b, c, d, color, uv, shadow) {
    const start = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    const [r, g, b1] = color
    this.colors.push(r * shadow, g * shadow, b1 * shadow, r * shadow, g * shadow, b1 * shadow,
      r, g, b1, r, g, b1)
    const [u, v, w, h] = uv
    this.uvs.push(u, v, u + w, v, u + w, v + h, u, v + h)
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

/** Build Bellweather, including the bridge and market landing.
 * @param {import('three').Scene} scene
 * @param {{quality?: string}} options
 */
export function createCity(scene, { quality = 'high' } = {}) {
  const high = quality !== 'low'
  const root = new T.Group()
  root.name = 'Bellweather / lower harbor'
  const textures = new Set()
  const geometries = new Set()
  const materials = new Map()
  const colors = new Map()
  const loader = new T.TextureLoader()
  const cells = new Map()
  const shapes = new Map()
  const lights = []
  // Each block owns its random stream. Omitting distant details on low
  // quality must not change the shoreline, its heights or the occupied rooms.
  const samples = (x, z) => {
    const random = randomStream(Math.imul(Math.round(x * 327), 7139) ^ Math.round(z * 15123))
    return { random, choose: list => list[Math.floor(random() * list.length)] }
  }
  const { random, choose } = samples(8, 195)
  const paint = c => {
    if (Array.isArray(c)) return c
    if (!colors.has(c)) colors.set(c, new T.Color(c).toArray())
    return colors.get(c)
  }
  const texSize = { brick: 5.8, lime: 7.8, stone: 5.8, steel: 4.2 }
  for (const name of Object.keys(texSize)) {
    const tex = loader.load(new URL('../../assets/models/city-' + name + '.jpg', import.meta.url).href)
    tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping
    tex.anisotropy = high ? 8 : 2
    tex.colorSpace = T.SRGBColorSpace
    textures.add(tex)
    const metal = name === 'steel'
    const surface = { map: tex, vertexColors: true, side: T.DoubleSide }
    materials.set(name, high
      ? new T.MeshStandardMaterial({ ...surface, roughness: metal ? .47 : .8,
        metalness: metal ? .41 : .025, bumpMap: tex, bumpScale: metal ? .018 : .046 })
      : new T.MeshLambertMaterial(surface))
  }
  const rooms = roomAtlas(high ? 1024 : 512)
  textures.add(rooms)
  materials.set('rooms', new T.MeshBasicMaterial({ map: rooms, vertexColors: true, side: T.DoubleSide }))
  materials.set('trim', new T.MeshStandardMaterial({ vertexColors: true, roughness: .48, metalness: .32, side: T.DoubleSide }))
  materials.set('rod', new T.MeshStandardMaterial({ roughness: .56, metalness: .35 }))
  materials.set('bulb', new T.MeshBasicMaterial())
  // The closest dock lamp and its reflection on wet stone. This is a bounded
  // emissive term on the actual surfaces, not a collection of point lights.
  // It also covers the underside of awnings and the return walls of alleys.
  for (const surface of ['stone', 'steel', 'lime', 'brick', 'trim']) {
    materials.get(surface).onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 quayPoint;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n quayPoint = position;')
      shader.fragmentShader = 'varying vec3 quayPoint;\n' + shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          vec3 q = quayPoint;
          vec3 src = vec3(sign(q.x) * 17.8,6.10, q.z + 11. - mod(q.z+5.,22.));
          if (q.z < -218.) {
            src = vec3(clamp(floor(q.x/8. + .5)*8.,-16.,16.), 5.3,-221.8);
          }
          vec3 L = src-q;
          float d2 = max(dot(L,L),.05);
          vec3 vLight = mat3(viewMatrix)*L*inversesqrt(d2);
          float incident = max(0., dot(normal,vLight));
          float cone = mix(.088,1.,smoothstep(-.12,.88,L.y*inversesqrt(d2)));
          float falloff = 31. * (1.-smoothstep(32.,159.,d2))/(3.1+d2);
          float wet = pow(max(0., dot(normal, normalize(vLight + normalize(vViewPosition)))), 21.);
          outgoingLight += vec3(1.,.397,.101) * falloff * cone *
            (diffuseColor.rgb * (.095 + incident * .92) + wet * .17);
          #include <opaque_fragment>
        `)
      seaFret(shader)
    }
  }
  materials.set('horizon', new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }))
  const glow = paintedMap(128, (ctx, size) => {
    const r = size / 2
    const g = ctx.createRadialGradient(r, r, 0, r, r, r)
    for (const [f, alpha] of [[0, 1], [.08, .68], [.24, .31], [.5, .095], [1, 0]]) {
      g.addColorStop(f, 'rgba(255,255,255,' + alpha + ')')
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  })
  textures.add(glow)
  materials.set('spill', new T.MeshBasicMaterial({
    map: glow, transparent: true, depthWrite: false, vertexColors: true, forceSinglePass: true,
    blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  }))
  // Billboards expand in view space, so they also work in the water mirror.
  const haloMaterial = new T.ShaderMaterial({
    uniforms: { haze: { value: scene.fog instanceof T.FogExp2 ? scene.fog.density : .0098 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
    vertexShader: `
      attribute vec3 lamp;
      attribute float diameter;
      varying vec2 surface;
      varying vec3 tint;
      uniform float haze;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        float d = length(eye.xyz) * haze;
        tint = lamp * exp(-d*d);
        surface = uv * 2. - 1.;
        eye.xy += surface * diameter * .5;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 surface;
      varying vec3 tint;
      void main() {
        float d = length(surface);
        float glow = 0.43 * exp(-4.2*d) + .47 * exp(-17.*d);
        gl_FragColor = vec4(tint, glow * (1.-smoothstep(.65,1.,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  materials.set('halo', haloMaterial)

  const district = z => (z > -76 ? 0 : z > -161 ? 1 : 2)
  function face(m, a, b, c, d, color, uv = [0, 0, 1, 1], shadow = 1) {
    const key = m + ':' + district(a[2])
    if (!cells.has(key)) cells.set(key, { m, surface: new Surface() })
    cells.get(key).surface.quad(a, b, c, d, paint(color), uv, shadow)
  }
  function panel(m, center, u, v, color, uv = [0, 0, 1, 1], shadow = 1) {
    const a = minus(minus(center, times(u, .5)), times(v, .5))
    const b = plus(a, u)
    face(m, a, b, plus(b, v), plus(a, v), color, uv, shadow)
  }
  function box(m, x, y, z, w, h, depth, color, bottom = 1) {
    const size = texSize[m] || 1
    const ox = (x + z) * .131
    const oy = y * .101
    const u = times(east, w), v = times(vertical, h), n = times(south, depth)
    for (const sign of [-1, 1]) {
      panel(m, [x, y, z + sign * depth / 2], times(u, sign), v, color, [ox, oy, w / size, h / size], bottom)
      panel(m, [x + sign * w / 2, y, z], times(n, -sign), v, color, [ox, oy, depth / size, h / size], bottom)
      panel(m, [x, y + sign * h / 2, z], u, times(n, -sign), color, [ox, oy, w / size, depth / size])
    }
  }
  function instance(kind, m, p, scale, color, rotation = null) {
    const key = kind + ':' + m + ':' + district(p[2])
    if (!shapes.has(key)) shapes.set(key, { kind, m, transforms: [], tints: [] })
    const bucket = shapes.get(key)
    const matrix = new T.Matrix4()
    matrix.compose(new T.Vector3(...p), rotation || new T.Quaternion(), new T.Vector3(...scale))
    bucket.transforms.push(matrix)
    bucket.tints.push(new T.Color().fromArray(paint(color)))
  }
  const yAxis = new T.Vector3(0, 1, 0)
  function rod(a, b, r, color = iron, kind = 'pole') {
    const direction = new T.Vector3(...minus(b, a))
    const height = direction.length()
    if (height < .001) return
    const rotation = new T.Quaternion().setFromUnitVectors(yAxis, direction.normalize())
    instance(kind, 'rod', along(a, b, .5), [r, height, r], color, rotation)
  }
  const bulb = (p, r, color = ember) => instance('globe', 'bulb', p, [r, r, r], color)
  const haze = (p, size, color = [1.45, .51, .105]) => lights.push([p, size, color])
  function cable(a, b, sag, count, bulbs = false) {
    let last = a
    for (let i = 1; i <= count; i++) {
      const t = i / count
      const p = along(a, b, t)
      p[1] -= 4 * t * (1 - t) * sag
      rod(last, p, .026, tar)
      if (bulbs && i < count) {
        bulb(p, .088)
        haze(p, 1.35)
      }
      last = p
    }
  }
  function windowPane(p, u, h, shade, index) {
    const uv = [index % 4 * .25 + .003, (3 - (index >> 2)) * .25 + .003, .244, .244]
    panel('rooms', p, u, [0, h, 0], shade, uv)
  }

  const amber = [[2.4, .98, .264], [1.47, .52, .173], [1.9, .86, .36],
    [.84, .39, .156], [.73, .85, .76], [.44, .64, .79], [1.18, .52, .17], [1.34, .74, .34]]
  const unlit = [[.012, .023, .026], [.025, .049, .065], [.033, .043, .05]]
  const lettering = paintedMap(1024, (ctx, n) => {
    const names = ['PILOT HOUSE', 'M. CALVO', 'SHIP REPAIR', 'THE BELL', 'FRESH FISH', 'COLD STORE', 'HOTEL', 'QUAY INN']
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 79px Georgia, serif'
    names.forEach((name, i) => {
      ctx.fillStyle = ['#173136', '#572d23', '#30302d'][i % 3]
      ctx.fillRect(0, i * 128, n, 128)
      ctx.fillStyle = '#cbab70'
      ctx.fillRect(14, i * 128 + 12, n - 28, 3)
      ctx.fillRect(14, i * 128 + 114, n - 28, 3)
      ctx.fillText(name.split('').join(' '), 512, 64 + i * 128, 938)
    })
  })
  textures.add(lettering)
  materials.set('lettering', new T.MeshBasicMaterial({ map: lettering, vertexColors: true, side: T.DoubleSide }))
  // Width increases along the wall, depth points out towards the street.
  function facade(x, base, z, nx, nz, width, floors, storey, detail, industrial, shop) {
    const { random, choose } = samples(x + nx, z + nz)
    const point = (u, y, depth = 0) => [x + u * nz + nx * depth, base + y, z - u * nx + nz * depth]
    const run = w => [w * nz, 0, -w * nx]
    const strip = (u, y, depth, w, h, d, color) => {
      const p = point(u, y, depth)
      box('trim', p[0], p[1], p[2], nx ? d : w, h, nx ? w : d, color)
    }
    const bays = Math.max(2, Math.floor(width / (industrial ? 4.2 : 3.18)))
    const pitch = width / bays
    const w = pitch * (industrial ? .72 : .48)
    if (detail) {
      for (const sign of [-1, 1]) {
        const u = sign * (width * .5 - .25)
        rod(point(u, 0, .14), point(u, floors * storey, .14), .078, iron)
      }
      strip(0, storey, .09, width + .22, .21, .36, ledge)
      if (industrial) {
        for (let b = 0; b <= bays; b++) strip(b * pitch - width / 2, floors * storey / 2, .08, .38, floors * storey, .29, zinc)
      }
    }
    for (let floor = 0; floor < floors; floor++) {
      const retail = shop && floor === 0
      const height = retail ? 2.73 : storey * (industrial ? .72 : .58)
      const y = (floor + .5) * storey
      const paneWidth = retail ? .86 * pitch : w
      for (let b = 0; b < bays; b++) {
        const u = (b + .5) * pitch - width / 2
        const lit = random() < (retail ? .36 : industrial ? .2 : .17)
        const c = lit ? choose(amber) : choose(unlit)
        const index = industrial || retail ? 12 + Math.floor(random() * 4) : Math.floor(random() * 12)
        // The lower floors uphill are hidden by the quayside terraces. Keep
        // sampling every room so both presets agree on the lights above.
        if (!high && Math.abs(x) > 56 && floor < floors - 4) continue
        const reflected = !lit && base + y > 14 ? 1 + .8 * (floor + 1) / floors : 1
        windowPane(point(u, y, .045), run(paneWidth), height, reflected === 1 ? c : times(c, reflected), index)
        if (detail && high && floor < 4) strip(u, y - height / 2, .13, paneWidth + .22, .105, .285, ledge)
        if (detail && lit && (retail || (high && floor < 2))) {
          haze(point(u, y, .15), paneWidth * 2.6, times(c, .096))
        }
      }
    }
    if (shop) {
      const shade = choose([0x983f31, 0x385455, 0xb09c72, 0x3c535d, 0x6d3026])
      const hw = width * .46
      const y = storey - .18
      const a = point(-hw, y, .15), b = point(hw, y, .15)
      const c = point(hw, y - .76, 2.62), d = point(-hw, y - .76, 2.62)
      face('trim', a, b, c, d, shade)
      strip(0, y - .9, 2.6, hw * 2, .28, .078, shade)
      for (let i = 0; i <= bays; i++) {
        const u = (i / bays * 2 - 1) * hw
        rod(point(u, y, .1), point(u, y - .75, 2.65), .048, zinc)
        if (i === 0 || i === bays) rod(point(u, 0, 2.58), point(u, y - .7, 2.58), .056, iron)
      }
      if (high) {
        panel('spill', point(0, .045, 1.28), run(width * .98), [nx * 6, 0, nz * 6], [.25, .092, .021])
      }
      // The shop fronts double as markers on the way home. Alternate the
      // high signboard and the projecting fascia to avoid a continuous strip.
      const address = Math.abs(Math.round(z * .49 + x * .78))
      if (address % 3) {
        const i = address % 8
        const signWidth = Math.min(hw * 1.15, 6.2)
        strip(0, y + .58, .21, signWidth + .19, .94, .27, iron)
        panel('lettering', point(0, y + .58, .36), run(signWidth), [0, .74, 0],
          [.79, .76, .64], [.004, (7 - i) / 8 + .003, .992, .119])
      }
      for (const side of [-1, 1]) {
        const p = point(side * (hw - .44), 2.29, 2.38)
        const head = [p[0], p[1] + .23, p[2]]
        rod(p, head, .19, copper, 'hood')
        bulb(p, .103)
        haze(p, 2.42, [1.24, .38, .06])
        if (high) {
          const u = side * (hw - 1.02)
          strip(u, .38, 1.78, 1.56, .74, .89, 0x785336)
          for (const height of [.26, .51, .75]) strip(u, height, 2.24, 1.63, .04, .063, iron)
          for (let v = 0; v < 4; v++) {
            const pos = point(u + v * .335 - .51, .83, 1.89)
            instance('produce', 'rod', pos, [.188, .19, .19], v % 2 ? 0xae5926 : 0xd19939)
          }
        }
      }
    }
    if (detail && !industrial && floors > 2) {
      const address = Math.floor(Math.abs(z * 3.14 + x))
      const span = Math.min(width - 1.23, pitch * (address % 3 + 1))
      const u = (address % 2 ? 1 : -1) * (width - span - 1.41) * .5
      for (let floor = 1; floor < floors; floor++) {
        if ((address + floor) % 3 === 0) continue
        const y = storey * floor + .22
        strip(u, y, .68, span, .15, 1.47, 0x5d6862)
        for (const dy of [.38, .98]) rod(point(u - span / 2, y + dy, 1.37), point(u + span / 2, y + dy, 1.37), .043)
        const rails = Math.round(span / (high ? .45 : .96))
        for (let i = 0; i <= rails; i++) {
          const q = u + span * (i / rails - .5)
          rod(point(q, y, 1.37), point(q, y + 1, 1.37), .028)
        }
        for (const side of [-1, 1]) {
          const q = u + side * span / 2
          rod(point(q, y + 1, .16), point(q, y + 1, 1.37), .047)
          rod(point(q, y - 1, .16), point(q, y, 1.27), .069)
        }
        if (high && address % 2) {
          strip(u, y + .78, 1.41, 1.33, .32, .34, 0x814233)
          for (let i = 0; i < 6; i++) {
            const pos = point(u + .195 * i - .48, y + 1.02, 1.39)
            instance('produce', 'rod', pos, [.142, .22, .16], 0x415733)
          }
        }
      }
    }
  }

  function spire(x, y, z, half, h, m, tint) {
    const tip = [x, y + h, z]
    const a = [x - half, y, z - half], b = [x + half, y, z - half]
    const c = [x + half, y, z + half], d = [x - half, y, z + half]
    for (const [left, right] of [[b, a], [c, b], [d, c], [a, d]]) {
      face(m, left, right, tip, tip, tint, [0, 0, 1, 2], .7)
    }
  }

  function chimney(x, y, z, h, r) {
    box('brick', x, y + h / 2, z, r, h, r * 1.33, 0xb8a496, .6)
    box('trim', x, y + h - .35, z, r + .12, .18, r * 1.33 + .18, zinc)
    box('trim', x, y + h, z, r + .24, .21, r * 1.33 + .32, iron)
  }

  function building(s, edge, base, z, length, depth, floors, near, civic) {
    const x = s * (edge + depth / 2)
    const { random, choose } = samples(x, z)
    const storey = civic ? 4.38 : 3.44
    const height = floors * storey
    const cap = base + height
    const finish = civic ? 'stone' : choose(['brick', 'lime', 'brick', 'lime'])
    const wall = choose([0xe4d7c4, 0xb9c1bf, 0xd8d7c9, 0xc2b7ac])
    box(finish, x, base + height / 2, z, depth, height, length, wall, .55)
    box('stone', x, cap, z, depth + .55, .51, length + .62, ledge, .51)
    box('steel', x, cap + .46, z, depth + .06, .53, length + .08, zinc)
    facade(s * edge, base, z, -s, 0, length, floors, storey, near, civic, near && !civic && (Math.floor(Math.abs(z) / 17) + /** @type {any} */ (s > 0)) % 2 === 0)
    facade(x, base, z + length / 2, 0, 1, depth, floors, storey, false, civic, false)
    if (near && high) facade(x, base, z - length / 2, 0, -1, depth, floors, storey, false, civic, false)
    if (!civic && random() > .33) {
      const ridge = 1.4 + random() * 2
      const half = depth / 2 + .48
      const end = length / 2 + .43
      const a = [x, cap + ridge, z + end], b = [x, cap + ridge, z - end]
      for (const sign of [-1, 1]) {
        const l = [x + sign * half, cap + .35, z + end]
        const r = [l[0], l[1], z - end]
        face('steel', a, b, r, l, 0x778084, [0, 0, length / 5, half / 5])
        face(finish, [x, l[1], l[2]], l, a, a, ledge, [0, 0, half / 6, ridge / 6])
      }
    } else {
      box('steel', x, cap + 1.15, z - 1, depth * .53, 2.38, length * .51, zinc)
      if (civic) {
        const peak = cap + 3.54
        box('stone', x, peak, z, depth * .35, 4.12, length * .37, 0xd7cec2)
        for (let i = -1; i <= 1; i++) {
          windowPane([x + i * 1.24, peak + .48, z + length * .185 + .06], [1, 0, 0], 2.5, amber[1], 13)
        }
        spire(x, peak + 2.01, z, depth * .185, 4.15, 'steel', zinc)
        rod([x, peak + 5.75, z], [x, peak + 9, z], .13, iron)
        bulb([x, peak + 9, z], .18, scarlet)
        haze([x, peak + 9, z], 2.1, [1.1, .04, .01])
      }
    }
    if (near || high) {
      const chimneyX = x + s * depth * .2
      const top = cap + 3.58 + random() * 2
      chimney(chimneyX, cap, z + length * .28, top - cap, 1.18)
      if (!civic && high) {
        const mast = [x, cap + 6.78, z - length * .2]
        rod([x, cap, mast[2]], mast, .039, iron)
        rod([x - 1.35, mast[1] - .51, mast[2]], [x + 1.35, mast[1] - .51, mast[2]], .032, iron)
        if (floors % 2) {
          for (const dz of [-.35, .35]) {
            chimney(x - s * 1.45, cap, z + length * dz, 3.37 + dz * 1.6, .67)
          }
          cable([x - s * 1.45, cap + 2.68, z - length * .35], mast, 1.8, 5)
        }
      }
    }
  }

  function quay(s) {
    const { random, choose } = samples(s, 18)
    const x = v => s * v
    for (let k = 0; k < 15; k++) {
      const z = 19.5 - k * 22
      const edge = k % 4 === 1 ? 19.95 : 20.36
      box('stone', x(edge + 7.5), -.23, z, 15, 3.48, 21.97, 0x929892, .23)
      box('stone', x(edge + 7.5), 1.49, z, 15.72, .42, 22, ledge)
      box('steel', x(edge - .13), .24, z, .27, .53, 21.95, 0x536059)
      for (let j = -1; j <= 1; j++) {
        const v = z + j * 7.33
        box('steel', x(edge - .37), .46, v, .69, 3.22, .69, zinc, .35)
        rod([x(edge + .35), 1.65, v], [x(edge + .35), 2.19, v], .215, iron)
        rod([x(edge + .35), 2.14, v], [x(edge + .35), 2.25, v], .32, iron)
        if (high) {
          const q = new T.Quaternion().setFromAxisAngle(yAxis, Math.PI / 2)
          instance('tire', 'rod', [x(edge - .42), .66, v + 1.43], [.64, .64, .64], 0x1f2322, q)
          rod([x(edge - .37), 1.21, v + 1.43], [x(edge + .13), 1.77, v + 1.43], .053, copper)
        }
      }
      if (k % 2 === 0) {
        for (const dz of [-.34, .34]) rod([x(edge - .42), -.3, z + 3.4 + dz], [x(edge - .42), 2.4, z + 3.4 + dz], .053, 0xd29543)
        for (let i = 0; i < 6; i++) {
          const y = i * .37 + .17
          rod([x(edge - .42), y, z + 3.06], [x(edge - .42), y, z + 3.74], .043, 0xb59054)
        }
      }
    }
    for (let j = 0; j <= 10; j++) {
      const z = 6 - 22 * j
      const p = [x(17.8), 6.1, z]
      const pole = x(20.86)
      rod([pole, 1.65, z], [pole, 6.86, z], .112)
      rod([pole, 1.65, z], [pole, 2.62, z], .227)
      rod([pole, 5.4, z], [x(19.3), 6.81, z], .06)
      rod([pole, 6.84, z], [x(18.13), 6.84, z], .087)
      rod([x(18.13), 6.84, z], [p[0], 6.6, z], .086)
      rod([p[0], 6.6, z], p, .075)
      rod([p[0], 6.18, z], [p[0], 6.52, z], .475, iron, 'hood')
      bulb(p, .193)
      haze([p[0], 6.01, z + .21], 4.8, [1.5, .24, .036])
      panel('spill', [x(20.97), 1.727, z], [5.9, 0, 0], [0, 0, 10.1], [.32, .123, .029])
      if (high) {
        // Pier landing jutting from the continuous masonry embankment.
        if ((j + (s > 0 ? 1 : 0)) % 3 === 1) {
          const t = z + 6
          box('steel', x(18.97), .97, t, 4.38, .45, 8.12, 0xa3a19a)
          for (const dz of [-3.91, 0, 3.91]) {
            rod([x(16.92), -.8, t + dz], [x(16.92), 1.94, t + dz], .218, iron)
            rod([x(16.92), 1.7, t + dz], [x(16.92), 1.92, t + dz], .229, ledge)
          }
          for (let i = 0; i < 4; i++) {
            const pz = t + random() * 4 - 2
            const h = random() * .64 + .52
            box('steel', x(18.12 + random()), 1.19 + h / 2, pz, .86, h, .91, choose([0xbe8c62, 0xd5c1aa, 0x9baead]))
          }
        }
      }
      if (j > 0 && j !== 5) cable([pole, 6.52, z], [pole, 6.52, z + 22], 1.19, high ? 8 : 5)
    }
  }

  function crane(s, z) {
    const x = s * 22.6
    const top = [x, 19.4, z]
    const end = [s * 9.5, 17.7, z - 7.8]
    const pivot = [x, 12.53, z]
    for (const dx of [-1.44, 1.44]) {
      for (const dz of [-1.63, 1.63]) rod([x + dx, 1.6, z + dz], pivot, .22, iron)
    }
    box('steel', x, 11.42, z, 4.49, .56, 4.85, zinc)
    box('steel', x + s * .91, 12.95, z, 3.1, 2.78, 3.84, 0xca8350)
    windowPane([x + s * .97, 13.45, z + 1.96], [2.33, 0, 0], 1.16, amber[3], 12)
    const rail = plus(pivot, [0, 1.48, 0]), tip = plus(end, [0, .68, 0])
    rod(pivot, end, .17, iron)
    rod(rail, tip, .14, iron)
    for (let i = 0; i < 10; i++) {
      const a = along(pivot, end, i / 10)
      const b = along(rail, tip, (i + .5) / 10)
      rod(a, b, .059, iron)
      rod(b, along(pivot, end, (i + 1) / 10), .059, iron)
    }
    rod(tip, top, .047, tar)
    rod([x + s * 2, 14, z], top, .139)
    rod([x - s, 13, z], top, .139)
    rod(end, plus(end, [0, -6, 0]), .035, tar)
    rod(plus(end, [0, -6, 0]), plus(end, [0, -6.6, 0]), .178, copper)
    bulb(top, .12, scarlet)
    haze(top, 1.8, [.96, .015, .005])
  }

  // The bonded warehouses sit on the bluff behind the tenements. Sawtooth
  // mill lights alternate with setback lift houses and their chimney pots.
  function warehouse(s, z, h) {
    const x = 67 * s
    const { random, choose } = samples(x, z)
    const wall = choose(['brick', 'brick', 'lime'])
    const tint = choose([0xb2a393, 0x958c80, 0x96a4a8, 0x978477])
    const floors = Math.floor((h - 5) / 3.6)
    const pitch = (h - 5.7) / floors
    box(wall, x, h / 2, z, 19, h, 23, tint, .55)
    facade(s * 57.5, 5, z, -s, 0, 23, floors, pitch, false, true, false)
    facade(x, 5, z + 11.5, 0, 1, 19, floors, pitch, false, true, false)
    box('trim', x, h - .49, z, 19.63, .51, 23.3, zinc)
    if (high) {
      for (let i = -2.5; i <= 2.5; i++) {
        box(wall, s * 57.46, (h + 5) * .5, z + 4.6 * i, .38, h - 4.67, .46, tint)
      }
    }
    if (random() < .48) {
      const rise = 2.7 + random() * 1.4
      const roof = h + rise
      for (const dz of [-7, 0, 7]) {
        const back = z + dz - 3.5, front = z + dz + 3.5
        const a = [x - 9.3, roof, front], b = [x + 9.3, roof, front]
        const c = [x + 9.3, h, back], d = [x - 9.3, h, back]
        face('steel', a, b, c, d, zinc, [0, 0, 4, 2])
        face(wall, [a[0], h, front], a, d, d, tint)
        face(wall, [b[0], h, front], c, b, b, tint)
        panel('trim', [x, h + rise / 2, front], [18.6, 0, 0], [0, rise, 0], iron)
        for (let k = -2; k <= 2; k++) {
          const glass = random() < .19 ? amber[3] : [.075, .13, .155]
          windowPane([x + k * 3.68, h + rise / 2, front + .05], [3.46, 0, 0], rise - .37, glass, 14)
        }
      }
    } else {
      const top = h + 3.72 + random() * 2.1
      const q = x + (random() - .5) * 5
      box(wall, q, (top + h) / 2, z, 12.13, top - h, 15.4, tint)
      box('trim', q, top, z, 12.86, .37, 15.97, zinc)
      facade(q, h, z + 7.7, 0, 1, 12.13, 1, top - h, false, true, false)
      facade(q - s * 6.065, h, z, -s, 0, 15.4, 1, top - h, false, true, false)
      box('steel', q, top + 1.24, z - 1, 7.66, 2.53, 10, iron)
      if (random() < .48) spire(q, top + 2.48, z - 1, 3.92, 6.3, 'steel', zinc)
      else rod([q, top, z], [q, top + 9.41, z], .087, iron)
    }
    const chimneyH = 5.92 + random() * 8.4
    chimney(x + s * 7.5, h, z - 7.4, chimneyH, 1.72)
    if (random() > .54) chimney(x + s * 7.5, h, z - 3.84, chimneyH * .92, 1.26)
  }

  for (const s of [-1, 1]) {
    quay(s)
    let z = 30
    let index = 0
    while (z > -280) {
      const length = 12 + random() * 10.2
      const edge = 23.6 + random() * 3.6
      const civic = (index + (s > 0 ? 3 : 0)) % 6 === 1
      const floors = 2 + Math.floor(random() * 4)
      building(s, edge, 1.69, z - length / 2, length, 11 + random() * 4, floors, true, civic)
      z -= length + 1.1 + random() * 2.67
      index++
    }
    for (let j = 0; j < 13; j++) {
      const v = 16 - j * 24
      const base = 6.31 + Math.sin(j * 1.31) * 2 + random() * 4
      box('stone', 52 * s, base / 2 - .1, v, 25, base + .5, 24, zinc)
      building(s, 40 + random() * 3, base, v, 18 + random() * 5.4, 16, 4 + Math.floor(random() * 5), false, j % 4 === 2)
      warehouse(s, v - 6, 22 + random() * 34)
    }
  }
  crane(-1, -50)
  crane(1, -159)

  function bridge() {
    const z = -100
    box('steel', 0, 16.14, z, 50, .89, 7.26, 0x9bada8)
    box('stone', 0, 16.65, z, 50, .34, 7.72, ledge)
    for (const sign of [-1, 1]) {
      const x = sign * 19.83
      box('stone', x, 7.62, z, 5.4, 17.32, 9.37, 0xbdbcb0, .27)
      box('stone', x, 1.08, z, 6.27, 2.41, 10.54, 0x8e968d)
      box('stone', x, 5.6, z, 6.22, 1.32, 10.03, 0xccc4aa)
      box('stone', x, 16.35, z, 6.28, 1.49, 10.27, ledge)
      box('stone', x, 18.74, z, 3.79, 4.54, 5.27, 0xe5d7bb)
      box('steel', x, 21, z, 4.47, .56, 6.19, zinc)
      rod([x, 21.26, z], [x, 23.36, z], 2.42, iron, 'hood')
      windowPane([x, 18.91, z + 2.667], [2.75, 0, 0], 2.12, amber[0], 13)
      windowPane([x - sign * 1.939, 18.91, z], [0, 0, 3.98], 2.12, amber[1], 15)
      haze([x, 18.91, z + 2.72], 6.1, [.7, .28, .1])
      const lamp = [13 * sign, 10, z]
      rod([lamp[0], 10, z], [lamp[0], 15.81, z], .081)
      rod([lamp[0], 10.16, z], [lamp[0], 10.5, z], .54, iron, 'hood')
      bulb(lamp, .264)
      haze(lamp, 7.1)
      const v = z + 3.5 * sign
      for (const y of [17.3, 17.98]) rod([-24, y, v], [24, y, v], .078)
      for (let i = -24; i < 25; i++) rod([i, 16.73, v], [i, 18.04, v], .045)
      // A through-riveted arch with the diagonal bracing visible against the sky.
      const arc = x => 5.4 + 9.96 * Math.sqrt(Math.max(0, 1 - (x / 17.78) ** 2))
      const count = high ? 36 : 22
      for (let j = 0; j < count; j++) {
        const l = -17.76 + j * 35.52 / count
        const r = l + 35.52 / count
        const a = [l, arc(l), v], b = [r, arc(r), v]
        const c = [l, 15.85, v], d = [r, 15.85, v]
        rod(a, b, .349, iron)
        rod(plus(a, [0, .61, 0]), plus(b, [0, .61, 0]), .134, copper)
        rod(a, c, .084, zinc)
        if (Math.abs(l) > 5) rod(j % 2 ? a : b, j % 2 ? d : c, .081)
        if (sign > 0 && j % 3 === 0) rod(a, [l, arc(l), z - 3.5], .154, iron)
      }
    }
    for (let x = -16; x <= 16; x += 4) {
      box('trim', x, 15.48, z, .27, .59, 7.56, iron)
    }
    for (const x of [-11.32, 0, 11.32]) {
      rod([x, 16.7, z + 3.42], [x, 20.54, z + 3.42], .086, iron)
      const p = [x, 20.65, z + 3.42]
      bulb(p, .223, [3.22, 2.58, 1.66])
      haze(p, 4.5, [.96, .68, .41])
    }
    // The west-bank tide clock stopped at the time of the crossing.
    const dial = paintedMap(512, ctx => {
      ctx.translate(256, 256)
      for (const [radius, color] of [[255, '#191a19'], [228, '#c68d4e'], [217, '#3a2920'], [202, '#ffdf9d']]) {
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      }
      ctx.fillStyle = '#2c251e'
      for (let i = 0; i < 60; i++) {
        ctx.fillRect(i % 5 ? -2 : -6, -194, i % 5 ? 4 : 12, i % 5 ? 12 : 38)
        ctx.rotate(Math.PI / 30)
      }
      ctx.rotate(Math.PI * 2 / 9)
      ctx.fillRect(-10, -121, 20, 138)
      ctx.rotate(Math.PI * 4 / 9)
      ctx.fillRect(-7, -172, 14, 196)
    })
    textures.add(dial)
    materials.set('clock', new T.MeshBasicMaterial({ map: dial, alphaTest: .2, vertexColors: true }))
    panel('clock', [0, 17.48, z + 4.16], [4.27, 0, 0], [0, 4.27, 0], [2.2, 1.63, 1.13])
    haze([0, 17.48, z + 4.4], 7.33, [.74, .19, .036])
    for (const side of [-1, 1]) {
      box('steel', side * 2.06, 17.21, z + 3.67, .38, 2.35, .7, zinc)
      for (let i = 0; i < 3; i++) {
        const extent = 5.35 - i * 1.08
        box('trim', side * (extent + 1.69) / 2, 16.59 + i * .35, z + 3.88, extent - 1.69, .17, .23, copper)
      }
    }
  }
  bridge()

  function market() {
    const z = -223
    const radius = 12.6
    const spring = 8.82
    box('stone', 0, -.04, -240, 63, 2.89, 42, 0x949888, .18)
    box('stone', 0, 1.4, -240, 63.8, .46, 42.69, ledge)
    box('steel', 0, 1.02, -217.49, 19.7, .56, 5.2, zinc)
    for (const side of [-1, 1]) {
      const x = side * 19.5
      building(side, 13.37, 1.58, -237, 28, 11.9, 3, true, true)
      box('stone', x, 7.81, z + .15, 12.2, 12.58, .58, 0xd5cec3)
      facade(x, 1.55, z + .48, 0, 1, 12.1, 3, 4.07, true, true, true)
      for (const d of [0, 4.2]) {
        const px = side * 9.62
        rod([px, -.3, -215 - d], [px, 2.27, -215 - d], .275, iron)
        rod([px, 2.05, -215 - d], [px, 2.33, -215 - d], .287, ledge)
      }
      // Thin gangway rails leave the centre open for a bow-on arrival.
      for (const dz of [-215, -217, -219]) {
        rod([side * 9.5, 1.24, dz], [side * 9.5, 2.39, dz], .064)
      }
      rod([side * 9.5, 2.36, -215], [side * 9.5, 2.36, -219], .088)
    }
    const arch = (a, depth, r) => [Math.cos(a) * r, spring + Math.sin(a) * r, z - depth]
    const segments = 30
    for (let i = 0; i < segments; i++) {
      const a = i / segments * Math.PI, b = (i + 1) / segments * Math.PI
      const p = arch(a, 0, radius), q = arch(b, 0, radius)
      const u = arch(a, .06, radius - .66), v = arch(b, .06, radius - .66)
      face('steel', p, q, v, u, 0xe8ccb2)
      face('rooms', u, v, [v[0], spring, v[2]], [u[0], spring, u[2]], i % 3 ? [.44, .49, .43] : [.78, .59, .312], [.751, .004, .244, .24])
      face('steel', p, arch(a, 32, radius), arch(b, 32, radius), q, 0x82959c, [0, 0, 8, .4])
      for (const depth of high ? [0, 4.5, 10, 16, 22, 28] : [0, 10, 22]) {
        const n = depth === 0 ? radius : radius - .44
        rod(arch(a, depth, n), arch(b, depth, n), depth ? .149 : .224, iron)
      }
      rod(arch(a, -.12, radius - .62), [u[0], spring, z + .12], .063, iron)
      if (i % 2 === 0) {
        const bulbPos = arch(a, -.25, radius - .24)
        bulb(bulbPos, .106)
        haze(bulbPos, 1.65, [1.07, .54, .13])
      }
    }
    box('steel', 0, spring - .32, z, 26.8, 1.24, 1.03, 0x788880)
    box('trim', 0, spring + .33, z + .27, 26.9, .096, 1.23, copper)
    const fascia = paintedMap(1024, (ctx, n) => {
      ctx.fillStyle = '#15201f'
      ctx.fillRect(0, 0, n, n)
      ctx.fillStyle = '#ffdda2'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 70px Georgia, serif'
      ctx.fillText('B E L L W E A T H E R', 512, 512, 990)
    })
    textures.add(fascia)
    materials.set('fascia', new T.MeshBasicMaterial({ map: fascia, vertexColors: true }))
    panel('fascia', [0, spring - .29, z + .54], [13.7, 0, 0], [0, 1.12, 0], [1.38, 1, .76], [0, .457, 1, .086])
    for (const x of [-16, -8, 0, 8, 16]) {
      const p = [x, 5.3, -221.8]
      rod([x, 8.5, -223], [x, 8.5, -221.8], .087)
      rod([x, 8.5, -221.8], p, .041)
      rod([x, 5.43, -221.8], [x, 5.82, -221.8], .475, copper, 'hood')
      bulb(p, .216)
      haze(p, 5.98, [2.31, .86, .19])
      panel('spill', [x, 1.662, -222.2], [6.85, 0, 0], [0, 0, 7], [.77, .338, .066])
    }
    for (let i = 0; i <= 5; i++) {
      const v = z - 5 * i
      for (const side of [-1, 1]) {
        const x = 12.4 * side
        rod([x, 1.63, v], [x, spring, v], .236)
        rod([x, 1.63, v], [x, 2.52, v], .437, zinc)
        rod([x, spring - .61, v], [x, spring, v], .514, copper, 'hood')
        const stand = side * 7.24
        const fabric = i % 2 ? 0xb76244 : 0x978860
        box('steel', stand, 2.21, v - 1.25, 4.61, 1.1, 2.83, 0x9fafa9)
        face('trim', [stand - 2.64, 4.56, v - 3], [stand + 2.64, 4.56, v - 3],
          [stand + 2.64, 3.74, v + .53], [stand - 2.64, 3.74, v + .53], fabric)
        rod([stand - 2.36, 1.61, v], [stand - 2.36, 3.93, v], .047, iron)
        for (let j = 0; j < 5; j++) {
          box('trim', stand + j * .76 - 1.55, 2.92, v - .21, .65, .32, .72, choose([0xb58352, 0x8d5138, 0x793e31]))
        }
      }
      cable([-12.46, 7.14, v - .97], [12.46, 7.14, v - .97], 1.4, 12, true)
    }
    box('brick', 0, 8.59, -254, 27, 15, 1, zinc)
    facade(0, 1.59, -253.43, 0, 1, 26, 3, 4.46, true, true, false)
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 16.55
      const h = 10 + random() * 6.4
      box('lime', x, h / 2, -269, 16, h, 17, 0x98a3a4, .59)
      facade(x, 0, -260.47, 0, 1, 16, 6, h / 6, false, false, false)
    }
  }
  market()

  // Beyond the last arcade the centerline looks uphill. Separate, progressively
  // cooler silhouettes keep the upper city visible through the marine haze.
  function upperCity() {
    const { random } = samples(112, 925)
    for (let tier = 0; tier < 3; tier++) {
      const n = tier === 0 ? 21 : 17
      const step = tier === 0 ? 11 : 16
      const shade = [0x223844, 0x294354, 0x344e5e][tier]
      const ridge = [0x1e323e, 0x253d4c, 0x314a58][tier]
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * step + random() * 3.85
        const z = -296 - tier * 51 - random() * 17
        const height = 15 + tier * 8.3 + random() * 9.2 + Math.sin(x * .18) * 3.7
        const w = step * (.74 + random() * .52)
        box('horizon', x, height / 2, z, w, height, 13, shade, 1.42 - .12 * tier)
        if (random() < .38) spire(x, height, z, w * .52, w * .31, 'horizon', ridge)
        else {
          box('horizon', x, height, z, w + .49, .78, 13.6, ridge)
          box('horizon', x - w * .16, height + 1.3, z, w * .54, 2.72, 8.3, shade)
        }
        box('horizon', x + .27 * w, height + 2.86, z + 2, .96, 5.76, 1.6, shade)
        if (i % 7 === tier * 2) {
          const h = 6.2 + random() * 13
          box('horizon', x, height + h * .5, z, 5.58, h, 5.21, shade)
          box('horizon', x, height + h, z, 6.4, 1.58, 5.79, ridge)
          spire(x, height + h + .76, z, 3.16, 8.43 + random() * 6.8, 'horizon', shade)
          for (const dx of [-1.38, 0, 1.38]) {
            panel('horizon', [x + dx, height + h - 1.71, z + 2.64], [.72, 0, 0], [0, 1.79, 0], 0x877662)
          }
        }
        for (let j = 0; j < 9; j++) {
          const q = x + (j % 3 - 1) * .29 * w
          const v = height - 2.2 - 3.11 * Math.floor(j / 3)
          if (random() > .7) panel('horizon', [q, v, z + 6.56], [.93, 0, 0], [0, 1.32, 0], [0x947957, 0x70675a, 0x5c6162][tier])
        }
      }
    }
  }
  upperCity()

  for (const name of ['rooms', 'rod', 'bulb', 'lettering', 'clock', 'fascia']) {
    materials.get(name).onBeforeCompile = seaFret
  }

  const chunks = [0, 1, 2].map(i => {
    const region = new T.Group()
    region.name = ['South wharf', 'Canal bridge', 'Market district'][i]
    root.add(region)
    return region
  })
  for (const [key, { m, surface }] of cells) {
    const geometry = surface.geometry()
    geometries.add(geometry)
    const mesh = new T.Mesh(geometry, materials.get(m))
    mesh.name = 'Harbor / ' + key
    mesh.matrixAutoUpdate = false
    chunks[Number(key.at(-1))].add(mesh)
  }
  cells.clear()
  const parts = {
    pole: new T.CylinderGeometry(1, 1, 1, high ? 7 : 5, 1, true),
    hood: new T.CylinderGeometry(.28, 1, 1, high ? 10 : 6),
    globe: new T.SphereGeometry(1, high ? 8 : 5, high ? 5 : 3),
    produce: new T.IcosahedronGeometry(1, 0),
    tire: new T.TorusGeometry(.76, .24, 5, 12),
  }
  Object.values(parts).forEach(part => geometries.add(part))
  for (const [key, { kind, m, transforms, tints }] of shapes) {
    const mesh = new T.InstancedMesh(parts[kind], materials.get(m), transforms.length)
    mesh.name = 'Harbor / ' + key
    for (let i = 0; i < transforms.length; i++) {
      mesh.setMatrixAt(i, transforms[i])
      mesh.setColorAt(i, tints[i])
    }
    mesh.computeBoundingSphere()
    mesh.matrixAutoUpdate = false
    chunks[Number(key.at(-1))].add(mesh)
  }
  shapes.clear()
  const positions = [], lamp = [], diameter = [], uv = [], indices = []
  for (const [p, size, c] of lights) {
    const ix = diameter.length
    for (let corner = 0; corner < 4; corner++) {
      positions.push(...p)
      lamp.push(...c)
      diameter.push(size)
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    indices.push(ix, ix + 1, ix + 2, ix, ix + 2, ix + 3)
  }
  const halos = new T.BufferGeometry()
  halos.setIndex(indices)
  halos.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  halos.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  halos.setAttribute('lamp', new T.Float32BufferAttribute(lamp, 3))
  halos.setAttribute('diameter', new T.Float32BufferAttribute(diameter, 1))
  geometries.add(halos)
  const lenses = new T.Mesh(halos, haloMaterial)
  lenses.name = 'Harbor / illuminated mist'
  lenses.renderOrder = 2
  root.add(lenses)
  scene.add(root)
  let disposed = false
  return {
    update(timeSec, boatZ) {
      if (disposed) return
      // Keep a margin behind the boat for oblique views and mirrored cameras.
      chunks[0].visible = boatZ > -117
      chunks[1].visible = boatZ > -204
      if (scene.fog instanceof T.FogExp2) haloMaterial.uniforms.haze.value = scene.fog.density
    },
    dispose() {
      if (disposed) return
      disposed = true
      scene.remove(root)
      root.traverse(child => { if (child instanceof T.InstancedMesh) child.dispose() })
      for (const geo of geometries) geo.dispose()
      for (const mat of materials.values()) mat.dispose()
      for (const tex of textures) tex.dispose()
      root.clear()
    },
  }
}
