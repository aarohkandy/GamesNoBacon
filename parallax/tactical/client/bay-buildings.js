import { cord } from './bay-lines.js'
import { warehouseSign } from './bay-archive.js'
import { shopFitout, bladeFor, flowerBox } from './bay-shops.js'
import { ferryTerminal } from './bay-ferry-terminal.js'
import { boxes } from '../shared/bay.js'

const frame=0x364744, ash=0x696051, tar=0x342e2b, chalk=0xe3d7bb, iron=0x434248, brass=0xc7964c
const paint=[0x789795,0xdeb68c,0x93a8b8,0xc9825d,0xb3ba93,0xe7d7c9,0x95a2ad]
const eaves=[0x26463e,0x833b2c,0x242d37,0x265360,0x7a3225,0x3e514b,0x583d30]
const signs=[7,8,9,10]

export function faces(kit,b,draw) {
  for(const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]){
    const w=nx?b.d:b.w,d=nx?b.w:b.d
    const x=b.x+nx*d/2,z=b.z+nz*d/2
    // Skip blind party walls. Keep the outer elevations visible from the bay.
    const blocked=boxes.some(a=>a!==b && a.h>b.h*.72 && !a.y &&
      Math.abs(x+nx*.5-a.x)<a.w/2 && Math.abs(z+nz*.5-a.z)<a.d/2)
    if(!blocked)draw(kit.frame(x,z,nx,nz),w,nx,nz,x,z)
  }
}

function upperWindows(f,u,y,width,uv,i,low,projected) {
  const deep=projected?.56:.074
  const glint=0xddd5c3
  if(projected){
    const l=u-width/2, r=u+width/2
    const a=width*.18
    const tint=paint[i%paint.length]
    f.box(u,y,.26,width*.66,2.64,.56,tint,'shell')
    for(const s of [-1,1]) {
      const x=s===-1?l:r
      const side=(yb,v,relief=0)=>f.p(x-s*a*v,y+yb,deep*v+relief)
      const [A,B]=s===-1?[0,1]:[1,0]
      f.quad('shell',tint,side(-1.31,A),side(-1.31,B),side(1.31,B),side(1.31,A))
      f.quad('glass',0x8a9597,
        side(-.86,A*.8+.1,.013),side(-.86,B*.8+.1,.013),side(.92,B*.8+.1,.013),side(.92,A*.8+.1,.013),uv['room'+(i%8)])
      f.box(x-s*a,y,deep,.105,2.58,.105,chalk,'trim')
    }
    width*=.62
  }
  const h=1.94
  f.face(u,y,deep+.022,width+.18,h+.19,tar,'trim')
  f.face(u,y,deep+.028,width,h,i%5===0?0x98a4ab:0xddd6c4,'glass',uv['room'+(i%8)])
  for(const sign of [-1,1]){
    f.face(u+sign*(width*.5+.037),y,deep+.052,.076,h+.15,glint,'trim')
    f.face(u,y+sign*h*.5,deep+.054,width,.055,chalk,'trim')
  }
  f.box(u,y-h*.5-.07,deep+.008,width+.32,.116,.24,chalk,'trim')
  f.face(u,y+.22,deep+.081,width,.057,chalk,'trim')
  f.face(u,y,deep+.078,.05,h,chalk,'trim')
  if(!low){
    if(i%6===2)flowerBox(f,u,y-1.01,deep+.197,width,i)
    f.box(u,y+1.08,deep+.023,width+.25,.122,.2,chalk,'trim')
    f.face(u,y+1.18,deep+.051,width+.38,.052,ash,'trim')
    if(i%4===0)for(let k=0;k<5;k++){
      f.face(u,y+.48+k*.093,deep+.036,width,.061,0xa6987f,'trim')
    }
  }
}

function escape(f,u,w,h,levels,low) {
  const stride=(h-3.8)/levels
  for(let k=0;k<levels;k++){
    const y=3.92+stride*k
    f.box(u,y,.64,w,.093,1.24,iron)
    for(const a of [.4,.88])f.box(u,y+a,1.24,w,.046,.041,iron)
    for(let i=0;i<=12;i++){
      const a=u-w*.5+i*w/12
      cord(f,f.p(a,y,1.24),f.p(a,y+.9,1.24),.015,0,iron)
    }
    for(const s of [-1,1]) {
      f.box(u+s*w*.49,y+.89,.65,.065,.08,1.24,iron)
      f.box(u+s*w*.49,y+.44,.67,.036,.036,1.16,iron,'trim')
    }
    const x=u+w*.3
    for(const a of [-.31,.31])f.box(x+a,y+stride*.5,.88,.036,stride,.047,iron)
    if(!low)for(let i=0;i<11;i++){
      const h=y+i*stride/11
      cord(f,f.p(x-.32,h,.88),f.p(x+.32,h,.88),.016,0,iron)
    }
  }
}

