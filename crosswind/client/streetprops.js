import * as THREE from 'three'
import { boxes, rooms, sites } from '../shared/storm.js'
import { masonryBatch, walls } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'

const tau = 2*Math.PI
const calcite = 0xece8df, dark = 0x3a454a, copper = 0xb58b6e
const concrete = 'concrete', plate = 'plate', iron = 'rust', wood = 'timber'

// Shared curb and threshold elevations from the street paving.
const floorAt = (x,z) => {
  if (rooms.some(r => Math.abs(x-r.x)<r.w/2 && Math.abs(z-r.z)<r.d/2)) return .082
  if (Math.abs(x)<6.5 || (z>=-2.5 && z<=3.5) || (z>=25 && z<=30.5) || (z>=-29 && z<=-25)) return 0
  return .075
}

function lampsite(site, low, world, random) {
  // Ground paint has gaps at the optical survey marks and worn, noisy edges.
  // The centre glyph is laid out in the same atlas as the measured outer ring.
  const side = low ? 256 : 512
  const bytes = new Uint8Array(side*side*4)
  const first = site.id === 'A'
  const tint = first ? 0xffc46e : 0x79e7ef
  for (let i=0;i<side*side;i++) {
    const x=(i%side+.5)*2/side-1, z=(Math.floor(i/side)+.5)*2/side-1
    const radius = Math.sqrt(x*x+z*z)
    const grain = random()
    const r = radius + (grain-.5)*.007
    if (r>.994) continue
    const angle = Math.atan2(z,x)/tau+.5
    const segment = (angle*16)%1
    let alpha = 0
    if (r>.956 && segment>.07) alpha = .98
    else if (r>.927 && r<.936) alpha = .85
    else if (r>.865 && r<.917 && (angle*96)%1<.24) alpha = .83
    else if (r>.39 && r<.397) alpha = .67
    else if (r<.36 && Math.abs(x)>.01 && Math.abs(z)<.21) {
      const bar = Math.abs(x)-(.099+.335*z)
      const broad = Math.abs(z-.103)<.03
      const bowl = Math.hypot((x-.016)*.77,Math.abs(z)-.104)
      if (first ? Math.abs(bar)<.036 || (broad && Math.abs(x)<.126)
        : (x<-.077 && x>-.14) || (x>-.117 && x<.025 && (Math.abs(z)>.157 || Math.abs(z)<.032)) ||
          (x>.018 && bowl>.052 && bowl<.106)) alpha = .95
    }
    if (!alpha) continue
    const score = Math.sin(x*100+z*40)*Math.sin(x*26-z*61)
    const worn = grain<.06+Math.max(0,score)*.46
    bytes[i*4]=bytes[i*4+1]=bytes[i*4+2]=255
    bytes[i*4+3] = worn ? 0 : Math.floor(255*alpha*(.72+grain*.28))
  }
  const map = new THREE.DataTexture(bytes,side,side,THREE.RGBAFormat)
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  const y = floorAt(site.x,site.z)
  const r = site.r
  const material = new THREE.MeshStandardMaterial({
    name:'Worn uplink stencil '+site.id, map, color:tint, emissive:tint, emissiveIntensity:.35,
    transparent:true, depthWrite:false, roughness:.48, metalness:.07, polygonOffset:true, polygonOffsetFactor:-1
  })
  world.horizontal(site.x,y+.008,site.z,r*2,r*2,0xffffff,'paint'+site.id,true,[0,1,1,1,1,0,0,0])
  for (let i=0;i<8;i++) {
    const a = i*tau/8
    const x=site.x+Math.cos(a)*r, z=site.z+Math.sin(a)*r
    if (boxes.some(b => !b.y && Math.abs(b.x-x)<b.w/2+.21 && Math.abs(b.z-z)<b.d/2+.21)) continue
    const f=world.child(x,z,-a)
    f.relief(0,y+.021,.085,.31,.042,.17,0xa3b2bc,iron,true)
    f.horizontal(0,y+.044,0,.245,.105,0x273437,plate)
    for (const dx of [-.081,0,.081]) f.horizontal(dx,y+.048,0,.052,.048,tint,'light')
  }
  return material
}

