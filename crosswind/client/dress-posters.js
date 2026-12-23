// Strike handbills and port photographs for 1947, painted into one small atlas.
import * as THREE from 'three'

const W = 256, H = 384, COLS = 4, ROWS = 4
const ink = '#1d1a17', red = '#8e2a1e', paper = '#d8cbaa'
// [headline lines, sub lines, paper, accent]
const bills = /** @type {[string[], string[], string, string][]} */ ([
  [['TRAM', 'STRIKE'], ['GENERAL MEETING', 'TONIGHT  8 O’CLOCK', 'ST ANNE’S HALL'], paper, red],
  [['ALL OUT', 'TO THE', 'DEPOT'], ['TRAMMEN  ·  DOCKERS', 'LET NO CAR', 'LEAVE THE YARD'], '#a8392a', paper],
  [['BREAD', 'AND FAIR', 'WAGES'], ['TRANSPORT WORKERS’ UNION', 'HARBOUR BRANCH', '1947'], paper, ink],
  [['NOTICE'], ['SERVICES ON ROUTES', '8 AND 17 ARE SUSPENDED', 'UNTIL FURTHER NOTICE', '', 'THE TOWN CLERK'], '#cfd0c4', ink],
  [['STRIKE', 'FUND'], ['SOUP AT 7 O’CLOCK', 'GIFTS AT THE COUNTER'], '#c9b27a', ink],
  [['WE', 'STAY', 'OUT'], ['11th DAY', 'NOT ONE TRAM MOVES'], paper, red]
])