function blade(f,u,y,key,uv) {
  const w=.63,h=4.6,v=.344
  for(const a of [-1.54,1.54]) f.box(u,y+a,v*.5,.13,.087,v*1.1,iron)
  f.box(u,y,v+w*.5,.17,h+.12,w+.08,frame)
  for(const s of [-1,1]){
    const x=u+s*.094
    const [front,back]=s>0?[v+w,v]:[v,v+w]
    f.quad('neon',0xffffff,f.p(x,y-h*.5,front),f.p(x,y-h*.5,back),
      f.p(x,y+h*.5,back),f.p(x,y+h*.5,front),uv['blade'+key])
  }
}

function shopFace(f,w,inside,i,uv,low,tone) {
  const tint=eaves[tone]
  const count=Math.max(2,Math.round(w/2.15)), pitch=(w-.39)/count
  f.box(0,1.45,.042,w-.08,2.9,.091,tint,'shell')
  for(let j=0;j<count;j++){
    const door=j===0||j===count-2&&count>=5
    const u=(j-(count-1)*.5)*pitch
    const bottom=door?.2:.57, top=2.76
    f.face(u,(top+bottom)*.5,.114,pitch-.12,top-bottom,0xfff7ed,'glass',uv['room'+(i+j)%4])
    f.box(u-pitch*.5,1.43,.132,.11,2.78,.103,tint)
    f.box(u,2.34,.128,pitch,.071,.095,tint)
    if(door) {
      f.box(u+pitch*.39,1.15,.184,.04,.54,.092,brass)
      f.face(u,.25,.17,pitch-.15,.153,ash,'trim')
    }else{
      f.box(u,.57,.154,pitch,.082,.174,ash)
      f.face(u,.29,.099,pitch-.17,.29,0x6c6957,'trim')
      if(!low)for(let k=-3;k<4;k++)f.face(u+k*.105,2.57,.129,.017,.33,brass,'trim')
    }
  }
  for(const s of [-1,1]){
    f.box(s*(w*.5-.12),1.59,.123,.28,3.18,.225,chalk,'shell')
    f.box(s*(w*.5-.12),.268,.129,.32,.512,.27,ash)
  }
  shopFitout(f,w,i,uv,low,tone,count,pitch,inside)
  f.box(0,3.26,.13,w+.08,.866,.33,chalk,'shell')
  f.face(0,3.26,.301,w-.12,.72,tint)
  if(inside)f.face(0,3.26,.309,Math.min(w-.34,4.15),.715,0xffffff,'paint',uv['shop'+tone])
  if(w>5) {
    const n=low?8:Math.max(11,Math.round(w/.44))
    const span=(w-.5)/n
    for(let j=0;j<n;j++){
      const x=-w*.5+.25+j*span, c=j%2===0&&tone%2===0?0xe2caa6:tint
      const left=f.p(x,2.61,1.28),right=f.p(x+span,2.61,1.28)
      const highLeft=f.p(x,2.96,.13),highRight=f.p(x+span,2.96,.13)
      f.quad('shell',c,left,right,highRight,highLeft)
      f.quad('shell',c,right,left,highLeft,highRight)
      f.face(x+span*.5,2.51,1.28,span,.207,c,'shell')
    }
    f.box(0,2.58,1.22,w-.49,.053,.067,iron)
    for(const s of [-1,1])f.box(s*(w*.5-.42),2.51,.7,.057,.066,1.13,ash)
  }
}

function shutter(f,u,w,h,tint,low) {
  f.face(u,h*.5,.034,w,h,0x322c29)
  for(let i=0;i<(low?9:23);i++){
    const dz=(h-.1)/(low?9:23)
    f.face(u,.05+dz*(i+.5),.058,w-.09,dz*.91,tint)
    if(!low)f.face(u,.05+dz*i,.06,w-.09,.012,0xafaea5,'trim')
  }
  for(const s of [-1,1])f.box(u+s*w*.5,h*.5,.043,.118,h,.086,ash)
  f.box(u,h+.09,.12,w+.27,.18,.24,frame)
}

