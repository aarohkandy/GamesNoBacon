import * as THREE from 'three'
import { drawPrint, drawPoster } from './city-prints.js'

// Trade names and interior curtains are painted into two atlases. Keeping
// the illumination in the artwork preserves individual lamps at a distance.
const trades = [
  ['LE  MERCURE','CAFÉ  •  BRASSERIE','#342421','#ffd697'],
  ['HÔTEL  ASTRÉE','CHAMBRES   ✦   SUITES','#41242b','#ffce94'],
  ['GALERIE  SAINT-CLAIR','EXPOSITIONS  •  SALON','#213539','#e6e2ca'],
  ['MÉTRO','ENTRÉE   /   TRAM  08','#163c3d','#efd58b'],
  ['PHARMACIE','DE  LA  GARE','#123e35','#d4f7db'],
  ['LE  JOURNAL','PRESSE   •   TABAC','#38362b','#f5e3be'],
  ['VERRERIE  DU  NORD','MAISON   FONDÉE   EN  1889','#373436','#f9e5c9'],
  ['BOULANGERIE','PAINS   •   PÂTISSERIE','#432e25','#ffcc91'],
  ['AU  RENARD','VINS   &   SPIRITUEUX','#302227','#edca86'],
  ['CAISSE  DE  CRÉDIT','BUREAU  CENTRAL','#242f34','#dbd9c2'],
  ['FLEURS  DE  MAI','ATELIER   FLORAL','#324437','#e6e3c4'],
  ['GRANDE  POSTE','SERVICES   DU   PORT','#313532','#ffe7b0']
]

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
      const halo = c.createLinearGradient(0,0,0,h)
      halo.addColorStop(0,'#0000008a')
      halo.addColorStop(.3,'#ffb76d22')
      halo.addColorStop(.72,'#ffc78306')
      halo.addColorStop(1,'#00000075')
      c.fillStyle = halo
      c.fillRect(0,0,w,h)
      c.lineWidth = 2
      c.strokeStyle = ink + 'a6'
      c.strokeRect(13,12,w-26,h-24)
      c.lineWidth = 1
      c.strokeRect(19,18,w-38,h-36)
      c.fillStyle = ink
      c.shadowColor = ink
      c.shadowBlur = 4
      c.font = 'bold 62px Georgia, serif'
      c.fillText(title,w/2,80,442)
      c.font = '600 22px Arial, sans-serif'
      c.fillText(sub,w/2,135,400)
      c.shadowBlur = 0
      for (const x of [23, w-23]) for (const y of [22,h-22]) {
        c.fillStyle = '#0e171c'
        c.fillRect(x-3,y-2,6,6)
        c.fillStyle = '#e2c498'
        c.fillRect(x-3,y-3,6,2)
      }
    } else if (i < 16) {
      c.save()
      c.translate(w/2,h/2)
      c.rotate(-Math.PI/2)
      const label = ['HÔTEL','CAFÉ','MÉTRO','POSTE'][i-12]
      c.fillStyle = ['#601820','#302426','#173839','#563614'][i-12]
      c.fillRect(-h/2,-w/2,h,w)
      c.strokeStyle = '#ff9b55'
      c.lineWidth = 6
      c.strokeRect(-h/2+14,-w/2+13,h-28,w-26)
      c.shadowBlur = 14
      c.shadowColor = '#ff9941'
      c.fillStyle = '#ffdfa1'
      c.font = 'bold 85px Georgia, serif'
      for (let j = 0; j < label.length; ++j) c.fillText(label[j],0,(j-(label.length-1)/2) * 87,125)
      c.restore()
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
