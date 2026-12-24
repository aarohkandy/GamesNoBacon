// Director Voss's desk. The leather is the reference plane at y=0.
// Everything above that plane is kept outside the signing and pen areas.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = 2 * Math.PI
const oakY = -.057
const V = (x, y, z) => new T.Vector3(x, y, z)

function rng(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

// Pores, pressed creases and burnished grain. R drives height while G
// controls roughness, so the two respond differently to a raking light.
function hideGrain(high) {
  const size = high ? 384 : 192, cells = size / 6
  const random = rng(209733)
  const data = new Uint8Array(size * size * 4)
  const sites = Float32Array.from({ length: 2 * cells * cells }, random)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 1.23 * Math.sin(y * tau * 4 / size)) / 6
      const v = (y + 1.01 * Math.sin(x * tau * 5 / size)) / 6
      const ix = Math.floor(u), iy = Math.floor(v)
      let nearest = 20, second = 20
      for (let j = iy - 1; j <= iy + 1; j++) {
        for (let i = ix - 1; i <= ix + 1; i++) {
          const k = 2 * (((j + cells) % cells) * cells + (i + cells) % cells)
          const distance = (i + sites[k] - u) ** 2 + (j + sites[k + 1] - v) ** 2
          if (distance < nearest) {
            second = nearest
            nearest = distance
          } else second = Math.min(second, distance)
        }
      }
      const grain = Math.min(1, 3 * (second - nearest))
      const idx = (y * size + x) * 4
      data[idx] = 86 + 94 * grain + random() * 33
      data[idx + 1] = 196 - grain * 52 + random() * 36
      data[idx + 2] = data[idx + 3] = 255
    }
  }
  const texture = new T.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(high ? 5.5 : 7.5, high ? 3.1 : 4.22)
  texture.anisotropy = high ? 6 : 2
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function blotter(c) {
  const random = rng(236208)
  const w = 1792, h = 1024
  c.beginPath()
  c.roundRect(0, 0, w, h, 41)
  c.clip()
  const base = c.createRadialGradient(950, 531, 60, 920, 490, 1000)
  base.addColorStop(0, '#25473d')
  base.addColorStop(.47, '#1d3b32')
  base.addColorStop(.86, '#132d28')
  base.addColorStop(1, '#0e221f')
  c.fillStyle = base
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 148; i++) {
    const x = random() * w, y = random() * h
    const stain = c.createRadialGradient(x, y, 0, x, y, 35 + 204 * random())
    stain.addColorStop(0, i % 3 ? '#09191722' : '#ae926324')
    stain.addColorStop(1, '#18292100')
    c.fillStyle = stain
    c.fillRect(x - 240, y - 240, 480, 480)
  }
  const rule = (inset, color, weight) => {
    c.strokeStyle = color
    c.lineWidth = weight
    c.beginPath()
    c.roundRect(inset, inset, w - inset * 2, h - inset * 2, Math.max(6, 39 - inset * .54))
    c.stroke()
  }
  rule(3, '#091615', 6)
  rule(9, '#6e6546', 2.3)
  rule(20, '#091c1a', 6)
  c.setLineDash([7, 6])
  rule(20, '#827550', 2.8)
  c.setLineDash([])
  rule(39, '#0b211e', 7)
  rule(39, '#b0874e', 3)
  rule(47, '#97703d', 1.5)
  for (const x of [1, -1]) for (const y of [1, -1]) {
    c.save()
    c.translate(x > 0 ? 47 : w - 47, y > 0 ? 47 : h - 47)
    c.scale(x, y)
    c.strokeStyle = '#b18b52'
    c.lineWidth = 2.1
    c.beginPath()
    c.moveTo(0, 64)
    c.lineTo(20, 64)
    c.quadraticCurveTo(20, 20, 64, 20)
    c.lineTo(64, 0)
    c.stroke()
    for (const r of [6, 11]) {
      c.beginPath()
      c.arc(18, 18, r, 0, tau)
      c.stroke()
    }
    c.restore()
  }
  for (let i = 0; i < 4100; i++) {
    const x = random() * w, y = random() * h
    const length = 1 + random() ** 7 * 61
    c.strokeStyle = random() > .6 ? '#997c5131' : '#030e103d'
    c.lineWidth = .24 + random() * 1.15
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + length * (random() - .4), y + length * (random() - .61))
    c.stroke()
  }
  // A faded inkwell ring and the nicks left by years of metal tags.
  for (let i = 0; i < 45; i++) {
    c.strokeStyle = i % 3 ? '#05101118' : '#aa985f14'
    c.lineWidth = 1 + random() * 2
    c.beginPath()
    const a = random() * tau
    c.arc(1427, 143, 87 + random() * 6, a, a + random() * 1.47)
    c.stroke()
  }
  for (let i = 0; i < 95; i++) {
    c.fillStyle = '#040e0f8e'
    c.beginPath()
    c.arc(204 + (random() - .5) * 231, 262 + (random() - .5) * 134, .54 + random() ** 4 * 3.55, 0, tau)
    c.fill()
  }
}