function drum(frame,x,y,z,random) {
  const f=frame(x,z)
  const n=18, r=.31, h=.91, color=0xc17954
  const point=(i,dy,radius) => f.pt(Math.sin(i*tau/n)*radius,y+dy,Math.cos(i*tau/n)*radius)
  for (let j=0;j<n;++j) {
    for (const [bottom,top,radius,shade] of [
      [0,h,r,color],[0,.028,r+.017,0x929697],[.27,.296,r+.013,0xbeb3a5],
      [.61,.636,r+.013,0xbeb3a5],[h-.032,h,r+.018,0xc1af9e],[.5,.532,r+.004,0xebd399]
    ]) {
      f.quad(iron,shade,point(j,bottom,radius),point(j+1,bottom,radius),
        point(j+1,top,radius),point(j,top,radius))
    }
    const centre = f.pt(0,y+h-.008,0)
    f.quad(iron,0xb0836a,point(j,h,r+.018),point(j+1,h,r+.018),centre,centre)
    if (random()<.23) {
      const line = [.63,.22,.3][j%3]
      f.beam([Math.sin(j*tau/n)*(r+.002),y+line,Math.cos(j*tau/n)*(r+.002)],
        [Math.sin(j*tau/n)*(r+.002),y+line-.12,Math.cos(j*tau/n)*(r+.002)],.007,dark,plate,3)
    }
  }
  f.beam([.17,y+h-.01,.05],[.17,y+h+.017,.05],.041,dark,plate,9)
}

function abutment(b,frame,low) {
  const alongX=b.w>b.d
  const len=alongX?b.w:b.d, depth=alongX?b.d:b.w
  const y=floorAt(b.x,b.z), h=b.h-y
  const f=frame(b.x,b.z,alongX?0:1,alongX?1:0)
  // Tapered concrete section with a cast foot and recessed formwork slots.
  const lip=depth*.47, neck=depth*.265
  const levels=[[0,lip],[.19,lip],[h*.53,neck],[h-.04,neck],[h,neck-.04]]
  for (const sign of [-1,1]) {
    const side=f.child(0,0,sign<0?Math.PI:0)
    for (let i=1;i<levels.length;i++) {
      const [lo,d0]=levels[i-1], [hi,d1]=levels[i]
      const point = (x,a,d) => side.pt(x,a+y,d)
      const u = len/2
      side.quad(concrete,calcite,point(-u,lo,d0),point(u,lo,d0),point(u,hi,d1),point(-u,hi,d1))
      side.quad(concrete,0xc9c7be,point(u,lo,d0),point(u,lo,-d0),point(u,hi,-d1),point(u,hi,d1))
    }
    const height=y+h*.77, size=Math.min(.24,h*.24)
    side.plane(0,height,neck+.004,len-.16,size,dark,plate)
    const stripCount=Math.floor((len-.28)/.33)
    for (let i=0;i<stripCount;i++) {
      const x=(i-(stripCount-1)/2)*.33
      const stripe=(u,v)=>side.pt(x+u,height+v,neck+.008)
      side.quad(plate,i%4===1?0xe4aa4b:0xd9b965,stripe(-.155,-size/2),stripe(.008,-size/2),
        stripe(.155,size/2),stripe(-.008,size/2))
    }
    for (const u of [-len*.31,len*.31]) {
      side.plane(u,y+.06,lip+.006,.22,.119,0x242528,plate)
      if (!low) side.plane(u,y+.18,lip+.007,.106,.018,copper,plate)
    }
    if (!low) side.plane((len-.26)/2,y+h-.106,neck+.009,.098,.056,0xff5b27,'light')
  }
  f.horizontal(0,b.h,0,len,2*neck-.08,0xfffdf0,concrete)
  if (low) return
  for (const x of [-len*.3,len*.3]) {
    const start=[x-.086,b.h-.026,0], left=[x-.063,b.h+.07,0], right=[x+.063,b.h+.07,0]
    f.beam(start,left,.014,dark,plate)
    f.beam(left,right,.014,dark,plate)
    f.beam(right,[x+.086,b.h-.026,0],.014,dark,plate)
  }
}

// Hasp plates sit proud of the tie bands. Oxide collects beneath each keeper,
// while the pin and lip retain a narrow strip of exposed metal.
function buckle(side,x,y) {
  side.relief(x,y,.024,.092,.137,.04,0xc1afa0,iron)
  side.plane(x,y-.003,.025,.065,.091,0x1f282b,plate)
  side.relief(x,y+.01,.042,.043,.077,.019,0x777468,plate)
  side.plane(x,y+.046,.044,.077,.018,0xab9369,plate)
  side.plane(x,y-.024,.044,.04,.008,0x504830,plate)
  side.plane(x,y-.087,.016,.023,.03,0x856446,iron)
}

