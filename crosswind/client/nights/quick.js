// Quick match on storm, "The big banner": four storeys of red bedsheets beside the clock, painted by
// hand and soaked, let fall as the round starts. The lamps already there light it, from behind too.
// Owner: surfaces. PLACES.md has the plan.
import * as THREE from 'three'
import { boxes } from '../../shared/storm.js'
import { yardStyle } from '../city-courtyards.js'
import { makeDressAtlas } from '../dress-posters.js'
import { scanMaps } from '../materials.js'
import { weather } from '../weathering.js'

// A field left out keeps today's value. The plan changes no light here.
export const row = {}

// Loaded with the street's own scans, so the weave is there on the first frame.
const weave = scanMaps('hessian_230')

const WEAVE = .34
// From the first spawn slot the house fronts leave about 5 m of sky left of the clock at this
// distance: the cloth fills that, so all four words are free and the clock stands clear beside it.
export const BANNER = { left: -7.2, right: -2.2, top: 19, bottom: 5.7, z: -6 }
const WIDE = BANNER.right - BANNER.left, DROP = BANNER.top - BANNER.bottom, MIDDLE = (BANNER.left + BANNER.right) / 2
// Canvas: about 120 px a metre both ways.
const W = 768, H = 1536
// Sewn from sheets: the seams, in metres from the left edge and down from the top.
const SEAMS = [1.55, 3.2, 4.7], JOINS = [2.9, 6.1, 9.4]
const TIES = 7, ROLL = .2

function random(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

const near = (value, lines, width) => lines.reduce((n, line) => n + (Math.abs(value - line) < width * 4 ? Math.exp(-(((value - line) / width) ** 2)) : 0), 0)

// The cloth at rest: u metres from the left edge, d metres down from the pole it hangs by.
function rest(u, d, out) {
  const tie = WIDE / (TIES - 1), from = Math.abs(((u + tie / 2) % tie) - tie / 2)
  const scallop = .13 * Math.sin(Math.PI * from / tie) ** 2 * Math.max(0, 1 - d / .7) ** 2
  const fall = Math.min(1, d / 2.2), heavy = 1 - .55 * (d / DROP) ** 6
  // Deep folds down the middle, gathers under every tie, creases from lying folded in a cellar.
  let z = .17 * Math.sin(u * 2.3 + 1.3 * Math.sin(u * .9 + d * .17)) * fall * heavy
  z += .08 * Math.sin(from * 11 + d * 2) * Math.exp(-from * 1.8 - d * .8)
  z += .05 * Math.sin((u + d * .55) * 3.7) * Math.sin(d * .8 + u) * fall
  z += .022 * (near(u, [2.1, 4.2], .09) - near(d, [2.2, 4.4, 6.6, 8.8, 11], .09))
  z += -.03 * (near(u, SEAMS, .06) + near(d, JOINS, .06)) + .012 * Math.sin(d * 31) * near(u, SEAMS, .15)
  return out.set(BANNER.left + u, BANNER.top - d - scallop, BANNER.z + z)
}

// The banner. Attribute cloth: u from the middle, depth down, kind (0 cloth, 1 pole), unused.
function banner(strips) {
  const columns = 60, rows = 128, point = new THREE.Vector3(), rng = random(400)
  const wobble = Array.from({ length: rows + columns + 2 }, () => rng() - .5)
  const position = [], uv = [], cloth = [], order = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const u = i / columns * WIDE, d = (1 - j / rows) * DROP
    rest(u, d, point)
    // Hand-hemmed: no side is ruled.
    if (i === 0 || i === columns) point.x += wobble[j] * .07 + .03 * Math.sin(d * 1.7 + i)
    if (j === 0) point.y += wobble[rows + i] * .05
    position.push(point.x, point.y, point.z)
    uv.push(u / WEAVE, (DROP - d) / WEAVE)
    cloth.push(u - WIDE / 2, d, 0, 0)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + columns + 1
    order.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  sheet.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4))
  sheet.setIndex(order)
  sheet.computeVertexNormals()
  // A scaffold pole through the hem, to weigh it down.
  const pole = new THREE.CylinderGeometry(.08, .08, WIDE + .08, 8, 24).rotateZ(Math.PI / 2).translate(MIDDLE, BANNER.bottom, BANNER.z)
  const at = pole.attributes.position, tag = []
  for (let i = 0; i < at.count; i++) tag.push(at.getX(i) - MIDDLE, DROP, 1, 0)
  pole.setAttribute('cloth', new THREE.Float32BufferAttribute(tag, 4))
  return join([sheet, pole, ...strips])
}