let shared
// One atlas for rooms and street. Headless geometry tests only need the tiles.
export function makeDressAtlas() {
  if (typeof document === 'undefined') {
    const whole = [0, 0, 1, 0, 1, 1, 0, 1]
    return { texture: new THREE.Texture(), tiles: Array.from({ length: COLS * ROWS }, () => whole), marks: Array(8).fill(whole), leaf: whole }
  }
  if (shared?.canvas.ownerDocument === document) return shared.atlas
  const canvas = document.createElement('canvas')
  canvas.width = W * COLS
  canvas.height = H * (ROWS + 1)
  const c = canvas.getContext('2d')
  let seed = 1947
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const tiles = []
  const speckle = n => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = rand() < .5 ? 'rgba(40,28,16,.09)' : 'rgba(255,248,225,.07)'
      c.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 1 + rand() * 3)
    }
  }
  for (let i = 0; i < COLS * ROWS; i++) {
    const x = i % COLS * W, y = Math.floor(i / COLS) * H
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, W, H)
    c.clip()
    if (i < bills.length) {
      const [head, sub, base, accent] = bills[i]
      c.fillStyle = base
      c.fillRect(0, 0, W, H)
      c.fillStyle = c.strokeStyle = accent
      c.lineWidth = 3
      c.strokeRect(12, 12, W - 24, H - 24)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const size = head.length === 1 ? 86 : 58
      head.forEach((line, k) => {
        c.font = '900 ' + size + 'px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
        c.fillText(line, W / 2, 56 + k * size * .96, W - 42)
      })
      c.fillRect(34, 224, W - 68, 5)
      c.fillStyle = base === paper || base === '#cfd0c4' || base === '#c9b27a' ? ink : paper
      sub.forEach((line, k) => {
        c.font = '700 21px "Barlow Condensed", "Arial Narrow", Georgia, sans-serif'
        c.fillText(line, W / 2, 252 + k * 25, W - 40)
      })
    } else if (i === 12 || i === 13) {
      // Strikers' placards: brush lettering on torn carton. Only the middle
      // of the tile is shown.
      c.fillStyle = '#a98f66'
      c.fillRect(0, 0, W, H)
      c.fillStyle = i === 12 ? red : ink
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const words = i === 12 ? ['NO', 'CUTS'] : ['FAIR', 'WAGES']
      words.forEach((word, k) => {
        c.save()
        c.translate(W / 2 + (rand() - .5) * 14, 148 + k * 86)
        c.rotate((rand() - .5) * .09)
        c.font = '900 ' + (word.length < 4 ? 108 : 86) + 'px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
        c.fillText(word, 0, 0, W - 26)
        for (let n = 0; n < 9; n++) c.fillRect((rand() - .5) * 190, 30 + rand() * 8, 2 + rand() * 3, 6 + rand() * 24)
        c.restore()
      })
    } else if (i === 14 || i === 15) {
      // A tram route plan and a harbour chart.
      c.fillStyle = i === 14 ? '#b9ab86' : '#a9ac96'
      c.fillRect(0, 0, W, H)
      c.fillStyle = 'rgba(58,50,38,.22)'
      for (let n = 1; n < 8; n++) c.fillRect(n * 32, 20, 1, H - 40)
      for (let n = 1; n < 8; n++) c.fillRect(20, n * 48, W - 40, 1)
      if (i === 14) {
        for (const [colour, pts] of /** @type {[string, number[]][]} */ ([
          ['#6e2a1e', [30, 340, 70, 270, 70, 180, 150, 120, 224, 46]],
          ['#2d4250', [36, 80, 96, 130, 140, 220, 226, 250]],
          ['#47522e', [128, 356, 128, 270, 180, 200, 184, 70]]
        ])) {
          c.strokeStyle = colour
          c.lineWidth = 5
          c.beginPath()
          for (let n = 0; n < pts.length; n += 2) c.lineTo(pts[n], pts[n + 1])
          c.stroke()
          for (let n = 0; n < pts.length; n += 2) {
            c.fillStyle = '#d8ceb0'
            c.beginPath()
            c.arc(pts[n], pts[n + 1], 6, 0, 7)
            c.fill()
            c.stroke()
          }
        }
      } else {
        c.strokeStyle = c.fillStyle = '#3a3226'
        for (let ring = 0; ring < 5; ring++) {
          c.beginPath()
          for (let y = 24; y < H - 20; y += 8) c.lineTo(66 + ring * 27 + Math.sin(y / 34 + ring * .4) * 24 + rand() * 4, y)
          c.lineWidth = ring ? 1.2 : 4
          c.stroke()
        }
        c.font = '14px Georgia, serif'
        for (let n = 0; n < 46; n++) c.fillText(String(2 + Math.floor(rand() * 17)), 96 + rand() * 140, 40 + rand() * 320)
      }
    } else {
      // Sepia plates from the port: a crane quay, a liner, a stopped tram,
      // the crowd, a lighthouse mole and a docker's portrait.
      const k = i - bills.length
      const sky = c.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, '#bfae88')
      sky.addColorStop(.62, '#a8946e')
      sky.addColorStop(1, '#5a4a33')
      c.fillStyle = sky
      c.fillRect(0, 0, W, H)
      c.fillStyle = c.strokeStyle = '#2e2518'
      c.lineWidth = 5
      const line = (...p) => {
        c.beginPath()
        c.moveTo(p[0], p[1])
        for (let n = 2; n < p.length; n += 2) c.lineTo(p[n], p[n + 1])
        c.stroke()
      }
      const person = (x, y, r) => {
        c.beginPath()
        c.arc(x, y, r, 0, 7)
        c.fill()
        c.beginPath()
        c.ellipse(x, y + r * 3.1, r * 1.7, r * 2.4, 0, 0, 7)
        c.fill()
        c.fillRect(x - r * 1.7, y + r * 3, r * 3.4, r * 4)
      }
      if (k === 0) {
        for (const x of [44, 150]) {
          line(x, 290, x + 14, 90, x + 90, 130)
          line(x + 34, 290, x + 14, 90, x - 20, 150)
          line(x + 80, 126, x + 80, 220)
        }
        c.fillRect(0, 286, W, 14)
      } else if (k === 1) {
        line(128, 96, 128, 200)
        c.fillRect(80, 150, 34, 70)
        c.fillRect(140, 140, 34, 80)
        c.fillRect(60, 210, 140, 34)
        c.beginPath()
        c.moveTo(12, 240)
        c.lineTo(244, 232)
        c.lineTo(214, 290)
        c.lineTo(40, 292)
        c.fill()
      } else if (k === 2) {
        line(128, 178, 150, 70)
        line(0, 70, W, 62)
        c.fillRect(30, 176, 196, 106)
        c.fillStyle = '#cbbb96'
        for (let n = 0; n < 5; n++) c.fillRect(42 + n * 36, 194, 26, 34)
        c.fillStyle = '#2e2518'
        for (const x of [66, 190]) {
          c.beginPath()
          c.arc(x, 286, 16, 0, 7)
          c.fill()
        }
      } else if (k === 3) {
        for (let row = 0; row < 4; row++) {
          c.fillStyle = ['#6d5d42', '#54452f', '#3b301f', '#231c11'][row]
          for (let n = 0; n < 12; n++) person(n * 24 + rand() * 14 - 8, 170 + row * 34 + rand() * 12, 7 + row * 2)
        }
        line(62, 200, 62, 90)
        c.fillStyle = '#e6dcc0'
        c.fillRect(30, 70, 120, 52)
      } else if (k === 4) {
        c.beginPath()
        c.moveTo(150, 250)
        c.lineTo(168, 80)
        c.lineTo(190, 80)
        c.lineTo(208, 250)
        c.fill()
        c.fillRect(162, 62, 34, 20)
        c.fillRect(0, 248, W, 22)
        for (let n = 0; n < 40; n++) c.fillRect(rand() * W, 275 + rand() * 90, 20 + rand() * 40, 2)
      } else {
        c.fillStyle = '#2b2216'
        person(128, 140, 46)
        c.fillRect(70, 92, 116, 26)
        c.fillRect(120, 108, 92, 12)
      }
      // Cut like an engraving: ruled tone, cross-hatched shadow, a plate mark.
      c.lineWidth = 1
      for (let y = 14; y < H - 14; y += 4) {
        c.strokeStyle = 'rgba(214,198,156,.42)'
        line(14, y, W - 14, y + Math.sin(y * .31) * 1.5)
        c.strokeStyle = 'rgba(30,22,12,.28)'
        for (let n = 0; n < 9; n++) {
          const x = 16 + rand() * (W - 44), run = 5 + rand() * 12
          line(x, y, x + run, y - run * (n % 2 ? .8 : -.8))
        }
      }
      c.strokeStyle = '#cbbd98'
      c.lineWidth = 20
      c.strokeRect(0, 0, W, H)
      c.strokeStyle = 'rgba(46,34,18,.6)'
      c.lineWidth = 1.5
      c.strokeRect(17, 17, W - 34, H - 34)
    }
    speckle(1400)
    for (let n = 0; n < 9; n++) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, 'rgba(70,46,20,.17)')
      g.addColorStop(1, 'rgba(70,46,20,0)')
      c.save()
      c.translate(rand() * W, rand() * H)
      c.scale(20 + rand() * 60, 20 + rand() * 90)
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    c.restore()
    const l = (x + 2) / canvas.width, r = (x + W - 2) / canvas.width
    const b = 1 - (y + H - 2) / canvas.height, t = 1 - (y + 2) / canvas.height
    tiles.push([l, b, r, b, r, t, l, t])
  }
  // Row five: stencilled shipping marks and one torn leaf on clear paper.
  const rect = (x, y, w, h) => {
    const l = x / canvas.width, r = (x + w) / canvas.width, b = 1 - (y + h) / canvas.height, t = 1 - y / canvas.height
    return [l, b, r, b, r, t, l, t]
  }
  const words = [['BLACKWATER', 'DOCKS 14'], ['CEYLON', 'TEA'], ['THIS SIDE', 'UP'], ['N.W.D.', 'LOT 39'],
    ['FRAGILE', 'GLASS'], ['KEEP', 'DRY'], ['SALT', 'HERRING'], ['MATCHES', '1947']]
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#120f0c'
  const marks = words.map(([a, b], i) => {
    const x = Math.floor(i / 4) * W, y = ROWS * H + (i % 4) * 96
    c.font = '900 50px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
    c.fillText(a, x + W / 2, y + 27, W - 16)
    c.font = '900 44px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
    c.fillText(b, x + W / 2, y + 72, W - 16)
    // Stencil bridges.
    for (let n = 1; n < 9; n++) c.clearRect(x + n * 28, y + 4, 3, 88)
    return rect(x + 4, y + 2, W - 8, 92)
  })
  const lx = 2 * W, ly = ROWS * H
  c.save()
  c.translate(lx + 128, ly + 128)
  c.fillStyle = '#e8e4da'
  c.beginPath()
  c.moveTo(0, -112)
  for (const [x, y] of [[26, -84], [46, -88], [50, -56], [78, -40], [66, -16], [84, 14], [44, 22], [58, 52], [26, 56], [8, 90],
    [-10, 66], [-42, 74], [-46, 40], [-76, 28], [-60, 2], [-80, -30], [-48, -40], [-48, -74], [-22, -76]]) c.lineTo(x, y)
  c.fill()
  c.strokeStyle = '#a59a85'
  c.lineWidth = 6
  for (const [x, y] of [[0, -96], [62, -34], [-62, -22], [40, 40], [-36, 52], [0, 116]]) {
    c.beginPath()
    c.moveTo(0, 4)
    c.lineTo(x, y)
    c.stroke()
  }
  c.restore()
  const leaf = rect(lx + 4, ly + 4, 248, 248)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  shared = { canvas, atlas: { texture, tiles, marks, leaf } }
  return shared.atlas
}
