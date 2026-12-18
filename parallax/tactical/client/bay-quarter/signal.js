import { district, flights, signalRoof } from '../../shared/bay-district.js'
import { cord } from '../bay-lines.js'
import { bell } from '../bay-evidence.js'
import { panelWall } from './blocks.js'

const warm=0xdecbaa,brass=0xc59a51,oak=0x86583a,bronze=0x365049,ink=0x282827
const sides=[-1,1]

function stairs(kit,uv,low){
  const f=kit.frame()
  for(const b of district){
    const {role,x,z,w,d,y,h,tone}=b
    if(role==='stair'||role==='pad'){
      f.box(x,h*.5,z,w,h,d,0xbfac8d,'concrete')
      const run=tone?d:w
      const strip=tone?kit.frame(x,z):kit.frame(x,z,-1,0)
      strip.box(0,h-.037,run*.5-.035,4.76,.073,.073,0x605239)
      if(role==='pad')for(let u=-1.5;u<=1.5;u+=1.5)strip.box(u,h+.004,0,.015,.008,run,0x635445,'trim')
    }
    if(role==='guard'){
      const alongX=w>d
      const s=alongX?kit.frame(x,z):kit.frame(x,z,-1,0),length=Math.max(w,d)
      const a=y
      const top=a+1.14
      s.box(0,a+.122,0,length,.248,.197,0xc1b18d,'concrete')
      for(const t of [a+.42,a+.783,top])s.box(0,t,0,length,.061,.062,t===top?brass:bronze)
      const n=Math.ceil(length/1.6)
      for(let i=0;i<=n;i++)s.box(length*(i/n-.5),a+.57,0,.088,1.14,.099,bronze)
      if(!low)for(let u=-length*.5+.16;u<length*.5;u+=.23){
        s.box(u,a+.684,.014,.028,.887,.029,ink,'trim')
      }
    }
  }
  for(const b of flights){
    const g=kit.frame(b.x,b.z,b.north?0:-1,b.north?1:0)
    const rail=kit.frame(b.x,b.z,b.north?1:0,b.north?0:1)
    for(const sign of sides){
      const z=sign*2.44
      const beam=(x,y,end,top)=>{
        for(const h of [.417,.756,1.14]){
          rail.beam(x,y+h,end,top+h,z,.076,.085,h>1?brass:bronze)
        }
      }
      for(let k=0;k<4;k++){
        const x=k*6.8,y=k*3.04
        beam(x,y,x+5.6,y+3.04)
        if(k<3)beam(x+5.6,y+3.04,x+6.8,y+3.04)
        for(let j=0;j<=4;j++)rail.box(x+j*1.4,y+j*.76+.57,z,.093,1.17,.104,bronze)
      }
    }
    for(const s of sides) {
      g.box(s*2.242,.78,.052,.54,1.56,.62,0xae9c7d,'concrete')
      g.box(s*2.242,1.58,.052,.56,.088,.69,bronze)
      g.pipe(s*2.242,1.87,.052,.121,.658,ink,'steel',7)
      g.pipe(s*2.242,1.969,.052,.152,.337,0xffdea6,'light',7)
      g.pipe(s*2.242,2.191,.052,.193,.12,bronze,'steel',7)
    }
    // The top beam remains well above the player and shoulder camera.
    g.box(0,3.35,.034,5.01,.42,.225,bronze)
    for(const s of sides)g.box(s*2.246,2.8,.024,.093,1.279,.13,bronze)
    g.box(0,3.342,.177,3.44,.87,.173,brass)
    g.face(0,3.342,.272,3.35,.799,warm,'district',uv.downtown18)
    for(const s of sides)g.beam(s*2.242,2.618,s*1.658,3.284,.019,.067,.073,brass)
    // Horizontal masonry bands break up the retaining wall. The base
    // courses are thicker where they meet the embankment.
    for(const s of sides)for(let i=0;i<4;i++){
      const y=.29+i*3.04
      const length=25.27-i*6.8
      g.box(s*2.511,y,length*.5-26,.12,.19,length,0xa59175,'concrete')
      g.box(s*2.529,y+.159,length*.5-26,.154,.139,length,0x635746,'trim')
    }
  }
}