// Geometries with the same attributes, joined into one draw.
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

// Every lane has the strike in it: bills on the shop piers and windows, torn red cloth hanging from
// short rods. All of it is flat on a wall or above head height, so none of it reads as cover.
// Faces are framed as city-mesh.js frames them, and the depths are the ones city-facades.js builds
// its shop fronts to: piers stand at .06, window glass at -.159.
function faces() {
  const solid = (x, y, z) => boxes.some(b => b.kind !== 'lamp' && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && y > (b.y || 0) && y < (b.y || 0) + b.h)
  const list = []
  for (const b of boxes) {
    if (!['building', 'upper', 'wall'].includes(b.kind) || (b.y || 0) > 2) continue
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const width = nx ? b.d : b.w, x = b.x + nx * b.w / 2, z = b.z + nz * b.d / 2
      if (width < 1) continue
      const at = (u, y, v) => [x + u * nz + v * nx, y, z - u * nx + v * nz]
      // Open street in front, inside the map.
      const open = u => {
        const [px, , pz] = at(u, 0, .7)
        return Math.abs(px) < 35.5 && Math.abs(pz) < 35.5 && !solid(px, 1.7, pz)
      }
      const shop = b.kind === 'building' && !yardStyle({ nx, nz, x, z }, width, b)
      list.push({ width, nx, nz, at, open, shop, wall: b.kind === 'wall' })
    }
  }
  return list
}

