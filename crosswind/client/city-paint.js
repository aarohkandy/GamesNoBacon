import * as THREE from 'three'
import { drawPrint, drawPoster } from './city-prints.js'

// Trade names and interior curtains are painted into two atlases. Shop signs
// are enamel boards under gooseneck lamps: the lamp pools are painted into the
// board, so no sign needs a real light and a dead lamp stays dark.
const trades = [
  ['THE  MERMAID','ALES   •   STOUT   •   ROOMS','#3a1d1a','#e8d3a4'],
  ['ASTORIA  HOTEL','ROOMS   •   BOARD','#22322c','#e9dcc0'],
  ['ST  CLARE  GALLERY','PICTURES   •   FRAMING','#1f2c38','#e2dcc6'],
  ['TRAM  STATION','UNDERGROUND   /   ROUTE  8','#17393a','#e9d9a8'],
  ['CHEMIST','STATION   DISPENSARY','#163a2c','#e4ecd8'],
  ['NEWSAGENT','PAPERS   •   TOBACCO','#3b3426','#eadcb6'],
  ['NORTHERN  GLASS','ESTABLISHED   1889','#2b2a2e','#e8ddc4'],
  ['BAKERY','BREAD   •   PIES','#4a2f20','#f0d8a8'],
  ['THE  FOX','WINES   &   SPIRITS','#39191d','#e3c58a'],
  ['SAVINGS  BANK','HEAD   OFFICE','#1d2a33','#d9d6c2'],
  ['MAY’S  FLOWERS','FLORIST','#2c4030','#e4e0c4'],
  ['POST  OFFICE','HARBOUR   SERVICES','#4d1f1a','#f0e0b8']
]
// Which of a board's two lamps still burn. Unlisted boards have both.
const failed = { 3:[true,false], 6:[false,true], 10:[false,false] }
export const signLamps = tile => failed[tile] || [true,true]
export const lampSpread = .27

function atlas(cols, rows, width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width * cols
  canvas.height = height * rows
  const ctx = canvas.getContext('2d')
  const tiles = []
  for (let i = 0; i < cols * rows; ++i) {
    const x = i % cols * width, y = Math.floor(i / cols) * height
    ctx.save()
    ctx.translate(x,y)
    ctx.beginPath()
    ctx.rect(0,0,width,height)
    ctx.clip()
    draw(ctx,i,width,height)
    ctx.restore()
    const l = (x+4)/canvas.width, r=(x+width-4)/canvas.width
    const b = 1-(y+height-4)/canvas.height, t = 1-(y+4)/canvas.height
    tiles.push([l,b,r,b,r,t,l,t])
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, tiles }
}

