import * as THREE from 'three'
import { snowLayers } from './ridge-materials.js'
import { paintLodgeRooms } from './ridge-windows.js'
import { boxes } from '../shared/ridge.js'

function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function brush(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}

function texture(g, wrap = false) {
  const map = new THREE.CanvasTexture(g.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  if (wrap) map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

export function ridgeSurfaces(low) {
  const rnd = generator(8456)
  const snow = snowLayers(low)
  const steel = brush(low ? 256 : 512)
  const size = steel.canvas.width
  steel.fillStyle = '#ecebe9'
  steel.fillRect(0,0,size,size)
  // Fine abrasions in the powder coating, with occasional exposed steel.
  for (let i=0;i<3800;i++) {
    const x=rnd()*size, y=rnd()*size
    steel.fillStyle = i%3 ? '#46362a23' : '#ffffffa6'
    steel.fillRect(x,y,(.7+rnd()**3*8)*size/512,.4+rnd()*.9)
  }
  for (let i=0;i<175;i++) {
    const x=rnd()*size, y=rnd()*size
    steel.fillStyle = '#674f3a23'
    steel.fillRect(x,y,.7+rnd()*1.3,(8+rnd()**3*59)*size/512)
  }
  const deck = brush(512)
  deck.fillStyle = '#989da1'
  deck.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 512; i += 128) {
    for (let j = 0; j < 512; j += 128) {
      const col = Math.floor(207 + rnd() * 31)
      deck.fillStyle = 'rgb(' + col + ',' + col + ',' + col + ')'
      deck.fillRect(i + 1, j + 1, 126, 126)
      deck.fillStyle = '#78818d'
      for (const u of [7, 120]) for (const v of [7, 120]) deck.fillRect(i + u, j + v, 2, 2)
      for (let n = 0; n < 450; n++) {
        deck.fillStyle = n % 2 ? '#0000000e' : '#ffffff33'
        deck.fillRect(i + 4 + rnd() * 120, j + 4 + rnd() * 120, 1.5, .6)
      }
    }
  }
  // These four surfaces receive their matched PBR sets once batching completes.
  return { plaster:null, timber:null, paving:null, stone:null,
    metal:texture(steel,true), deck:texture(deck,true), snow }
}

export function ridgeOcclusion(low) {
  const size = low ? 512 : 1024
  const g = brush(size)
  const scale = size / 76
  g.fillStyle = '#fcfcfc'
  g.fillRect(0, 0, size, size)
  g.translate(size / 2, size / 2)
  g.scale(scale, scale)
  for (const b of boxes) {
    const x = b.x - b.w / 2, z = b.z - b.d / 2
    g.shadowBlur = scale * (b.y ? 1.8 : .85)
    g.shadowColor = b.y ? '#00000057' : '#000000b8'
    g.fillStyle = b.y ? '#b0b0b0' : '#606060'
    g.fillRect(x,z,b.w,b.d)
    if (!b.y) {
      // Contact darkening extends just beyond the raised metal toe rail.
      g.shadowColor = '#000000dd'
      g.shadowBlur = scale * .27
      g.fillStyle = '#323232'
      g.fillRect(x-.032,z-.032,b.w+.064,b.d+.064)
    }
  }
  g.setTransform(1,0,0,1,0,0)
  g.shadowColor='transparent'
  g.fillStyle='#ffffff'
  g.fillRect(0,0,8,8)
  const map = new THREE.CanvasTexture(g.canvas)
  map.anisotropy = 4
  map.channel = 1
  return map
}

// One sheet for the station's signs and the views in its windows. Signs are the
// vitreous enamel, painted board and cast iron a mountain railway had in 1947.
// Each tile is drawn at the shape of the sign that wears it, so nothing is stretched.
export function ridgeSigns() {
  const g = brush(2048)
  const ink = '#122934', white = '#fff8df'
  // Enamel colours: Prussian blue, signal red, bottle green, chrome cream.
  const blue = '#1d3a5f', red = '#8c2a20', green = '#1f4a3c', ivory = '#e9e0c6', black = '#181a1b'
  const siteA = '#b9491c', siteB = '#1d6478'
  const loc = {}
  let index = 0
  const rnd = generator(1884)
  // aspect: width over height of the finished sign; paint draws in (240 * aspect) x 240.
  function tile(key, aspect, paint) {
    if (index>=32) throw new RangeError('Frostline sign atlas exhausted at '+key)
    const x = (index%4)*512+8, y = Math.floor(index/4)*256+8
    ++index
    g.save()
    g.translate(x,y)
    g.beginPath()
    g.rect(0,0,496,240)
    g.clip()
    g.scale(496/(240*aspect), 1)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    paint(240*aspect)
    g.restore()
    const l=x/2048, r=(x+496)/2048, t=1-y/2048, b=1-(y+240)/2048
    loc[key]=[l,b,r,b,r,t,l,t]
  }
  function block(x,y,w,h,col) {
    g.fillStyle=col
    g.fillRect(x,y,w,h)
  }
  function text(label,x,y,size,color,max=470,face='"Gill Sans", "Gill Sans MT", "Trebuchet MS", sans-serif') {
    g.fillStyle=color
    g.font='bold '+size+'px '+face
    g.fillText(label,x,y+size*.04,max)
  }
  const serif = '"Times New Roman", Georgia, serif'
  function polygon(coords,color) {
    g.beginPath()
    for (const [x,y] of coords) g.lineTo(x,y)
    g.closePath()
    g.fillStyle=color
    g.fill()
  }
  function disc(x,y,r,color) {
    g.fillStyle=color
    g.beginPath()
    g.arc(x,y,r,0,Math.PI*2)
    g.fill()
  }
  // Years on a mountain wall: grime, chipped corners, rust weeping from the screws.
  function weather(w, amount = 1) {
    for (let i=0;i<900*amount;i++) block(rnd()*w, rnd()*240, 1+rnd()*5, .6+rnd()*2.5, i%3 ? '#1a140e24' : '#fff6e01c')
    for (let i=0;i<26*amount;i++) {
      const x=rnd()*w, h=30+rnd()*150
      block(x, rnd()*90, 1+rnd()*3, h, '#3a241012')
    }
    for (let i=0;i<9*amount;i++) {
      const top=rnd()<.5, x=rnd()<.6 ? (rnd()<.5 ? rnd()*22 : w-rnd()*22) : rnd()*w, y=top ? rnd()*9 : 240-rnd()*9
      disc(x,y,4+rnd()*8,'#6b3b1ccc')
      disc(x+rnd()*3-1.5,y+rnd()*3-1.5,2+rnd()*5,'#1c1411')
    }
    const shade=g.createRadialGradient(w/2,100,20,w/2,120,w*.66)
    shade.addColorStop(0,'#ffffff00')
    shade.addColorStop(1,'#1c120a5c')
    block(0,0,w,240,shade)
  }
  function screws(w) {
    for (const x of [19,w-19]) for (const y of [19,221]) {
      block(x-2,y,4,26,'#6a35144a')
      disc(x,y,8,'#2b221b')
      disc(x-1,y-1,4.5,'#8d7a62')
    }
  }
  // A vitreous enamel plate: coloured ground, a ruled border inset from the edge.
  function enamel(w, ground, line) {
    block(0,0,w,240,ground)
    g.strokeStyle=line
    g.lineWidth=7
    g.strokeRect(13,13,w-26,214)
  }
  function finish(w, amount) {
    screws(w)
    weather(w, amount)
  }
  function arrow(x, y, side, color) {
    polygon([[x+side*62,y],[x+side*14,y-42],[x+side*14,y-15],[x-side*62,y-15],[x-side*62,y+15],[x+side*14,y+15],[x+side*14,y+42]],color)
  }

  for (const [site,color,name] of [['A',siteA,'CABLEWAY'],['B',siteB,'GALLERY']]) {
    tile(site, 2.3, w => {
      enamel(w, ivory, color)
      disc(120,120,84,color)
      text(site,120,122,138,ivory,130,serif)
      text(name,(w+200)/2,104,66,black,w-250)
      text('R E L A Y',(w+200)/2,170,34,color,w-250)
      finish(w)
    })
    // Painted on the floor in a yardman's brush: the letter and a ring, worn through.
    tile('mark'+site, 1, () => {
      g.strokeStyle=ivory
      g.lineWidth=15
      g.beginPath()
      g.arc(120,120,96,0,Math.PI*2)
      g.stroke()
      text(site,120,126,150,ivory,170,serif)
      g.globalCompositeOperation='destination-out'
      for (let i=0;i<700;i++) block(rnd()*240,rnd()*240,1+rnd()*11,1+rnd()*4,'#000000')
      g.globalCompositeOperation='source-over'
    })
    for (const side of ['L','R']) {
      tile(site+side, 2.3, w => {
        const way = side==='L' ? -1 : 1
        const at = side==='L' ? [w-92,120,(w-170)/2] : [92,120,(w+170)/2]
        enamel(w, ivory, black)
        disc(at[0],at[1],70,color)
        text(site,at[0],122,112,ivory,110,serif)
        arrow(at[2]+way*40,92,way,black)
        text(name,at[2],180,42,black,250)
        finish(w)
      })
    }
  }
  tile('horizon', 3.6, w => {
    enamel(w, blue, white)
    text('FROSTLINE',w/2,104,118,white,w-90,serif)
    text('NORTHERN MOUNTAIN RAILWAY  \u00b7  2140 m',w/2,190,34,white,w-100)
    finish(w)
  })
  tile('cocoa', 3.8, w => {
    block(0,0,w,240,'#4f2119')
    for (let y=0;y<240;y+=48) block(0,y,w,2,'#1d0c0877')
    g.strokeStyle='#c9a86a'
    g.lineWidth=5
    g.strokeRect(14,14,w-28,212)
    text('BUFFET',w/2,100,108,'#ecdcb4',w-120,serif)
    text('TEA  \u00b7  SOUP  \u00b7  HOT MILK',w/2,184,38,'#ecdcb4',w-130,serif)
    weather(w, 1.6)
  })
  for (const [key,aspect,label,sub,ground,line,paint] of [
    ['depot',3.3,'ENGINE SHED','No. 2  ROAD',black,ivory,ivory],
    ['arrival',3,'ARRIVALS','PLATFORM  1',blue,white,white],
    ['patrol',2.6,'STATION MASTER','KNOCK AND ENTER',green,ivory,ivory],
    ['survey',3.6,'SIGNAL BOX','NORTH END  \u00b7  STAFF ONLY',black,ivory,ivory],
    ['shop',3.4,'PARCELS OFFICE','LEFT LUGGAGE',green,ivory,ivory],
    ['hall',3.4,'BOOKING HALL','TICKETS  \u00b7  WAITING ROOM',blue,white,white]
  ]) tile(String(key), Number(aspect), w => {
    enamel(w, String(ground), String(line))
    text(String(label),w/2,100,88,String(paint),w-74)
    block(w*.22,154,w*.56,3,String(paint))
    text(String(sub),w/2,190,31,String(paint),w-90)
    finish(w)
  })
  // Crate stencil, and a worn red rule for painted edges.
  tile('hatch', 2.07, w => {
    block(0,0,w,240,'#7b3a2a')
    weather(w, 2)
  })
  tile('equip', 2.07, w => {
    block(0,0,w,240,'#8a7658')
    text('N. M. R.',w/2,86,66,black,w-60,serif)
    text('STORES  No. 24',w/2,166,48,black,w-60,serif)
    weather(w, 2)
  })
  // The winter timetable, posted in a wooden case.
  tile('contour', .75, w => {
    block(0,0,w,240,'#33241a')
    block(9,9,w-18,222,'#d9cdae')
    text('N. M. R.',w/2,27,14,black,w-30,serif)
    text('WINTER SERVICE',w/2,44,17,red,w-28,serif)
    text('1947  \u2013  48',w/2,61,12,black,w-30,serif)
    block(17,72,w-34,2,black)
    const stops=['Harbour Jn','Larch Halt','Sawmill','Chalet','FROSTLINE','Headwall','Summit']
    for (let i=0;i<14;i++) {
      const y=84+i*9.6
      g.textAlign='left'
      text(stops[i%7],18,y,8,black,66,serif)
      g.textAlign='center'
      for (let j=0;j<3;j++) text(((6+i+j*4)%24)+'.'+((i*13+j*17)%5)+'5',98+j*25,y,8,black,23,serif)
      block(17,y+4.6,w-34,.5,'#00000055')
    }
    weather(w, .5)
  })
  tile('clock', 1, () => {
    g.translate(120,120)
    disc(0,0,119,ink)
    disc(0,0,111,white)
    for (let i=0;i<60;i++) {
      const major=i%5===0
      block(major?-3.5:-1, -103,major?7:2,major?18:6,ink)
      g.rotate(Math.PI/30)
    }
    g.save()
    g.rotate(-Math.PI/3)
    block(-5,-61,10,70,ink)
    g.restore()
    g.rotate(Math.PI*.34)
    block(-4,-82,8,90,ink)
    block(-7,-7,14,14,'#8c2a20')
  })
  tile('hazard', 1.6, w => {
    enamel(w, red, ivory)
    text('NOTICE',w/2,58,54,ivory,w-60,serif)
    block(46,92,w-92,4,ivory)
    text('PASSENGERS MUST NOT',w/2,128,31,ivory,w-44)
    text('CROSS THE LINE',w/2,166,31,ivory,w-44)
    text('BY ORDER',w/2,206,22,ivory,w-60)
    finish(w)
  })
  // Soft transparent graphics are drawn as a batched weather layer, while
  // solid markings retain the crisp alpha-tested material used by the signs.
  tile('lamp', 496/240, () => {
    for (let i=24;i>0;i--) {
      g.fillStyle='#ffb7610d'
      g.beginPath()
      g.ellipse(248,120,10*i,4.92*i,0,0,Math.PI*2)
      g.fill()
    }
  })
  tile('scuff', 496/240, () => {
    for (let i=23;i>0;i--) {
      g.fillStyle='#51688009'
      g.beginPath()
      g.ellipse(248,120,10*i,4.95*i,0,0,Math.PI*2)
      g.fill()
    }
    for (let i=0;i<1300;i++) {
      const a=rnd()*Math.PI*2, r=Math.sqrt(rnd())
      block(248+Math.sin(a)*228*r,120+Math.cos(a)*108*r,1+rnd()*8,.4+rnd()*3,i%4?'#4a68852e':'#f3fcff6b')
    }
  })
  tile('sleet', 496/240, () => {
    for (let i=0;i<360;i++) {
      const x=12+rnd()*465, h=17+rnd()**3*206
      block(x,0,rnd()*5,h,'#2f211d1f')
    }
  })
  // What a window in an outside wall shows from within: old glass frosted over, holding
  // the colour of the evening behind it and showing nothing of it.
  tile('dusk', 496/240, () => {
    const sky=g.createLinearGradient(0,0,0,240)
    sky.addColorStop(0,'#4a5f8c')
    sky.addColorStop(.55,'#7a86ab')
    sky.addColorStop(.8,'#a18c9c')
    sky.addColorStop(1,'#6d6a80')
    block(0,0,496,240,sky)
    // Thicker and thinner frost, so the light through it is uneven.
    for (let i=0;i<60;i++) {
      const x=rnd()*496, y=rnd()*240, r=18+rnd()*64
      const soft=g.createRadialGradient(x,y,1,x,y,r)
      soft.addColorStop(0, i%2 ? '#dfe6f526' : '#1b28442e')
      soft.addColorStop(1, i%2 ? '#dfe6f500' : '#1b284400')
      block(x-r,y-r,r*2,r*2,soft)
    }
    // Ferns of ice grown in from the frame: a stem, and barbs that shorten to its tip.
    for (let n=0;n<110;n++) {
      const side=n%4
      let x=side===0 ? 0 : side===1 ? 496 : rnd()*496
      let y=side===2 ? 240 : side===3 ? 0 : 40+rnd()*200
      let a=Math.atan2(120-y,248-x)+(rnd()-.5)*1.5
      const length=side===3 ? 14+rnd()*26 : 24+rnd()**2*78
      for (let t=0;t<length;t+=4) {
        a+=(rnd()-.5)*.28
        const nx=x+Math.cos(a)*4, ny=y+Math.sin(a)*4, left=1-t/length
        for (const [turn,reach] of [[0,0],[.95,left*13],[-.95,left*13]]) {
          g.strokeStyle='#e8eefb'+(turn ? '3a' : '55')
          g.lineWidth=turn ? .9 : 1.4
          g.beginPath()
          g.moveTo(x,y)
          g.lineTo(turn ? x+Math.cos(a+turn)*reach : nx, turn ? y+Math.sin(a+turn)*reach : ny)
          g.stroke()
        }
        x=nx
        y=ny
      }
    }
    // Where the room's warmth has run a drop down through it.
    for (let i=0;i<9;i++) {
      let x=20+rnd()*456, y=60+rnd()*90
      for (const end=y+30+rnd()*110;y<end;y+=3) block(x+=(rnd()-.5)*1.6,y,2.2,3.2,'#1d2a4668')
      disc(x+1,y,2.6,'#d5def26a')
    }
    for (let i=0;i<3200;i++) block(rnd()*496,rnd()*240,1+rnd()*1.6,1+rnd(),i%3?'#f1f5ff1c':'#0b12261c')
  })
  // The departures boards over the hall's side doors: dark green, chalked up by hand, and
  // the strike written across the morning cars.
  for (const [site,way] of [['A','CABLEWAY'],['B','GALLERY']]) tile('departs'+site, 2.3, w => {
    const chalk = '#e8e4d2', faint = '#b9bfae', hand = '"Chalkboard SE", "Segoe Print", "Comic Sans MS", cursive'
    block(0,0,w,240,'#1d382c')
    for (let i=0;i<500;i++) block(rnd()*w,rnd()*240,4+rnd()*30,1+rnd()*3,'#dfe4d40a')
    text('DEPARTURES',w*.4,31,44,chalk,w*.68,serif)
    g.strokeStyle=chalk
    g.lineWidth=5
    g.beginPath()
    g.arc(w-52,42,30,0,Math.PI*2)
    g.stroke()
    text(site,w-52,43,44,chalk,50,serif)
    block(18,62,w-36,3,faint)
    for (const [i,[time,place]] of [['07.40',way],['09.15',way],['13.05','HARBOUR JN'],['16.30','SUMMIT']].entries()) {
      const y=88+i*42
      text(time,78,y,34,chalk,110,hand)
      g.textAlign='left'
      text(place,150,y,34,chalk,w-175,hand)
      g.textAlign='center'
      if (i<2) block(30,y-2+i*3,w-90,5,chalk)
    }
    g.save()
    g.translate(w*.62,116)
    g.rotate(-.16)
    text('STRIKE',0,0,104,'#f4efe2',w*.7,hand)
    block(-w*.3,48,w*.6,7,'#d8563c')
    g.restore()
  })
  // The pane shader reads the four rooms from the bottom row of the sheet.
  index = 28
  paintLodgeRooms(g, (key, paint) => tile(key, 496/240, paint), block, polygon)
  return { texture:texture(g), loc }
}