function streets() {
  const rng = random(1711), atlas = makeDressAtlas()
  const bill = { position: [], uv: [], order: [] }, strips = [], rods = []
  // A pasted bill, its foot torn away by different amounts.
  const paste = (face, u, y, v, w, h) => {
    const tile = atlas.tiles[Math.floor(rng() * 6)], lean = (rng() - .5) * .09, torn = rng() < .45 ? .2 + rng() * .35 : .02
    const base = bill.position.length / 3, parts = 4
    for (let i = 0; i <= parts; i++) {
      const a = i / parts, cut = torn * (.4 + rng() * .6)
      for (const b of [cut, 1]) {
        bill.position.push(...face.at(u + (a - .5) * w + (b - .5) * h * lean, y + (b - .5) * h, v + rng() * .002))
        // The atlas tile's corners: bottom left, bottom right, top right, top left.
        const s0 = tile[0] + (tile[2] - tile[0]) * a, s1 = tile[6] + (tile[4] - tile[6]) * a
        const t0 = tile[1] + (tile[3] - tile[1]) * a, t1 = tile[7] + (tile[5] - tile[7]) * a
        bill.uv.push(s0 + (s1 - s0) * b, t0 + (t1 - t0) * b)
      }
    }
    for (let i = 0; i < parts; i++) {
      const a = base + i * 2
      bill.order.push(a, a + 2, a + 1, a + 2, a + 3, a + 1)
    }
  }
  // Red cloth over a rod, torn into wet tails.
  const hang = (face, u, top, v, w, long) => {
    const tails = 1 + Math.floor(rng() * 3), out = Math.atan2(face.nz, face.nx), phase = rng() * 6.28
    const from = rng() * (WIDE - long - .4) + .2
    for (let k = 0; k < tails; k++) {
      const left = u - w / 2 + k * w / tails, wide = w / tails - (k + 1 < tails ? .02 : 0)
      const length = long * (tails === 1 ? 1 : .6 + rng() * .4), columns = 3, rows = 8
      const position = [], uv = [], cloth = [], order = []
      const ends = Array.from({ length: columns + 1 }, () => rng() * .22)
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
        const a = i / columns, down = 1 - j / rows
        const length_ = length - ends[i]
        const across = left + wide * (.5 + (a - .5) * (1 - .25 * down * down))
        position.push(...face.at(across + (rng() - .5) * .012, top - down * length_, v + .035 * Math.sin(a * 9 + phase) * down))
        // Plain red from between two lines of the big banner's lettering, laid on its side.
        uv.push((from + down * length_) / WEAVE, (DROP - 8.15 - (k + a) / tails * .8) / WEAVE)
        cloth.push(phase + k, down, 3, out)
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
        const a = j * (columns + 1) + i, b = a + columns + 1
        order.push(a, a + 1, b, a + 1, b + 1, b)
      }
      const piece = new THREE.BufferGeometry()
      piece.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      piece.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      piece.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4))
      piece.setIndex(order)
      piece.computeVertexNormals()
      strips.push(piece)
    }
    const point = (x, y, z) => new THREE.Vector3(...face.at(x, y, z))
    // Three-sided sticks: a few triangles each, and there are hundreds.
    const stick = (a, b, r) => new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 3, false)
    rods.push(stick(point(u - w / 2 - .06, top + .02, v), point(u + w / 2 + .06, top + .02, v), .018))
    for (const side of [-1, 1]) rods.push(stick(point(u + side * w * .5, top + .02, v), point(u + side * w * .5, top + .16, .01), .012))
  }
  for (const face of faces()) {
    const { width, open } = face
    if (face.shop) {
      for (const side of [-1, 1]) {
        const u = side * (width / 2 - .19)
        if (!open(u)) continue
        if (rng() < .72) {
          const y = 1.45 + rng() * .35
          paste(face, u, y, .068, .34, .48)
          if (rng() < .3) paste(face, u + (rng() - .5) * .05, y - .52, .071, .3, .42)
        }
        if (rng() < .42) hang(face, u, 3.52, .3, .4, 1.1 + rng() * .4)
      }
      const inner = Math.max(1.2, width - .8), count = Math.max(1, Math.round(inner / 1.5)), span = inner / count
      for (let k = 0; k < count; k++) {
        const u = (k + .5 - count / 2) * span + (rng() < .5 ? -1 : 1) * span * .25
        if (open(u) && rng() < .3) paste(face, u, 1.45 + rng() * .25, -.154, Math.min(.52, span * .4), .72)
      }
      continue
    }
    // Room walls and the yards: cloth from a rod that stands clear of whatever the front carries.
    for (let u = -width / 2 + 1.1 + rng(); u < width / 2 - .6; u += 3.4 + rng() * 2.4) {
      if (!open(u)) continue
      if (rng() < .7) hang(face, u, face.wall ? 3.35 : 3.5, .45, .45 + rng() * .3, 1 + rng() * .35)
      if (face.wall && rng() < .5) paste(face, u + .7, 1.4 + rng() * .3, .03, .5, .7)
    }
  }
  const posters = new THREE.BufferGeometry()
  posters.setAttribute('position', new THREE.Float32BufferAttribute(bill.position, 3))
  posters.setAttribute('uv', new THREE.Float32BufferAttribute(bill.uv, 2))
  posters.setIndex(bill.order)
  posters.computeVertexNormals()
  const paper = new THREE.MeshStandardMaterial({ name: 'Strike bills', map: atlas.texture, color: 0xcfc6b4, roughness: .8, side: THREE.DoubleSide })
  weather(paper, { splash: .5, streak: .8, crevice: 0, patches: .9, wet: .8, broken: .25, base: 0 })
  const sheets = new THREE.Mesh(posters, paper)
  sheets.name = 'Strike bills'
  return { sheets, strips, rods }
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

