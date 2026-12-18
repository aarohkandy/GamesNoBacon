import { pianoNotes } from './bay-motions.js'
import { lifeRing } from './bay-market.js'
import { vessel, boatDeck } from '../shared/bay-explore.js'
import { cord } from './bay-lines.js'

const brass=0xc78c37, mahogany=0x703722, ivory=0xf1dcb5, teal=0x28423d
const red=0xa73a22, coal=0x221f1d, white=0xfff4d6, leather=0x82301f
const sides=[-1,1], night=0xffce88

function hull(f,uv){
  f.box(0,-.738,-110,52,.941,16,teal)
  f.box(0,-.316,-110,52,.215,16.131,ivory)
  f.box(0,-.19,-110,52,.088,16.23,coal)
  // Rounded bow and stern extend beyond the passenger rail.
  for(const s of sides){
    const point=(k,y)=>f.p(s*(26+Math.sin(k)*4.14),y,-110+Math.cos(k)*8)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16
      const u=s>0?a:b,v=s>0?b:a
      for(const [lo,hi,tint] of [[-1.53,-.38,teal],[-.38,-.194,ivory],[-.194,.09,coal]]){
        f.quad('steel',tint,point(u,lo),point(v,lo),point(v,hi),point(u,hi))
      }
      const c=f.p(s*26,.09,-110)
      f.quad('steel',coal,point(u,.09),point(v,.09),c,c)
    }
    for(const z of [-114,-106]){
      f.pipe(s*27,.319,z,.25,.664,teal,'steel',8)
      f.pipe(s*27,.617,z,.39,.103,brass,'trim',8)
    }
    const face=(u,y)=>f.p(u*s,y,-110+s*8.13)
    f.quad('print',white,face(-2.16,-.99),face(2.16,-.99),face(2.16,-.191),face(-2.16,-.191),uv.shipmark)
  }
}

function windows(kit,b){
  const {x,z,w,d,y,h,role}=b
  const upper=role==='bridge', depth=Math.max(w,d)
  const f=kit.frame(x,z,d>w?-1:0,d>w?0:1)
  const sill=upper?.82:.96, top=upper?2.088:2.165
  const count=Math.max(1,Math.round(depth/(upper?1.058:1.286)))
  const pitch=depth/count
  f.box(0,y+sill*.5,0,depth,sill,.177,upper?ivory:0xae6137,'wood')
  f.box(0,y+sill+.012,0,depth,.073,.277,mahogany,'trim')
  f.box(0,y+(h+top)*.5,0,depth,h-top,.181,ivory,'shell')
  for(let i=0;i<=count;i++){
    const u=(i-count*.5)*pitch
    f.box(u,y+h*.5,0,.1,h,.188,upper?teal:ivory,'shell')
    f.box(u,y+top-.059,0,.202,.141,.217,brass,'trim')
    if(i===count)break
    f.box(u+pitch*.5,y+1.891,0,pitch,.06,.121,mahogany,'trim')
    if(!upper){
      f.box(u+pitch*.5,y+1.226,0,pitch,.037,.049,brass,'trim')
      f.box(u+pitch*.5,y+.567,0,pitch-.202,.53,.203,mahogany,'wood')
      f.box(u+pitch*.5,y+.567,0,pitch-.337,.423,.216,0xaf8050,'wood')
    }
  }
}

function bench(kit,b){
  const {x,z,w,d,y}=b
  const along=d>w
  const s=along?Math.sign(x):Math.sign(z+110)
  const f=kit.frame(x,z,along?s:0,along?0:s)
  const l=Math.max(w,d)
  f.box(0,y+.354,0,l,.207,.602,0x774325,'wood')
  f.box(0,y+.485,-.043,l-.048,.161,.517,leather,'shell')
  f.box(0,y+.729,.249,l,.514,.128,0x71391e,'wood')
  f.box(0,y+.748,.161,l-.078,.373,.084,leather,'shell')
  f.box(0,y+.961,.216,l+.073,.068,.193,brass,'trim')
  for(const j of [-1,0,1]){
    f.box(j*(l*.5-.109),y+.227,0,.061,.453,.492,teal)
    f.box(j*(l*.5-.109),y+.546,0,.064,.116,.579,brass,'trim')
  }
}

