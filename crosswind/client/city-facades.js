import { walls } from './city-mesh.js'
import { buildYard, yardStyle } from './city-courtyards.js'
import { selectPane, signLamps, lampSpread } from './city-paint.js'
import { gooseneck } from './city-fittings.js'
import { bayOverlap, dormers, landmarks } from './city-landmarks.js'
import { boxes } from '../shared/storm.js'

const iron = 0x323f45, brass = 0xab8857, ash = 0x534d47, grey = 0x808281
const cornice = 0xe2d4bb, light = 0xefe9dc, black = 0x211f1f
const trim = [0x405659, 0x70483b, 0x4a5652, 0x293d47, 0x683c2b, 0x374837]
const stucco = [0xc7c6c5, 0xabb6c4, 0xe6e5e1, 0xd9ced1, 0xb69582, 0xbabfbe]
const outer = ['plaster','masonry','plaster','brick','brick','masonry']
const pitch = 3.35
const landing = 4.15
const buildings = boxes.filter(b => b.kind === 'building' || b.kind === 'upper')

// Curved lintels consist of wedge-shaped dressed stones, including the return
// visible from below. The recessed glass sits behind a separate iron fanlight.
function lintel(f,u,y,w,v,depth,stone) {
  const rx = w * .5, rise = rx * .39
  const point = (a,s,d) => f.pt(u+(rx+s)*Math.cos(a),y+(rise+s)*Math.sin(a),d)
  for (let i=0; i<9; ++i) {
    const a = Math.PI*i/9+.006, b = Math.PI*(i+1)/9-.006
    const k = i === 4 ? .21 : .12
    const front = v+(i===4 ? .055 : 0)
    f.quad('concrete',i%3 ? stone : 0xd5c5ad,point(a,0,front),point(a,k,front),point(b,k,front),point(b,0,front))
    f.quad('concrete',stone,point(a,0,v-depth),point(a,0,front),point(b,0,front),point(b,0,v-depth))
  }
}

function balcony(f, u, y, w, detail) {
  f.relief(u,y,.84,w+.24,.19,.96,cornice,'concrete')
  f.relief(u,y+.085,.88,w+.29,.075,.99,grey,'concrete')
  f.relief(u,y+.2,.78,w,.062,.065,iron,'iron',true)
  f.relief(u,y+.96,.80,w+.1,.073,.095,iron,'iron',true)
  f.plane(u,y+.81,.79,w,.035,brass,'iron')
  for (const sign of [-1,1]) {
    const x = u+sign*w*.5
    f.relief(x,y+.55,.78,.065,.92,.08,iron,'iron',true)
    f.relief(x,y+.96,.78,.075,.065,.76,iron,'iron',true)
    f.relief(x,y+.52,.42,.043,.81,.062,iron,'iron',true)
    f.beam([x-sign*.19,y-.52,.01],[x-sign*.19,y-.07,.71],.075,grey,'iron',4)
  }
  const n = Math.ceil(w/.17)
  for (let i=1;i<n;i++) {
    const x=u+(i/n-.5)*w
    f.plane(x,y+.58,.788,.028,.79,iron,'iron')
    if (detail && i%2) {
      f.beam([x-.13,y+.49,.8],[x,y+.73,.8],.012,brass,'iron',3)
      f.beam([x+.13,y+.49,.8],[x,y+.73,.8],.012,brass,'iron',3)
    }
  }
}