function lettering(ctx, text, middle, tall, brush, rng) {
  const unit = tall / 6
  const span = letter => letter === 'I' ? 2 : 5.3
  const units = [...text].reduce((n, letter) => n + span(letter), 0) - 1.3
  const step = Math.min(unit * 1.15, W * .86 / units)
  let x = (W - units * step) / 2
  const top = middle - tall / 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const letter of text) {
    const lean = (rng() - .5) * .05, drop = (rng() - .5) * brush * .3, grow = .96 + rng() * .07
    for (const stroke of LETTERS[letter] ?? []) {
      const points = stroke.split(' ').map(pair => {
        const [a, b] = pair.split(',').map(Number)
        const across = (letter === 'I' ? a - 1.7 : a)
        return [x + across * step + (3 - b) * unit * lean + (rng() - .5) * 5, top + b * unit * grow + drop + (rng() - .5) * 5]
      })
      // A house-painter's brush: a solid middle and ragged bristles either side of it.
      const bristles = 12
      for (let n = 0; n <= bristles; n++) {
        const off = n === bristles ? 0 : (n / (bristles - 1) - .5) * brush
        ctx.lineWidth = n === bristles ? brush * .76 : 2 + rng() * brush * .16
        ctx.strokeStyle = 'rgba(' + [232 - rng() * 22 | 0, 223 - rng() * 22 | 0, 200 - rng() * 22 | 0] + ',' + (n === bristles ? .93 : .45 + rng() * .5) + ')'
        ctx.beginPath()
        points.forEach(([px, py], i) => {
          const jx = off * .9 + (rng() - .5) * 3, jy = off * .5 + (rng() - .5) * 3
          if (!i) ctx.moveTo(px + jx, py + jy)
          else ctx.lineTo(px + jx, py + jy)
        })
        ctx.stroke()
      }
      // Too much paint on the brush: it ran before it dried.
      if (rng() < .34) {
        const [px, py] = points.at(-1)
        ctx.strokeStyle = 'rgba(224,214,190,.75)'
        ctx.lineWidth = 2 + rng() * 3.5
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + (rng() - .5) * 4, py + 20 + rng() * 90)
        ctx.stroke()
      }
    }
    x += span(letter) * step
  }
}

