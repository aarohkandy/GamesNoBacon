import type { Pos, World } from './world'

type Point = { x: number; z: number }
type Position = Point & { yaw: number }
type Destination = (Point & { label: string }) | null
type Area = { x: number; z: number; width: number; depth: number }
type Canvas = CanvasRenderingContext2D
type Terrain = Pick<World, 'floors' | 'solids' | 'ramps'>
type Bounds = { l: number; t: number; w: number; h: number }

const ink = '#081a23', paper = '#fff9e8', mint = '#9ff6dc', amber = '#ffbf75'
const sea = '#0a2430', rule = '#33565f', muted = '#95b8be'
const tau = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const degrees = (radians: number) => (Math.round(360 * radians / tau) % 360 + 360) % 360
const compass = (bearing: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8]

function type(c: Canvas, size: number, mono = false) {
  c.font = mono ? `500 ${size}px "IBM Plex Mono", monospace` : `600 ${size}px "Space Grotesk", sans-serif`
}

function line(c: Canvas, x: number, y: number, xx: number, yy: number, color: string, width = 1) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(xx, yy)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function ring(c: Canvas, x: number, y: number, radius: number, color: string, width = 1) {
  c.beginPath()
  c.arc(x, y, radius, 0, tau)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function glyph(c: Canvas, symbol: 'player' | 'goal' | 'secret' | 'ramp', x: number, y: number, r: number, rotation = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(rotation)
  c.scale(r, r)
  c.lineJoin = 'round'
  c.fillStyle = ink
  c.lineWidth = 1.7 / r
  if (symbol === 'goal') {
    c.rotate(Math.PI / 4)
    c.fillRect(-.72, -.72, 1.44, 1.44)
    c.strokeStyle = amber
    c.strokeRect(-.72, -.72, 1.44, 1.44)
    c.fillStyle = amber
    c.fillRect(-.33, -.33, .66, .66)
  } else if (symbol === 'player') {
    c.beginPath()
    c.moveTo(0, -1.2)
    c.lineTo(.83, .82)
    c.lineTo(0, .47)
    c.lineTo(-.83, .82)
    c.closePath()
    c.strokeStyle = ink
    c.lineWidth = 4 / r
    c.stroke()
    c.fillStyle = mint
    c.fill()
  } else if (symbol === 'secret') {
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = tau * i / 8
      const len = i % 2 ? .36 : 1
      c.lineTo(Math.cos(a) * len, Math.sin(a) * len)
    }
    c.closePath()
    c.lineWidth = 3 / r
    c.strokeStyle = ink
    c.stroke()
    c.fillStyle = paper
    c.fill()
  } else {
    for (const dx of [-.7, 0, .7]) {
      c.beginPath()
      c.moveTo(dx - .22, -.54)
      c.lineTo(dx + .22, 0)
      c.lineTo(dx - .22, .54)
      c.strokeStyle = mint
      c.stroke()
    }
  }
  c.restore()
}

function compassRose(c: Canvas, x: number, y: number, r: number, yaw: number) {
  c.save()
  c.translate(x, y)
  ring(c, 0, 0, r, rule)
  ring(c, 0, 0, r * .68, '#25454f')
  for (let i = 0; i < 72; i++) {
    line(c, 0, -r + 1, 0, -r + (i % 9 ? 4 : 9), i % 9 ? rule : muted)
    c.rotate(tau / 72)
  }
  type(c, 11, true)
  c.textAlign = 'center'
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i ? muted : paper
    c.fillText('NESW'[i], (r + 13) * Math.sin(i * tau / 4), -(r + 13) * Math.cos(i * tau / 4))
  }
  c.rotate(-yaw)
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, r - 9, -1.97, -1.17)
  c.fillStyle = '#9ff6dc29'
  c.fill()
  line(c, 0, 0, 0, -r + 4, mint, 1.5)
  glyph(c, 'player', 0, 0, 10)
  c.restore()
}

// A north-up chart. World geometry supplies the coast and walls, while the
// hand-placed labels, grade arrows and routes follow the level's landmarks.
export class Chart {
  private readonly container = document.createElement('div')
  private readonly canvas = document.createElement('canvas')
  private readonly close = document.createElement('button')
  private readonly world?: Terrain
  private current?: { player: Position; objective: Destination; found: Point[]; route: readonly Pos[] }
  private signature = ''