function upperWindow(f, art, u, y, w, h, options) {
  const { featured, random, stone, detail, curve, tint, balcony:hasRail } = options
  const tile = selectPane(random,.155,.139)
  const sill = hasRail ? y-h/2-.22 : y-h/2
  const centre = (sill+y+h/2)/2
  const height = y+h/2-sill
  // A dark jamb is offset from the glass, with a separate weathered oak sash.
  f.plane(u,centre,-.173,w+.012,height+.025,light,'pane',art.windows.tiles[tile])
  f.relief(u,sill-.026,.19,w+.37,.126,.395,stone,'concrete')
  f.plane(u,sill-.164,.018,w+.1,.065,ash,'iron')
  f.plane(u,centre,-.118,.065,height,tint,'iron')
  f.plane(u,y+h*.16,-.115,w,.074,tint,'iron')
  if (detail) f.plane(u,centre-.16,-.112,w,.045,black,'iron')
  if (featured) {
    for (const s of [-1,1]) {
      f.relief(u+s*(w/2+.045),centre,.075,.115,height+.12,.25,stone,'concrete')
      f.plane(u+s*(w/2-.047),centre,-.105,.1,height,tint,'iron')
    }
    f.relief(u,y+h/2+.08,.143,w+.34,.15,.25,stone,'concrete')
    if (curve) lintel(f,u,y+h/2+.13,w+.12,.164,.13,stone)
    else {
      f.relief(u,y+h/2+.195,.245,w+.51,.073,.32,stone,'concrete')
      f.plane(u,y+h/2+.244,.247,w+.54,.027,iron,'iron')
    }
    if (random() < .48) f.plane(u,sill-.47,.013,w+.29,.83,0xffffff,'stain',art.grime.tiles[Math.floor(random()*7)])
  } else {
    f.plane(u,y+h/2+.055,.04,w+.26,.12,stone,'concrete')
    for (const s of [-1,1]) f.plane(u+s*(w/2-.045),centre,-.122,.1,height+ .009,tint,'iron')
  }
  if (hasRail) balcony(f,u,sill-.06,w+.42,detail)
}

function upperRows(f, art, w, top, tone, random, high) {
  const featured = Math.abs(f.x) <= 9.05 && Math.abs(f.nx) > .9 || f.nz && Math.abs(f.x)<17
  const mat = outer[tone], colour = stucco[tone]
  const end = Math.round((top-landing)/pitch)
  const count = Math.max(1,Math.round((w-.5)/(tone%2 ? 2.67 : 2.98)))
  const span = (w-.34)/count
  const width = Math.min(1.55,span*.56)
  const stone = tone === 5 ? 0xb4b5ac : tone === 0 ? light : cornice
  const tint = trim[tone]
  for (let row=0;row<end;++row) {
    const y = landing+pitch*row
    const highWindow = row===0
    const height = highWindow ? 2.14 : 1.88
    const bottom = highWindow ? .55 : .68
    const centre = y+bottom+height/2
    // Exposed vertical surfaces are cut around the apertures. They are not a
    // printed window sheet: recess depth and sills remain visible end-on.
    f.relief(0,y+bottom/2,0,w,bottom,.23,colour,mat)
    const band = pitch-height-bottom
    f.relief(0,y+pitch-band/2,0,w,band,.23,colour,mat)
    for (let k=0;k<=count;++k) {
      const edge = k===0||k===count
      const pier = edge ? (span-width)/2+.17 : span-width
      const u = edge ? (k===0?-1:1)*(w-pier)/2 : (k-count/2)*span
      f.relief(u,centre,0,pier,height,.23,colour,mat)
    }
    for (let k=0;k<count;++k) {
      const u = (k+.5-count/2)*span
      const prominent = featured && (high || row===0)
      upperWindow(f,art,u,centre,width,height,{
        featured:prominent, stone, tint, random,
        detail: high && featured && row<2, curve: row===0 && tone%3===1,
        balcony:prominent && !bayOverlap(f,u,row) && row<2 && ((k+row+tone)%3===1 || (row===0 && tone===1 && k===0))
      })
    }
    if (row === 0 || featured) {
      f.relief(0,y+.031,.102,w,.125,.13,stone,'concrete')
      f.plane(0,y+.11,.103,w,.029,ash,'iron')
    }
    if (featured && tone%2) f.detail(() => {
      for (const side of [-1,1]) {
        const n = high ? 7 : 4
        for (let j=0;j<n;j++) {
          const stoneW = j%2 ? .255 : .37
          f.relief(side*(w-stoneW)/2, y+pitch*(j+.5)/n,.064,stoneW,pitch/n-.018,.087,stone,'concrete')
        }
      }
    })
  }
  f.relief(0,top-.31,.18,w+.16,.27,.225,stone,'concrete')
  f.relief(0,top-.12,.39,w+.43,.17,.52,stone,'concrete')
  f.relief(0,top+.011,.425,w+.56,.095,.54,grey,'zinc')
  if (featured && high) f.detail(() => {
    for (let k=.3;k<w-.12;k+=.43) f.relief(k-w/2,top-.37,.28,.14,.32,.32,stone,'concrete')
  })
  if (featured || random() < .52) {
    const x = w/2-.23
    f.beam([x,.27,.142],[x,top,.142],.071,0x675d52,'zinc',high?9:5)
    for (let y=.57; y<top; y+=2.8) {
      f.relief(x,y,.21,.18,.072,.28,iron,'iron')
      f.plane(x,y,.218,.166,.014,brass,'iron')
    }
  }
}