function freightMark(side,base,ht,metal,rand) {
  // Local transit depot route plate or twin handling arrows. Vary their
  // placement by crate, keeping labels out of the steel tie-down channels.
  const x=(rand()-.5)*.14, y=base+ht*(.48+rand()*.19)
  const depth=metal?-.028:-.055
  const ink=rand()<.5?0xa69773:0x979983
  const line=(u,v,w,h)=>side.plane(x+u,y+v,depth+.004,w,h,ink,plate)
  if (rand()<.58) {
    side.plane(x,y-.006,depth-.002,.298,.148,0x252c28,plate)
    side.plane(x,y,depth,.282,.133,0x98a09a,iron)
    line(-.041,0,.019,.086)
    line(-.055,.027,.027,.017)
    line(.036,.034,.066,.018)
    side.quad(plate,ink,side.pt(x+.009,y-.044,depth+.004),side.pt(x+.03,y-.044,depth+.004),
      side.pt(x+.069,y+.029,depth+.004),side.pt(x+.05,y+.029,depth+.004))
    for (const s of [-1,1]) side.plane(x+s*.116,y,depth+.004,.013,.013,0x76634b,plate)
  } else {
    for (const s of [-1,1]) {
      const u=s*.045
      line(u,-.008,.018,.09)
      const tip=side.pt(x+u,y+.076,depth+.004)
      side.quad(plate,ink,side.pt(x+u-.041,y+.024,depth+.004),
        side.pt(x+u+.041,y+.024,depth+.004),tip,tip)
    }
    line(0,-.071,.177,.015)
  }
}

function freight(b, frame, low) {
  const y=floorAt(b.x,b.z), h=b.h-y
  const f=frame(b.x,b.z)
  const metal=b.tone===1
  const m=metal?iron:wood
  const hue=metal?0xbbc4bf:0xe3c7a5
  const layers=h>1.55 && b.w>1.45 && b.d>1.45?2:1
  let seed=(b.x*9859+b.z*5107)|0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for (let j=0;j<layers;j++) {
    const ht=h/layers, base=y+j*ht
    f.relief(0,base+ht*.5,b.d/2-.06,b.w-.12,ht-.08,b.d-.12,hue,m,true)
    walls(b,frame,(side,w)=>{
      const pw=w-.09, ph=ht-.1
      const strap=metal?0x515d5c:0x41494a
      const keeper=base+ht*(.35+rand()*.05)
      for (const p of [-1,1]) {
        const edge=p*(pw/2-.051)
        const u=p*pw*.26
        side.relief(0,base+ht/2+p*ph/2,.002,pw,.088,.1,metal?0xbab9ad:0xccb9a4,m)
        side.relief(edge,base+ht/2,.003,.098,ph,.1,metal?0xa19b8b:0xdac6ac,m)
        side.relief(u,base+ht/2,.013,.052,ht-.008,.084,strap,plate)
        if (low) {
          side.plane(u,keeper,.015,.079,.11,0x9f9c89,iron)
          continue
        }
        buckle(side,u,keeper)
        // Folded return plates, peened heads and a chipped, narrow steel lip.
        for (const n of [-1,1]) {
          const v=base+ht/2+n*(ph/2-.033)
          side.plane(edge-p*.043,v,.007,.182,.134,0x9e9d90,iron)
          side.plane(edge-p*.043,v+n*.054,.009,.166,.008,0x888476,plate)
          side.plane(edge,v,.009,.021,.022,0x636a64,plate)
          side.plane(edge,v+.003,.011,.011,.005,0x292e2e,plate)
        }
        const high=base+ht-.097, length=.066+rand()*.175
        const x=u+p*.051
        const depth=metal?-.029:-.056
        side.quad(m,0x99806b,side.pt(x-.008,high-length,depth),side.pt(x+.006,high-length,depth),
          side.pt(x+.029,high,depth),side.pt(x-.023,high,depth),null,[.58,.66,.36,.4])
        // Offset abrasion slivers on the strap edge and worn lower rail.
        side.plane(u+p*.021,base+ht*(.52+.23*rand()),.015,.005,.036+.103*rand(),0x858476,plate)
        side.plane(p*pw*(.14+.07*rand()),base+.059,.005,.027+.124*rand(),.006,0x8c806e,plate)
      }
      if (metal) {
        const count=Math.floor(w/.24)
        for (let i=0;i<count;i++) {
          const u=(i-(count-1)/2)*.22
          side.relief(u,base+ht/2,-.033,.108,ph-.13,.03,0xc4d7d2,m)
        }
      } else {
        const n=Math.floor(ht/.21)
        for (let i=1;i<n;i++) side.plane(0,base+ht*i/n,-.058,w-.16,.012,dark,plate)
      }
      if (!low && w>1.25) freightMark(side,base,ht,metal,rand)
    })
    for (const p of [-1,1]) {
      f.horizontal(p*(b.w-.09)*.26,base+ht-.025,0,.052,b.d-.008,dark,plate)
      f.horizontal(0,base+ht-.023,p*(b.d-.09)*.26,b.w-.008,.052,dark,plate)
    }
  }
}

