import * as THREE from 'three'
import { deckSurface } from './ridge-deck.js'
import { markSnowPaths } from './ridge-snow.js'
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
  // These four surfaces receive their matched PBR sets once batching completes.
  return { plaster:null, timber:null, paving:null, stone:null,
    metal:texture(steel,true), deck:deckSurface(low) }
}

export function ridgeOcclusion(low) {
  const size = low ? 1024 : 2048
  const g = brush(size)
  const scale = size / 76
  // Red stores contact occlusion, green stores foot traffic, blue wheel ruts.
  g.fillStyle = '#fc0000'
  g.fillRect(0, 0, size, size)
  g.translate(size / 2, size / 2)
  g.scale(scale, scale)
  markSnowPaths(g)
  for (const b of boxes) {
    const x = b.x - b.w / 2, z = b.z - b.d / 2
    g.shadowBlur = scale * (b.y ? 1.8 : .85)
    g.shadowColor = b.y ? '#00000057' : '#000000b8'
    g.fillStyle = b.y ? '#b00000' : '#600000'
    g.fillRect(x,z,b.w,b.d)
    if (!b.y) {
      // Contact darkening extends just beyond the raised metal toe rail.
      g.shadowColor = '#000000dd'
      g.shadowBlur = scale * .27
      g.fillStyle = '#320000'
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
    function redraw() {
      g.save()
      g.translate(x,y)
      g.beginPath()
      g.rect(0,0,496,240)
      g.clip()
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      paint()
      g.restore()
    }
    redraw()
    const l=x/2048, r=(x+496)/2048, t=1-y/2048, b=1-(y+240)/2048
    loc[key]=[l,b,r,b,r,t,l,t]
    return redraw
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
  function station(key,label,sub,color) {
    tile(key, () => {
      background(color)
      block(17,15,462,4,white)
      polygon([[199,64],[231,27],[248,47],[266,35],[295,64]],white)
      text(label,248,111,85,white,444)
      block(41,161,414,3,white)
      text(sub,248,194,23,white,426)
    })
  }
  station('horizon','FROSTLINE','ALPINE   RELAY      /      3 248 M',ink)
  station('cocoa','CHALET  N°4','C H O C O L A T   •   C A F É','#a1371f')
  station('depot','DEPOT','C A B L E W A Y     /     0 2',blue)
  let outcome = ''
  const redrawManifest = tile('arrival', () => {
    // Start with opaque enamel each time, including on a rematch.
    background(ink)
    text('ARRIVALS',112,25,36,white,186)
    text('BASE CAMP   /   SOUTH',354,26,21,white,226)
    rescueList(g,block,text,outcome)
  })
  station('patrol','SKI PATROL','A L P I N E   R E S C U E','#b2281f')
  station('survey','OBSERVATORY','N O R T H   R I D G E    /    3 2 4 8',ink)
  station('shop','WORKSHOP','S E R V I C E    /    0 6',blue)
  station('hall','TRANSFER','W E S T     /     E A S T',ink)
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
  index += 2 // Keep the four glazed room views aligned on the final row.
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
  const sheet = texture(g)
  function updateManifest(winner) {
    const next = winner==='a' || winner==='b' ? winner : ''
    if (next===outcome) return
    outcome=next
    redrawManifest()
    sheet.needsUpdate=true
  }
  return { texture:sheet, loc, updateManifest }
}

// A single folded dispatch sheet pinned under the existing enamel header.
// The cabin number is written in marker, with a separate hand on each line.
function rescueList(g,block,text,winner) {
  const boarded=winner==='b'
  const green='#136240', red='#a1251b'
  g.save()
  g.translate(0,4)
  g.rotate(-.012)
  block(21,56,460,177,'#060d16a8')
  block(15,49,460,177,'#e6d9b7')
  block(15,49,460,4,'#f4edce')
  block(19,54,452,1,'#b39d7257')
  text('LAST RESCUE CABIN',246,75,31,'#182f3b',365)
  block(28,96,432,2,'#46545b')
  block(174,98,1.5,118,'#7a898a')
  block(318,98,1,118,'#7a898a')
  for (const y of [136,176,215]) block(179,y,279,1,'#798886')
  // Mid-page fold and bent corner.
  block(239,49,3,177,'#583d2511')
  block(242,49,2,177,'#ffffef78')
  g.fillStyle='#b5a280'
  g.beginPath()
  g.moveTo(452,226)
  g.lineTo(475,206)
  g.lineTo(475,226)
  g.fill()
  g.lineCap='round'
  g.lineJoin='round'
  g.strokeStyle='#153663'
  g.lineWidth=8
  g.beginPath()
  g.moveTo(77,111)
  g.bezierCurveTo(55,106,35,170,61,171)
  g.bezierCurveTo(83,173,98,109,78,112)
  g.moveTo(105,124)
  g.bezierCurveTo(128,91,161,114,129,142)
  g.lineTo(98,169)
  g.quadraticCurveTo(117,166,145,168)
  g.stroke()
  g.save()
  g.translate(99,199)
  g.rotate(-.037)
  g.strokeStyle=boarded ? green : '#972d22'
  g.lineWidth=2.8
  g.strokeRect(-64,-16,128,32)
  text(boarded?'6 ABOARD':'6 WAITING',0,0,24,boarded?green:'#962c23',116)
  g.restore()
  const names = ['Rosa','Milo','Inès','Yuna','Emil','Tariq']
  for (const [i,name] of names.entries()) {
    const x=183+(i%2)*142, y=117+Math.floor(i/2)*39
    const sold = winner==='a' && name==='Rosa'
    if (!sold) text(String(i+1),x+8,y+2,15,'#586260',18)
    g.save()
    g.translate(x+78,y)
    g.rotate([-.058,.018,-.019,-.081,.038,-.029][i])
    g.font=(i%3===0?'italic ':'')+'bold '+[34,30,33,31,31,32][i]+'px "Bradley Hand", "Segoe Print", "Chalkboard SE", cursive'
    g.fillStyle=['#122f5e','#2a3031','#283d62','#183356','#413c38','#162c59'][i]
    g.fillText(name,0,1,105)
    g.restore()
    if (boarded) {
      g.strokeStyle=green
      g.lineWidth=4.6
      g.beginPath()
      g.moveTo(x-1,y-2+i%4)
      g.lineTo(x+6+i%3,y+10)
      g.quadraticCurveTo(x+14,y-3,x+24+i%3,y-13+i%5)
      g.stroke()
    } else if (sold) {
      g.strokeStyle=red
      g.lineWidth=3.8
      g.beginPath()
      g.moveTo(x+39,y+5)
      g.lineTo(x+85,y)
      g.lineTo(x+127,y-6)
      g.stroke()
      g.save()
      g.translate(x+18,y)
      g.rotate(-.14)
      g.lineWidth=2
      g.strokeRect(-22,-11,44,22)
      text('SOLD',0,0,18,red,40)
      g.restore()
    }
  }
  /** @type {[number,number,number,string][]} */
  const pin = [[3,5,8,'#38231060'],[0,0,8,'#91291a'],[-1,-2,6,'#d34724'],[-2,-4,2,'#ffe5ab']]
  for (const x of [36,453]) {
    for (const [dx,dy,r,col] of pin) {
      g.fillStyle=col
      g.beginPath()
      g.arc(x+dx,63+dy,r,0,Math.PI*2)
      g.fill()
    }
  }
  g.restore()
}