export function makeCityPaint() {
  let seed = 909011
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0)/4294967296
  const signs = atlas(4, 9, 512, 192, (c,i,w,h) => {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (i < trades.length) {
      const [title,sub,base,ink] = trades[i]
      c.fillStyle = base
      c.fillRect(0,0,w,h)
      c.strokeStyle = c.fillStyle = ink
      c.lineWidth = 5
      c.strokeRect(12,11,w-24,h-22)
      c.lineWidth = 2
      c.strokeRect(22,21,w-44,h-42)
      c.font = 'bold 64px Georgia, serif'
      c.fillStyle = '#00000080'
      c.fillText(title,w/2+3,84,448)
      c.fillStyle = ink
      c.fillText(title,w/2,81,448)
      c.font = '600 24px Georgia, serif'
      c.fillText(sub,w/2,140,420)
      chips(c,w,h,random)
      wash(c,w,h,signLamps(i).flatMap((on,k) => on ? [[w*(k ? 1-lampSpread : lampSpread),-24]] : []),270)
    } else if (i < 16) {
      c.save()
      c.translate(w/2,h/2)
      c.rotate(-Math.PI/2)
      const label = ['HOTEL','ALES','TRAMS','POST'][i-12]
      c.fillStyle = ['#4a1c1c','#22322c','#17393a','#4d1f1a'][i-12]
      c.fillRect(-h/2,-w/2,h,w)
      c.strokeStyle = c.fillStyle = '#e8d8b0'
      c.lineWidth = 6
      c.strokeRect(-h/2+14,-w/2+13,h-28,w-26)
      c.font = 'bold 86px Georgia, serif'
      for (let j = 0; j < label.length; ++j) c.fillText(label[j],0,(j-(label.length-1)/2) * 87,125)
      c.restore()
      chips(c,w,h,random)
      // The top of a hanging board is the left of its tile.
      wash(c,w,h,[[-30,h/2]],520)
    } else if (i < 20) {
      const station = i % 2 === 0
      c.fillStyle = station ? '#762c19' : '#114454'
      c.fillRect(0,0,w,h)
      c.lineWidth = 6
      c.strokeStyle = c.fillStyle = '#efe7d6'
      c.strokeRect(12,12,w-24,h-24)
      c.font = 'bold 144px Arial, sans-serif'
      c.fillText(station ? 'A' : 'B', i<18 ? 362 : 142,102,150)
      c.translate(i<18 ? 148 : 364,96)
      if (i<18) c.scale(-1,1)
      c.beginPath()
      c.moveTo(-86,-14); c.lineTo(15,-14); c.lineTo(15,-46)
      c.lineTo(90,0); c.lineTo(15,46); c.lineTo(15,14); c.lineTo(-86,14)
      c.fill()
    } else if (i>=24) {
      drawPrint(c,i,w,h,random)
    } else {
      drawPoster(c,i-20,w,h)
    }
    // Tarnish, lichen and rain runs around old cast lettering.
    for (let j=0; j<550; ++j) {
      c.fillStyle = j%5 ? '#05070840' : '#edd8a733'
      c.fillRect(random()*w,random()*h,random()*3+.5,random()*6+.3)
    }
  })
  const windows = atlas(8, 3, 192, 320, (c,i,w,h) => {
    const lit = i<8, broken = i>=19
    const lightX = w*(.13+random()*.74), lightY = 55+random()*43
    const glass = c.createRadialGradient(lightX,lightY,12,lightX,lightY,258)
    glass.addColorStop(0, lit ? ['#ffc877','#ffe8ba','#d58c4b'][i%3] : '#54606a')
    glass.addColorStop(.4, lit ? '#995833' : '#2e3b45')
    glass.addColorStop(1, '#0a111b')
    c.fillStyle = glass
    c.fillRect(0,0,w,h)
    c.fillStyle = '#171618a8'
    c.fillRect(0,0,w,14+random()*35)
    for (let j=0; j<10; ++j) {
      c.fillStyle = j%2 ? '#16171961' : '#13172080'
      c.fillRect(random()*w,h,random()*54,-random()*110)
    }
    if (i%3 === 0) {
      for (let j=0; j<16 + i%7; ++j) {
        c.fillStyle = '#0d1e2690'
        c.fillRect(0,14+10*j,w,6)
        c.fillStyle = '#eadbb63b'
        c.fillRect(0,14+10*j,w,1.3)
      }
    } else {
      for (const sign of [-1,1]) {
        const width = random()*66+15
        for (let j=0;j<width;++j) {
          c.fillStyle = 'rgba(13,18,26,'+(.36+.29*Math.cos(.46*j))+')'
          c.fillRect(sign<0 ? j : w-j,0,1,h)
        }
      }
    }
    // Scratched, rain-streaked glass and irregular broken lights.
    for (let j=0;j<190;++j) {
      c.fillStyle = random()<.5 ? '#11121930' : '#b5c6de17'
      c.fillRect(random()*w, random()*h, .5+random()*2, 1+random()*35)
    }
    if (broken) fracture(c,i-19,w,h,random)
  })
  const grime = atlas(4,3,256,256,(c,i,w,h) => {
    if (i>=8) {
      soot(c,w,h,random)
      return
    }
    if (i === 7) {
      const pool = c.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,w*.49)
      pool.addColorStop(0,'#ffdb9dda')
      pool.addColorStop(.4,'#ffb16457')
      pool.addColorStop(1,'#ff933100')
      c.fillStyle = pool
      c.fillRect(0,0,w,h)
      return
    }
    for (let n=0;n<125;++n) {
      const x=random()*w, y=random()**3*65
      const path = c.createLinearGradient(0,y,0,y+random()*175+20)
      path.addColorStop(0,'#0e141987')
      path.addColorStop(1,'#080d1400')
      c.fillStyle = path
      c.fillRect(x,y,random()**4*24+1,h-y)
    }
  })
  return { signs, windows, grime }
}