  constructor(onClose: () => void, world?: Terrain) {
    this.world = world
    this.container.style.cssText = 'position:fixed;inset:0;z-index:4;display:none;background:#06151ee8;cursor:default;isolation:isolate;'
    this.container.setAttribute('role', 'dialog')
    this.container.setAttribute('aria-modal', 'true')
    this.container.setAttribute('aria-label', 'Port Meridian chart')
    this.canvas.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%;'
    this.close.type = 'button'
    this.close.setAttribute('aria-label', 'Close chart')
    this.close.style.cssText = 'position:absolute;min-height:36px;padding:0 14px;color:#fff9e8;background:#102e38;border:1px solid #52757a;border-radius:3px;font:500 12px "IBM Plex Mono",monospace;cursor:pointer;letter-spacing:.05em;'
    this.close.addEventListener('click', onClose)
    this.close.addEventListener('mouseenter', () => { this.close.style.background = '#27525a' })
    this.close.addEventListener('mouseleave', () => { this.close.style.background = '#102e38' })
    this.container.append(this.canvas, this.close)
    document.body.append(this.container)
    window.addEventListener('resize', () => this.draw())
    void document.fonts.ready.then(() => this.draw())
  }

  show(player: Position, objective: Destination, found: Point[], route: readonly Pos[] = []) {
    const signature = [player.x, player.z, player.yaw, objective?.x, objective?.z, objective?.label, found.length, route.length, route[0]?.x, route[0]?.z].join('|')
    if (this.current && this.signature === signature) return
    this.signature = signature
    this.current = { player, objective, found, route }
    this.container.style.display = 'block'
    this.draw()
  }

  hide() {
    this.current = undefined
    this.container.style.display = 'none'
  }