function paintBanner(ctx) {
  const rng = random(1947), mx = W / WIDE, my = H / DROP
  // Sheets from different beds, dyed in different baths.
  const across = [0, ...SEAMS, WIDE], down = [0, ...JOINS, DROP]
  for (let i = 0; i + 1 < across.length; i++) for (let j = 0; j + 1 < down.length; j++) {
    const shade = .84 + rng() * .3, brown = rng() < .16 ? 1 : 0
    const colour = [160 * shade - brown * 34, 28 * shade + brown * 8, 16 * shade + brown * 6]
    ctx.fillStyle = 'rgb(' + colour.map(c => Math.round(c)) + ')'
    ctx.fillRect(across[i] * mx - 1, down[j] * my - 1, (across[i + 1] - across[i]) * mx + 2, (down[j + 1] - down[j]) * my + 2)
  }
  const blot = (x, y, r, colour) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r)
    fill.addColorStop(0, colour)
    fill.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'))
    ctx.fillStyle = fill
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 320; i++) blot(rng() * W, rng() * H, 14 + rng() ** 2 * 110, rng() < .62 ? 'rgba(34,2,2,.17)' : 'rgba(210,80,52,.09)')
  // Patches sewn over holes.
  for (let i = 0; i < 5; i++) {
    const x = rng() * (W - 130), y = 60 + rng() * (H - 200), w = 40 + rng() * 80, h = 36 + rng() * 70
    ctx.fillStyle = rng() < .5 ? 'rgb(120,28,18)' : 'rgb(104,22,24)'
    ctx.fillRect(x, y, w, h)
    ctx.setLineDash([7, 6])
    ctx.strokeStyle = 'rgba(214,190,160,.45)'
    ctx.lineWidth = 2
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8)
    ctx.setLineDash([])
  }
  // The words, on their own layer so that they wear without wearing the cloth.
  const layer = canvas(W, H), paint = layer.getContext('2d')
  for (const [text, depth, tall, brush] of /** @type {const} */ ([['BLACK', 1.95, 1.7, 30], ['WATER', 4.3, 1.7, 30], ['STAYS', 7.15, 1.7, 30], ['OUT', 10.6, 3.1, 56]])) {
    lettering(paint, text, depth * my, tall * my, brush, rng)
  }
  paint.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 4200; i++) {
    paint.fillStyle = 'rgba(0,0,0,' + (.3 + rng() * .6) + ')'
    paint.fillRect(rng() * W, rng() * H, 1 + rng() * 4, 1 + rng() * 8)
  }
  for (let i = 0; i < 130; i++) {
    const x = rng() * W, y = rng() * H, r = 10 + rng() * 44
    const fill = paint.createRadialGradient(x, y, 0, x, y, r)
    fill.addColorStop(0, 'rgba(0,0,0,' + (.2 + rng() * .42) + ')')
    fill.addColorStop(1, 'rgba(0,0,0,0)')
    paint.fillStyle = fill
    paint.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // Where it lay folded the paint cracked off.
  for (const y of [2.2, 4.4, 6.6, 8.8, 11]) {
    paint.fillStyle = 'rgba(0,0,0,.55)'
    for (let x = 0; x < W; x += 3) if (rng() < .7) paint.fillRect(x, y * my + (rng() - .5) * 5, 3, 1 + rng() * 2)
  }
  ctx.drawImage(layer, 0, 0)
  // Seams: the overlap casts a line, its edge catches light, the stitches show.
  const seam = (x0, y0, x1, y1) => {
    const nx = y0 === y1 ? 0 : 1, ny = 1 - nx
    for (const [off, width, colour] of /** @type {const} */ ([[-4, 6, 'rgba(24,0,0,.5)'], [2, 3, 'rgba(235,130,96,.3)'], [7, 3, 'rgba(24,0,0,.25)']])) {
      ctx.strokeStyle = colour
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x0 + nx * off, y0 + ny * off)
      ctx.quadraticCurveTo((x0 + x1) / 2 + nx * (off + 5), (y0 + y1) / 2 + ny * (off + 5), x1 + nx * off, y1 + ny * off)
      ctx.stroke()
    }
    ctx.setLineDash([9, 7])
    ctx.strokeStyle = 'rgba(218,196,168,.3)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(x0 - nx, y0 - ny)
    ctx.lineTo(x1 - nx, y1 - ny)
    ctx.stroke()
    ctx.setLineDash([])
  }
  for (const x of SEAMS) seam(x * mx, 0, x * mx, H)
  for (const y of JOINS) seam(0, y * my, W, y * my)
  // Water: runs from the top, tide marks where it stood, the soaked heavy foot.
  for (let i = 0; i < 190; i++) {
    const x = rng() * W, y = rng() * H * .75, length = 60 + rng() * 520
    const run = ctx.createLinearGradient(0, y, 0, y + length)
    run.addColorStop(0, 'rgba(24,0,0,0)')
    run.addColorStop(.7, 'rgba(24,0,0,' + (.12 + rng() * .24) + ')')
    run.addColorStop(1, 'rgba(24,0,0,0)')
    ctx.fillStyle = run
    ctx.fillRect(x, y, 2 + rng() ** 3 * 18, length)
  }
  for (let i = 0; i < 18; i++) {
    const x = rng() * W, y = H * .35 + rng() * H * .65, r = 24 + rng() * 90
    ctx.strokeStyle = rng() < .5 ? 'rgba(20,4,0,.28)' : 'rgba(200,150,116,.16)'
    ctx.lineWidth = 1.5 + rng() * 2
    ctx.beginPath()
    for (let k = 0; k <= 24; k++) {
      const a = k / 24 * Math.PI * 2, wob = .7 + rng() * .5
      const px = x + Math.cos(a) * r * wob, py = y + Math.sin(a) * r * .55 * wob
      if (k) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    }
    ctx.stroke()
  }
  const foot = ctx.createLinearGradient(0, H * .78, 0, H)
  foot.addColorStop(0, 'rgba(16,0,2,0)')
  foot.addColorStop(1, 'rgba(16,0,2,.55)')
  ctx.fillStyle = foot
  ctx.fillRect(0, H * .78, W, H * .22)
  // Coal smoke and hands at the top and the sides, where it was hauled about.
  for (let i = 0; i < 40; i++) blot(rng() * W, rng() * 70, 20 + rng() * 60, 'rgba(8,4,2,.3)')
  for (const x of [0, W]) for (let i = 0; i < 34; i++) blot(x + (rng() - .5) * 60, rng() * H, 20 + rng() * 60, 'rgba(10,4,2,.26)')
  // Doubled hems all round, and the eyelets the ties go through.
  ctx.fillStyle = 'rgba(22,0,0,.4)'
  for (const [x, y, w, h] of [[0, 0, W, 22], [0, H - 30, W, 30], [0, 0, 16, H], [W - 16, 0, 16, H]]) ctx.fillRect(x, y, w, h)
  ctx.setLineDash([10, 8])
  ctx.strokeStyle = 'rgba(214,188,160,.34)'
  ctx.lineWidth = 2
  ctx.strokeRect(11, 17, W - 22, H - 40)
  ctx.setLineDash([])
  for (let i = 0; i < TIES; i++) {
    const x = Math.max(13, Math.min(W - 13, i / (TIES - 1) * W))
    blot(x, 16, 28, 'rgba(34,14,4,.6)')
    ctx.strokeStyle = 'rgb(70,54,40)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(x, 12, 7, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function painted() {
  if (typeof document === 'undefined') return null
  const picture = canvas(W, H)
  paintBanner(picture.getContext('2d'))
  const map = new THREE.CanvasTexture(picture)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.repeat.set(WEAVE / WIDE, WEAVE / DROP)
  return map
}

