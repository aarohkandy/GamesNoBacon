import { fir } from './evergreen.js'
import { seeded } from '../bay-surfaces.js'
import { lake,docks,openings } from '../../shared/quad-explore.js'
import { college } from './collegiate.js'

const stone=0xccbaa4,metal=0x3a3d3d,wood=0xd5b495,white=0xf8efd7

function tower(f){
  for(const [level,w,h] of [[.6,7,1.2],[10.2,5,18.4],[19.4,5.6,.42],[19.94,5.25,.49],[23.37,5.7,.36]]){
    f.box(0,level,0,w,h,w,level===10.2?white:stone,level===10.2?'shell':'concrete')
  }
  for(const x of [-1,1])for(const z of [-1,1]){
    f.box(x*2.4,12.12,z*2.4,.54,24.24,.54,stone,'concrete')
    f.pipe(x*2.3,24.91,z*2.3,.15,2.22,white,'trim',6)
  }
  for(const [start,h] of [[20,3],[24,1.28]])for(let i=-2;i<=2;i++){
    for(const s of [-1,1]){
      f.box(i*.75,start+h/2,s*2.31,.14,h,.15,stone,'trim')
      f.box(s*2.31,start+h/2,i*.75,.15,h,.14,stone,'trim')
    }
  }
  f.pipe(0,22.06,0,1.39,1.7,0xb17937,'metal',12)
  f.pipe(0,21.1,0,1.65,.21,0xb17937,'metal',12)
  f.box(0,25.4,0,4.84,.31,4.84,stone,'concrete')
  f.pipe(0,27.84,0,.056,4.9,metal,'trim')
}
export function fence(f,w){
  for(const h of [.15,.93,1.076])f.box(0,h,0,w,.074,.096,metal,'steel')
  for(let i=-w/2;i<=w/2;i+=.241)f.box(i,.553,0,.028,.99,.034,metal,'trim')
  for(let i=-w/2;i<=w/2;i+=3.5)f.pipe(i,.611,0,.076,1.2,metal,'trim',6)
}

export function closePath(kit){
  for(const [a,b] of openings)fence(kit.frame((a+b)/2,-56),b-a)
  const f=kit.frame(0,-9)
  for(const s of [-1,1]){
    f.box(s*.682,1.515,.142,1.363,3.03,.132,0x7d4d32,'wood')
    f.box(s*.685,1.85,.221,1.043,1.56,.058,0x4e4235,'glass')
    f.box(s*.685,.581,.221,1.043,.67,.058,0x442f22,'wood')
    f.pipe(s*.169,1.15,.327,.031,.43,0xe2b36a,'metal')
    for(let i=-1;i<=1;i++)f.box(s*.685+i*.27,1.85,.264,.048,1.63,.048,0x845532,'wood')
  }
}

export function lakeside(kit,low){
  const rand=seeded(617)
  const root=kit.frame()
  for(const b of lake){
    const {x,z,w,d}=b
    const f=kit.frame(x,z)
    if(b.kind==='hall'||b.kind==='shed')college(kit,b,low)
    if(b.kind==='pine')fir(root,x,z,0,12+rand()*6,rand,!low)
    if(b.kind==='tower')tower(f)
    if(b.kind==='fence')fence(w>=d?f:kit.frame(x,z,1,0),Math.max(w,d))
    if(b.kind==='seat'){
      for(const s of [-1,1])f.box(s,.35,0,.34,.7,.56,stone,'concrete')
      for(let j=-1;j<=1;j++)f.box(0,.75,j*.215,2.7,.16,.195,wood,'wood')
    }
    if(b.kind==='edge'){
      const e=w>d?f:kit.frame(x,z,1,0), length=Math.max(w,d)
      e.box(0,.18,0,length,.16,.13,0x584a42,'wood')
      for(let k=0;k<length-.1;k+=2.1)e.pipe(-length/2+k,.03,0,.11,2.3,0x4c473b,'wood',7)
      for(const y of [.53,.96])e.box(0,y,0,length,.035,.04,metal,'trim')
    }
  }
  for(const [l,t,r,b] of docks){
    if(b===-56)continue
    root.box((l+r)/2,-.207,(t+b)/2,r-l,.422,b-t,wood,'wood')
    for(let i=t;i<b;i+=.42)root.box((l+r)/2,.004,i,r-l,.008,.02,0x5b5148,'trim')
  }
  // Stationary crew shells and a rack of oars moored alongside the jetty.
  for(const x of [-12,-9,10,13,16,19,26,29]){
    const z=x>16?-91:-119
    const c=[0x70365b,0xebe1cb,0xb95338,0xe5be56][Math.abs(x)%4]
    const f=kit.frame(x,z)
    for(let i=-7;i<=7;i++){
      const y=-.39+.101*(i/7)**2, r=1.27*(1-.91*(i/7.7)**2)
      f.box(0,y,i*.997,r,.24,1,c,'steel')
      if(Math.abs(i)<6&&i%2===0){
        f.box(0,y+.13,i,.79,.106,.52,metal,'trim')
        f.box(0,y+.25,i,4.14,.054,.054,wood,'trim')
        for(const s of [-1,1])f.box(s*2.06,y+.254,i,.69,.058,.27,c,'metal')
      }
    }
  }
}

export function town(kit,low){
  const rand=seeded(64998),f=kit.frame()
  f.box(0,-1.65,27,836,3.17,218,0x86905d,'pasture')
  f.box(0,-1.4,199,822,1.68,152,0x72834d,'pasture')
  for(const s of [-1,1]){
    f.box(s*202,-1.61,-105,224,2.16,60,0x7f894c,'pasture')
    f.box(s>0?145:-63,-.055,2,8,.104,165,0x514e49,'trim')
    for(let j=0;j<14;j++)f.box(s>0?145:-63,.007,j*12-77,.13,.014,5,white,'trim')
  }
  for(let row=0;row<5;row++){
    for(let j=0;j<22;j++){
      for(const s of [-1,1]){
        const x=s*((s>0?164:82)+row*32+rand()*9), z=-61+j*18.8
        const w=12+rand()*8,d=10+rand()*5,h=7+rand()*rand()*(row?42:15)
        f.box(x,h*.5,z,w,h,d,[0xb4a28a,0x878d94,0x916a54,0xa59387][j%4],'trim')
        f.box(x,h-.13,z,w+.46,.36,d+.46,0xc3c1b4,'trim')
        if(j%3===0)f.box(x-2,h+.807,z-2,w*.49,1.79,d*.31,0x858582,'trim')
        for(let k=2;k<h-.8;k+=3.21) {
          f.box(x-s*w*.5,k,z,.11,1.27,d*.87,0x4b5361,'trim')
          if(!low)f.box(x,k,z-d*.5,w*.89,1.29,.11,0x4e5259,'trim')
        }
      }
    }
  }
  for(let i=0;i<(low?106:216);i++){
    const x=i%4<2?(i%2?140+rand()*20:-58-rand()*20):rand()*212-69
    const z=i%4<2?-73+rand()*199:59+rand()*62
    fir(f,x,z,-.3,7+rand()*13,rand)
  }
}