  private draw() {
    if (!this.current) return
    const { player, objective, found, route } = this.current
    const w = this.container.clientWidth, h = this.container.clientHeight
    if (!w || !h) return
    const dpr = Math.min(window.devicePixelRatio, 2)
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    const c = this.canvas.getContext('2d')
    if (!c) throw new Error('Unable to open chart canvas')
    c.scale(dpr, dpr)
    c.textBaseline = 'middle'
    const wide = w >= 900 && w / h > 1.44 && h >= 490
    const inset = clamp(Math.min(w, h) * .039, 12, 52)
    const head = clamp(h * .092, h < 450 ? 47 : 59, 92)
    const foot = clamp(h * .07, 36, 66)
    const side = wide ? clamp(w * .22, 240, 360) : 0
    const summary = wide ? 0 : h < 480 ? 33 : 58
    const bounds = { l: inset, t: inset + head, w: w - 2 * inset - side, h: h - 2 * inset - head - foot - summary }
    const titleSize = clamp(Math.min(head * .53, w / 12.3), 18, 47)
    const top = inset + head * .37
    this.close.textContent = w < 540 ? '×' : 'CLOSE   ×'
    this.close.style.top = `${Math.max(4, top - 18)}px`
    this.close.style.right = `${inset}px`
    c.fillStyle = paper
    type(c, titleSize)
    c.fillText('Port Meridian', inset, top)
    if (w >= 570) {
      const end = inset + c.measureText('Port Meridian').width + 23
      line(c, end, top - 10, end, top + 10, rule)
      type(c, 11, true)
      c.fillStyle = mint
      c.fillText('DISTRICT CHART', end + 21, top + 1)
    }

    const bearing = degrees(-player.yaw)
    const distance = objective ? Math.round(Math.hypot(objective.x - player.x, objective.z - player.z)) : 0
    const course = objective && distance > 0 ? degrees(Math.atan2(objective.x - player.x, player.z - objective.z)) : 0
    const details = !objective ? 'Free exploration' : distance ? `${distance} m  ·  ${compass(course)}` : 'Here'
    this.canvas.setAttribute('aria-label', `Facing ${compass(bearing)}. ${objective?.label || ''} ${details}. ${found.length} discoveries.`)
    this.drawMap(c, bounds, player, objective, found, route)
    const px = bounds.l + bounds.w + (wide ? inset : 0)
    const py = bounds.t + bounds.h
    if (wide) {
      const avail = side - inset
      const small = bounds.h < 490
      const cy = bounds.t + bounds.h * .68
      const cx = px + avail / 2
      const radius = clamp(bounds.h * .12, 40, Math.min(avail * .32, 78))
      type(c, 11, true)
      c.fillStyle = objective ? amber : mint
      c.fillText(objective ? 'CURRENT OBJECTIVE' : 'EXPLORE', px, bounds.t + 12)
      type(c, clamp(avail * .11, 20, 30))
      c.fillStyle = paper
      const words = (objective?.label || 'Port Meridian').split(' ')
      let row = '', ny = bounds.t + (small ? 45 : 57)
      for (const word of words) {
        if (row && c.measureText(row + ' ' + word).width > avail) {
          c.fillText(row, px, ny, avail)
          ny += small ? 24 : 32
          row = ''
        }
        row = (row + ' ' + word).trim()
      }
      c.fillText(row, px, ny, avail)
      type(c, 14, true)
      c.fillStyle = muted
      c.fillText(details, px, ny + (small ? 30 : 41))
      if (objective && route.length && ny + 84 < bounds.t + bounds.h * .39) {
        const walk = route.reduce((total, p, i) => {
          const prev = route[i - 1] ?? player
          return total + Math.hypot(p.x - prev.x, p.z - prev.z)
        }, 0)
        c.setLineDash([4, 4])
        line(c, px, ny + 73, px + 22, ny + 73, amber, 2)
        c.setLineDash([])
        type(c, 12, true)
        c.fillStyle = paper
        c.fillText(`${Math.round(walk)} m on foot`, px + 30, ny + 73)
      }
      line(c, px, bounds.t + bounds.h * .39, px + avail, bounds.t + bounds.h * .39, rule)
      compassRose(c, cx, cy, radius, player.yaw)
      c.textAlign = 'center'
      type(c, 12, true)
      c.fillStyle = mint
      c.fillText(`HEADING  ${String(bearing).padStart(3, '0')}°  ${compass(bearing)}`, cx, py - 13)
      c.textAlign = 'left'
    } else {
      const sy = py + summary * .55
      if (objective) glyph(c, 'goal', inset + 8, sy, 7)
      type(c, w < 480 ? 12 : 16)
      c.fillStyle = paper
      c.fillText(objective?.label || 'Free exploration', inset + (objective ? 24 : 0), sy, w - 2 * inset - 120)
      type(c, 12, true)
      c.textAlign = 'right'
      c.fillStyle = mint
      c.fillText(objective ? details : `${bearing}°  ${compass(bearing)}`, w - inset, sy)
      c.textAlign = 'left'
    }

    const ly = py + summary + foot * .59
    const legend = [['player', 'You'], ['goal', 'Objective'], ['ramp', 'Ramp'], ['secret', `Found  ${found.length}`]] as const
    let lx = inset + 8
    const size = clamp((w - 2 * inset) / 30, 8, 13)
    type(c, size)
    const spacing = clamp(w * .043, 12, 48)
    for (const [symbol, label] of legend) {
      glyph(c, symbol, lx, ly, size * .6)
      c.fillStyle = paper
      c.fillText(label, lx + size * 1.18, ly)
      lx += size * 1.8 + c.measureText(label).width + spacing
    }
    if (w - inset - lx > 160) {
      type(c, 11, true)
      c.textAlign = 'right'
      c.fillStyle = muted
      c.fillText('M  /  ESC   RETURN', w - inset, ly)
    }
  }