// The unrolling and the wind, shared by the cloth and the water falling off it.
// cloth: u from the middle, depth below the top, kind, unused. unroll: 0 rolled, 1 hung, past 1 the jerk.
const wind = /* glsl */ `
  uniform float clothTime;
  uniform float unroll;
  // Moves p, the cloth at rest, and gives the slope of the wave (across, up) for the normal.
  vec3 clothMove(vec3 p, vec4 c, out vec2 slope) {
    float t = clothTime, d = c.y, low = d / ${DROP.toFixed(2)};
    // The torn strips on the walls stir out from their own wall. c: phase, how far down, 3, which way out.
    if (c.z > 2.5) {
      slope = vec2(0.);
      float stir = .07 * d * sqrt(d) * (.6 + .4 * sin(t * .53 + c.x)) * (1.3 + sin(t * 2.3 - d * 3. + c.x));
      return p + stir * vec3(cos(c.w), 0., sin(c.w));
    }
    float gust = .72 + .28 * sin(t * .37) * sin(t * .53 + 1.7);
    float kick = max(0., unroll - 1.);
    // Waves travel down it, deeper the lower; the flutter across it dies out above the pole.
    float a = d * .95 - t * 2.1, b = c.x * 1.9 + d * 1.3 - t * 3.2;
    float A = .4 * pow(low, 1.25) * gust, F = .12 * min(1., d / 3.) * max(0., 1. - low * low * low * low) * gust;
    // The pole is stiff: it swings, but its own shape and shading stay.
    slope = vec2(F * 1.9 * cos(b), -(A * .95 * cos(a) + F * 1.3 * cos(b))) * step(c.z, .5);
    float still = p.z;
    p.z += A * sin(a) + F * sin(b) + kick * 9. * low * low;
    // What has not dropped yet is wound up and falls with the hem.
    float out_ = ${DROP.toFixed(2)} * min(unroll, 1.);
    float left = d - out_;
    if (left > 0.) {
      float turn = left / ${ROLL.toFixed(2)};
      float r = ${ROLL.toFixed(2)} * (1. - .25 * min(1., turn / 40.));
      p.y += left - sin(turn) * r * step(c.z, .5);
      p.z = c.z > .5 ? still : ${BANNER.z.toFixed(2)} + (1. - cos(turn)) * r;
      slope = vec2(0.);
    }
    p.y -= kick * d * .5;
    return p;
  }
`

