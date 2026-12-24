import * as THREE from 'three'

// All the local lettering and illustrations share a single, offline texture atlas.
// Each tile has a bleed margin so distant mipmaps don't pick up a neighbour's ink.
const ink = '#123443'
const cream = '#fff1cf'
const brass = '#ffc065'
const teal = '#167b80'
const ice = '#84f9ec'
const orange = '#ee5535'
const TAU = 2 * Math.PI
type Rect = [number, number, number, number]
type Context = CanvasRenderingContext2D

const banners = {
  market: ['PUBLIC MARKET', orange, cream],
  archive: ['THE ARCHIVE', ink, brass],
  transit: ['MERIDIAN LINE', teal, cream],
  ferry: ['FERRY TERMINAL', ink, ice],
  fish: ['FRESH CATCH', teal, cream],
  fruit: ['SUN FRUIT', orange, cream],
  records: ['FIELD RECORDS', ink, brass],
  freight: ['BAY FREIGHT', '#304854', cream],
  north: ['NORTH GATE', ink, cream],
  coffee: ['CLOUD COFFEE', '#8c3e36', cream],
  departure: ['PIER    07', teal, ice],
  reading: ['READING ROOM', '#214750', cream],
} as const

type Banner = keyof typeof banners
type ImageKey = Banner | 'tower' | 'poster' | 'mountain' | 'orbits' | 'clock' | 'books' | 'wave' | 'directory'
type Point = [number, number]

function polygon(ctx: Context, fill: string, ...points: Point[]) {
  ctx.fillStyle = fill
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function circle(ctx: Context, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function type(ctx: Context, text: string, x: number, y: number, size: number, color: string, width: number) {
  ctx.font = `900 ${size}px "Arial Black", "Helvetica Neue", sans-serif`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y, width)
}

function mountain(ctx: Context, w: number, height: number) {
  const h = height / 1024
  ctx.save()
  ctx.scale(w / 512, h)
  ctx.fillStyle = '#236877'
  ctx.fillRect(0, 0, 512, 1024)
  circle(ctx, 268, 426, 171, brass)
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#d66542'
    ctx.fillRect(0, 437 + i * 24, 512, 6 + i * 2)
  }
  polygon(ctx, '#1d535d', [0, 542], [96, 426], [218, 552], [360, 430], [512, 527], [512, 1024], [0, 1024])
  polygon(ctx, ink, [0, 684], [114, 593], [288, 371], [512, 642], [512, 1024], [0, 1024])
  polygon(ctx, cream, [174, 517], [288, 371], [407, 515], [315, 462], [280, 478], [264, 450])
  polygon(ctx, teal, [0, 764], [0, 687], [512, 644], [512, 1024], [0, 1024])
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? brass : cream
    ctx.fillRect(238 - 50 * Math.sin(i * 0.84), 692 + i * 12, 52 + i * 6, 4)
  }
  ctx.restore()
}

function renderPoster(ctx: Context, key: ImageKey) {
  if (key === 'tower') {
    ctx.fillStyle = orange
    ctx.fillRect(0, 0, 512, 1024)
    ctx.strokeStyle = brass
    ctx.lineWidth = 9
    ctx.strokeRect(19, 20, 474, 984)
    for (let i = 0; i < 4; i++) type(ctx, 'TIDE'[i], 256, 165 + 237 * i, 234, cream, 410)
  } else if (key === 'poster') {
    mountain(ctx, 512, 1024)
    type(ctx, 'THE SOUND', 256, 115, 83, cream, 440)
    type(ctx, 'T H E   E V E N I N G   L I N E', 256, 195, 25, cream, 444)
    type(ctx, '07', 256, 900, 121, cream, 400)
  } else if (key === 'orbits') {
    ctx.fillStyle = '#482835'
    ctx.fillRect(0, 0, 512, 1024)
    for (let i = 0; i < 11; i++) {
      ctx.strokeStyle = i < 5 ? brass : '#fb7550'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.ellipse(255, 486, 209, 300 - i * 21, -0.45, 0, TAU)
      ctx.stroke()
    }
    circle(ctx, 266, 470, 108, orange)
    circle(ctx, 127, 537, 28, cream)
    type(ctx, 'ORBITAL', 256, 111, 88, cream, 420)
    type(ctx, 'R A D I O   C L U B', 256, 848, 39, brass, 430)
    type(ctx, '87.3    /    FM', 256, 923, 42, cream, 437)
  } else {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 512, 1024)
    type(ctx, 'LINE  A', 256, 100, 90, cream, 446)
    const stops = ['NORTH GATE', 'PIER  07', 'ARCHIVE', 'MARKET', 'ARRIVAL PLAZA']
    ctx.fillStyle = ice
    ctx.fillRect(71, 244, 10, 632)
    stops.forEach((stop, index) => {
      const y = 244 + index * 158
      circle(ctx, 76, y, 27, ice)
      circle(ctx, 76, y, 15, ink)
      type(ctx, stop, 286, y, 47, cream, 311)
    })
  }
}