function belfry(kit,uv){
  const f=kit.frame(90,-30.78),y=signalRoof
  f.box(0,y+.15,0,3,.3,1.032,0x76644e,'concrete')
  f.box(0,y+.317,0,2.988,.081,1.061,brass)
  f.box(0,y+.62,0,2.86,.57,.74,bronze,'shell')
  f.box(0,y+.931,0,2.94,.104,.84,oak,'wood')
  f.box(0,y+.635,.409,.617,.61,.139,0x684322,'wood')
  f.face(0,y+.635,.493,.563,.562,warm,'print',uv.plate1926)
  for(const s of sides){
    f.box(s*1.16,y+1.83,0,.26,2.122,.35,oak,'wood')
    for(const t of [1.04,2.34,2.73])f.box(s*1.16,y+t,0,.298,.132,.384,ink)
    f.beam(s*1.16,y+2.04,s*.64,y+2.731,0,.157,.151,oak,'wood')
  }
  f.box(0,y+2.755,0,2.996,.224,.37,bronze)
  f.box(0,y+2.891,0,3.12,.081,.433,brass)
  f.box(0,y+2.62,0,.43,.207,.399,ink)
  bell(f,0,y+1.535,0,2.57)
  cord(f,f.p(0,y+1.269,0),f.p(.94,y+1.182,.132),.023,.08,0x75482c)
  const face=kit.frame(93,-36.98,0,-1)
  face.box(0,y-.93,0,8.33,1.49,.271,brass)
  face.face(0,y-.93,.146,8.22,1.363,warm,'district',uv.downtown13)
}

function lookout(kit,uv) {
  const h=signalRoof
  const west=kit.frame(85,-29.5,-1,0)
  const south=kit.frame(93.5,-22)
  const east=kit.frame(102,-29.5,1,0)
  const north=kit.frame(93.5,-37,0,-1)
  for(const [f,w] of [[west,15],[south,17],[east,15],[north,17]]){
    panelWall(f,w-.25,1.13,h-1.243,2,uv)
    f.box(0,.53,.049,w,1.067,.135,0x6e5f4f,'concrete')
    f.box(0,h-.353,.083,w+.141,.514,.287,warm,'concrete')
    f.box(0,h-.849,.055,w,.186,.173,bronze)
  }
  for(const b of district){
    const {x,z,w,d,h,y,role}=b
    if(role==='deck') {
      const s=kit.frame(x,z)
      s.box(0,y+h*.5,0,w,h,d,0xb39a7d,'concrete')
      for(let i=-8;i<9;i+=2)s.box(i,h+.006,0,.035,.012,d,0x6b563b,'trim')
      for(let j=-7;j<=7;j+=2)s.box(0,h+.008,j,w,.016,.046,0x6b563b,'trim')
    }
    if(role==='pergola'){
      const s=kit.frame(x,z)
      s.box(0,y+h*.5,0,w,h,d,bronze)
      for(const t of [.23,2.61,2.81,3.05])s.box(0,y+t,0,w+.087,.074,d+.08,brass)
    }
    if(role==='aerial'){
      const s=kit.frame(x,z)
      s.box(0,y+.49,0,w,.98,d,0x8f846a,'concrete')
      s.pipe(0,y+h*.5,0,.104,h,bronze,'steel',8)
      s.pipe(0,y+h,0,.129,.181,0xfd5627,'light',8)
      s.box(0,y+h-.84,0,2.27,.088,.082,brass)
      for(const k of sides)cord(s,s.p(0,y+h-.08,0),s.p(k*1.126,y+h-.81,0),.024,0,ink)
    }
  }
  const f=kit.frame(96.75,-30.5)
  for(const s of sides)f.box(s*2.25,h+3.03,0,.244,.316,6.481,oak,'wood')
  for(let k=-6;k<=6;k++)f.box(0,h+3.227,k*.446,5.956,.201,.185,oak,'wood')
  f.box(0,h+3.286,2.741,4.218,.89,.081,brass)
  f.face(0,h+3.286,2.791,4.158,.848,warm,'district',uv.downtown13)
}

export function signal(kit,uv,low) {
  stairs(kit,uv,low)
  lookout(kit,uv)
  belfry(kit,uv)
}
