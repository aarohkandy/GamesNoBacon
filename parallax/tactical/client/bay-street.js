import { tram } from './bay-transit.js'
import { palm } from './bay-palms.js'
import { delivery } from './bay-delivery.js'
import { boxes } from '../shared/bay.js'
import { extensions } from '../shared/extensions.js'
import { faces } from './bay-buildings.js'
import { seeded } from './bay-surfaces.js'

const gold=0xd99b48, rubber=0x201e1c, brass=0xcd9761
const iron=0x4a4844, milk=0xe2e1da, dark=0x333632
const sides=[-1,1]
function crates(kit,b,uv,low) {
  const {x,y,z,w,h,d,tone}=b
  const world=kit.frame()
  const steel=tone===1, tint=[0xffdba9,0x596f6d,0xb8c9c3][tone]
  world.box(x,y+h*.5,z,w,h,d,tint,steel?'steel':'wood')
  const corner=steel?0x384344:0x694d31
  faces(kit,b,(f,width)=>{
    if(steel){
      for(let u=-width*.5+.2;u<width*.5-.15;u+=.21) {
        if(low)f.face(u,h*.5,.02,.087,h-.21,corner)
        else f.box(u,h*.5,.014,.079,h-.24,.041,tint)
      }
    }else{
      f.beam(-width*.5+.082,.064,width*.5-.082,h-.064,.039,.123,.024,0x967859,'trim')
    }
    for(const s of sides) {
      f.box(s*(width*.5-.055),h*.5,.016,.11,h,.053,corner)
      f.box(0,h*.5+s*(h*.5-.064),.043,width,.128,.045,corner)
      for(const t of sides)if(!low)f.face(s*(width*.5-.084),h*.5+t*(h*.5-.066),.07,.031,.031,iron)
    }
    f.face(width*.233,h*.62,.072,Math.min(.431,width*.31),.238,milk,'paint',uv.load)
    if(!low&&h>1.2)f.face(-width*.345,h*.745,.067,.085,.28,gold,'trim')
  })
}

export function promenade(kit,b,low) {
  const {x,z,w,d,h}=b
  const alongZ=d>w
  const f=kit.frame(x,z,alongZ?-1:0,alongZ?0:1)
  const length=Math.max(w,d)
  for(const [y,t] of [[.077,.15],[.39,.052],[.7,.052],[h-.044,.088]]){
    f.box(0,y,0,length,t,.143,y===h-.044?brass:iron)
  }
  for(let k=0;k<length;k+=low?4:2.62){
    const u=k-length*.5
    f.box(u,h*.5,0,.095,h,.137,dark)
    f.box(u,.124,0,.21,.248,.217,iron,'trim')
  }
}

function rails(f) {
  for(const s of [-1,0,1]){
    f.box(s*.765,.008,17.24,.167,.016,54.48,rubber)
    f.box(s*.765,.021,17.24,.068,.018,54.48,0xaba79b)
  }
  for(let i=0;i<56;i++){
    const angle=Math.PI*i/28
    const x=3.71*Math.cos(angle),z=45+3.71*Math.sin(angle)
    const t=(i+1)*Math.PI/28
    const p=(a,r)=>[r*Math.cos(a),.034,45+r*Math.sin(a)]
    f.quad('steel',dark,p(angle,3.58),p(t,3.58),p(t,3.76),p(angle,3.76))
    f.box(x,.039,z,.087,.014,.087,brass,'trim')
  }
}

function elevated(f,b) {
  const {role,x,y,z,w,d,h}=b
  const stair=role==='stair'
  const timber=x<0
  const beam=role==='strut'||role==='guard'||role==='back'
  const base=timber?0x856846:0x3c534e
  f.box(x,y+h*.5,z,w,h,d,beam?base:0xe4ddc6,beam?'steel':timber?'wood':'concrete')
  if(stair)f.box(x,h-.018,z,w+.01,.033,d+.009,base,'steel')
  if(role==='deck'){
    for(const s of sides)f.box(x+s*(w/2-.036),y+h-.072,z,.081,.14,d,base)
    for(let j=-d*.5+.12;j<d*.5;j+=.8)f.box(x,y-.044,z+j,w,.086,.086,base,'trim')
  }
  if(beam&&role!=='strut'){
    f.box(x,y+h-.044,z,w+.083,.087,d+.04,brass)
    for(let j=-d*.5+.11;j<d*.5;j+=1.24)f.box(x,y+h*.5,z+j,w+.046,h,.09,iron)
  }
}

export function street(kit,uv,low) {
  const rand=seeded(9876)
  for(const b of boxes){
    switch(b.kind){
      case 'tram':tram(kit,b,uv,low);break
      case 'van':delivery(kit,b,uv,low);break
      case 'goods':crates(kit,b,uv,low);break
      case 'palm':palm(kit,b,rand,low);break
      case 'rail':if(Math.abs(b.z)<=52&&b.x<52)promenade(kit,b,low);break
    }
  }
  const f=kit.frame()
  for(const b of extensions.bay)elevated(f,b)
  rails(f)
}