  private drawMap(c: Canvas, b: Bounds, player: Position, target: Destination, found: Point[], route: readonly Pos[]) {
    c.save()
    c.beginPath()
    c.rect(b.l, b.t, b.w, b.h)
    c.clip()
    c.fillStyle = sea
    c.fillRect(b.l, b.t, b.w, b.h)
    const s = Math.max(.25, Math.min(b.w / 218, b.h / 164))
    const X = (x: number) => b.l + b.w / 2 + x * s
    const Y = (z: number) => b.t + b.h / 2 + (z + 26) * s
    const sx = b.w / (2 * s), sz = b.h / (2 * s)
    const textSize = clamp(3.6 * s, 9, 17)
    // Bathymetric contours on the west side of the seawall.
    for (let i = 0; i < 36; i++) {
      c.beginPath()
      for (let z = -26 - sz; z < -24 + sz; z++) {
        const x = -49 - i * 4.7 - Math.sin(z * .05 + i * .13) * 6 - Math.cos(z * .091 + i * .14) * 2.7
        c.lineTo(X(x), Y(z))
      }
      c.strokeStyle = i % 4 === 0 ? '#18404c' : '#11333e'
      c.lineWidth = 1
      c.stroke()
    }
    for (let x = -Math.floor(sx / 20) * 20; x < sx; x += 20) {
      line(c, X(x), b.t, X(x), b.t + b.h, '#173d47')
    }
    for (let z = -Math.floor((sz + 26) / 20) * 20; z < sz - 26; z += 20) {
      line(c, b.l, Y(z), b.l + b.w, Y(z), '#173d47')
    }
    const areas: Area[] = this.world?.floors.length ? this.world.floors : [
      { x: 0, z: -26, width: 88, depth: 148 }, { x: 80, z: -48, width: 36, depth: 84 },
      { x: -65, z: -74, width: 14, depth: 40 }, { x: -51, z: -74, width: 14, depth: 9 },
      { x: -50, z: -14, width: 12, depth: 7 }, { x: -66, z: -14.75, width: 20, depth: 20.5 },
      { x: -62, z: -32, width: 6, depth: 15 }, { x: -64, z: 6, width: 6, depth: 21 },
      { x: -71, z: 23, width: 54, depth: 6 }, { x: -69.5, z: 23, width: 17, depth: 14 },
      { x: -93, z: 23, width: 10, depth: 14 }, { x: 56, z: -48, width: 12, depth: 12 },
    ]
    c.beginPath()
    for (const a of areas) c.rect(X(a.x - a.width / 2), Y(a.z - a.depth / 2), a.width * s, a.depth * s)
    c.strokeStyle = '#78b5b3'
    c.lineWidth = 2.4
    c.stroke()
    c.fillStyle = '#21515a'
    c.fill()
    c.fillStyle = '#306269'
    c.fillRect(X(62), Y(-90), 36 * s, 84 * s)
    c.fillStyle = '#437175'
    c.fillRect(X(-4), Y(-98), 8 * s, 145 * s)
    c.fillRect(X(-37), Y(-96), 6 * s, 138 * s)
    const slopes = this.world?.ramps ?? [
      { x: 50, z: -20, width: 24, depth: 7.2, dx: 24, dz: 0, rise: 8 },
      { x: 50, z: -76, width: 24, depth: 7.2, dx: 24, dz: 0, rise: 8 },
      { x: -83, z: 23, width: 10, depth: 6, dx: -10, dz: 0, rise: 3 },
      { x: 56, z: -60, width: 12, depth: 12, dx: 0, dz: 12, rise: 4 },
      { x: 56, z: -36, width: 12, depth: 12, dx: 0, dz: -12, rise: 4 },
    ]
    for (const a of slopes) {
      c.fillRect(X(a.x - a.width / 2), Y(a.z - a.depth / 2), a.width * s, a.depth * s)
      glyph(c, 'ramp', X(a.x), Y(a.z), 2.8 * s, Math.atan2(a.dz, a.dx) + (a.rise < 0 ? Math.PI : 0))
    }
    // Actual collision footprints keep narrow lanes and interior doors visible.
    c.fillStyle = '#0f303c'
    for (const wall of this.world?.solids || []) {
      if (wall.top - wall.bottom < .5 || wall.width + wall.depth < 1.3) continue
      const width = Math.max(1, wall.width * s), height = Math.max(1, wall.depth * s)
      c.fillRect(X(wall.x) - width / 2, Y(wall.z) - height / 2, width, height)
    }
    // Wheel spokes and beacon radii are chart symbols, not collision radii.
    ring(c, X(-70), Y(-43), s * 8, '#50878c')
    ring(c, X(-70), Y(-43), s * 7, '#50878c')
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12
      line(c, X(-70), Y(-43), X(-70 + Math.cos(a) * 7), Y(-43 + Math.sin(a) * 7), '#37636c')
    }
    ring(c, X(-92), Y(23), 3 * s, '#8db4ac')
    ring(c, X(-92), Y(23), 1.5 * s, '#8db4ac')
    ring(c, X(72), Y(-44), 7 * s, '#8db4ac')
    ring(c, X(72), Y(-44), 5.6 * s, '#8db4ac')

