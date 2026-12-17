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
  const size = low ? 1024 : 2048
  const g = brush(size)
  const scale = size / 76
  const rnd = generator(703)
  g.fillStyle = '#fcfcfc'
  g.fillRect(0, 0, size, size)
  g.translate(size / 2, size / 2)
  g.scale(scale, scale)
  // Compressed paths left by the station service carts, with shallow tread.
  function track(points) {
    g.lineCap = 'round'
    for (const [width, color] of [[3.55, '#00000016'], [2.95, '#00000021'], [.29, '#0000004e']]) {
      g.lineWidth = Number(width)
      g.strokeStyle = String(color)
      for (const offset of width === .29 ? [-1,1] : [0]) {
        g.beginPath()
        for (const [i,[x,z]] of points.entries()) {
          const [nextX, nextZ] = points[Math.min(points.length-1, i+1)]
          const [prevX, prevZ] = points[Math.max(i-1,0)]
          const theta = Math.atan2(nextZ-prevZ, nextX-prevX)
          const a = x + Math.sin(theta) * offset, b = z - Math.cos(theta) * offset
          if (i === 0) g.moveTo(a,b)
          else g.lineTo(a,b)
        }
        g.stroke()
        if (offset) {
          g.setLineDash([.08,.12])
          g.stroke()
          g.setLineDash([])
        }
      }
    }
  }
  track([[-32,31],[-26,28],[-20,28],[-10,28],[-4,29],[8,27],[18,27],[21,24],[20,18],[20,10],[19,8],[16,6],[14,3],[12,0],[12,-16],[15,-20],[26,-20]])
  track([[-23,28],[-22,23],[-23,18],[-23,14],[-20,11],[-19,7],[-19,1]])
  track([[-23,-26],[-15,-29],[-8,-29],[2,-29],[11,-30],[20,-30],[26,-30],[29,-28],[29,-24],[27,-21]])
  track([[-32,24],[-31,8],[-29,5],[-29,-8],[-29,-17],[-31,-21],[-31,-25]])
  // Broken boot impressions on the final approach to the halls.
  for (const [x0,z0,x1,z1] of [[-5,28,-3,7],[17,28,20,18],[-33,12,-28,-8],[2,-28,-2,-18],[11,-19,13,-8],[32,17,31,-5]]) {
    const span = Math.hypot(x1-x0,z1-z0)
    for (let i = 0; i < span * 1.45; i++) {
      const f = i / (span * 1.45)
      g.save()
      g.translate(x0+(x1-x0)*f + (i%2 ? -.12 : .12) + Math.sin(f*8)*.28, z0+(z1-z0)*f)
      g.rotate(Math.atan2(x1-x0,z0-z1) + (rnd()-.5)*.45)
      g.fillStyle = '#0000006d'
      g.fillRect(-.065,-.15,.13,.15)
      g.fillRect(-.053,.035,.107,.086)
      g.restore()
    }
  }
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

