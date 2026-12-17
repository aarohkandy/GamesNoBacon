import * as THREE from 'three'
import { wearMasks } from './arena-wear.js'

// Paint and enamel signs share a single atlas; no fonts or images are fetched.
export function graphicAtlas() {
  const el = document.createElement('canvas')
  el.width = el.height = 2048
  const g = el.getContext('2d')
  const loc = {}
  let count = 0
  const white = '#fff5d8', blue = '#116174', red = '#cb4b27', ink = '#1e4348'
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
  function text(label, x, y, size, color, max = 465) {
    g.fillStyle = color
    g.font = '900 ' + size + 'px "Helvetica Neue", Arial, sans-serif'
    g.fillText(label, x, y + size * .04, max)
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
      text('UPLINK', 352, 76, 39, white, 227)
      g.fillStyle = white
      g.fillRect(241, 108, 222, 3)
      text(name, 349, 160, 55, white, 230)
    })
    tile('floor' + site, () => {
      text(site, 248, 125, 282, white)
    })
  }
  for (const [label, sub, color] of [
    ['CAPE SOLIS', '◆     WEATHER  STATION    /    N° 07     ◆', blue],
    ['MERIDIAN', 'M A R I N E    S U P P L Y', ink],
    ['LA BRISA', 'C A F É   D E L   P U E R T O', red],
    ['VIVERO', 'P L A N T A S   &   F L O R E S', '#337160'],
    ['SECTOR 07', 'FARO ROJO', blue],
    ['MERCADO', 'L A    T E R R A Z A', '#b66033'],
    ['PONENTE', 'P A S E O    M A R Í T I M O', blue]
  ]) {
    plate(label, () => {
      bg(color)
      outline(white)
      if (label === 'SECTOR 07') {
        harbourNotice(g,text,label,sub)
        return
      }
      text(label, 248, 91, 79, white, 432)
      g.fillStyle = white
      g.fillRect(83, 139, 330, 3)
      text(sub, 248, 180, 24, white, 431)
    })
  }
  wearMasks(g,loc,tile)
  tile('serial', () => {
    bg('#eee4ca')
    text('WX  /  07', 241, 77, 86, ink)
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
    text('WX', 248, 110, 213, white)
    g.fillStyle = white
    g.fillRect(56, 204, 384, 10)
  })
  for (let i = 0; i < 6; i++) tile('number' + i, () => {
    bg(blue)
    outline(white)
    text(String([7, 18, 24, 31, 42, 56][i]), 248, 119, 164, white)
  })
  for (const [key, grout, ink] of [['azulejo', '#e8dfc2', '#247482'], ['sandTile', '#ecdfbf', '#b26742']]) {
    tile(key, () => {
      bg(grout)
      for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
        g.save()
        g.translate(i * 124 + 62, row * 120 + 60)
        g.strokeStyle = ink
        g.lineWidth = 3
        g.strokeRect(-59,-57,118,114)
        for (let k = 0; k < 4; k++) {
          g.rotate(Math.PI / 2)
          g.fillStyle = ink
          g.beginPath()
          g.moveTo(0,-8)
          g.quadraticCurveTo(24,-24,0,-49)
          g.quadraticCurveTo(-24,-24,0,-8)
          g.fill()
          g.fillRect(34,34,16,16)
        }
        g.fillStyle = '#cd903c'
        g.beginPath()
        g.arc(0,0,7,0,Math.PI * 2)
        g.fill()
        g.restore()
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

// Observatory harbour plate. The tapered tower and single red band match
// the actual daymark off Jetty A. A temporary shutter covers the channel.
function harbourNotice(g,text,sector,beacon) {
  const paper='#f9edcd', iron='#15333c', red='#c6341b'
  function polygon(color,points) {
    g.fillStyle=color
    g.beginPath()
    for (const [x,y] of points) g.lineTo(x,y)
    g.fill()
  }
  // Lantern, gallery rails, sector beam and one-fifth stripe on the tower.
  polygon('#ffa786',[[92,66],[148,37],[148,78]])
  polygon(paper,[[55,166],[66,86],[95,86],[106,166]])
  polygon(red,[[59,134],[61,118],[100,118],[102,134]])
  polygon(red,[[60,55],[77,38],[84,38],[101,55]])
  g.fillStyle=iron
  g.fillRect(64,55,33,28)
  g.fillRect(51,82,59,6)
  g.fillRect(51,72,59,2)
  g.fillRect(74,145,12,21)
  g.fillRect(36,164,89,5)
  g.fillStyle=paper
  g.fillRect(79,28,3,12)
  for (const x of [51,59,100,108]) g.fillRect(x,70,2,12)
  for (const x of [67,77,87]) g.fillRect(x,57,7,14)
  g.fillRect(150,24,2,192)
  text(sector,81,193,21,paper,110)
  text(beacon,314,42,43,paper,288)
  text('ÚLTIMA LANCHA',314,153,34,paper,286)
  text('MUELLE A',314,196,45,paper,264)
  g.save()
  g.translate(314,99)
  g.rotate(-.019)
  g.fillStyle='#0b1e237f'
  g.fillRect(-154,-22,313,57)
  g.fillStyle=red
  g.fillRect(-157,-28,313,57)
  g.strokeStyle=paper
  g.lineWidth=1.7
  g.strokeRect(-153,-24,305,49)
  text('CANAL CERRADO',0,0,36,paper,267)
  for (const x of [-143,142]) {
    g.fillStyle=iron
    g.fillRect(x-4,-3,9,9)
    g.fillStyle='#bdad88'
    g.fillRect(x-4,-4,8,7)
  }
  g.restore()
}