function paper(c, w, h, seed) {
  const random = rng(seed)
  const wash = c.createLinearGradient(0, 0, w, h)
  wash.addColorStop(0, '#a68c63')
  wash.addColorStop(.14, '#d2c49f')
  wash.addColorStop(.63, '#d8c69d')
  wash.addColorStop(1, '#b9a37a')
  c.fillStyle = wash
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = i % 2 ? '#50371a26' : '#fff7d92b'
    c.fillRect(random() * w, random() * h, 1 + random() * 5, .52 + random() * 1.6)
  }
}

function rubberStamp(c, x, y, angle, text) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.globalAlpha = .74
  c.strokeStyle = c.fillStyle = '#873624'
  c.lineWidth = 4
  c.strokeRect(-123, -29, 246, 58)
  c.lineWidth = 1.5
  c.strokeRect(-116, -22, 232, 44)
  c.font = 'bold 31px monospace'
  c.textAlign = 'center'
  c.fillText(text, 0, 10, 205)
  c.restore()
}

function chart(c) {
  const w = 768, h = 1024, random = rng(20912)
  paper(c, w, h, 143)
  c.save()
  c.beginPath()
  c.rect(30, 91, w - 60, 863)
  c.clip()
  c.fillStyle = '#778e83'
  c.fillRect(30, 91, 708, 863)
  const shore = [[0, 167], [124, 236], [204, 188], [343, 243], [426, 227], [405, 324], [514, 373],
    [556, 277], [659, 271], [718, 203], [801, 120], [859, -15], [-11, -12]]
  const south = [[-18, 495], [97, 463], [166, 571], [278, 549], [325, 493], [469, 581], [535, 488],
    [652, 468], [694, 543], [817, 481], [818, 1033], [-11, 1033]]
  for (const points of [shore, south]) {
    c.save()
    c.beginPath()
    for (const [x, y] of points) c.lineTo(x, y)
    c.closePath()
    c.fillStyle = '#cec09a'
    c.fill()
    c.strokeStyle = '#384741'
    c.lineWidth = 4
    c.stroke()
    c.clip()
    c.translate(266, 264)
    c.rotate(points === shore ? -.45 : .28)
    for (let i = 0; i < 20; i++) for (let j = 0; j < 21; j++) {
      const x = (i - 5) * 57, y = (j - 10) * 88
      const ink = random() > .25 ? '#807a63' : '#a39573'
      c.strokeStyle = ink
      c.lineWidth = 3.3
      c.strokeRect(x, y, 46, 74)
      c.fillStyle = '#877f685e'
      c.fillRect(x + 5, y + 6, 36, 61)
      for (let k = 0; k < 7; k++) c.fillRect(x + 3 + 6 * k, y + 8, 2, 57)
    }
    c.restore()
  }
  for (let i = 0; i < 12; i++) {
    c.strokeStyle = '#37474068'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(i * 80, 0)
    c.lineTo(i * 80, h)
    c.moveTo(0, i * 80)
    c.lineTo(w, i * 80)
    c.stroke()
  }
  for (let i = 0; i < 7; i++) {
    const x = 86 + 29 * i
    c.fillStyle = '#444b41'
    c.fillRect(x, 182 + random() * 70, 10, 98)
  }
  c.lineWidth = 4
  c.setLineDash([15, 7])
  c.strokeStyle = '#8a3520'
  c.beginPath()
  c.moveTo(12, 387)
  c.bezierCurveTo(208, 253, 408, 518, 573, 401)
  c.lineTo(791, 318)
  c.stroke()
  c.setLineDash([])
  c.restore()
  c.fillStyle = c.strokeStyle = '#303a34'
  c.strokeRect(27, 88, 714, 869)
  c.font = 'bold 33px Georgia, serif'
  c.fillText('SOUTH CHANNEL', 30, 64)
  c.font = 'bold 20px monospace'
  c.fillText('HYDROGRAPHIC OFFICE', 498, 61)
  c.fillText('Bellweather   /   Sheet VII', 30, 992)
  c.font = 'italic 30px Georgia, serif'
  c.fillText('Our street', 319, 347)
  c.fillText('West bank', 163, 458)
  c.save()
  c.translate(585, 779)
  c.fillStyle = '#cfbd92ec'
  c.beginPath()
  c.arc(0, 0, 98, 0, tau)
  c.fill()
  c.stroke()
  for (let i = 0; i < 16; i++) {
    c.rotate(tau / 16)
    c.beginPath()
    c.moveTo(0, -88)
    c.lineTo(-9, -14)
    c.lineTo(8, -14)
    c.fillStyle = i % 2 ? '#9b6539' : '#435249'
    c.fill()
  }
  c.restore()
  rubberStamp(c, 230, 734, -.28, 'REVISED')
}

