import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { extensions } from '../../shared/extensions.js'

const light=0xffedd7, stone=0xdacbbb, shade=0x897565
const iron=0x272931, bronze=0xbe9253, wood=0xc08256,leaf=0x586429, gold=0xe8b760

function bench(f) {
  for(let i=-2;i<=2;i++){
    f.box(0,.474,i*.105,2.24,.049,.092,wood,'wood')
    if(i>=0)f.box(0,.626+i*.111,-.266-i*.027,2.24,.094,.044,wood,'wood')
  }
  for(const s of [-.875,.875]){
    for(const v of [-.197,.184]) {
      f.pipe(s,.234,v,.039,.442,iron)
      f.pipe(s,.066,v,.075,.072,iron)
    }
    f.box(s,.418,0,.093,.084,.58,iron)
    f.box(s,.664,-.286,.064,.48,.122,iron)
    f.box(s,.723,-.01,.075,.044,.47,iron)
    f.pipe(s,.59,.188,.028,.254,iron)
    for(let j=0;j<3;j++)f.face(s,.626+j*.111,-.242-j*.027,.021,.021,bronze,'metal')
  }
  f.box(0,.849,-.29,.308,.082,.012,bronze,'metal')
}
function lamp(f,side) {
  for(const [y,r,h] of [[.14,.177,.28],[.34,.141,.127],[.68,.106,.61],[1,.133,.063],
    [2.24,.06,2.47],[3.48,.124,.118],[3.59,.184,.065],[3.64,.137,.12],[4.16,.248,.09],[4.25,.139,.112],[4.35,.041,.15]]){
    f.pipe(0,y,0,r,h,iron,'steel',10)
  }
  for(const h of [1.05,3.31,3.58])f.pipe(0,h,0,.098,.034,bronze,'metal')
  f.pipe(0,3.909,0,.198,.48,0xffdea6,'glow',8)
  for(const x of [-1,1])for(const z of [-1,1])f.pipe(.144*x,3.909,z*.144,.014,.47,iron,'trim',4)
  f.box(side*.46,3.26,0,1.03,.037,.047,iron)
  f.face(side*.526,2.526,0,.821,1.397,0xffffff,'banner',[0,0,1,0,1,1,0,1])
  f.box(side*.47,1.793,0,.94,.034,.049,bronze,'metal')
}

function kiosk(f,w,d,h,tone){
  const fabric=[0x66304c,0x2b514b,0x533763][tone]
  const edge=w/2-.071,back=-d/2+.085
  f.box(0,.46,0,w,.92,d,wood,'wood')
  f.box(0,.96,0,w+.06,.1,d+.1,stone,'concrete')
  for(const s of [-1,1]){
    for(const z of [back,-back])f.pipe(s*edge,1.3,z,.052,2.6,iron,'trim')
    f.box(s*edge,1.39,0,.081,.747,d,stone,'wood')
    f.box(s*.78,2.06,back+.178,1.28,.762,.073,0x272431,'trim')
    for(let j=0;j<6;j++)f.face(s*.78,2.33-j*.102,back+.219,1.02-(j%3)*.126,.018,light,'trim')
  }
  f.box(0,1.54,back,w,1.56,.11,0x795039,'wood')
  for(const s of [-1,1]){
    const e=d*.5+.23
    f.quad('awning',fabric,f.p(-w*.55*s,2.39,e*s),f.p(w*.55*s,2.39,e*s),f.p(w*.55*s,h,0),f.p(-w*.55*s,h,0))
    f.box(0,2.311,e*s,w*1.1,.173,.041,fabric,'trim')
    f.box(0,2.244,e*s,w*1.1,.023,.053,gold,'trim')
  }
  for(let i=0;i<7;i++){
    const u=w*(i-3)/9
    const t=i%3
    f.pipe(u,1.207,d*.37,.103,.398,[0xe7c899,0x5d3620,0x8c979f][t],'metal',9)
    f.pipe(u,1.416,d*.37,.119,.052,iron,'metal')
    f.pipe(u,2.169,d*.45,.049,.086,light,'glow')
  }
}