// Fired enamel chips to black iron at the fixings, and rust bleeds down.
function chips(c,w,h,random) {
  for (let j=0;j<46;j++) {
    const edge = j%4
    const x = edge===0 ? random()*10 : edge===1 ? w-random()*10 : random()*w
    const y = edge===2 ? random()*9 : edge===3 ? h-random()*9 : random()*h
    c.fillStyle = j%3 ? '#1a120d' : '#6d3a1c'
    c.beginPath()
    c.ellipse(x,y,1+random()*(j<8?9:4),1+random()*3,random()*3,0,Math.PI*2)
    c.fill()
    if (j%5===0) {
      c.fillStyle = '#5a2f1650'
      c.fillRect(x-1,y,2+random()*3,12+random()*50)
    }
  }
}

function wash(c,w,h,pools,radius) {
  // Tile-sized mask: the atlas context is already translated and clipped.
  const mask = document.createElement('canvas')
  mask.width = w
  mask.height = h
  const m = mask.getContext('2d')
  m.fillStyle = '#3b3f4a'
  m.fillRect(0,0,w,h)
  m.globalCompositeOperation = 'lighter'
  for (const [x,y] of pools) {
    const g = m.createRadialGradient(x,y,0,x,y,radius)
    g.addColorStop(0,'#ffe9bc')
    g.addColorStop(.45,'#a3875a')
    g.addColorStop(1,'#00000000')
    m.fillStyle = g
    m.fillRect(0,0,w,h)
  }
  c.save()
  c.globalCompositeOperation = 'multiply'
  c.drawImage(mask,0,0)
  c.restore()
}

// Lit, intact and broken panes occupy different runs in the atlas. Keeping
// their probabilities separate prevents a uniform scatter of starbursts.
export function selectPane(random,light,damage) {
  if (random()<light) return Math.floor(random()*8)
  const draw=random()
  return draw<damage ? 19+Math.floor(draw*5/damage) : 8+Math.floor((draw-damage)*11/(1-damage))
}

function fracture(c,tile,w,h,random) {
  const [x,y,r]=[[28,237,79],[155,59,45],[74,177,34],[103,30,63],[183,259,81]][tile]
  const points=[]
  const count=11+tile
  for (let i=0;i<count;i++) {
    const a=(i+random()*.47)*Math.PI*2/count
    const radius=r*(.42+random()*.63)
    points.push([x+Math.cos(a)*radius,y+Math.sin(a)*radius*1.23])
  }
  c.beginPath()
  for (const [u,v] of points) c.lineTo(u,v)
  c.closePath()
  c.fillStyle='#04090e'
  c.fill()
  c.strokeStyle='#8396aa'
  c.lineWidth=.91
  c.stroke()
  for (const [i,p] of points.entries()) {
    if (i%2===0 && random()<.74) continue
    let [u,v]=p
    const a=Math.atan2(v-y,u-x)
    c.lineWidth=.35+random()*.72
    c.strokeStyle=i%3?'#b0bdcdaf':'#70839197'
    c.beginPath()
    c.moveTo(u,v)
    for (let j=0;j<8;j++) {
      const t=a+(random()-.5)*.49
      const step=8+random()*23
      u+=step*Math.cos(t)
      v+=step*Math.sin(t)
      c.lineTo(u,v)
      if (u<0 || v<0 || u>w || v>h) break
      if (random()<.29) {
        const branch=t+(random()<.5?1:-1)*.61
        c.lineTo(u+Math.cos(branch)*step*1.85,v+Math.sin(branch)*step*1.85)
        c.moveTo(u,v)
      }
    }
    c.stroke()
  }
}

function soot(c,w,h,random) {
  // Fine, layered charcoal blooms thin out toward the undamaged substrate.
  for (let i=0;i<66;i++) {
    const x=w*(.19+random()*.62),y=h*random()**1.8
    const radius=10+random()**2*57
    const puff=c.createRadialGradient(x,y,0,x,y,radius)
    puff.addColorStop(0,'#100e0cc5')
    puff.addColorStop(.54,'#1f1d1c80')
    puff.addColorStop(1,'#120f0b00')
    c.fillStyle=puff
    c.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  for (let i=0;i<450;i++) {
    const x=w*(.09+random()*.82),y=h*random()
    c.fillStyle=random()>.2?'#211c18a3':'#b7a6928e'
    c.fillRect(x,y,random()*4+.5,random()*5+.5)
  }
}
