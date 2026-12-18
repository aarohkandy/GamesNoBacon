import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { garden, ends, gates, canopyHeight } from '../../shared/garden.js'
import { college } from './collegiate.js'
import { ornaments } from './furnishings.js'
import { fir } from './evergreen.js'
import { fence } from './shoreline.js'

const iron=0x30524c,stone=0xd4cab1,brass=0xbf8847,sand=0xf1dfbb,shadow=0x35302c
const window=0xb9dbe0
const vault=a=>[18*Math.cos(a),6.6+10.6*Math.sin(a)]
const pitch=x=>6.6+10.6*Math.sqrt(Math.max(0,1-(x/18)**2))

export function glass(low){
  // A bead's bright lip sits just below its dark meniscus. Keep this layer
  // thin enough to read foliage across several successive bays.
  const c=document.createElement('canvas'),r=seeded(5071)
  c.width=c.height=low?256:512
  const g=c.getContext('2d')
  g.scale(c.width/512,c.height/512)
  g.fillStyle='#b0d2d4'
  g.fillRect(0,0,512,512)
  for(let i=0;i<3700;i++){
    const x=r()*512,y=r()*512,a=r()**4*1.88+.45
    g.fillStyle='#4a7b9160'
    g.beginPath()
    g.ellipse(x,y,a,a*1.25,0,0,6.3)
    g.fill()
    g.fillStyle='#ffffffcc'
    g.fillRect(x-a*.59,y+a*.35,a,a*.6)
    if(i%43===0)g.fillRect(x,y-r()*80,a*.44,r()*74)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  map.colorSpace=T.SRGBColorSpace
  const m=new T.MeshStandardMaterial({
    map,roughness:.119,metalness:.28,envMapIntensity:2.16,vertexColors:true,
    transparent:true,opacity:.214,side:T.DoubleSide,depthWrite:false
  })
  m.forceSinglePass=true
  return m
}
export function closeGarden(kit){
  for(const [a,b] of gates)fence(kit.frame(56,(a+b)*.5,1,0),b-a)
}

function roof(f,low){
  const n=low?20:32
  const u=(a,z)=>f.p(...vault(a),z)
  // Twin flanges and alternating lattice diagonals support the barrel.
  for(let j=0;j<=n;j++){
    const a=Math.PI*j/n,[x,y]=vault(a)
    f.box(x,y,-8,.084,.114,60.27,iron)
    if(j===n)continue
    const b=Math.PI*(j+1)/n
    f.quad('panes',j%3?window:0xe8f0e1,u(a,-38),u(a,22),u(b,22),u(b,-38),[0,0,0,36,1,36,1,0])
    const [v,h]=vault(b)
    for(let z=-38;z<=22;z+=4){
      const full=(z+38)%12===0
      f.beam(x,y,v,h,z,full?.163:.071,full?.155:.11,iron)
      if(!full)continue
      const lx=x*.967,ly=y-.642,rx=v*.967,ry=h-.642
      f.beam(lx,ly,rx,ry,z,.078,.12,iron,'trim')
      if(j%2===0)f.beam(x,y,rx,ry,z,.044,.055,iron,'trim')
      else f.beam(lx,ly,v,h,z,.044,.055,iron,'trim')
    }
  }
  f.box(0,17.33,-8,1.75,.22,60.41,iron)
  for(const s of [-1,1]){
    f.box(s*.676,17.626,-8,.053,.57,60.24,window,'panes')
    f.box(s*18,6.56,-8,.58,.24,60.54,iron)
    for(let i=0;i<=30;i++)f.box(s*.686,17.66,i*2-38,.084,.58,.11,iron,'trim')
  }
  f.box(0,17.95,-8,1.84,.16,60.52,iron)
}

function frontage(f,z,s){
  for(let x=-18;x<18;x++){
    const a=pitch(x),b=pitch(x+1)
    f.quad('panes',window,f.p(x,6.6,z),f.p(x+1,6.6,z),f.p(x+1,b,z),f.p(x,a,z),[0,0,1,0,1,b-6.6,0,a-6.6])
    if(a>6.62)f.box(x,(a+6.6)/2,z,.071,a-6.6,.12,iron,'trim')
  }
  for(let i=0;i<=4;i++){
    const y=6.62+i*2.01
    const w=36*Math.sqrt(1-((y-6.6)/10.6)**2)
    f.box(0,y,z,w,.139,.151,iron)
  }
  for(const dx of [-1,1]){
    f.box(dx*3.03,2.08,z,.43,4.16,.69,stone,'concrete')
    f.box(dx*3.03,.62,z,.68,1.23,.93,stone,'concrete')
    f.box(dx*3.03,4.18,z,.62,.29,.89,stone,'concrete')
    f.box(dx*1.51,4.86,z,3.02,3.32,.046,window,'panes')
    for(let j=0;j<7;j++){
      const a=.21*j,b=a+.21
      f.beam(dx*3*Math.cos(a),3.28+2.36*Math.sin(a),dx*3*Math.cos(b),3.28+2.36*Math.sin(b),z+s*.304,.236,.47,iron)
      f.beam(0,3.24,dx*3*Math.cos(b),3.28+2.36*Math.sin(b),z+s*.275,.049,.1,iron,'trim')
    }
  }
  for(let j=0;j<24;j++){
    const a=Math.PI*j/12,b=a+Math.PI/12
    const X=t=>Math.cos(t)*2.634,Y=t=>11.77+Math.sin(t)*2.634
    f.beam(X(a),Y(a),X(b),Y(b),z+s*.324,.25,.286,iron)
    f.beam(X(a)*.86,11.77+Math.sin(a)*2.271,X(b)*.86,11.77+Math.sin(b)*2.271,z+s*.325,.085,.22,brass,'metal')
    if(j%2===0)f.beam(0,11.77,X(a),Y(a),z+s*.308,.106,.21,iron,'trim')
  }
}

function casing(f,b) {
  const w=Math.max(b.w,b.d)
  f.box(0,.38,0,w,.76,.39,stone,'concrete')
  f.box(0,.796,0,w,.12,.45,sand,'concrete')
  f.box(0,3.727,0,w,5.74,.038,window,'panes')
  const n=Math.round(w)
  for(let j=0;j<=n;j++){
    const x=w*(j/n-.5),solid=j%4===0||j===n
    f.box(x,3.63,0,solid?.15:.061,5.96,solid?.199:.083,iron,solid?'steel':'trim')
    if(solid){
      f.box(x,.93,0,.31,.24,.32,iron,'steel')
      f.box(x,6.42,0,.32,.181,.32,brass,'metal')
      f.box(x,6.273,0,.29,.082,.264,iron,'trim')
    }
  }
  for(const y of [1.71,3.17,4.8,6.51])f.box(0,y,0,w,.096,.19,iron)
}

function walk(f,b) {
  const {w,d,y,h,kind}=b
  if(kind==='canopy'||kind==='flight'){
    f.box(0,y+h/2,0,w,h,d,kind==='flight'?0x646964:iron)
    const count=kind==='flight'?1:Math.round(d/.211)
    for(let i=0;i<count;i++)f.box(0,y+h+.011,-d/2+d*(i+.5)/count,w,.026,d/count-.015,0xd09c63,'wood')
    for(const s of [-1,1]){
      if(kind==='canopy')f.box(s*(w/2-.18),y-.109,0,.14,.257,d,iron)
      else f.box(0,h+.026,s*.166,w,.012,.021,brass,'metal')
    }
  }else if(kind==='pier'){
    f.pipe(0,2.145,0,.169,4.29,iron,'steel',10)
    for(const v of [.43,3.92])f.pipe(0,v,0,.224,.107,brass,'metal')
    f.pipe(0,.287,0,.23,.574,iron,'steel',9)
  }else if(kind==='guard'){
    const span=Math.max(w,d)
    const n=Math.ceil(span/.68)
    for(let j=0;j<=n;j++)f.box((j/n-.5)*span,canopyHeight+.52,0,.055,1.03,.071,iron,'trim')
    for(const y of [.11,.56,.918,1.035])f.box(0,canopyHeight+y,0,span,.045,.086,y>1?brass:iron,'metal')
  }
}
function lamps(f){
  for(const s of [-1,1])for(const z of [-27,-9,-1,15]){
    const x=s*8
    f.pipe(x,11.78,z,.022,6.52,iron,'trim',4)
    f.pipe(x,8.684,z,.13,.401,iron,'steel')
    f.pipe(x,8.54,z,.336,.128,brass,'metal')
    f.pipe(x,8.46,z,.431,.09,iron,'metal',12)
    f.pipe(x,8.39,z,.354,.067,0xffcf94,'glow',12)
    f.pipe(x,8.319,z,.141,.112,0xffebc7,'glow')
  }
}

export function glasshouse(kit,low){
  const rand=seeded(1069)
  for(const b of garden) {
    const {kind,x,z,w,d}=b
    const f=kit.frame(x,z)
    const along=d>w?kit.frame(x,z,1,0):f
    if(kind==='wall')casing(along,b)
    if(kind==='arch'&&d>w){
      f.box(0,4.91,0,.066,3.38,4,window,'panes')
      for(const y of [3.24,4.92,6.54])f.box(0,y,0,.31,.15,4,iron)
      for(const a of [-1,0,1])f.box(0,4.87,a,.1,3.38,.07,iron)
    }
    if(kind==='grille')fence(along,Math.max(w,d))
    if(kind==='hall')college(kit,b,low)
    if(kind==='lamp'||kind==='bench')ornaments(kit,b,[])
    if(kind==='pine')fir(kit.frame(),x,z,0,8.5+rand()*10,rand,!low)
    if(kind==='pier'||kind==='canopy'||kind==='flight'||kind==='guard')walk(kind==='guard'?along:f,b)
    if(['lily','palm','fern'].includes(kind)){
      f.box(0,b.h*.5,0,b.w,b.h,b.d,0xb5997d,'shell')
      f.box(0,b.h,0,b.w+.05,.116,b.d+.05,stone,'concrete')
      f.box(0,b.h+.041,0,b.w-.361,.056,b.d-.361,kind==='lily'?0x317e77:shadow,kind==='lily'?'water':'soil')
    }
  }
  const f=kit.frame(100,0)
  roof(f,low)
  for(const z of ends)frontage(f,z,z>0?1:-1)
  lamps(f)
}