function victorian(kit,b,i,uv,low) {
  const world=kit.frame()
  const {x,y,z,w,d,h,tone}=b
  world.box(x,y+h*.5,z,w,h,d,paint[tone],'shell')
  world.box(x,.318,z,w+.08,.636,d+.08,0x8a8270,'concrete')
  world.box(x,h-.12,z,w+.48,.27,d+.48,chalk,'shell')
  world.box(x,h-.32,z,w+.28,.093,d+.28,eaves[tone],'trim')
  world.box(x,h+.04,z,w-.14,.071,d-.14,0x4a4946,'steel')
  const tenant=x===12&&z<2?6:tone
  const levels=Math.max(1,Math.round((h-3.8)/3.25))
  faces(kit,b,(f,width,nx,nz,dx,dz)=>{
    const street=Math.abs(dx)<8||Math.abs(dz-35)<3||nx===0
    const courtyard=!street&&(i+tone)%3===2
    if(street||nx<0)shopFace(f,width,street,i,uv,low,tenant)
    else {
      shutter(f,-width*.18,Math.min(width*.38,3.4),2.58,eaves[tone],low)
      f.face(width*.226,1.47,.066,.72,1.16,0xf6e5c2,'paint',uv['post'+i%2])
    }
    const count=Math.max(2,Math.floor(width/2.26)),pitch=(width-.72)/count
    for(let level=0;level<levels;level++){
      const y=3.8+(h-3.8)*(level+.5)/levels
      const ledge=3.8+(h-3.8)*level/levels
      f.box(0,ledge,.086,width+.14,.14,.24,chalk,'trim')
      if(!low)for(let a=1;a<13;a++)f.face(0,ledge+a*.216,.015,width,.018,0x7b7262,'trim')
      for(let n=0;n<count;n++){
        const projected=street&&n%3===0&&!courtyard
        upperWindows(f,pitch*(n-(count-1)/2),y,pitch*(projected?.94:.64),uv,i+level*count+n,low,projected)
      }
    }
    if(courtyard||(!low&&street&&i%5===0))escape(f,.25,Math.min(3.6,width-.5),h,levels,low)
    if(street&&(i%2===1||Math.abs(dx)<8))blade(f,width*.436*(nx>0?-1:1),5.84,bladeFor[tenant],uv)
    f.pipe(-width*.5+.125,h*.5,.131,.063,h,ash)
    if(!low)for(let n=-width*.5+.15;n<width*.5;n+=.36)f.face(n,h-.43,.144,.083,.185,chalk,'trim')
  })
  roofPlant(world,b,i)
}

function roofPlant(f,b,i) {
  const {x,z,w,d,h}=b
  if(w<3||d<3)return
  for(let k=0;k<1+(i%2);k++){
    const u=x+(k-.5)*w*.5, v=z+(i%3-1)*d*.2
    f.box(u,h+.42,v,1.34,.76,1.57,0x827b6f)
    f.pipe(u,h+.878,v,.474,.151,tar,'steel')
    f.pipe(u,h+.966,v,.346,.024,ash)
    for(let j=-2;j<3;j++)f.face(u,h+.415+j*.114,v+.82,1.17,.04,iron,'trim')
  }
  if(i%3===0){
    f.pipe(x,h+1.38,z,.045,2.76,iron)
    for(let j=0;j<4;j++)f.box(x,h+2.54-j*.23,z,.045,.045,.67+j*.144,ash,'trim')
  }
}