function parapet(b, frame, low) {
  const axis=b.w>b.d
  const f=frame(b.x,b.z,axis?0:-Math.sign(b.x),axis?-Math.sign(b.z):0)
  const len=axis?b.w:b.d, depth=axis?b.d:b.w
  const n=Math.ceil(len/3)
  f.relief(0,.615,depth/2,len,1.23,depth,0xd3d0cc,concrete,true)
  f.relief(0,1.26,depth/2+.021,len,.046,depth+.042,dark,iron,true)
  for (let i=0;i<n;i++) {
    const x=(i+.5-n/2)*len/n
    f.relief(x,1.307,depth/2+.05,len/n-.022,.084,depth+.1,0xf8f5e8,concrete,true)
    if (low) continue
    f.relief(x-len/n*.5,.66,depth/2+.043,.095,1.19,.12,0xaaa59c,concrete)
    if (i%3===1) {
      f.relief(x,.46,depth/2+.011,.3,.21,.1,dark,plate)
      for (let k=-3;k<=3;k++) f.relief(x+k*.04,.46,depth/2+.019,.015,.192,.024,0x989e9f,iron)
    }
  }
}

// Fractured stone and boards use different corner cuts and compound tilts.
// The flat normals pull out the firelight across the irregular pile.
function shard(f,u,y,v,w,h,d,pitch,roll,tint,mat,random) {
  const cuts=Array.from({length:4},()=>mat===wood?0:.21*random())
  const cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll)
  const p=(x,b,z) => {
    const xx=x*w, yy=b*h, zz=z*d
    const rise=yy*cx-zz*sx
    return f.pt(u+xx*cz-rise*sz,y+xx*sz+rise*cz,v+yy*sx+zz*cx)
  }
  const slab = level => [p(-.5+cuts[0],level,.5),p(.5,level,.5-cuts[1]),
    p(.5-cuts[2],level,-.5),p(-.5,level,-.5+cuts[3])]
  const t=slab(.5), b=slab(-.5)
  f.quad(mat,tint,t[0],t[1],t[2],t[3])
  for (let k=0;k<4;k++) {
    const n=(k+1)%4
    f.quad(mat,tint,b[k],b[n],t[n],t[k],null,[.58,.58,1,1])
  }
  if (Math.abs(roll)>.25 || Math.abs(pitch)>.25) f.quad(mat,tint,b[3],b[2],b[1],b[0])
}