function renderClock(ctx: Context) {
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 512, 512)
  circle(ctx, 256, 256, 251, brass)
  circle(ctx, 256, 256, 241, ink)
  circle(ctx, 256, 256, 228, cream)
  ctx.translate(256, 256)
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = ink
    ctx.fillRect(i % 5 ? -2 : -5, -213, i % 5 ? 4 : 10, i % 5 ? 13 : 38)
    ctx.rotate(TAU / 60)
  }
  // A discreet reference to the anomalous hour on the old tide clock.
  type(ctx, 'XIII', 0, 91, 51, orange, 104)
  ctx.rotate(-1.15)
  ctx.fillRect(-10, -121, 20, 139)
  ctx.rotate(2.0)
  ctx.fillRect(-6, -175, 12, 188)
  circle(ctx, 0, 0, 17, orange)
}

function renderBooks(ctx: Context) {
  ctx.fillStyle = '#281d24'
  ctx.fillRect(0, 0, 512, 512)
  const colors = ['#4e7f7a', '#a85e40', '#d49a65', '#c8bba7', '#314f67', '#984d41', '#1f5d5e']
  let seed = 3104
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let r = 1; r <= 5; r++) {
    let x = 5
    const bottom = r * 102 - 5
    while (x < 505) {
      const w = 10 + Math.floor(next() * 20)
      const h = 54 + Math.floor(next() * 32)
      ctx.fillStyle = colors[Math.floor(next() * colors.length)]
      ctx.fillRect(x, bottom - h, w, h)
      ctx.fillStyle = '#fbce86'
      for (const yy of [bottom - h + 7, bottom - 11, bottom - 7]) ctx.fillRect(x + 2, yy, w - 4, 2)
      x += w + 3
    }
    ctx.fillStyle = '#79513c'
    ctx.fillRect(0, bottom, 512, 6)
  }
}

function paint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('The district artwork requires Canvas 2D.')
  const tiles = new Map<ImageKey, Rect>()
  const draw = (key: ImageKey, rect: Rect, fn: () => void) => {
    const [x, y, w, h] = rect
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.translate(x, y)
    fn()
    ctx.restore()
    tiles.set(key, rect)
  }
  ;(Object.keys(banners) as Banner[]).forEach((key, i) => {
    const [text, bg, fg] = banners[key]
    draw(key, [i % 4 * 512, Math.floor(i / 4) * 160, 512, 160], () => {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 512, 160)
      ctx.fillStyle = fg
      ctx.fillRect(24, 18, 464, 4)
      ctx.fillRect(24, 138, 464, 4)
      type(ctx, text, 256, 84, 77, fg, 458)
    })
  })
  const posters: ImageKey[] = ['tower', 'poster', 'orbits', 'directory']
  posters.forEach((key, i) => draw(key, [i * 512, 488, 512, 1024], () => renderPoster(ctx, key)))
  draw('clock', [0, 1536, 512, 512], () => renderClock(ctx))
  draw('books', [512, 1536, 512, 512], () => renderBooks(ctx))
  draw('mountain', [1024, 1536, 512, 512], () => mountain(ctx, 512, 512))
  draw('wave', [1536, 1536, 512, 512], () => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 512, 512)
    circle(ctx, 254, 207, 131, orange)
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = ink
      ctx.fillRect(0, 251 + 36 * row, 512, 36)
      ctx.strokeStyle = row % 2 ? teal : ice
      ctx.lineWidth = 10
      ctx.beginPath()
      for (let x = 10; x < 508; x++) ctx.lineTo(x, 269 + 36 * row + 13 * Math.sin(x / 35))
      ctx.stroke()
    }
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, tiles }
}

/** A single mesh for all the art, with individual UV windows into the atlas. */
export function districtArt() {
  const positions: number[] = []
  const uvs: number[] = []
  const { texture, tiles } = paint()
  const panel = (key: ImageKey, x: number, y: number, z: number, width: number, height: number, yaw = 0) => {
    const tile = tiles.get(key)
    if (!tile) throw new Error(`Missing atlas tile: ${key}`)
    const [u, v, w, h] = tile
    const dx = Math.cos(yaw) * width
    const dz = -Math.sin(yaw) * width
    for (const index of [0, 1, 2, 2, 1, 3]) {
      const across = index % 2
      const up = index >> 1
      positions.push(x + (across - 0.5) * dx, y + (up - 0.5) * height, z + (across - 0.5) * dz)
      uvs.push((u + 4 + (w - 8) * across) / 2048, 1 - (v + 4 + (h - 8) * (1 - up)) / 2048)
    }
  }
  function finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture }))
    mesh.name = 'Waterfront / illustrated signs'
    return mesh
  }
  return { panel, finish }
}