function clothMaterial(uniforms) {
  const map = painted()
  const material = new THREE.MeshStandardMaterial({
    name: 'Red cloth', map, color: map ? 0xffffff : 0xa01c10, normalMap: weave.normalMap,
    normalScale: new THREE.Vector2(.8, .8), roughness: .8, metalness: 0, side: THREE.DoubleSide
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
        vec3 clothAt = clothMove(position, cloth, clothSlope);
        objectNormal = normalize(objectNormal - vec3(clothSlope, 0.) * objectNormal.z);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = clothAt;\n vCloth = cloth;')
    // Light from behind comes through the dye: every lamp, the moon and the sky, never the paint.
    shader.fragmentShader = 'varying vec4 vCloth;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Painted on both sides: from the north the words read the right way round, dark against the
        // glow where the lamp comes through. The strips on the walls have a plain dull back.
        #ifdef USE_MAP
          if (!gl_FrontFacing && vCloth.z < .5) diffuseColor.rgb = texture2D(map, vec2(1. - vMapUv.x, vMapUv.y)).rgb;
        #endif
        if (!gl_FrontFacing && vCloth.z > 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.23, .012, .006), .7);
        if (abs(vCloth.z - 1.) < .5) diffuseColor.rgb = vec3(.045, .028, .016);`)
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
        roughnessFactor = clamp(roughnessFactor * mix(1., .5, smoothstep(${(DROP * .7).toFixed(2)}, ${DROP.toFixed(2)}, vCloth.y)), .12, 1.);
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
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', .08)
  return new THREE.TubeGeometry(curve, points.length * 8, radius, 5, false)
}

// The one lamp on it: a shaded depot floodlight on an arm from the corner of the next front, five
// metres short of the cloth. Its light is one of the night's two spare spots, so nothing recompiles.
export const FLOOD = { at: new THREE.Vector3(-7.45, 13.6, 4.1), aim: new THREE.Vector3(-4.7, 12.2, BANNER.z) }
const FOOT = new THREE.Vector3(-8.45, 14.05, 4.55) // where the arm is bolted on

function floodlamp() {
  const toward = FLOOD.aim.clone().sub(FLOOD.at).normalize(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), toward)
  const shade = new THREE.ConeGeometry(.34, .36, 14, 1, true).applyQuaternion(turn).translate(FLOOD.at.x, FLOOD.at.y, FLOOD.at.z)
  const cap = new THREE.SphereGeometry(.13, 10, 8).translate(FLOOD.at.x - toward.x * .18, FLOOD.at.y - toward.y * .18, FLOOD.at.z - toward.z * .18)
  const arm = tube([FOOT, new THREE.Vector3(-7.9, 14.15, 4.25), FLOOD.at.clone().addScaledVector(toward, -.2)], .035)
  const plate = new THREE.BoxGeometry(.3, .34, .08).translate(FOOT.x, FOOT.y, FOOT.z)
  // The lit glass inside the shade, brighter than white so that it blooms.
  const glass = new THREE.CircleGeometry(.24, 18).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toward))
    .translate(FLOOD.at.x + toward.x * .12, FLOOD.at.y + toward.y * .12, FLOOD.at.z + toward.z * .12)
  const lens = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5.2, 3) }))
  lens.name = 'Banner lamp'
  return { iron: [shade, cap, arm, plate], lens }
}

/** Held on every frame of this night: nights.js puts the spare lights out on each change.
 *  @param {THREE.SpotLight} spot */
function shine(spot) {
  spot.position.copy(FLOOD.at)
  spot.target.position.copy(FLOOD.aim)
  spot.color.set(0xffd29a)
  Object.assign(spot, { intensity: LUMENS, distance: 34, decay: 2, angle: .73, penumbra: .75 })
  spot.userData.beam = .2
}
const LUMENS = 420

// The wire between the two house fronts, the ties down to the banner, the iron it is made fast to.
function ropes(extra) {
  const list = [], v = (x, y) => new THREE.Vector3(x, y, BANNER.z), high = BANNER.top + .6
  const sag = x => high - .3 * (x < MIDDLE ? 1 - (MIDDLE - x) / (MIDDLE + 8.5) : 1 - (x - MIDDLE) / (8.5 - MIDDLE))
  list.push(tube([v(-8.5, high), v(BANNER.left + .05, sag(BANNER.left + .05)), v(MIDDLE, sag(MIDDLE)), v(BANNER.right, sag(BANNER.right)), v(8.5, high)], .035))
  for (let i = 0; i < TIES; i++) {
    const x = BANNER.left + .05 + i * (WIDE - .1) / (TIES - 1)
    list.push(tube([v(x, sag(x)), v(x, BANNER.top - .02)], .018))
  }
  list.push(tube([v(BANNER.left, BANNER.top + .03), v(MIDDLE, BANNER.top), v(BANNER.right, BANNER.top + .03)], .06))
  for (const x of [-8.46, 8.46]) list.push(new THREE.BoxGeometry(.08, .3, .3).translate(x, high, BANNER.z))
  return join([...list, ...extra])
}

// Water running off the hem and the lower sides: a few thin drips, unevenly spaced, where the folds
// gather it. Each swells slowly on the edge, then lets go.
function water(uniforms) {
  const position = [], cloth = [], drop = [], point = new THREE.Vector3(), rng = random(88)
  // Eleven places along the foot and three up the sides, one to four drops to a place.
  for (let n = 0; n < 14; n++) {
    let u = rng() * WIDE, d = DROP
    if (n < 2) u = SEAMS[Math.floor(rng() * SEAMS.length)]
    if (n > 10) u = rng() < .5 ? 0 : WIDE, d = DROP * (.6 + rng() * .4)
    for (let k = Math.floor(rng() * 4); k >= 0; k--) {
      rest(Math.min(WIDE, Math.max(0, u + (rng() - .5) * .07)), d, point)
      const seed = rng(), rate = .22 + rng() * .38
      for (const end of [0, 1]) {
        position.push(point.x, point.y - (d === DROP ? .1 : 0), point.z)
        cloth.push(u - WIDE / 2, d, 0, 0)
        drop.push(seed, rate, end)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4))
  geometry.setAttribute('drop', new THREE.Float32BufferAttribute(drop, 3))
  const material = new THREE.LineBasicMaterial({ color: 0x8b95a6, transparent: true, opacity: .32, depthWrite: false })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec4 cloth;\nattribute vec3 drop;\n' + wind + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 unused;
        float life = fract(clothTime * drop.y + drop.x);
        // A bead swells on the hem, then lets go and falls.
        float fall = max(0., life - .45) / drop.y;
        transformed = clothMove(position, cloth, unused);
        transformed.y -= 4.9 * fall * fall + drop.z * (.03 + .3 * fall);`)
  }
  material.customProgramCacheKey = () => 'cloth-water'
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false
  return lines
}