function returns(c) {
  paper(c, 1024, 480, 8431)
  c.strokeStyle = c.fillStyle = '#37382d'
  c.lineWidth = 2
  c.strokeRect(28, 26, 968, 420)
  c.font = 'bold 42px Georgia, serif'
  c.fillText('OFFICE OF WORKS', 52, 83)
  c.font = '18px monospace'
  c.fillText('RELAY  DISPATCH   /   NIGHT  SHIFT', 593, 80)
  c.fillRect(28, 108, 968, 5)
  const headers = ['POST', 'STATION', 'WATCH', 'LOAD', 'REMARKS']
  const xs = [48, 158, 477, 630, 780]
  c.font = 'bold 19px monospace'
  headers.forEach((s, i) => c.fillText(s, xs[i], 149))
  c.font = '22px monospace'
  const rows = [
    ['03', 'SOUTH SUMP', '23 / 40', '60', 'RUNNING'],
    ['08', 'SALT BATHS', '00 / 05', '31', 'STAND BY'],
    ['11', 'SIGNAL TOWER', '00 / 35', '17', 'COPIED'],
    ['14', 'LOW BELL', '01 / 15', '44', 'HOLD'],
  ]
  rows.forEach((row, k) => {
    c.fillRect(28, 170 + k * 62, 968, 1.5)
    row.forEach((s, i) => c.fillText(s, xs[i], 211 + k * 62))
  })
  for (const x of xs.slice(1)) c.fillRect(x - 17, 111, 1.5, 334)
  rubberStamp(c, 819, 367, -.17, 'RECEIVED')
}

