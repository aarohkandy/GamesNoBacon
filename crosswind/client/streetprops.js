import * as THREE from 'three'
import { boxes, rooms, sites } from '../shared/storm.js'
import { masonryBatch } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'
import { buildCover } from './dress-cover.js'
import { block, crateLanterns, lampward } from './debris.js'

const tau = 2*Math.PI
const dark = 0x3a454a
const concrete = 'concrete', iron = 'rust', wood = 'timber'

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
    f.horizontal(0,y+.044,0,.245,.105,0x273437,iron)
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
        [Math.sin(j*tau/n)*(r+.002),y+line-.12,Math.cos(j*tau/n)*(r+.002)],.007,dark,iron,3)
    }
  }
  f.beam([.17,y+h-.01,.05],[.17,y+h+.017,.05],.041,dark,iron,9)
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
      f.relief(x,.46,depth/2+.011,.3,.21,.1,dark,iron)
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
  // Spoil heaped low in the middle: lumps of wall, courses still on them.
  const nu=Math.max(2,Math.round(b.w/.6)), nv=Math.max(2,Math.round(b.d/.6))
  // Kept inside the broken walls, so the banks of brick stay in front of them.
  const eu=hw-Math.min(.34,hw*.34), ev=hd-Math.min(.34,hd*.34)
  const cw=2*eu/nu, cd=2*ev/nv, height=[]
  for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) {
    const top=h*(.42+random()*.24)
    height.push(top)
    block(f,'brick',pick([0xa8644e,0x8a5446,0x9c7060,0x7a4a40]),
      [-eu+(i+.5)*cw,top/2-.02,-ev+(j+.5)*cd],[cw*.96,top,cd*.96],
      [(random()-.5)*.8,(random()-.5)*.28,(random()-.5)*.28],lamp)
  }
  // What is left standing covers only part of each side, broken off on a slant
  // with a bite out of it, so corners gape and no two sides match.
  const reds=[0xc47a62,0xac6450,0xba8470,0x975a4c]
  const stump=(x0,z0,x1,z1,high,lean) => {
    const length=Math.hypot(x1-x0,z1-z0), yaw=Math.atan2(z0-z1,x1-x0)
    const left=random()<.5, bite=.2+random()*.6, red=pick(reds)
    for (let s=0;s<length-.06;) {
      const width=Math.min(.1+random()*.14,length-s), t=(s+width/2)/length
      let top=high*(1-.48*(left ? t : 1-t)**1.6)+(Math.floor(random()*5)-2)*.075
      if (Math.abs(t-bite)<.11) top-=h*.2
      top=Math.max(h*.32,Math.min(h*.97,top))
      const x=x0+(x1-x0)*t, z=z0+(z1-z0)*t
      block(f,'brick',red,[x,(y0+top)/2,z],[width+.004,top-y0,.14],[yaw,lean,0],lamp)
      block(f,concrete,pick(brick),[x+(random()-.5)*.08,top+.03,z],[Math.min(width,.19),.066,.11],[yaw,lean,(random()-.5)*.5],lamp,.34)
      s+=width
    }
  }
  const span=()=>.62+random()*.26
  stump(-eu,ev,-eu+2*eu*span(),ev,h*.96,-.05)
  stump(eu,-ev,eu-2*eu*span(),-ev,h*.96,.05)
  stump(eu,ev,eu,ev-2*ev*span(),h*.9,0)
  stump(-eu,-ev,-eu,-ev+2*ev*span(),h*.86,0)
  stump(-eu*.9,-ev*.5,eu*.7,ev*.6,h*.95,(random()-.5)*.3)
  // The fallen face of each side: a bank of bricks and dust against it.
  for (const [along,side] of [[0,1],[0,-1],[1,1],[1,-1]]) {
    const run=along ? b.d : b.w, inner=along ? eu : ev, band=(along ? hw : hd)-inner-.04
    const at=(s,out,y) => /** @type {[number,number,number]} */ (along ? [side*(inner+out),y,s] : [s,y,side*(inner+out)])
    for (let n=0,count=Math.round(run*(low?5:14));n<count;n++) {
      const s=(random()-.5)*(run-.2), out=.06+random()*Math.max(.05,band-.1)
      // The bank swells and thins along its length, so its crest is never a line.
      const crest=h*(.44+.22*Math.sin(s*3.1+b.x+side*2+along))
      const y=floorAt(b.x,b.z)+.03+Math.max(0,crest*(1-out/(band+.05)))*random()**.5
      const dust=n%5===0
      const size=/** @type {[number,number,number]} */ (dust ? [.2+random()*.14,.09,.16] : random()<.3 ? [.11,.07,.1] : [.21,.07,.1])
      block(f,concrete,dust ? pick([0x8d8578,0x6f685e,0x9a9286]) : random()<.12 ? pick(pale) : pick(brick),at(s,out,y),size,
        [random()*tau,(random()-.5)*1.3,(random()-.5)*1.3],lamp,.42)
    }
  }
  // Slabs of brickwork that came down whole and lean where they stopped.
  for (let n=0;n<2;n++) {
    const side=n ? -1 : 1, size=Math.min(.75,b.w*.3)
    block(f,'brick',pick(reds),[(random()-.5)*(b.w-size-.3),h*.3,side*(ev+.1)],[size,h*.5,.13],
      [(random()-.5)*.25,-side*(.34+random()*.2),(random()-.5)*.5],lamp)
  }
  // Brick, brick and more brick, banked over the lumps and between the walls.
  const loose=Math.round(b.w*b.d*(low?14:20))
  for (let n=0;n<loose;n++) {
    const u=(random()-.5)*(b.w-.22), v=(random()-.5)*(b.d-.22)
    const i=Math.min(nu-1,Math.floor((u/b.w+.5)*nu)), j=Math.min(nv-1,Math.floor((v/b.d+.5)*nv))
    block(f,concrete,random()<.16 ? pick(pale) : pick(brick),
      [u,Math.min(h-.07,height[j*nu+i]*(.86+random()*.4)),v],random()<.3 ? [.11,.072,.105] : [.22,.072,.105],
      [random()*tau,(random()-.5)*1.2,(random()-.5)*1.2],lamp,.42)
  }
  // Spilled round the foot, thinning outward, on a skin of mortar dust.
  for (let n=0;n<(low?20:52);n++) {
    const side=random()<.5 ? -1 : 1, on=random()<b.w/(b.w+b.d)
    const u=on ? (random()-.5)*b.w : side*(hw+random()**2*.5)
    const v=on ? side*(hd+random()**2*.5) : (random()-.5)*b.d
    const ground=floorAt(b.x+u,b.z+v)
    const bit=n%3 ? .1+random()*.11 : .03+random()*.04
    block(f,concrete,n%3 ? pick(brick) : pick(pale),[u,ground+bit*.22,v],[bit,n%3 ? .065 : bit*.4,bit*.55],
      [random()*tau,(random()-.5)*.4,(random()-.5)*.4],lamp,.45)
  }
  // Slabs of fallen plaster lying across the top, pale enough to name the shape.
  for (let n=0;n<(b.w*b.d>5 ? 5 : 3);n++) {
    const w=.45+random()*.4
    block(f,concrete,pick(pale),[(random()-.5)*(b.w-w),h*.68+random()*h*.18,(random()-.5)*(b.d-.6)],
      [w,.055,.3+random()*.25],[random()*tau,(random()-.5)*.8,(random()-.5)*.8],lamp)
  }
  // Floor joists sticking out of the heap, snapped ends showing raw wood.
  const reach=Math.min(b.w,2.6)
  for (let n=0;n<3;n++) {
    const yaw=(random()-.5)*.8+(n===1 ? .5 : 0), tip=.18+random()*.2
    const length=reach*(.7+random()*.2)
    const centre=/** @type {[number,number,number]} */ ([(random()-.5)*b.w*.18, h-.08-Math.sin(tip)*length*.28, (n-1)*b.d*.24])
    block(f,wood,0x8b7a66,centre,[length,.14,.09],[yaw,0,tip],lamp)
    const ex=Math.cos(tip)*length/2, ey=Math.sin(tip)*length/2
    block(f,wood,0xffe2b0,[centre[0]+Math.cos(yaw)*ex,centre[1]+ey,centre[2]-Math.sin(yaw)*ex],
      [.035,.13,.082],[yaw,0,tip],lamp)
  }
  if (h>1) {
    const faceZ=Math.sign(lamp.z)||1
    const u=(random()-.5)*b.w*.3, v=faceZ*(hd-.01), y=h-.5, lean=(random()-.5)*.5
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
        f.quad(concrete,hue,f.pt(-w/2,.012,d/2),f.pt(w/2,.022,d/2),
          f.pt(w/2,.01,-d/2),f.pt(-w/2,.014,-d/2))
        if (!low) {
          for (let line=0;line<4;line++) f.horizontal(0,.022,-d*.32+line*.024,w*(.46+random()*.34),.008,dark,iron)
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
  for (const [x,y,z] of crateLanterns) {
    const f=frame(x,z), out=-Math.sign(z)
    f.beam([0,y+.3,out*.36],[0,y+.3,0],.016,0x8a8f92,iron,5)
    f.beam([0,y+.3,0],[0,y+.19,0],.008,0x8a8f92,iron,4)
    block(f,'light',0xffc084,[0,y,0],[.11,.17,.11],[.6])
    block(f,iron,0x5a5f62,[0,y+.12,0],[.19,.05,.19],[.6])
    block(f,iron,0x5a5f62,[0,y-.11,0],[.17,.045,.17],[.6])
    for (const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) f.beam([i*.068,y-.1,j*.068],[i*.068,y+.11,j*.068],.007,0x70767a,iron,4)
  }
  gutters(frame,random,low)
  buildCover(scene,floorAt,low)
  const light=new THREE.MeshBasicMaterial({vertexColors:true})
  light.color.setScalar(2.15)
  const materials={
    concrete:scannedMaterial('concrete',{ vertexColors:true, roughness:.96 }),
    rust:scannedMaterial('rust',{ vertexColors:true, roughness:.56 }),
    brick:scannedMaterial('brick',{ vertexColors:true, roughness:.97 }),
    timber:scannedMaterial('timber',{ vertexColors:true, roughness:.9 }),
    light
  }
  materials.concrete.color.setRGB(1.5,1.55,1.6)
  materials.brick.color.setRGB(1,1.02,1.05)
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