function groundShop(f, art, w, tone, random, high, shop) {
  const surround = trim[tone], mat=tone%2 ? 'stone' : 'masonry'
  const inner = Math.max(1.2,w-.8)
  const n = Math.max(1,Math.round(inner/1.5)), span = inner/n
  const door = shop%2 ? 0 : n-1
  const featured = Math.abs(f.x)<13 || Math.abs(f.z)<14
  for (const sign of [-1,1]) {
    f.relief(sign*(w/2-.19),2,.06,.38,4,.36,light,mat)
    f.relief(sign*(w/2-.195),.28,.146,.39,.55,.42,grey,'concrete')
    f.relief(sign*(w/2-.195),3.74,.162,.49,.22,.452,cornice,'concrete')
    if (high) for (let y=.64;y<3.55;y+=.49) {
      f.plane(sign*(w/2-.19),y,.063,.37,.017,ash,'iron')
    }
  }
  for (let k=0;k<n;k++) {
    const u = (k+.5-n/2)*span
    const entrance = k===door
    const frameColor = shop%2 ? 0x715746 : surround
    const tile = selectPane(random,.34,featured ? .26 : .14)
    f.relief(u,1.46,-.206,span+.02,2.91,.16,iron,'timber')
    f.plane(u,1.66,-.159,span-.07,2.32,0xdddde2,'pane',art.windows.tiles[tile])
    f.relief(u,.34,-.083,span,.67,.14,frameColor,'timber')
    f.relief(u,.71,-.046,span,.086,.169,frameColor,'timber')
    f.relief(u,2.29,-.062,span,.078,.145,frameColor,'timber')
    f.relief(u,2.75,-.03,span,.149,.192,frameColor,'timber')
    for (const side of [-1,1]) {
      f.relief(u+side*(span/2-.031),1.41,-.022,.075,2.83,.205,frameColor,'timber')
    }
    f.plane(u,1.49,-.068,.043,1.51,iron,'iron')
    for (const side of [-1,1]) f.plane(u+side*span*.19,2.51,-.07,.054,.43,iron,'iron')
    if (entrance) {
      f.relief(u,1.49,-.032,.087,1.57,.137,frameColor,'timber')
      f.relief(u-.095,1.21,.046,.046,.38,.067,brass,'iron',true)
      f.relief(u,.14,.156,span,.13,.36,grey,'concrete')
      for (const side of [-1,1]) f.relief(u+side*.21,.37,-.055,.34,.34,.05,ash,'timber')
    } else if (featured && random()<.33) {
      // Broken panes have timber shutter boards attached at different angles.
      for (let j=0;j<2;j++) {
        const y=.97+j*.44, dy=(random()-.5)*.43, x1=u-span*.49, x2=u+span*.49
        const v = j*.018+.007
        f.quad('timber',0xb39677,f.pt(x1,y,v),f.pt(x2,y+dy,v),f.pt(x2,y+dy+.17,v),f.pt(x1,y+.17,v))
      }
    } else if (high && featured && random()<.26) {
      f.plane(u,1.42,-.049,span*.72,.49,0xeeede3,'print',art.signs.tiles[20+Math.floor(random()*4)])
    }
  }
  f.relief(0,3.44,.02,w-.31,1.33,.34,surround,'timber')
  f.relief(0,3.215,.115,inner+.12,.81,.105,iron,'iron')
  f.plane(0,3.22,.123,Math.min(5.55,inner),.746,0xffffff,'sign',art.signs.tiles[shop])
  signLamps(shop).forEach((on,k) => gooseneck(f,(k?1:-1)*Math.min(5.55,inner)*(.5-lampSpread),3.86,.28,.3,on))
  f.relief(0,2.799,.157,inner+.17,.087,.207,brass,'zinc')
  f.relief(0,3.67,.244,w-.1,.154,.31,surround,'timber')
  f.relief(0,3.93,.29,w+.12,.247,.40,light,'concrete')
  f.relief(0,4.08,.34,w+.25,.094,.44,grey,'zinc')
  f.plane(0,.159,.02,inner,.19,grey,'concrete')
  if (featured) f.plane(0,3.47,.128,Math.min(w-.17,4.3),.72,0xffffff,'stain',art.grime.tiles[shop%7])
}