function plinth(f,b){
  const {w,d,h}=b
  const top=b.tone?h*.39:h
  f.box(0,top/2,0,w-.14,top,d-.14,stone,'concrete')
  for(const y of [.176,top-.136])f.box(0,y,0,w,.241,d,light,'concrete')
  if(b.tone){
    f.box(0,(top+h)/2,0,.42,h-top,.42,iron,'steel')
    const r=(h-top)*.38
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8
      f.beam(Math.cos(t)*r,top+r*1.19+Math.sin(t)*r,Math.cos(t+.395)*r,top+r*1.19+Math.sin(t+.395)*r,.286,.176,.298,bronze,'metal')
    }
    f.face(0,top*.5,d*.5-.052,.56,.224,iron,'metal')
  }else {
    const rand=seeded(Math.abs(b.x*151+b.z*9))
    for(let j=0;j<100;j++){
      const x=(rand()-.5)*(w-.52),z=(rand()-.5)*(d-.51)
      const tint=[0x5a632b,0x767635,leaf,0x385739][j%4]
      f.pipe(x,top+.042,z,.12+rand()*.16,.097+rand()*.238,tint,'trim',5)
    }
  }
}

export function ornaments(kit,b){
  const f=kit.frame(b.x,b.z)
  if(b.kind==='lamp')lamp(f,Math.sign(b.x))
  if(b.kind==='bench')bench(kit.frame(b.x,b.z,-Math.sign(b.x),0))
  if(b.kind==='plinth')plinth(f,b)
  if(b.kind==='rail'){
    const edge=b.w>b.d?f:kit.frame(b.x,b.z,1,0)
    edge.box(0,.155,0,112,.31,.29,shade,'concrete')
    for(const y of [.27,.91,.996])edge.box(0,y,0,112,.055,.103,iron)
    for(let i=0;i<560;i++)edge.box(-56+.2*i,.589,0,.026,.724,.026,iron,'trim')
    for(let i=-56;i<=56;i+=4)edge.pipe(i,.57,0,.092,1.13,iron,'trim',6)
  }
  if(b.kind==='stall'){
    if(b.d>b.w)kiosk(kit.frame(b.x,b.z,-Math.sign(b.x),0),b.d,b.w,b.h,b.tone)
    else kiosk(f,b.w,b.d,b.h,b.tone)
  }
  if(b.kind==='basin'){
    for(const [y,w,h,color] of [[.122,11,.244,shade],[.376,10.59,.53,stone],[.65,10.97,.192,light]]){
      f.box(0,y,0,w,h,w,color,'concrete')
    }
    f.box(0,.749,0,10.32,.023,10.32,0x67aeb5,'water')
    for(const x of [-1,0,1])for(const z of [-1,0,1]){
      f.pipe(2.71*x,.773,2.71*z,.213,.064,iron,'metal')
    }
  }
}

export function terrace(kit) {
  const f=kit.frame()
  for(const b of extensions.quad){
    f.box(b.x,b.y+b.h*.5,b.z,b.w,b.h,b.d,stone,'concrete')
    if(b.step) {
      f.box(b.x,b.h,b.z+Math.sign(b.z+4)*.166,b.w,.034,.054,shade,'trim')
    }else if(b.role==='guard'||b.role==='back') {
      f.box(b.x,b.y+b.h,b.z,b.w+.14,.12,b.d+.12,light,'trim')
    }else if(b.role==='strut'){
      for(const h of [.24,2.54])f.box(b.x,h,b.z,.615,.436,.616,light,'concrete')
    }
  }
}

export function banners(){
  const c=document.createElement('canvas')
  c.width=256
  c.height=448
  const ctx=c.getContext('2d')
  ctx.fillStyle='#382157'
  ctx.fillRect(0,0,256,448)
  ctx.strokeStyle='#cbb17a'
  ctx.lineWidth=3
  ctx.strokeRect(13,13,230,422)
  ctx.fillStyle='#faf0df'
  ctx.textAlign='center'
  ctx.font='bold 155px Georgia, serif'
  ctx.fillText('W',128,206)
  ctx.font='21px Georgia, serif'
  ctx.fillText('UNIVERSITY OF',128,281)
  ctx.fillText('WASHINGTON',128,308)
  ctx.fillStyle='#cbb17a'
  ctx.fillRect(58,241,140,3)
  ctx.font='18px Georgia, serif'
  ctx.fillText('1 8 6 1',128,380)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.92})
}