function workshop(root, high) {
  const owned = new Set()
  const parts = new Map()
  const loader = new T.TextureLoader()
  function own(item) {
    owned.add(item)
    return item
  }
  function canvas(width, height, paint) {
    const surface = document.createElement('canvas')
    surface.width = high ? width : width / 2
    surface.height = high ? height : height / 2
    const c = surface.getContext('2d')
    if (!high) c.scale(.5, .5)
    paint(c)
    const map = own(new T.CanvasTexture(surface))
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = high ? 8 : 2
    return map
  }
  function texture(file) {
    const map = own(loader.load(new URL('../../assets/models/' + file + '.jpg', import.meta.url).href))
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = high ? 8 : 2
    return map
  }
  function finish(name, color, roughness, metalness = 0, options = {}) {
    return own(new T.MeshStandardMaterial({ name, color, roughness, metalness, ...options }))
  }
  const wood = texture('cabin-oak')
  const patina = texture('boat-brass')
  const oak = finish('French polish', 0xe2c7af, .37, .055, { map: wood, bumpMap: wood, bumpScale: .009 })
  const brass = finish('Turned brass', 0xfbd28a, .31, .75)
  const tarnish = finish('Oxidized brass', 0xfff0cd, .38, .67, { map: patina, bumpMap: patina, bumpScale: .004 })
  const black = finish('Black vulcanite', 0x211a16, .26, .13)
  const leather = finish('Burnished edge', 0x241d16, .51)
  const paper = finish('Rag paper', 0xbdac84, .89)
  const card = finish('Board', 0x9a7249, .89)
  const wine = finish('Bookcloth', 0x541f16, .69)
  const gold = finish('Gilding', 0xe0af5e, .28, .59)
  const shade = own(new T.MeshBasicMaterial({
    name: 'Contact shadows', transparent: true, depthWrite: false, color: 0x080403, opacity: .88,
    map: canvas(256, 256, c => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
      for (const [r, a] of [[0, 1], [.52, .89], [.74, .43], [1, 0]]) g.addColorStop(r, 'rgba(255,255,255,' + a + ')')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
    }),
  }))
  const fall = own(new T.MeshBasicMaterial({
    name: 'Paper shadows', transparent: true, depthWrite: false, color: 0x020404, opacity: .84,
    map: canvas(512, 512, c => {
      c.shadowColor = '#fff'
      c.shadowBlur = 15
      c.fillStyle = '#fff'
      c.fillRect(25, 25, 462, 462)
    }),
  }))
  // Each static material is drawn once. Work in local coordinates while
  // authoring a cluster of props, flatten the parts only after positioning.
  let frame = new T.Matrix4()
  function local(x, y, z, yaw, build) {
    const old = frame
    const group = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    frame = old.clone().multiply(group)
    build()
    frame = old
  }
  function place(source, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const geo = source.index ? source.toNonIndexed() : source
    if (geo !== source) source.dispose()
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    m.setPosition(x, y, z)
    geo.applyMatrix4(m.premultiply(frame))
    if (!parts.has(mat)) parts.set(mat, [])
    parts.get(mat).push(geo)
  }
  function box(mat, x, y, z, w, h, d, r = 0, yaw = 0) {
    const g = r > 0 ? new RoundedBoxGeometry(w, h, d, high ? 2 : 1, r) : new T.BoxGeometry(w, h, d)
    place(g, mat, x, y, z, 0, yaw)
  }
  function flat(mat, x, y, z, w, d, yaw = 0) {
    place(new T.PlaneGeometry(w, d), mat, x, y, z, -Math.PI / 2, yaw)
  }
  const shadow = (x, y, z, w, d, yaw = 0) => flat(shade, x, y + .0015, z, w, d, yaw)
  const cast = (x, y, z, w, d, yaw = 0) => flat(fall, x, y + .0015, z, w * 1.13, d * 1.15, yaw)
  const turned = (profile, count = high ? 52 : 30) => new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), count)
  function lathe(mat, x, y, z, profile, n = undefined) {
    place(turned(profile, n), mat, x, y, z)
  }
  function ring(mat, x, y, z, r, section) {
    place(new T.TorusGeometry(r, section, 6, high ? 48 : 28), mat, x, y, z, Math.PI / 2)
  }
  function line(mat, points, r, n = 24) {
    const path = new T.CatmullRomCurve3(points.map(p => V(...p)))
    place(new T.TubeGeometry(path, n, r, high ? 9 : 6), mat, 0, 0, 0)
  }
  function bake() {
    for (const [material, items] of parts) {
      const geometry = own(mergeGeometries(items))
      if (!geometry) throw Error('Cannot batch desk material ' + material.name)
      for (const item of items) item.dispose()
      const mesh = new T.Mesh(geometry, material)
      mesh.name = 'Works / ' + material.name
      mesh.matrixAutoUpdate = false
      mesh.receiveShadow = !material.transparent
      root.add(mesh)
    }
    parts.clear()
  }
  return {
    high, root, owned, own, canvas, finish, local, place, box, flat, shade, shadow, cast, turned, lathe, ring, line, bake,
    oak, brass, tarnish, black, leather, paper, card, wine, gold,
  }
}

function surface(k) {
  const { high, own, box, flat, cast, canvas, finish, oak, leather, brass } = k
  const grain = own(hideGrain(high))
  const hide = finish('Embossed bottle-green hide', 0xffffff, .86, .036, {
    map: canvas(1792, 1024, blotter), roughnessMap: grain, bumpMap: grain,
    bumpScale: .0094, alphaTest: .58,
  })
  box(oak, 0, oakY - .175, 0, 12, .35, 7.4, .092)
  box(leather, 0, -.471, 0, 11.94, .13, 7.32, .046)
  box(brass, 0, -.423, 0, 11.97, .019, 7.36, .008)
  box(oak, 0, -.84, 0, 11.55, .69, 6.98, .066)
  for (const z of [-3.48, 3.48]) {
    box(brass, 0, oakY + .001, z, 11.56, .008, .019)
    box(brass, 0, oakY + .001, z + Math.sign(z) * .055, 11.6, .008, .008)
  }
  for (const x of [-5.74, 5.74]) box(brass, x, oakY + .001, 0, .017, .008, 6.96)
  cast(.027, oakY, .21, 7.13, 4.17)
  box(leather, .065, -.0295, .16, 7.02, .055, 4.02, .026)
  flat(hide, .065, 0, .16, 7.01, 4.01)
}