function piano(kit,b,uv){
  const f=kit.frame(b.x,b.z,1,0)
  f.box(0,.659,-.181,2.81,1.318,.561,0x593122,'wood')
  f.box(0,.805,.21,2.812,.116,.475,mahogany,'wood')
  f.box(0,1.344,-.18,2.867,.064,.593,mahogany,'trim')
  f.box(0,1.1,.112,2.67,.331,.071,0x3a2522,'trim')
  for(const s of sides){
    f.box(s*1.31,.436,.264,.142,.875,.257,mahogany,'wood')
    f.box(s*1.25,.087,.216,.291,.119,.389,brass,'trim')
    f.face(s*.919,1.149,.155,.46,.062,brass,'trim')
  }
  for(let j=0;j<52;j++){
    const u=(j-25.5)*.0464
    if(!pianoNotes.includes(j))f.box(u,.881,.293,.045,.042,.274,white,'trim')
    if(j<51&&![1,4].includes(j%7))f.box(u+.022,.913,.251,.026,.039,.171,coal,'trim')
  }
  for(let k=-1;k<=1;k++)f.box(k*.087,.093,.213,.049,.029,.266,brass,'trim')
  f.face(0,1.153,.156,.573,.132,ivory,'print',uv.shipmark)
  f.face(-.51,1.188,.169,.349,.347,white,'print',uv.log)
}

function wheel(kit,b){
  const {x,z,y}=b
  const f=kit.frame(x,z,1,0)
  f.box(0,y+.45,-.109,.352,.9,.324,0xad6e3c,'wood')
  f.box(0,y+.179,-.048,.57,.358,.42,teal)
  for(let j=0;j<24;j++){
    const a=j*Math.PI/12,t=(j+1)*Math.PI/12
    const p=(r,w)=>[r*Math.sin(w),y+.881+r*Math.cos(w)]
    const [u,v]=p(.476,a),[q,m]=p(.476,t)
    f.beam(u,v,q,m,.145,.062,.088,mahogany,'wood')
    f.beam(u,v,q,m,.19,.015,.011,brass,'trim')
    if(j%3===0){
      const [a1,b1]=p(.642,a)
      f.beam(0,y+.881,a1,b1,.122,.05,.054,brass,'trim')
      f.beam(u,v,a1,b1,.129,.07,.075,mahogany,'wood')
    }
  }
  f.box(0,y+.881,.076,.208,.208,.322,brass,'trim')
}

function stack(kit,b){
  const f=kit.frame(b.x,b.z)
  const y=b.y
  f.pipe(0,y+2.71,0,1.088,5.42,coal,'steel',24)
  f.pipe(0,y+3.57,0,1.11,1.84,red,'shell',24)
  for(const h of [.1,1.7,2.6,4.42,5.43])f.pipe(0,y+h,0,1.133,.109,brass,'trim',24)
  for(const s of sides)for(const t of sides){
    cord(f,f.p(s*.737,y+4.8,t*.737),f.p(s*3.54,y,t*5.71),.021)
  }
}

function wheelhouse(kit,uv){
  const f=kit.frame(), y=boatDeck
  f.box(-11.84,y+.36,-110,.75,.726,5.41,0x996239,'wood')
  f.box(-11.831,y+.805,-110,.834,.165,5.48,teal)
  for(const z of [-112,-111.54,-109.09,-108.6]){
    f.pipe(-11.69,y+.923,z,.168,.079,brass,'trim')
    f.pipe(-11.69,y+.97,z,.131,.029,ivory,'trim')
    f.box(-11.62,y+.991,z,.13,.011,.019,red,'trim')
  }
  const profile=kit.frame(-11.75,-110,1,0)
  const A=profile.p
  profile.quad('print',white,A(-.722,y+.907,.361),A(.722,y+.907,.361),
    A(.722,y+1.262,-.301),A(-.722,y+1.262,-.301),uv.chart)
  for(const s of sides){
    profile.box(1.315*s,y+1.131,-.107,.741,.517,.266,mahogany,'wood')
    profile.face(1.315*s,y+1.131,.034,.48,.48,white,'print',s<0?uv.compass:uv.gauge)
    profile.box(1.684*s,y+1.978,.036,.203,.211,.126,mahogany,'trim')
    profile.face(1.684*s,y+1.978,.104,.175,.17,white,'print',uv.gauge)
  }
  profile.box(0,y+2.201,.12,1.542,.37,.14,mahogany,'wood')
  profile.face(0,y+2.201,.201,1.49,.329,white,'print',uv.shipmark)
  f.pipe(-9,7.61,-110,.074,3.69,mahogany,'steel')
  f.box(-9,8.4,-110,.074,.083,3.96,ivory,'trim')
  f.pipe(-9,9.522,-110,.12,.16,night,'light')
  for(const s of sides)cord(f,[-9,9.32,-110],[-8.7,5.85,-110+s*3.6],.017)
}

