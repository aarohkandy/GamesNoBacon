import * as THREE from 'three'
import { boxes, rooms, sites } from '../shared/storm.js'
import { masonryBatch } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'
import { buildCover } from './dress-cover.js'
import { block, lampward } from './debris.js'

const tau = 2*Math.PI
const dark = 0x3a454a
const concrete = 'concrete', plate = 'plate', iron = 'rust', wood = 'timber', paper = 'paper'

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
  // Tram-depot floor paint: ochre for A, dirty cream for B, both walked thin.
  const tint = first ? 0xa8905e : 0xaba088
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
    const worn = grain<.15+Math.max(0,score)*.6
    bytes[i*4]=bytes[i*4+1]=bytes[i*4+2]=255
    bytes[i*4+3] = worn ? 0 : Math.floor(255*alpha*(.48+grain*.36))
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
    name:'Worn floor paint '+site.id, map, color:tint,
    transparent:true, depthWrite:false, roughness:.72, metalness:0, polygonOffset:true, polygonOffsetFactor:-1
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

// A collapsed bay: a mound of spoil, the stumps of its brick walls with their
// teeth still in, loose brick, plaster slabs, joists and a window frame. The mass
// stays as high as the collision box so nobody is hit through a gap.
function rubble(b,frame,random,low) {
  const f=frame(b.x,b.z), lamp=lampward(b.x,b.z)
  const h=b.h, y0=floorAt(b.x,b.z), hw=b.w/2, hd=b.d/2
  const pick=list=>list[Math.floor(random()*list.length)]
  const brick=[0xb5654a,0x93523f,0xc47e60,0x7d4638,0xa96d55]
  const pale=[0xd9d2c2,0xbfb8a8,0xa9a397]
  const nu=Math.max(5,Math.round(b.w/.3)), nv=Math.max(5,Math.round(b.d/.3))
  const height=Array.from({length:(nu+1)*(nv+1)},(_,k)=>{
    const i=k%(nu+1), j=Math.floor(k/(nu+1))
    const edge=!i || !j || i===nu || j===nv
    return Math.min(h*.93, h*(edge ? .5+random()*.2 : .68+random()*.25))
  })
  const node=(i,j,y) => {
    const inner=i && j && i<nu && j<nv
    const du=inner ? (random()-.5)*.1 : 0
    return f.pt((i/nu-.5)*(b.w-.12)+du, y ?? height[j*(nu+1)+i], (j/nv-.5)*(b.d-.12))
  }
  const mound=Array.from({length:(nu+1)*(nv+1)},(_,k)=>node(k%(nu+1),Math.floor(k/(nu+1))))
  const at=(i,j)=>mound[j*(nu+1)+i]
  for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) {
    const tint=pick([0x8d8172,0x746a5d,0xa29684,0x6c5a4c])
    f.quad(concrete,tint,at(i,j+1),at(i+1,j+1),at(i+1,j),at(i,j))
  }
  const skirt=(p,q) => f.quad(concrete,0x6e6357,[p[0],y0,p[2]],[q[0],y0,q[2]],q,p,null,[.55,.55,1,1])
  for (let i=0;i<nu;i++) { skirt(at(i,nv),at(i+1,nv)); skirt(at(i+1,0),at(i,0)) }
  for (let j=0;j<nv;j++) { skirt(at(nu,j+1),at(nu,j)); skirt(at(0,j),at(0,j+1)) }

  // Wall stumps on the two faces that show best: courses of brick, stepped and toothed.
  const faceX=Math.sign(lamp.x)||1, faceZ=Math.sign(lamp.z)||1
  for (const [alongX,side,tall] of [[true,faceZ,1],[false,-faceX,.9]]) {
    const span=(alongX?b.w:b.d)-.06, course=.085, rise=Math.round((h*tall-y0)/course)
    let top=rise
    for (let u=-span/2;u<span/2-.08;) {
      top=Math.max(Math.round(rise*.5),Math.min(rise,top+Math.floor(random()*7)-3))
      const column=.3+random()*.2
      for (let c=0;c<top;c++) {
        const offset=c%2 ? .12 : 0
        const width=Math.min(.235,span/2-u-offset)
        if (width<.06) continue
        for (let s=0;s<column-.1;s+=.245) {
          const along=u+offset+s+width/2
          if (along>span/2) break
          const inset=(alongX?hd:hw)-.075+(random()-.5)*.014
          block(f,concrete,random()<.08 ? pick(pale) : pick(brick),
            alongX ? [along,y0+(c+.5)*course,side*inset] : [side*inset,y0+(c+.5)*course,along],
            alongX ? [width-.012,course-.012,.12] : [.12,course-.012,width-.012],[(random()-.5)*.03],lamp)
        }
      }
      u+=Math.ceil((column-.1)/.245)*.245
    }
  }
  // Loose brick over the heap and spilled round its foot.
  const loose=Math.round(b.w*b.d*(low?10:26))
  for (let n=0;n<loose;n++) {
    const u=(random()-.5)*(b.w-.24), v=(random()-.5)*(b.d-.24)
    const i=Math.round((u/b.w+.5)*nu), j=Math.round((v/b.d+.5)*nv)
    block(f,concrete,random()<.2 ? pick(pale) : pick(brick),
      [u,Math.min(h-.06,height[j*(nu+1)+i]+random()*.06),v],[.22,.072,.105],
      [random()*tau,(random()-.5)*.9,(random()-.5)*.9],lamp)
  }
  for (let n=0;n<(low?12:36);n++) {
    const side=random()<.5 ? -1 : 1, on=random()<b.w/(b.w+b.d)
    const u=on ? (random()-.5)*b.w : side*(hw+random()**2*.34)
    const v=on ? side*(hd+random()**2*.34) : (random()-.5)*b.d
    const ground=floorAt(b.x+u,b.z+v)
    block(f,concrete,pick(brick),[u,ground+.035,v],[.11+random()*.11,.07,.105],
      [random()*tau,(random()-.5)*.25,(random()-.5)*.25],lamp)
  }
  // Slabs of fallen plaster lying across the top, pale enough to name the shape.
  for (let n=0;n<(b.w*b.d>5 ? 5 : 3);n++) {
    const w=.45+random()*.4
    block(f,concrete,pick(pale),[(random()-.5)*(b.w-w),h-.12-random()*.1,(random()-.5)*(b.d-.6)],
      [w,.06,.3+random()*.25],[random()*tau,(random()-.5)*.5,(random()-.5)*.5],lamp)
  }
  // Floor joists sticking out of the heap, snapped ends showing raw wood.
  const reach=Math.min(b.w,2.6)
  for (let n=0;n<3;n++) {
    const yaw=(random()-.5)*.8+(n===1 ? .5 : 0), tip=.18+random()*.2
    const length=reach*(.7+random()*.2)
    const centre=[(random()-.5)*b.w*.18, h-.08-Math.sin(tip)*length*.28, (n-1)*b.d*.24]
    block(f,wood,0x8b7a66,centre,[length,.14,.09],[yaw,0,tip],lamp)
    const ex=Math.cos(tip)*length/2, ey=Math.sin(tip)*length/2
    block(f,wood,0xffe2b0,[centre[0]+Math.cos(yaw)*ex,centre[1]+ey,centre[2]-Math.sin(yaw)*ex],
      [.035,.13,.082],[yaw,0,tip],lamp)
  }
  if (h>1) {
    const u=(random()-.5)*b.w*.3, v=faceZ*(hd-.11), y=h-.5, lean=(random()-.5)*.5
    const c=Math.cos(lean), s=Math.sin(lean)
    for (const [x,dy,w,t] of [[0,.42,1.02,.07],[0,-.42,1.02,.07],[-.475,0,.07,.84],[.475,0,.07,.84],[0,0,.045,.84],[0,.05,.95,.045]]) {
      block(f,wood,0xa9c4b4,[u+x*c-dy*s,y+x*s+dy*c,v],[w,t,.05],[0,0,lean],lamp)
    }
  }
  if (b.z>17 && b.z<20) {
    drum(frame,b.x-.84,y0,b.z+b.d*.435,random)
    const bent=f.child(.22,.25,.31)
    for (const dx of [-.75,.57]) bent.beam([dx,.36,-.08],[dx+.31,h+.2,.3],.03,0xc5c4ba,iron,7)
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
        f.quad(paper,hue,f.pt(-w/2,.012,d/2),f.pt(w/2,.022,d/2),
          f.pt(w/2,.01,-d/2),f.pt(-w/2,.014,-d/2))
        if (!low) {
          for (let line=0;line<4;line++) f.horizontal(0,.022,-d*.32+line*.024,w*(.46+random()*.34),.008,dark,paper)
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
      case 'rubble': rubble(b,frame,random,low); break
      case 'edge': parapet(b,frame,low); break
    }
  }
  gutters(frame,random,low)
  buildCover(scene,floorAt,low)
  const light=new THREE.MeshBasicMaterial({vertexColors:true})
  light.color.setScalar(2.15)
  const materials={
    concrete:scannedMaterial('concrete',{ vertexColors:true, roughness:.96, side:THREE.DoubleSide }),
    rust:scannedMaterial('rust',{ vertexColors:true, roughness:.56 }),
    timber:scannedMaterial('timber',{ vertexColors:true, roughness:.9 }),
    plate:new THREE.MeshStandardMaterial({ vertexColors:true, metalness:.37, roughness:.47 }),
    paper:new THREE.MeshStandardMaterial({ vertexColors:true, metalness:0, roughness:.85 }),
    light
  }
  materials.concrete.color.setRGB(1.5,1.55,1.6)
  materials.timber.color.setRGB(1.6,1.9,2.2)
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
