// Strike handbills and port photographs for 1947, painted into one small atlas.
import * as THREE from 'three'

const W = 256, H = 384, COLS = 4, ROWS = 3
const ink = '#1d1a17', red = '#8e2a1e', paper = '#d8cbaa'
// [headline lines, sub lines, paper, accent]
const bills = /** @type {[string[], string[], string, string][]} */ ([
  [['GRÈVE', 'DES', 'TRAMWAYS'], ['ASSEMBLÉE GÉNÉRALE', 'CE SOIR  20 H', 'SALLE SAINTE-ANNE'], paper, red],
  [['TOUS', 'AU', 'DÉPÔT'], ['TRAMINOTS  ·  DOCKERS', 'NE LAISSEZ PAS', 'SORTIR LES VOITURES'], '#a8392a', paper],
  [['DU PAIN', 'ET DES', 'SALAIRES'], ['SYNDICAT DES TRANSPORTS', 'SECTION DU PORT', '1947'], paper, ink],
  [['AVIS'], ['LE SERVICE DES LIGNES', '8 ET 17 EST SUSPENDU', 'JUSQU’À NOUVEL ORDRE', '', 'LE PRÉFET'], '#cfd0c4', ink],
  [['CAISSE', 'DE', 'GRÈVE'], ['SOUPE À 7 HEURES', 'DONS AU COMPTOIR'], '#c9b27a', ink],
  [['ON', 'TIENT !'], ['11e JOUR', 'PAS UN TRAM NE ROULE'], paper, red]
])

let shared
// One atlas for rooms and street. Headless geometry tests only need the tiles.
export function makeDressAtlas() {
  if (typeof document === 'undefined') {
    return { texture: new THREE.Texture(), tiles: Array.from({ length: COLS * ROWS }, () => [0, 0, 1, 0, 1, 1, 0, 1]) }
  }
  if (shared?.canvas.ownerDocument === document) return shared.atlas
  const canvas = document.createElement('canvas')
  canvas.width = W * COLS
  canvas.height = H * ROWS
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
    } else {
      // Sepia plates from the port: a crane quay, a liner, a stopped tram,
      // the crowd, a lighthouse mole and a docker's portrait.
      const k = i - bills.length
      const sky = c.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, '#d9ccab')
      sky.addColorStop(.62, '#b09c78')
      sky.addColorStop(1, '#3a2f20')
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
      c.strokeStyle = '#e3d6b4'
      c.lineWidth = 16
      c.strokeRect(0, 0, W, H)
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  shared = { canvas, atlas: { texture, tiles } }
  return shared.atlas
}