function paperwork(k) {
  const { high, box, local, place, line, card, paper, brass, leather, wine, cast, finish, canvas } = k
  const random = rng(8934)
  const map = finish('South Channel chart', 0xffffff, .81, 0, { map: canvas(768, 1024, chart), side: T.DoubleSide })
  const log = finish('Night dispatch', 0xffffff, .82, 0, { map: canvas(1024, 480, returns), side: T.DoubleSide })
  function leaf(material, y, w, d) {
    const g = new T.PlaneGeometry(w, d, high ? 18 : 9, high ? 18 : 9)
    const { position: p, uv } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      p.setZ(i, .0027 * Math.sin(u * 18 + v * 11) + .015 * u ** 8 + .084 * (u * v) ** 7 + .021 * (1 - v) ** 9)
    }
    g.computeVertexNormals()
    place(g, material, 0, y, 0, -Math.PI / 2)
  }
  // A survey chart pinned to a cloth docket. Offset the leaves by a few
  // millimetres each to catch the cool light along the torn paper edges.
  local(-4.19, 0, -.25, -.17, () => {
    cast(-.025, oakY, .04, 2.34, 3.29)
    cast(-.023, 0, .04, 2.33, 3.24)
    box(wine, 0, .052, 0, 2.31, .098, 3.21, .025)
    box(leather, -1.04, .091, 0, .246, .147, 3.22, .049)
    box(card, .025, .12, 0, 2.14, .032, 3.08, .009)
    for (let j = 0; j < 7; j++) {
      box(j % 3 ? paper : card, .042 + random() * .06, .14 + j * .009, -.025 + random() * .061,
        2.15, .009, 2.95, 0, (random() - .5) * .052)
    }
    local(.078, 0, .015, .032, () => {
      leaf(map, .209, 2.145, 2.93)
      line(brass, [[.53,.225,-1.51],[.53,.239,-1.13],[.61,.24,-1.075],[.682,.234,-1.12],
        [.68,.229,-1.495],[.61,.203,-1.527],[.56,.19,-1.43],[.56,.19,-1.23]], .011)
      line(brass, [[.575,.23,-1.45],[.575,.237,-1.22],[.605,.24,-1.19],[.642,.236,-1.22],[.642,.227,-1.46]], .008)
    })
  })
  local(-1.21, 0, -2.465, .071, () => {
    cast(-.05, oakY, .055, 3.64, 1.71)
    cast(-.04, 0, .037, 3.51, 1.67)
    box(card, 0, .015, 0, 3.59, .029, 1.68, .011)
    box(card, -1.08, .017, -.849, 1.06, .023, .25, .011)
    for (let j = 0; j < 8; j++) {
      box(j % 2 ? paper : card, random() * .049, .036 + .009 * j, random() * .062,
        3.42, .009, 1.59, 0, (random() - .5) * .052)
    }
    leaf(log, .116, 3.41, 1.575)
    for (const x of [-1.48, -1.39]) {
      box(brass, x, .126, -.664, .018, .013, .139, .005)
    }
  })
  // Bound order books, well outside the writing area.
  local(-4.5, oakY, -2.66, .038, () => {
    cast(-.035, 0, .04, 2.62, 1.13)
    for (let j = 0; j < 2; j++) {
      const y = .13 + j * .247
      const cover = j ? wine : leather
      box(paper, 0, y, 0, 2.45, .182, 1.04, .017)
      for (const dy of [-.107, .107]) box(cover, 0, y + dy, 0, 2.6, .032, 1.15, .015)
      box(cover, 0, y, .53, 2.6, .228, .116, .051)
      for (const x of [-1.07, -.97, .97, 1.07]) box(brass, x, y, .591, .025, .19, .012)
    }
  })
}

