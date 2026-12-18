import * as T from 'three'
import { lanternGates, lanternWalk, furniture } from '../../shared/lantern-walk.js'
import { parkBench,planter } from './garden.js'

const cast=0x36464c,tin=0x72848c,iron=0x172c2c,red=0xb13723,brass=0xc39662,umber=0x624431
const salt=0xb6aaa2,paper=0xffda91,gold=0xffb164,ice=0xcaeeff,white=0xffffff
const amber=new T.Color(0xffbd5f).multiplyScalar(2.31)
const uv=[0,0,1,0,1,1,0,1]

function pillar(kit,b,loc,low){
  const {x,y,z,w,d,h}=b
  const f=kit.frame(x,z,1,0)
  f.box(0,y+h/2,0,d,h,w,0xb7a997,'mortar')
  for(const t of [.253,h-.491])f.box(0,t,0,d+.14,.48,w+.14,cast)
  for(const s of [-1,1]){
    f.beam(.43*s,h-1.69,2.69*s,h-.419,0,.322,w*.89,cast)
    f.box(s*(d/2+.047),1.073,0,.091,2.12,w,iron)
    if(!low)for(const v of [-.26,.26]){
      f.box(s*(d*.5+.126),2.12,v,.155,4.12,.128,umber)
      f.box(s*(d*.5+.164),1.37,v,.129,.119,.175,brass)
    }
    const face=kit.frame(x+w*s*.5,z,s,0)
    face.box(0,3.542,.049,1.02,.29,.315,iron)
    face.face(0,3.49,.216,.94,.117,ice,'led')
    face.face(0,3.49,.235,3.06,1.73,ice,'haze',uv)
    face.face(0,1.85,.019,d*.82,.835,0xbdbeb5,'silk',loc.mural)
    face.face(0,2.246,.024,d*.857,.238,0xfdefce,'silk',loc.block1)
  }
}

function terminal(kit,loc,low){
  const f=kit.frame(59.4,-2.07)
  f.box(0,8.139,0,13.54,1.17,9.56,iron)
  f.box(0,8.628,0,13.26,.79,9.37,tin)
  f.box(0,8.913,0,13.53,.078,9.31,paper,'led')
  f.box(0,9.428,0,12.78,.91,8.96,cast)
  f.box(3.9,11.62,0,4.63,4.13,8.67,iron)
  f.box(0,13.727,0,13.67,.364,9.84,cast)
  f.box(0,13.879,0,13.87,.097,10.17,tin)
  f.box(0,14.2,0,12.13,.611,1.25,iron)
  for(const u of [-5.74,-.35,5.11]){
    f.box(u,7.4,0,.426,.67,9.45,cast)
    for(const s of [-1,1]){
      f.box(u,7.163,s*2.29,.781,.314,2.54,iron)
      f.box(u,6.985,s*2.29,.568,.073,2.33,paper,'led')
    }
  }
  const front=kit.frame(52.57,-2.07,-1,0)
  for(const u of [-3.85,2.72,4.16])front.box(u,11.288,.117,.434,4.48,.57,tin)
  front.box(-.55,13.113,.098,7.62,1.14,.67,iron)
  front.face(-.55,13.115,.442,6.37,1.072,white,'silk',loc.station)
  for(const s of [-1,1]){
    const edge=kit.frame(59.4,-2.07+s*4.35,0,s)
    for(let k=-4;k<=4;k++){
      const u=k*1.43
      edge.box(u+.687,11.539,.112,.113,4.075,.233,tin)
      edge.face(u,11.713,.052,1.467,3.57,0xfef5e6,'glass',loc['w'+(4+((k+4)%4))])
      if(!low)edge.face(u,12.84,.213,1.367,.024,paper,'led')
    }
    edge.box(0,8.271,.516,8.12,1.428,.322,iron)
    edge.face(0,8.24,.693,7.734,1.343,white,'silk',loc.station)
    edge.face(0,9.03,.581,13.67,.054,gold,'led')
    edge.box(0,13.534,.672,13.37,.258,.612,iron)
    edge.face(0,13.45,.992,13.29,.063,ice,'led')
  }
}