function rubble(b,frame,random,low) {
  const f=frame(b.x,b.z)
  const h=b.h, y0=floorAt(b.x,b.z)
  const pick=n=>Math.floor(random()*n)
  const palette=[0xb4b3ae,0xf6eadd,0xe4c3a1,0xe8e5d9,0xdac5b4,0xd6d7d8]
  const main=b.z>17 && b.z<20
  const length=main?1.04:1
  // The central mass reaches the surveyed collision height, but its skirt
  // dissolves into smaller pieces rather than a rectangular edge.
  shard(f,0,h*.355,0,b.w*.935,h*.74,b.d*.925,.07,.04,0x999799,concrete,random)
  shard(f,-.08,h*.69,0,b.w*.79,h*.39,b.d*.72,.18,-.075,0xe0d3bf,concrete,random)
  const n=low?17:Math.round(30+b.w*b.d*3)
  for (let i=0;i<n;i++) {
    const a=random()*tau, radius=Math.sqrt(random())
    const dx=Math.cos(a)*radius*b.w*.52, dz=Math.sin(a)*radius*b.d*.52
    const span=Math.min(b.w,b.d) * (.12+random()*.255)
    const width=Math.max(.14,span*(1-.25*radius))
    const height=width*(.15+.45*random())
    const depth=width*(.53+.48*random())
    const local=f.child(dx,dz,random()*tau)
    const base=Math.max(y0,h*(.91-Math.pow(radius,2)*.63))
    shard(local,0,base,0,width,height,depth,random()*.87-.435,random()*1.44-.72,
      palette[pick(palette.length)],concrete,random)
  }
  for (let i=0;i<(low?10:34);i++) {
    const a=random()*tau, radius=1+random()*.57
    const x=b.x+Math.cos(a)*b.w*radius*.49,z=b.z+Math.sin(a)*b.d*radius*.49
    const local=frame(x,z).child(0,0,random()*tau)
    const width=.04+random()*.21
    shard(local,0,floorAt(x,z)+.008,0,width,width*.4,width*.68,
      random()*.7,random()*.4,palette[pick(palette.length)],concrete,random)
  }
  if (b.h>1.2) {
    const rail=f.child(0,0,.21)
    for (let j=0;j<4;j++) {
      const dx=b.w*(.25-.14*j)
      const bend=[dx+.12,h+.09,.09*length]
      rail.beam([dx,h*.66,.12],bend,.021,0xb67247,iron)
      rail.beam(bend,[dx-.28+random()*.4,h+.17+random()*.37,-.21],.02,0x8d634a,plate)
    }
    const board=f.child(0,0,.32)
    shard(board,0,h*.72,b.d*.3,b.w*.92,.084,.25,-.14,-.44,0xb89f80,wood,random)
  }
  if (main) {
    drum(frame,b.x-.84,y0,b.z+b.d*.435,random)
    const bent = f.child(.22,.25,.31)
    shard(bent,0,.88,.18,2.1,.12,.5,-.22,.45,0xd4d7d8,iron,random)
    // A bent railing caught in the collapsed masonry.
    for (const dx of [-.75,.57]) {
      bent.beam([dx,.36,-.08],[dx+.31,1.6,.45],.034,0xc5c4ba,iron,7)
    }
    for (let i=0;i<3;i++) {
      const y=1.26+i*.165
      bent.beam([-.52,y,.36],[.01,y+.12,.61],.024,0xe1d6c6,iron,6)
      bent.beam([.01,y+.12,.61],[.87,y,.47],.024,0xbebbb6,iron,6)
    }
  }
}

function gutters(frame,random,low) {
  // Street sweep collects slivers, brick spall and scraps of wet newsprint in
  // curb troughs. The centre of each walkable lane stays open and legible.
  const palette=[0x9c745d,0xe7ebe8,0x87888a,0xb29784,0x77645a,0xc1bea9]
  for (const side of [-1,1]) {
    for (let i=0;i<(low?65:185);i++) {
      const dx=side*(6.33-random()**3*1.85), dz=random()*67-33.5
      const f=frame(dx,dz).child(0,0,random()*tau)
      const width=.025+random()**2*.124
      const hue=palette[Math.floor(random()*palette.length)]
      if ((i%11)===0) {
        const w=.115+random()*.09, d=w*1.38
        f.quad(plate,hue,f.pt(-w/2,.012,d/2),f.pt(w/2,.022,d/2),
          f.pt(w/2,.01,-d/2),f.pt(-w/2,.014,-d/2))
        if (!low) {
          for (let line=0;line<4;line++) f.horizontal(0,.022,-d*.32+line*.024,w*(.46+random()*.34),.008,dark,plate)
        }
      } else {
        shard(f,0,.012,0,width,width*.33,width*.62,random()*.3,.2,hue,concrete,random)
      }
    }
  }
}

export function buildStreetProps(scene,quality='medium') {
  let seed=509004
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const low=quality==='low'
  const { frame, finish } = masonryBatch(SCAN_METRES)
  const world=frame(0,0)
  for (const b of boxes) {
    switch (b.kind) {
      case 'barrier': abutment(b,frame,low); break
      case 'crate': freight(b,frame,low); break
      case 'rubble': rubble(b,frame,random,low); break
      case 'edge': parapet(b,frame,low); break
    }
  }
  gutters(frame,random,low)
  const light=new THREE.MeshBasicMaterial({vertexColors:true})
  light.color.setScalar(2.15)
  const materials={
    concrete:scannedMaterial('concrete',{ vertexColors:true, roughness:.72 }),
    rust:scannedMaterial('rust',{ vertexColors:true, roughness:.56 }),
    timber:scannedMaterial('timber',{ vertexColors:true, roughness:.69 }),
    plate:new THREE.MeshStandardMaterial({ vertexColors:true, metalness:.37, roughness:.47 }),
    light
  }
  for (const site of sites) materials['paint'+site.id]=lampsite(site,low,world,random)
  const group=finish(materials)
  group.name='Blackwater / street furniture'
  for (const mesh of group.children) {
    if (mesh.name.includes('paint')) {
      mesh.castShadow=false
      mesh.renderOrder=2
    }
  }
  scene.add(group)
  return time => {
    light.color.setScalar(1.9+.5*Math.sin(time*3.3))
  }
}