function marquee(f, art, u, title) {
  const height = 3.98
  for (const y of [4.74,8.2]) f.relief(u,y,1.46,.08,.093,1.47,iron,'iron',true)
  f.relief(u,6.44,1.42,.23,height,1.04,iron,'zinc',true)
  for (const side of [1,-1]) {
    const face = f.child(u,.9,side*Math.PI/2)
    const uv = art.signs.tiles[title]
    const upright = [uv[2],uv[3],uv[4],uv[5],uv[6],uv[7],uv[0],uv[1]]
    face.plane(0,6.44,.121,1.02,height-.06,0xffffff,'sign',upright)
    gooseneck(face,0,8.5,.05,.42,true)
  }
}

export function buildFacades(world, art, random, high) {
  const base = world.frame(0,0)
  for (const [i,b] of buildings.entries()) {
    const top=b.y+b.h, tone=b.tone
    walls(b,world.frame,(f,w) => {
      const outside = Math.abs(f.x)>35.99 || Math.abs(f.z)>35.99
      const hidden = buildings.some(other => {
        if (b === other || other.y+other.h<top) return false
        return [-.48,.48].every(t => {
          const [x,,z]=f.pt(t*w,0,.05)
          return Math.abs(other.x-x)<other.w/2 && Math.abs(other.z-z)<other.d/2
        })
      })
      if (outside || hidden) {
        f.plane(0,b.y+b.h/2,0,w,b.h,stucco[tone],outer[tone])
        return
      }
      upperRows(f,art,w,top,tone,random,high)
      const hotel = f.nx===-1 && Math.abs(f.x-8.5)<.002 && Math.abs(f.z-20.4)<.002
      if (b.kind === 'building') {
        const style=yardStyle(f,w,b)
        if (style) buildYard(style,f,art,w,b)
        else groundShop(f,art,w,tone,random,high,hotel ? 1 : 4+(i+tone+(f.nx ? 7 : 1))%8)
      }
      landmarks(f,w,b,art,high)
      if (hotel) marquee(f,art,2.1,12)
      if (b.room === 'bar' && f.nx===1) marquee(f,art,4.96,13)
      if (b.room === 'metro' && f.nx===-1) marquee(f,art,-4.85,14)
      // Inward sweep to a zinc ridge cap forms the lower mansard.
      const roofH = Math.min(1.94,Math.min(b.w,b.d)*.47)
      const e = Math.min(1.05,Math.min(b.w,b.d)*.21)
      dormers(f,art,w,top,roofH,e,tone)
      f.quad('slate',0x858688,f.pt(-w/2,top,0),f.pt(w/2,top,0),f.pt(w/2-e,top+roofH,-e),f.pt(-w/2+e,top+roofH,-e))
    })
    const h = top+Math.min(1.94,Math.min(b.w,b.d)*.47)
    const inset = Math.min(1.05,Math.min(b.w,b.d)*.21)
    base.horizontal(b.x,h,b.z,b.w-2*inset,b.d-2*inset,0x919394,'slate')
    for (const dx of [-.24,.24]) {
      const x = b.x+b.w*dx, z=b.z+(random()-.5)*b.d*.4
      base.relief(x,h+.47,z+.28,.75,1.1,.57,0xbc9788,'brick',true)
      base.relief(x,h+1.04,z+.34,.89,.115,.69,grey,'concrete',true)
      for (const s of [-1,1]) base.relief(x+s*.19,h+1.24,z+.1,.25,.39,.22,ash,'brick',true)
    }
  }
}