function barrier(kit,b,loc){
  const f=kit.frame(b.x,b.z,-1,0)
  f.box(0,b.h*.5,0,b.d,b.h,b.w,0x968578,'mortar')
  f.box(0,b.h-.262,0,b.d,.48,b.w+.05,iron)
  f.box(0,b.h+.002,0,b.d,.074,b.w+.065,brass,'trim')
  for(let k=0;k<Math.floor(b.d/.39);k++){
    const u=-b.d*.5+.19+.39*k
    f.beam(u-.094,b.h-.43,u+.096,b.h-.074,b.w*.5+.034,.093,.012,brass)
  }
  f.box(0,b.h-.261,b.w*.5+.066,2.17,.493,.083,iron)
  f.face(0,b.h-.261,b.w*.5+.118,2.043,.383,white,'silk',b.z>19?loc.block0:loc.block3)
}

export function viaduct(kit,gate,loc,low) {
  const f=kit.frame()
  for(const b of furniture){
    const {x,y,z,w,d,h}=b
    if(b.role==='grove')planter(kit,b,low)
    else if(b.role==='bench')parkBench(kit,b)
    else if(b.role==='pot'){
      f.pipe(x,y+.327,z,.348,.654,0xbd603b,'mortar')
      f.pipe(x,y+.643,z,.391,.097,0x91442e,'mortar')
      for(let j=0;j<8;j++){
        const a=j*.785
        const face=kit.frame(x,z,Math.cos(a),Math.sin(a))
        face.quad('maple',0x88cb96,face.p(-.247,.59,0),face.p(.247,.59,0),
          face.p(.45,h+.17,.37),face.p(-.45,h+.17,.37),[0,.422,1,.422,1,1,0,1])
      }
    }else if(b.role==='pillar'){
      f.box(x,h/2,z,w,h,d,salt,'mortar')
      for(const t of [.339,2.49,6.89])f.box(x,t,z,w+.138,.324,d+.138,cast)
      for(const s of [-1,1]){
        f.beam(x+s*.34,6.2,x+s*1.76,7.63,z,.298,.515,tin)
        const face=kit.frame(x,z,0,s)
        face.face(0,1.539,d*.5+.011,.692,.873,0xc8ae9f,'silk',loc.playbill)
        face.face(0,2.22,d*.5+.013,.85,.166,0xfef2e5,'silk',loc.block2)
      }
    }else if(b.role==='concrete')pillar(kit,b,loc,low)
  }
  for(const s of [-1,1]){
    f.box(47.9+s*1.62,4.822,0,.273,.232,71.79,cast)
    f.box(47.9+s*1.62,4.562,0,.167,.13,71.79,iron)
    for(let i=-5;i<=5;i++) {
      f.box(47.9+s*1.62,4.49,i*6,.21,.159,1.684,ice,'led')
      if(!low)f.box(47.9+s*1.62,4.37,i*6+.87,.26,.235,.14,iron)
    }
  }
  for(const z of [-35.72,35.72]){
    f.box(47.9,2.392,z,2.43,4.78,.527,salt,'mortar')
    f.box(47.9,4.21,z,3.47,.927,.538,cast)
  }
  for(const b of lanternWalk)if(b.role==='parapet'){
    const {x,z,w,d,h}=b
    f.box(x,h*.5,z,w,h,d,salt,'mortar')
    f.box(x,h-.12,z,w+.04,.177,d+.04,iron)
    f.box(x,h-.083,z,w+.048,.047,d+.048,brass,'trim')
    const side=w>d?kit.frame(x,z):kit.frame(x,z,-1,0)
    const span=Math.max(w,d),n=Math.ceil(span/3.73)
    for(let i=0;i<n;i++){
      const u=span*((i+.5)/n-.5)
      side.box(u,.7,0,.168,1.377,.464,cast)
      side.box(u,1.39,0,.183,.135,.36,paper,'led')
      side.box(u,1.47,0,.218,.058,.413,iron)
    }
  }
  for(const b of lanternGates.gates)barrier(gate,b,loc)
  for(const b of lanternGates.gates)if(b.d>4){
    const flank=kit.frame(b.x,b.z,-1,0)
    const position=b.d*.5+.174
    flank.pipe(position,1.84,0,.069,3.71,iron)
    flank.box(position-.585,3.479,0,2.27,.484,.087,cast)
    flank.face(position-.585,3.479,.048,2.177,.393,white,'silk',b.z>0?loc.block0:loc.block3)
    flank.box(position,2.93,0,.414,.346,.486,iron)
    flank.face(position,2.897,.249,.318,.135,amber,'led')
    flank.face(position,2.896,.266,1.74,1.34,gold,'haze',uv)
    flank.box(position,1.927,0,.168,.872,.162,red)
  }
  terminal(kit,loc,low)
}