function warehouse(kit,b,i,uv,low) {
  const f=kit.frame(), {x,y,z,w,d,h,tone,kind}=b
  const wall=tone%2===0?'brick':'concrete'
  const pigment=wall==='brick'?0xf6d9c1:0xfdf8ed
  const tower=kind==='clock'
  const paint=kind==='kiosk'?0x797a63:pigment
  f.box(x,y+h*.5,z,w,h,d,paint,wall)
  const tint=eaves[tone]
  f.box(x,y+h-.19,z,w+.28,.27,d+.28,tint,'shell')
  f.box(x,y+h-.38,z,w+.22,.088,d+.22,ash)
  f.box(x,y+h+.038,z,w+.43,.076,d+.43,0x655d54)
  if(kind==='arch'){
    for(let j=-1;j<=1;j++){
      f.box(x+w*.37*j,y-.075,z,.13,.15,d,iron)
      f.box(x+w*.37*j,y-.16,z,.09,.025,d*.71,0xffd4a3,'light')
    }
  }
  faces(kit,b,(side,width,nx,nz)=>{
    const main=nx===0&&nz>0
    const count=Math.max(2,Math.floor(width/2.29))
    const pitch=(width-.58)/count
    if(!y){
      side.box(0,.171,.057,width+.09,.36,.116,ash,'concrete')
      if(kind==='kiosk'&&nx===-1) {
        for(const a of [-1,1])shutter(side,a*width*.32,width*.25,2.89,tint,low)
      }else if((main||width<5.4)&&!(kind==='kiosk'&&z<0&&nx===0)) {
        shutter(side,0,Math.min(width-.61,4.3),2.97,tint,low)
      } else {
        for(let k=0;k<count;k++){
          const u=(k+.5-count/2)*pitch
          side.face(u,1.82,.023,pitch-.26,1.94,0xc9beb4,'glass',uv['room'+(i+k)%8])
          side.box(u,.84,.065,pitch-.18,.08,.196,chalk,'trim')
          side.face(u,1.82,.039,.055,1.94,iron,'trim')
          side.face(u,2.19,.04,pitch-.26,.054,iron,'trim')
        }
      }
    }
    const rows=tower?3:h>5.8?1:0
    for(let j=0;j<rows;j++) {
      const y=4.15+1.5*j+(tower?j*1.9:.95)
      if(y+.86>h-.31)continue
      for(let k=0;k<count;k++) {
        const u=(k+.5-count/2)*pitch
        side.face(u,y,.02,pitch-.25,1.53,0xb2b7b2,'glass',uv['room'+(k+i)%8])
        side.face(u,y,.033,pitch-.25,.078,tar,'trim')
        for(const s of [-1,0,1])side.face(u+s*pitch*.217,y,.03,.063,1.54,tar,'trim')
        side.box(u,y-.8,.063,pitch-.15,.124,.17,chalk,'trim')
      }
    }
    if((main||y||nx===-1&&x>0)&&!(kind==='kiosk'&&z<0)){
      const height=y?y+h*.46:3.55
      const n=kind==='clock'?13:b.x < -26&&b.z<0?(kind==='arch'?11:12):signs[tone]
      side.box(0,height,.078,Math.min(4.78,width-.12),.92,.194,tar)
      const local=warehouseSign(b), standard=local===null
      side.face(0,height,.18,Math.min(4.7,width-.19),.838,0xfff2e1,standard?'paint':'print',
        standard?uv['shop'+n]:uv['plaque'+local])
    }
    for(const s of [-1,1]){
      const x=(width*.5-.19)*s
      side.box(x,y+h*.5,.083,.25,h,.17,tint)
      if(!low)for(let k=0;k<4;k++)side.face(x,y+h*(k+.5)/4,.171,.13,.039,brass,'trim')
    }
  })
  if(kind==='kiosk'&&z<0)ferryTerminal(kit,b,uv)
  if(tower)clockTower(kit,b,uv)
  else if(kind==='wharf')roofPlant(f,b,i)
}

function clockTower(kit,b,uv) {
  const {x,z,h}=b, world=kit.frame()
  const quartz=0xcebaa0, verdigris=0x3b6766
  world.box(x,h+3,z,6,6,6,quartz,'shell')
  for(const n of [0,1,2,3]){
    const a=n*Math.PI/2
    const f=kit.frame(x,z,Math.sin(a),Math.cos(a))
    for(const s of [-1,1])f.box(s*2.86,h+3,3.06,.29,6.38,.32,chalk,'shell')
    f.face(0,h+3,3.04,4.4,4.4,0xffffff,'neon',uv.clock)
  }
  for(const y of [h+.23,h+5.81,h+6.3])world.box(x,y,z,6.9,.28,6.9,chalk,'shell')
  world.box(x,h+7.6,z,4.7,2.5,4.7,tar)
  for(const a of [-1,1]) for(const i of [-2,-1,0,1,2]){
    world.box(x+i*1.2,h+7.62,z+2.4*a,.21,2.51,.3,quartz)
    world.box(x+2.4*a,h+7.62,z+i*1.2,.31,2.51,.21,quartz)
  }
  for(let i=0;i<16;i++){
    const w=5.9-i*.32
    world.box(x,h+8.95+i*.21,z,w,.23,w,verdigris)
  }
  world.pipe(x,h+13,z,.095,2.1,brass)
}

export function buildings(kit,uv,low) {
  boxes.forEach((b,i)=>{
    if(b.kind==='shop')victorian(kit,b,i,uv,low)
    if(['wharf','kiosk','arch','clock'].includes(b.kind))warehouse(kit,b,i,uv,low)
  })
}