// The drop: 0.8 s, past its length and back.
const unrolled = t => t <= 0 ? .01 : t < .55 ? .01 + .99 * (t / .55) ** 2
  : 1 + .055 * Math.sin((t - .55) * 12) * Math.exp(-(t - .55) * 5)

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const uniforms = { clothTime: { value: 0 }, unroll: { value: 1 } }
  const { sheets, strips, rods } = streets()
  const cloth = new THREE.Mesh(banner(strips), clothMaterial(uniforms))
  cloth.name = 'Red cloth'
  cloth.frustumCulled = false
  const lamp = floodlamp()
  const hemp = new THREE.Mesh(ropes([...rods, ...lamp.iron]), new THREE.MeshStandardMaterial({ name: 'Banner rope', color: 0x2b2117, roughness: .95 }))
  hemp.name = 'Banner ropes'
  group.add(cloth, hemp, water(uniforms), sheets, lamp.lens)
  // The strikers let it go as a round begins. Between matches it hangs.
  let round = null, since = 0
  return {
    group,
    update(time, game) {
      uniforms.clothTime.value = time % 600
      if (ctx.lights?.spot2) shine(ctx.lights.spot2)
      if (!game) round = null
      else if (game.round !== round) { round = game.round; since = time }
      // Held for a moment, so that the eye is on the street when it falls.
      uniforms.unroll.value = round === null ? 1 : unrolled(time - since - .7)
    }
  }
}