// One insulated enamel and vinyl atlas for all wayfinding, machinery and signs.
export function ridgeSigns() {
  const g = brush(2048)
  const ink = '#122934', white = '#fff8df', orange = '#ff6228', blue = '#167990', yellow = '#ffd048'
  const loc = {}
  let index = 0
  function tile(key, paint) {
    if (index>=32) throw new RangeError('Frostline sign atlas exhausted at '+key)
    const x = (index%4)*512+8, y = Math.floor(index/4)*256+8
    ++index
    g.save()
    g.translate(x,y)
    g.beginPath()
    g.rect(0,0,496,240)
    g.clip()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    paint()
    g.restore()
    const l=x/2048, r=(x+496)/2048, t=1-y/2048, b=1-(y+240)/2048
    loc[key]=[l,b,r,b,r,t,l,t]
  }
  function block(x,y,w,h,col) {
    g.fillStyle=col
    g.fillRect(x,y,w,h)
  }
  const background = col => block(0,0,496,240,col)
  function text(label,x,y,size,color,max=470) {
    g.fillStyle=color
    g.font='900 '+size+'px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'
    g.fillText(label,x,y+size*.04,max)
  }
  function polygon(coords,color) {
    g.beginPath()
    for (const [x,y] of coords) g.lineTo(x,y)
    g.closePath()
    g.fillStyle=color
    g.fill()
  }
  for (const [site,color,name] of [['A',orange,'CABLEWAY'],['B',blue,'GALLERY']]) {
    tile(site, () => {
      background(ink)
      block(7,7,190,226,color)
      text(site,102,124,191,white,176)
      text('UPLINK',345,76,46,white,251)
      block(223,111,245,4,color)
      text(name,345,161,51,white,248)
    })
    tile('mark'+site, () => text(site,248,120,280,white))
    for (const side of ['L','R']) {
      tile(site+side, () => {
        background(ink)
        block(8,8,480,224,white)
        text(site,side==='L'?364:139,122,220,color)
        if (side==='R') { g.translate(496,0); g.scale(-1,1) }
        polygon([[38,121],[126,32],[126,92],[236,92],[236,149],[126,149],[126,209]],ink)
      })
    }
  }
  for (const [key,label,sub,color] of [
    ['horizon','FROSTLINE','ALPINE   RELAY      /      3 248 M',ink],
    ['cocoa','CHALET  N°4','C H O C O L A T   •   C A F É','#a1371f'],
    ['depot','DEPOT','C A B L E W A Y     /     0 2',blue],
    ['arrival','ARRIVALS','B A S E   C A M P    •    S O U T H',ink],
    ['patrol','SKI PATROL','A L P I N E   R E S C U E','#b2281f'],
    ['survey','OBSERVATORY','N O R T H   R I D G E    /    3 2 4 8',ink],
    ['shop','WORKSHOP','S E R V I C E    /    0 6',blue],
    ['hall','TRANSFER','W E S T     /     E A S T',ink]
  ]) tile(key, () => {
    background(color)
    block(17,15,462,4,white)
    polygon([[199,64],[231,27],[248,47],[266,35],[295,64]],white)
    text(label,248,111,85,white,444)
    block(41,161,414,3,white)
    text(sub,248,194,23,white,426)
  })
  tile('hatch', () => {
    background(yellow)
    for (let x=-192; x<608; x+=124) polygon([[x,0],[x+62,0],[x+191,240],[x+129,240]],ink)
  })
  tile('equip', () => {
    background(white)
    block(14,14,468,46,ink)
    text('RIDGE   /   WEATHER  SYSTEMS',246,35,24,white,420)
    text('FX–24',170,125,79,ink,266)
    for (let i=0; i<35; ++i) block(320+4*i,87,1+i%3,81,ink)
    text('EQUIPMENT   •   ID  009582  /  CH',245,205,25,ink,420)
  })
  tile('contour', () => {
    background('#eee7d2')
    for (let i=0; i<35; ++i) {
      g.beginPath()
      for (let x=-10;x<502;x+=4) {
        const y=i*9+Math.sin(x/49+i/15)*25+Math.cos(x/21-i/4)*15
        g.lineTo(x,y)
      }
      g.lineWidth=i%5===0?2.4:1.3
      g.strokeStyle='#6f9599'
      g.stroke()
    }
    g.lineWidth=7
    g.strokeStyle=orange
    g.beginPath()
    for (const [x,y] of [[22,189],[81,154],[185,178],[246,78],[314,116],[371,96],[453,151]]) g.lineTo(x,y)
    g.stroke()
    block(7,7,296,42,ink)
    text('TRAIL   /   07',153,28,23,white)
  })
  tile('clock', () => {
    g.translate(248,120)
    g.scale(496/240,1)
    g.beginPath()
    g.arc(0,0,119,0,Math.PI*2)
    g.fillStyle=ink
    g.fill()
    g.beginPath()
    g.arc(0,0,111,0,Math.PI*2)
    g.fillStyle=white
    g.fill()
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
    block(-7,-7,14,14,orange)
  })
  tile('hazard', () => {
    background('#e56b2b')
    polygon([[44,210],[137,26],[230,210]],ink)
    polygon([[68,195],[137,55],[205,195]],yellow)
    text('!',137,143,100,ink)
    text('CAUTION',349,88,39,white,225)
    text('MOVING CABLE',349,150,27,white,225)
  })
  // Soft transparent graphics are drawn as a batched weather layer, while
  // solid markings retain the crisp alpha-tested material used by the signs.
  const rnd = generator(1884)
  tile('sole', () => {
    for (let i=0;i<2;i++) {
      g.save()
      g.translate(248 + (i ? 0 : 6),120 + (i ? 0 : 9))
      g.scale(2,1)
      g.fillStyle=i?'#45628090':'#f7fcffc2'
      g.beginPath()
      g.roundRect(-41,-104,82,128,39)
      g.roundRect(-34,40,68,58,16)
      g.fill()
      g.restore()
    }
    for (let i=0;i<5;i++) {
      block(190,53+i*17,116,6,'#213d574e')
      block(239,53+i*17,18,6,'#c4daee44')
    }
  })
  tile('track', () => {
    for (let side=0;side<2;side++) {
      const x=side?385:42
      block(x-14,0,93,240,'#84a4bd4f')
      block(x+56,0,11,240,'#ffffff7a')
      for (let i=0;i<8;i++) {
        const z=i*30
        polygon([[x,z],[x+29,z+12],[x+29,z+25],[x,z+14]],'#435d7675')
        polygon([[x+31,z+12],[x+57,z],[x+57,z+14],[x+31,z+25]],'#435d7675')
      }
    }
    for (let i=0;i<1100;i++) block(24+rnd()*449,rnd()*240,rnd()*5,rnd()*4,i%2?'#66829f22':'#ffffff3e')
  })
  tile('lamp', () => {
    for (let i=24;i>0;i--) {
      g.fillStyle='#ffb7610d'
      g.beginPath()
      g.ellipse(248,120,10*i,4.92*i,0,0,Math.PI*2)
      g.fill()
    }
  })
  tile('scuff', () => {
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
  tile('vents', () => {
    background('#26353c')
    for (let i=0;i<13;i++) {
      block(0,i*19,496,12,'#53666e')
      block(0,i*19,496,3,'#91a3a4')
    }
    for (const x of [10,164,327,482]) block(x,0,6,240,ink)
  })
  tile('sleet', () => {
    for (let i=0;i<360;i++) {
      const x=12+rnd()*465, h=17+rnd()**3*206
      block(x,0,rnd()*5,h,'#2f211d1f')
    }
  })
  tile('summit', () => {
    background(ink)
    text('B',46,118,135,blue,79)
    text('A',448,118,135,orange,79)
    polygon([[90,119],[169,46],[169,96],[231,96],[231,145],[169,145],[169,194]],white)
    polygon([[406,119],[327,46],[327,96],[265,96],[265,145],[327,145],[327,194]],white)
  })
  paintLodgeRooms(g, tile, block, polygon)
  return { texture:texture(g), loc }
}