function sealTools(k) {
  const { local, place, box, lathe, ring, flat, line, shadow, finish, brass, gold, tarnish, black, canvas, high } = k
  const wax = finish('Oxblood sealing wax', 0x972616, .32, .033)
  const hot = finish('Wax ridges', 0xb3311b, .38)
  const char = finish('Scorched wax', 0x401711, .66)
  const handle = finish('Turned rosewood', 0x541c13, .25, .08)
  const stamp = finish('Works monogram', 0xffedde, .36, .52, {
    map: canvas(256, 256, c => {
      c.fillStyle = '#b88a4f'
      c.fillRect(0, 0, 256, 256)
      c.strokeStyle = c.fillStyle = '#492f1c'
      for (const r of [85, 96]) {
        c.beginPath()
        c.arc(128, 128, r, 0, tau)
        c.lineWidth = 4
        c.stroke()
      }
      c.font = 'bold 131px Georgia, serif'
      c.textAlign = 'center'
      c.fillText('W', 128, 172)
    }),
  })
  // A turned post stamp with a flared grip; its maker's mark is on the cap.
  local(-2.903, 0, 1.538, -.16, () => {
    shadow(-.107, 0, .064, .99, .831, -.45)
    shadow(0, .0004, 0, .637, .637)
    lathe(tarnish, 0, .002, 0, [[0, 0], [.237, 0], [.253, .018], [.253, .078], [.221, .105], [.159, .121], [.104, .161], [.098, .211], [0, .211]])
    ring(gold, 0, .084, 0, .243, .009)
    lathe(handle, 0, .18, 0, [[0, 0], [.129, .012], [.123, .047], [.085, .095], [.078, .171],
      [.095, .236], [.136, .286], [.168, .328], [.177, .389], [.153, .43], [.083, .445], [0, .445]])
    ring(brass, 0, .21, 0, .129, .011)
    ring(brass, 0, .594, 0, .156, .009)
    place(new T.CircleGeometry(.105, 36), stamp, 0, .629, 0, -Math.PI / 2)
  })
  // Pressed wax retains the uneven lip and cooled drops of a broken seal.
  local(-2.19, 0, 1.589, .48, () => {
    shadow(-.025, 0, .015, .53, .491)
    const rim = new T.Shape()
    const random = rng(19811)
    for (let i = 0; i < 64; i++) {
      const a = tau * i / 64
      const radius = .208 + .015 * Math.sin(a * 4) + random() * .017
      if (!i) rim.moveTo(radius, 0)
      else rim.lineTo(radius * Math.cos(a), radius * .93 * Math.sin(a))
    }
    rim.closePath()
    place(new T.ExtrudeGeometry(rim, {
      depth: .02, bevelEnabled: true, bevelSegments: 2, bevelSize: .012, bevelThickness: .012,
    }), wax, 0, .013, 0, -Math.PI / 2)
    ring(hot, 0, .046, 0, .166, .019)
    ring(char, 0, .048, 0, .128, .005)
    line(hot, [[-.09,.052,-.061],[-.045,.052,.067],[0,.052,-.023],[.046,.052,.067],[.088,.052,-.061]], .012, 15)
    for (const [x, z, r] of [[-.26, .08, .038], [-.33, .13, .021], [.243, -.094, .045], [.241, -.029, .016]]) {
      place(new T.SphereGeometry(r, 9, 5).scale(1, .44, 1), wax, x, .009, z)
    }
  })
  // A squat cut-glass inkwell and a hinged gilt cap on the rear rail.
  local(.994, oakY, -2.47, -.18, () => {
    const glass = finish('Blue-black inkwell', 0x101e22, .147, .32)
    shadow(-.114, 0, .074, .99, .94)
    box(black, 0, .033, 0, .71, .066, .65, .028)
    box(glass, 0, .202, 0, .637, .32, .61, .075)
    lathe(glass, 0, .337, 0, [[.238, 0], [.185, .063], [.169, .097], [.169, .177], [.108, .174], [.107, .122]], high ? 12 : 8)
    ring(brass, 0, .461, 0, .179, .031)
    ring(gold, 0, .501, 0, .163, .013)
    place(new T.CircleGeometry(.148, 28), black, 0, .469, 0, -Math.PI / 2)
    box(tarnish, 0, .485, -.198, .196, .086, .073, .019)
    place(new T.CylinderGeometry(.172, .176, .047, 28), brass, 0, .648, -.231, -1.34)
  })
  // Black ruling tapes and brass index tabs peek out beyond the pad.
  local(4.23, oakY, .125, .042, () => {
    const felt = finish('Stamp pad', 0x14262a, .91)
    shadow(-.058, 0, .05, 1.21, 2.16)
    box(black, 0, .071, 0, .945, .142, 1.74, .061)
    box(tarnish, 0, .146, 0, .88, .041, 1.64, .017)
    flat(felt, 0, .17, 0, .766, 1.52)
    for (const z of [-.69, .69]) box(gold, -.438, .124, z, .056, .089, .16, .017)
  })
}