function salon(kit,uv,low){
  const f=kit.frame()
  // A sequence of hanging lamps down the open passage makes both doors
  // legible from the keyboard. Shallow recesses leave clear foot space.
  for(const x of [-12,-7.1,-2.8,2.8,7.1,11.95]){
    f.pipe(x,2.689,-110,.039,.211,brass,'trim')
    f.pipe(x,2.572,-110,.294,.128,teal,'trim')
    f.pipe(x,2.452,-110,.224,.129,night,'light')
    f.box(x,2.731,-110,.146,.131,10.64,0x86502e,'wood')
  }
  for(const s of sides){
    const end=kit.frame(-14.48,-110,1,0)
    end.box(s*3.26,1.58,.079,1.236,1.831,.088,brass,'trim')
    end.face(s*3.26,1.58,.126,1.12,1.71,white,'paint',s>0?uv.post0:uv.post1)
  }
  const bar=kit.frame(14.41,-110,-1,0)
  bar.face(0,1.533,.014,5.36,2.05,0xd1b695,'glass',uv.room0)
  bar.face(0,2.416,.083,2.81,.61,ivory,'print',uv.placard)
  bar.box(0,.546,2.051,4.341,1.078,.613,0x764425,'wood')
  bar.box(0,1.052,2.052,4.537,.095,.729,teal)
  if(!low){
    for(let k=-8;k<=8;k++)bar.box(k*.244,.55,2.361,.04,.911,.039,brass,'trim')
    for(const x of [-1.78,-1.08,.145,.513,1.19]){
      bar.pipe(x,1.215,2.01,.061,.207,0x384533,'trim')
      bar.pipe(x,1.358,2.01,.023,.094,brass,'trim')
      bar.face(x,1.226,2.076,.064,.083,ivory,'trim')
    }
  }
}

export function passengerFerry(kit,uv,low) {
  const f=kit.frame()
  hull(f,uv)
  for(const b of vessel){
    const {x,y,z,w,h,d}=b
    const level=y+h*.5
    switch(b.role){
      case 'stair':
        f.box(x,level,z,w,h,d,0xa76c3e,'wood')
        f.box(x,h-.016,z,w+.004,.032,d+.047,brass,'trim')
        break
      case 'deck':case 'deckhouse':
        f.box(x,level,z,w,h,d,ivory,'shell')
        f.box(x,y+h-.034,z,w+.071,.071,d+.071,0xd19f6e,'wood')
        f.box(x,y+.031,z,w+.127,.066,d+.128,teal)
        break
      case 'column':f.pipe(x,level,z,.102,h,brass,'steel');break
      case 'rail':
        for(const k of [.09,.47,.771,1.126])f.box(x,y+k,z,w,k<.1?.181:.071,d,k>1?brass:teal,'trim')
        for(let k=-Math.max(w,d)/2+.07;k<Math.max(w,d)/2;k+=1.177){
          f.box(x+(w>d?k:0),level,z+(d>w?k:0),.071,h,.071,ivory,'trim')
        }
        break
      case 'skylight':
        f.box(x,level,z,w,h,d,teal)
        for(let i=-3;i<=3;i++)f.box(x+i*.846,y+h,z,.714,.035,d-.22,0x425254,'trim')
        break
      case 'partition':f.box(x,level,z,w,h,d,0xb98559,'wood');break
      case 'lintel':f.box(x,level,z,w,h,d,ivory,'shell');break
      case 'saloon':case 'bridge':windows(kit,b);break
      case 'wheel':wheel(kit,b);break
      case 'piano':piano(kit,b,uv);break
      case 'stack':stack(kit,b);break
      case 'bench':bench(kit,b);break
    }
  }
  for(const s of sides){
    const outer=kit.frame(0,-110+s*6,0,s)
    for(const u of [-11,11]){
      lifeRing(outer,u,boatDeck+.693,.201,.383,low)
      outer.box(u,boatDeck+.7,.074,.084,.84,.186,mahogany,'wood')
    }
    const sign=kit.frame(0,-110+5.477*s,0,s)
    sign.face(0,2.551,.01,2.69,.389,white,'print',uv.placard)
  }
  f.box(-8.91,5.586,-110,6.962,.081,6.443,0xd8b589,'wood')
  f.box(0,2.76,-110,29.026,.082,10.648,0xe8c7ac,'wood')
  for(let i=-4;i<=4;i++){
    const z=-110+i*1.2
    f.box(0,2.691,z,29.1,.057,.084,mahogany,'wood')
    if(i%2===0)f.box(-8.9,5.521,z,7.054,.062,.07,brass,'trim')
  }
  for(const s of sides){
    f.box(-8.956,5.48,-110+s*2.107,2.34,.102,.308,teal)
    f.box(-8.956,5.421,-110+s*2.107,2.191,.022,.208,night,'light')
  }
  salon(kit,uv,low)
  wheelhouse(kit,uv)
}
