import * as THREE from 'three'
import { wearMasks } from './arena-wear.js'

// Paint and enamel signs share a single atlas; no fonts or images are fetched.
export function graphicAtlas() {
  const el = document.createElement('canvas')
  el.width = el.height = 2048
  const g = el.getContext('2d')
  const loc = {}
  let count = 0
  const white = '#cabf9e', blue = '#233640', red = '#632b1f', ink = '#2a362e'
  function tile(key, draw) {
    if (count >= 32) throw new Error('Cape Solis sign atlas is full')
    const x = (count % 4) * 512, y = Math.floor(count / 4) * 256
    count++
    g.save()
    g.translate(x + 8, y + 8)
    g.beginPath()
    g.rect(0, 0, 496, 240)
    g.clip()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    draw()
    g.restore()
    const l = (x + 8) / 2048, r = (x + 504) / 2048
    const top = 1 - (y + 8) / 2048, bottom = 1 - (y + 248) / 2048
    loc[key] = [l, bottom, r, bottom, r, top, l, top]
  }
  // Salt-weathered enamel. The screws and rolled lip are part of the atlas
  // so a full street of signs still costs one cutout pass.
  function plate(key, draw) {
    tile(key, () => {
      draw()
      weather()
      const sheen = g.createLinearGradient(0,0,36,240)
      sheen.addColorStop(0,'rgba(255,255,240,.18)')
      sheen.addColorStop(.42,'rgba(255,255,245,.053)')
      sheen.addColorStop(.44,'rgba(255,255,245,.015)')
      sheen.addColorStop(1,'rgba(57,35,17,.12)')
      g.fillStyle = sheen
      g.fillRect(0,0,496,240)
      g.fillStyle = 'rgba(255,251,233,.48)'
      g.fillRect(2,2,492,3)
      g.fillStyle = 'rgba(50,31,19,.42)'
      g.fillRect(2,235,492,4)
      for (let i = 0; i < 53; i++) {
        const x = (i * 193 + i * i * 11) % 496
        g.fillRect(x,i % 2 ? i % 8 : 231 + i % 7,1 + i % 9,1 + i % 3)
      }
      for (const x of [24,472]) for (const y of [24,216]) {
        g.fillStyle = '#4c4434'
        g.beginPath()
        g.arc(x,y+1,6.5,0,Math.PI*2)
        g.fill()
        g.fillStyle = '#c8b798'
        g.beginPath()
        g.arc(x,y-1,4.8,0,Math.PI*2)
        g.fill()
        g.fillStyle = '#584d3f'
        g.fillRect(x-3.5,y-1.6,7,1.7)
      }
    })
  }
  // Signwriter's letters: each laid on by hand, none quite level or as heavy as its neighbour.
  function text(label, x, y, size, color, max = 465) {
    g.fillStyle = color
    g.font = 'bold ' + size + 'px "Times New Roman", Georgia, serif'
    const widths = [...label].map(letter => g.measureText(letter).width)
    const total = widths.reduce((sum, w) => sum + w, 0), squeeze = Math.min(1, max / total)
    let at = x - total * squeeze / 2
    for (const [i, letter] of [...label].entries()) {
      const wobble = Math.sin((i + 1) * 12.9 + size)
      g.save()
      g.translate(at + widths[i] * squeeze / 2, y + size * .04 + wobble * size * .014)
      g.rotate(wobble * .018)
      g.scale(squeeze * (1 + wobble * .03), 1)
      g.fillText(letter, 0, 0)
      g.restore()
      at += widths[i] * squeeze
    }
  }
  // Twenty winters of salt: rust at the screws, soot run down the face, paint lifting at the edges.
  function weather() {
    let dirt = 977 + count * 131
    const next = () => (dirt = Math.imul(dirt, 1664525) + 1013904223 >>> 0) / 4294967296
    for (let i = 0; i < 2600; i++) {
      const edge = i % 3 === 0
      const x = edge ? (next() < .5 ? next() * next() * 70 : 496 - next() * next() * 70) : next() * 496
      const y = edge ? next() * 240 : 240 - next() * next() * 240
      g.fillStyle = i % 7 === 0 ? 'rgba(122,70,34,.55)' : 'rgba(38,32,24,' + (.1 + next() * .22).toFixed(2) + ')'
      g.fillRect(x, y, 1 + next() * 5, 1 + next() * 3)
    }
    for (let i = 0; i < 34; i++) {
      const x = next() * 496, len = 30 + next() * next() * 200
      const run = g.createLinearGradient(0, 0, 0, len)
      run.addColorStop(0, i % 4 ? 'rgba(30,24,18,.3)' : 'rgba(120,62,26,.42)')
      run.addColorStop(1, 'rgba(30,24,18,0)')
      g.fillStyle = run
      g.fillRect(x, i % 3 ? 0 : 24, 2 + next() * 9, len)
    }
    const soot = g.createRadialGradient(248, 100, 60, 248, 120, 320)
    soot.addColorStop(0, 'rgba(20,16,10,0)')
    soot.addColorStop(1, 'rgba(20,16,10,.5)')
    g.fillStyle = soot
    g.fillRect(0, 0, 496, 240)
    for (const x of [24, 472]) for (const y of [24, 216]) {
      g.fillStyle = 'rgba(120,58,22,.6)'
      g.beginPath()
      g.arc(x, y + 4, 11 + next() * 6, 0, Math.PI * 2)
      g.fill()
    }
  }
  // Paint trodden off the stones by a season of boots.
  function scuff() {
    let dirt = 5501 + count * 77
    const next = () => (dirt = Math.imul(dirt, 1664525) + 1013904223 >>> 0) / 4294967296
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (.5 + next() * .5).toFixed(2) + ')'
      g.fillRect(next() * 496, next() * 240, 2 + next() * next() * 26, 2 + next() * 8)
    }
    g.globalCompositeOperation = 'source-over'
  }
  function bg(col) {
    g.fillStyle = col
    g.fillRect(0, 0, 496, 240)
  }
  function outline(col) {
    g.lineWidth = 5
    g.strokeStyle = col
    g.strokeRect(10, 10, 476, 220)
  }
  for (const [site, color, name] of [['A', red, 'JETTY'], ['B', blue, 'ATRIUM']]) {
    for (const dir of ['L', 'R']) {
      plate(site + dir, () => {
        bg(white)
        outline(color)
        text(site, dir === 'L' ? 361 : 135, 123, 214, color)
        g.save()
        g.translate(dir === 'L' ? 137 : 359, 120)
        if (dir === 'L') g.scale(-1, 1)
        g.fillStyle = color
        g.beginPath()
        for (const [x, y] of [[-88,-19], [18,-19], [18,-68], [95,0], [18,68], [18,19], [-88,19]]) g.lineTo(x,y)
        g.fill()
        g.restore()
      })
    }
    plate(site, () => {
      bg(color)
      text(site, 126, 125, 228, white)
      text('RELAY', 352, 76, 39, white, 227)
      g.fillStyle = white
      g.fillRect(241, 108, 222, 3)
      text(name, 349, 160, 55, white, 230)
    })
    tile('floor' + site, () => {
      text(site, 248, 125, 282, white)
      scuff()
    })
  }
  for (const [label, sub, color, name] of [
    ['CAPE SOLIS', 'PILOT  STATION   ·   No. 7', blue, 'CAPE SOLIS'],
    ['MERIDIAN', 'S H I P    C H A N D L E R S', ink, 'MERIDIAN'],
    ['LA BRISA', 'D I N I N G    R O O M S', red, 'PIER HEAD'],
    ['VIVERO', 'T W I N E    ·    C O R D A G E', '#337160', 'NET STORE'],
    ['SECTOR 07', 'H. M.    C U S T O M S', blue, 'BONDED STORE'],
    ['MERCADO', 'A U C T I O N    H A L L', '#7a3f22', 'FISH MARKET'],
    ['PONENTE', 'H A R B O U R    B O A R D', blue, 'WEST QUAY']
  ]) {
    plate(label, () => {
      bg(color)
      outline(white)
      text(name, 248, 91, 79, white, 432)
      g.fillStyle = white
      g.fillRect(83, 139, 330, 3)
      text(sub, 248, 180, 24, white, 431)
    })
  }
  wearMasks(g,loc,tile)
  tile('serial', () => {
    bg('#eee4ca')
    text('L.M.S.  7', 241, 77, 86, ink)
    let i = 47
    g.fillStyle = ink
    while (i < 451) {
      g.fillRect(i, 135, i % 11 + 2, 68)
      i += i % 11 + 7
    }
  })
  tile('hazard', () => {
    bg('#e6a635')
    g.fillStyle = '#303d3d'
    for (let x = -300; x < 500; x += 127) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x + 63, 0)
      g.lineTo(x + 275, 240)
      g.lineTo(x + 212, 240)
      g.fill()
    }
  })
  tile('WX', () => {
    text('No.7', 248, 110, 190, white)
    g.fillStyle = white
    g.fillRect(56, 204, 384, 10)
  })
  for (let i = 0; i < 6; i++) tile('number' + i, () => {
    bg(blue)
    outline(white)
    text(String([7, 18, 24, 31, 42, 56][i]), 248, 119, 164, white)
    weather()
  })
  // Salt-glazed brick dado, chipped at the arrises and patched once in a while.
  for (const [key, grout, glaze] of [['azulejo', '#8d877a', ['#2f4238', '#35493d', '#2a3b33']], ['sandTile', '#9a9080', ['#6a4a34', '#74513a', '#5e422f']]]) {
    tile(key, () => {
      bg(grout)
      for (let row = 0; row < 4; row++) for (let i = -1; i < 5; i++) {
        const n = (row * 7 + i * 5 + 16) % 11
        const x = i * 124 + (row % 2) * 62, y = row * 60
        g.fillStyle = n === 4 ? '#8a7a66' : String(glaze[n % 3])
        g.fillRect(x + 3, y + 3, 118, 54)
        g.fillStyle = 'rgba(255, 248, 225, .13)'
        g.fillRect(x + 6, y + 7, 112, 5)
        g.fillStyle = String(grout)
        if (n % 4 === 1) g.fillRect(x + 3 + n * 8, y + 48, 13, 9)
      }
    })
  }
  function roundel(key, draw) {
    tile(key, () => {
      g.translate(248,120)
      g.scale(2,1)
      draw()
    })
  }
  roundel('hatch', () => {
    /** @type {[number, string][]} */
    const rings = [[117,'#564f46'], [111,'#898278'], [102,'#454842'], [96,'#777a71']]
    for (const [r,col] of rings) {
      g.fillStyle = col
      g.beginPath()
      g.arc(0,0,r,0,Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#464845'
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      if (i*i + j*j < 43) g.fillRect(i * 13 - 3.5,j * 13 - 3.5,7,7)
    }
  })
  roundel('compass', () => {
    /** @type {[number, string, number][]} */
    const rings = [[115,'#877a60',2.5],[111,'#b09964',1],[92,'#8a7f65',1.5]]
    for (const [r,col,width] of rings) {
      g.strokeStyle = col
      g.lineWidth = width
      g.beginPath()
      g.arc(0,0,r,0,Math.PI * 2)
      g.stroke()
    }
    for (let i = 0; i < 64; i++) {
      g.fillStyle = '#978360'
      g.fillRect(-1,-108,2,i % 4 === 0 ? 13 : 6)
      g.rotate(Math.PI / 32)
    }
    for (let i = 0; i < 8; i++) {
      for (const s of [-1,1]) {
        g.fillStyle = s > 0 ? '#a69065' : '#736d57'
        g.beginPath()
        g.moveTo(0,0)
        g.lineTo(16*s,-20)
        g.lineTo(0,i % 2 === 0 ? -81 : -52)
        g.fill()
      }
      g.rotate(Math.PI / 4)
    }
  })
  // The final three atlas cells carry translucent grime and lamplight masks.
  // Group fine speckles into irregular streaks to retain relief at a distance.
  let seed = 412
  const rng = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  tile('erosion', () => {
    for (let i = 0; i < 1080; i++) {
      const x = rng() * 494
      const edge = 45 + Math.sin(x * .068) * 17 + Math.sin(x * .023) * 26
      const y = Math.max(1,edge) * (rng() + .44)
      const shade = rng()
      g.fillStyle = shade < .3 ? 'rgba(239,221,182,.33)' : 'rgba(72,58,43,.11)'
      g.fillRect(x, 240-y, rng() * 12, rng() * 8 + 1)
      if (i % 7 === 0) g.fillRect(x, 240 - y * .54, 1 + rng() * 15, y * .54)
    }
    for (let i = 0; i < 19; i++) {
      g.fillStyle = 'rgba(84,66,52,.075)'
      const x = 18 + rng() * 445
      const h = rng() * 109
      g.fillRect(x,240 - h,1 + rng()*2,h)
    }
  })
  tile('drip', () => {
    for (let i = 0; i < 220; i++) {
      const x = rng() * 494
      const h = 11 + Math.pow(rng(),4) * 214
      const width = 1 + rng() * 18
      for (let y = 0; y < h; y += 6) {
        g.fillStyle = 'rgba(42,38,32,' + (.052 * (1 - y/h)) + ')'
        g.fillRect(x, y, width * (1 - .61 * y/h), 6)
      }
    }
    for (let j = 0; j < 18; j++) {
      g.fillStyle = 'rgba(64,51,42,' + (.108 * (1 - j/18)) + ')'
      g.fillRect(0,j * 3,496,3)
    }
  })
  tile('light', () => {
    for (let j = 1; j <= 48; j++) {
      g.fillStyle = 'rgba(255,225,188,.006)'
      g.beginPath()
      g.ellipse(248,119,j * 5,j * 2.42,0,0,Math.PI * 2)
      g.fill()
    }
  })
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, loc }
}