function lamp(k) {
  const { local, place, box, lathe, ring, line, shadow, turned, finish, own, root, brass, black, gold, tarnish } = k
  const ceramic = finish('Porcelain socket', 0xd4c4a1, .29)
  const luminous = own(new T.MeshBasicMaterial({ name: 'Incandescent filament', color: new T.Color(5.7, 3.06, .94) }))
  const enamel = own(new T.MeshStandardMaterial({
    name: 'Lamp lining', color: 0xffdeb1, emissive: 0xff9c41, emissiveIntensity: .53, side: T.BackSide, roughness: .43,
  }))
  local(3.206, oakY, -2.648, 0, () => {
    shadow(-.138, 0, .057, 1.77, 1.54)
    shadow(-.012, .0003, 0, 1.42, 1.42)
    lathe(black, 0, 0, 0, [[0, 0], [.557, 0], [.599, .021], [.6, .061], [.58, .072], [0, .072]])
    lathe(tarnish, 0, .05, 0, [[0, 0], [.586, 0], [.608, .015], [.603, .047], [.57, .072],
      [.57, .123], [.54, .144], [.449, .153], [.38, .167], [.301, .205], [.225, .231], [.124, .259], [0, .259]])
    for (const [y, radius] of [[.105,.583], [.183,.555], [.263,.273]]) ring(gold, 0, y, 0, radius, .011)
    lathe(brass, 0, .267, 0, [[0, 0], [.182, 0], [.186, .047], [.13, .072], [.113, .111], [.079, .157], [.075, 1.09], [0, 1.1]])
    for (const y of [.452, .493, 1.07, 1.111]) ring(tarnish, 0, y, 0, .079, .0095)
    place(new T.SphereGeometry(.144, 24, 14), tarnish, 0, 1.285, 0)
    box(black, -.18, .241, .323, .163, .081, .165, .03)
    place(new T.CylinderGeometry(.051, .048, .103, 18), brass, -.18, .314, .323)
    for (let j = 0; j < 3; j++) {
      const a = j * tau / 3
      const x = .48 * Math.cos(a), z = .48 * Math.sin(a)
      place(new T.CylinderGeometry(.033, .034, .018, 12), brass, x, .205, z)
      box(black, x, .215, z, .044, .003, .005, 0, a)
    }
  })
  line(black, [[3.74,.005,-2.71],[4.03,.001,-2.79],[4.16,.003,-3.17],[4.42,.002,-3.54],[4.68,-.15,-3.83],[4.74,-1,-4]], .037)
  line(brass, [[3.21,1.22,-2.65],[3.18,1.49,-2.65],[3.01,1.734,-2.61],
    [2.79,1.891,-2.53],[2.58,1.897,-2.43],[2.457,1.817,-2.297]], .071, 36)
  const base = V(2.155, 1.036, -2.09)
  const tilt = new T.Euler(-.316, .07, -.401, 'YXZ')
  const hood = (g, m) => place(g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(tilt)), m, base.x, base.y, base.z)
  const shell = [[.727, 0], [.736, .028], [.732, .068], [.704, .088], [.694, .174], [.663, .273],
    [.61, .38], [.546, .47], [.462, .541], [.351, .603], [.261, .641], [.135, .658], [0, .659]]
  hood(turned(shell), tarnish)
  hood(turned(shell).scale(.975, .985, .975), enamel)
  hood(turned([[.16,.615],[.174,.687],[.141,.741],[.131,.823],[.082,.873],[0,.873]]), brass)
  for (const [y, radius, wire] of [[0,.725,.023], [.077,.722,.011], [.646,.241,.018], [.736,.141,.012]]) {
    hood(new T.TorusGeometry(radius, wire, 7, 50).rotateX(Math.PI / 2).translate(0, y, 0), gold)
  }
  hood(turned([[.117,.28],[.145,.34],[.137,.514],[.116,.58]]), ceramic)
  hood(new T.SphereGeometry(.195, 24, 15).scale(1, 1.27, 1).translate(0, .084, 0), luminous)
  const lead = V(.015, -.161, 0).applyEuler(tilt).add(base)
  const pool = new T.SpotLight(0xffcb8e, 19.4, 8.9, 1.09, .85, 1.65)
  pool.name = 'Works / lamp pool'
  pool.position.copy(lead)
  pool.target.position.set(.26, .017, .046)
  const bounce = new T.PointLight(0xffaf55, 1.39, 2.58, 1.62)
  bounce.name = 'Works / brass bounce'
  bounce.position.copy(base).add(V(.18, .083, .24))
  const window = new T.DirectionalLight(0x92c8df, 1.07)
  window.name = 'Works / rain window'
  window.position.set(-3.74, 5.04, -4.73)
  const fill = new T.HemisphereLight(0xf3ead4, 0x684431, .48)
  fill.name = 'Works / room fill'
  for (const item of [pool, bounce, window, fill]) {
    root.add(item)
    own(item)
  }
  root.add(pool.target)
  return pool
}