    // Route vertices come from the same walkability solver as the HUD.
    // Draw behind all names so even long paths leave the chart legible.
    if (target && route.length) {
      c.save()
      c.beginPath()
      c.moveTo(X(player.x), Y(player.z))
      for (const node of route) c.lineTo(X(node.x), Y(node.z))
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.lineWidth = clamp(.95 * s, 3, 6)
      c.strokeStyle = '#172b32cb'
      c.stroke()
      c.lineWidth *= .54
      c.setLineDash([c.lineWidth * 2, c.lineWidth * 2.2])
      c.strokeStyle = amber
      c.stroke()
      c.restore()
    }

    type(c, textSize)
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.lineWidth = Math.max(3, textSize * .36)
    c.strokeStyle = '#0a2630'
    const label = (name: string, x: number, z: number, max: number) => {
      const width = Math.min(max * s, c.measureText(name).width)
      const overlaps = (v: Point, dy: number) => Math.abs(X(v.x) - X(x)) < width / 2 + 10 &&
        Math.abs(Y(v.z) - (Y(z) + dy)) < textSize / 2 + 12
      const points = target ? [player, target, ...found] : [player, ...found]
      const offset = [0, -textSize * 1.9, textSize * 1.9].find(dy => !points.some(v => overlaps(v, dy)))
      if (offset === undefined) return
      c.strokeText(name, X(x), Y(z) + offset, max * s)
      c.fillStyle = paper
      c.fillText(name, X(x), Y(z) + offset, max * s)
    }
    label('North Gate', 0, -92, 26)
    label('M/V Morrow', -68, -83, 31)
    label('Ferry terminal', -34, -74, 28)
    label('Octant Wheel', -82, -53, 34)
    label('Market', -21, -16, 22)
    label('Archive', 23, -46, 23)
    label('Plaza', 0, 6, 18)
    label('West Light', -92, 34, 26)
    label('Sky Garden', 80, -82, 31)
    label('Observatory', 79, -36, 32)
    if (s > 2.55) {
      label('Blue Arcade', -22, -51, 26)
      label('Tide Tower', 19, 16, 27)
      label('Tram', 89, -61, 13)
      label('Lookout', 53, -48, 17)
    }

    c.fillStyle = muted
    type(c, clamp(s * 2.7, 9, 13), true)
    if (s > 2) {
      c.fillText('N', X(92), Y(9))
      line(c, X(92), Y(13), X(92), Y(22), paper, 1.5)
      line(c, X(92), Y(13), X(90.5), Y(16.5), paper, 1.5)
      line(c, X(92), Y(13), X(93.5), Y(16.5), paper, 1.5)
      line(c, X(70), Y(39), X(90), Y(39), muted, 2)
      line(c, X(70), Y(39), X(80), Y(39), paper, 2)
      for (const x of [70, 80, 90]) line(c, X(x), Y(38), X(x), Y(40), paper)
      c.fillText('20 m', X(80), Y(34))
    }

    for (const p of found) glyph(c, 'secret', X(p.x), Y(p.z), clamp(2.1 * s, 5, 10))
    if (target) {
      const r = clamp(3.5 * s, 8, 15)
      ring(c, X(target.x), Y(target.z), r * 1.65, '#ffbf7599', 1.5)
      glyph(c, 'goal', X(target.x), Y(target.z), r)
    }
    const radius = clamp(2.7 * s, 7, 13)
    const theta = -player.yaw - Math.PI / 2
    const x = X(player.x), y = Y(player.z)
    c.beginPath()
    c.moveTo(x, y)
    c.arc(x, y, radius * 3.5, theta - .5, theta + .5)
    c.fillStyle = '#9ff6dc38'
    c.fill()
    ring(c, x, y, radius * 1.48, '#9ff6dcac')
    glyph(c, 'player', x, y, radius, -player.yaw)
    c.restore()
    c.lineWidth = 1
    c.strokeStyle = rule
    c.strokeRect(b.l, b.t, b.w, b.h)
  }
}