function room(k) {
  const { root, own, high, canvas, place, box, flat, oak, brass, black, finish } = k
  const sill = finish('Window joinery', 0x26312e, .56)
  const rain = canvas(1024, 512, c => {
    const random = rng(77852)
    const sky = c.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0, '#0b1e28')
    sky.addColorStop(.74, '#426978')
    sky.addColorStop(1, '#192b30')
    c.fillStyle = sky
    c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 32; i++) {
      const x = i * 35, y = 229 + random() * 139
      c.fillStyle = i % 2 ? '#17282fdd' : '#21363aee'
      c.fillRect(x, y, 36, 304)
      for (let j = 0; j < 3; j++) {
        const a = x + 7 + random() * 22, b = y + 12 + random() * 164
        const g = c.createRadialGradient(a, b, 0, a, b, 13)
        g.addColorStop(0, '#ffd094')
        g.addColorStop(.18, '#ffd094b0')
        g.addColorStop(1, '#ffd09400')
        c.fillStyle = g
        c.fillRect(a - 13, b - 13, 26, 26)
      }
    }
    for (let i = 0; i < 1630; i++) {
      const x = random() * 1024, y = random() * 512, r = .46 + random() ** 2 * 1.76
      c.fillStyle = '#07151b75'
      c.fillRect(x, y, r, r * 2)
      c.fillStyle = '#a1e3f469'
      c.fillRect(x, y + r, r, 1)
      if (i % 6 === 0) c.fillRect(x, y, .54, -random() * 96)
    }
  })
  const night = own(new T.MeshBasicMaterial({ name: 'Bellweather in rain', map: rain }))
  place(new T.PlaneGeometry(10.8, 5.9), night, 1.43, 1.52, -4.44)
  for (const x of [-3.74, -1.55, .64, 2.83, 5.02]) box(sill, x, 1.52, -4.32, .135, 6.4, .22)
  for (const y of [-.57, 1.5, 3.94]) box(sill, 1.44, y, -4.31, 10.74, .114, .23)
  box(oak, 1.46, -.72, -4.16, 10.91, .25, .81, .036)
  box(black, 0, -1.51, -4.62, 16, 3.16, .25)
  box(oak, -5.27, 1.03, -4.44, 3.37, 5.52, 1.23, .03)
  for (let i = 0; i < 2; i++) for (let j = 0; j < 5; j++) {
    const x = -6.07 + i * 1.59, y = -.53 + j * .924
    box(oak, x, y, -3.796, 1.535, .87, .078, .016)
    box(brass, x, y + .15, -3.74, .486, .204, .056, .013)
    box(black, x, y + .15, -3.709, .414, .143, .013)
    place(new T.SphereGeometry(.159, 12, 7, 0, tau, 0, Math.PI / 2).scale(1.39, .64, .7), brass, x, y - .11, -3.71)
  }
  // Glancing reflections sit on the varnish, below the leather and the files.
  const gleam = canvas(1024, 512, c => {
    const random = rng(523877)
    const band = c.createLinearGradient(0, 0, 0, 512)
    band.addColorStop(0, '#accfdc56')
    band.addColorStop(.45, '#94cfde25')
    band.addColorStop(1, '#9ac7d300')
    c.fillStyle = band
    for (let i = 0; i < 5; i++) {
      c.beginPath()
      c.moveTo(i * 215, 0)
      c.lineTo(184 + i * 215, 0)
      c.lineTo(73 + i * 215, 512)
      c.lineTo(-109 + i * 215, 512)
      c.fill()
    }
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = i % 3 ? '#0006' : '#0002'
      c.fillRect(random() * 1024, random() * 512, 25 + random() * 176, .2 + random() * 1.7)
    }
  })
  const gloss = own(new T.MeshBasicMaterial({
    name: 'Window glints', map: gleam, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, opacity: .59,
  }))
  flat(gloss, 0, oakY + .0008, .002, 11.86, 7.26)
  // A few moving pinpricks on the rain-soaked glass.
  const count = high ? 22 : 11
  const droplets = new Float32Array(count * 3)
  const random = rng(8913)
  for (let i = 0; i < count; i++) {
    droplets[i * 3] = random() * 8 - 2.9
    droplets[i * 3 + 1] = random() * 3.2 + .08
    droplets[i * 3 + 2] = -4.29
  }
  const geo = own(new T.BufferGeometry())
  geo.setAttribute('position', new T.BufferAttribute(droplets, 3))
  const frost = own(new T.PointsMaterial({
    size: .021, color: 0x9dc2ca, transparent: true, opacity: .48, depthWrite: false,
  }))
  const beads = new T.Points(geo, frost)
  beads.name = 'Rain beads'
  root.add(beads)
  return frost
}

/** @param {import('three').Scene} scene
 * @param {{quality?: string, motion?: boolean}} options
 */
export function createDesk(scene, { quality = 'high', motion = true } = {}) {
  const root = new T.Group()
  root.name = 'Office of Works / intake desk'
  const kit = workshop(root, quality === 'high')
  surface(kit)
  paperwork(kit)
  sealTools(kit)
  const pool = lamp(kit)
  const ratedPower = pool.intensity
  const rain = room(kit)
  kit.bake()
  scene.add(root)
  let disposed = false
  return {
    update(t) {
      if (disposed || !motion) return
      rain.opacity = .44 + .075 * Math.cos(t * .73)
      pool.intensity = ratedPower * (1 + .0043 * Math.sin(t * 3.17) + .0019 * Math.sin(t * 8.4))
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      for (const item of kit.owned) item.dispose()
      kit.owned.clear()
    },
  }
}
