import { westGates } from '../shared/bay-west.js'
import { westDeck, westRail } from './bay-west/docks.js'
import { stalls } from './bay-market.js'
import { boxes } from '../shared/arena.js'
import { hillGate } from '../shared/bay-hill.js'
import { bayExplore, floors, gates, harbor, landings, railings } from '../shared/bay-explore.js'
import { streetscape } from './metro-kit.js'
import { cord } from './bay-lines.js'
import { passengerFerry } from './bay-ferry.js'

const dark=0x28312e, coal=0x20201d, wood=0x866344, green=0x334e43
const brass=0xc89345, red=0x99321d, ivory=0xf9e9c7, blue=0x284a55, light=0xffcf85
const tints=[red,blue,green]

function deck(f,b,low){
  if(b.r<=-52)return westDeck(f,b)
  const {l,r,t,b:end,kind}=b
  const width=r-l, depth=end-t, x=(l+r)/2,z=(t+end)/2
  const concrete=kind==='breakwater'
  const tone=concrete?0xd5d2c6:kind==='ferry'?0xf9c689:kind==='ramp'?0xcda578:0xc4ab8e
  f.box(x,-.18,z,width,.36,depth,tone,concrete?'concrete':'wood')
  for(let v=t+.03;v<end;v+=concrete?2.7:3.8){
    f.box(x,.004,v,width,.008,.017,coal,'trim')
  }
  if(kind==='ramp'){
    for(let v=t+.27;v<end;v+=.63)f.box(x,.015,v,width-.075,.031,.087,wood,'trim')
    if(!low)for(const s of [-1,1])f.box(x+s*(width*.5-.36),.008,z,.067,.017,depth-.27,brass,'trim')
  }
}

function fender(f,u,timber,low) {
  f.box(u,-.689,0,.287,1.49,.29,timber?0x504336:0x594032,'wood')
  f.box(u,.115,0,.285,.094,.28,coal,'trim')
  if(!low)for(const y of [-.32,-.81])f.box(u,y,0,.315,.101,.312,dark,'trim')
}

function railing(kit,b,low) {
  if(b.x<-52)return westRail(kit,b,low)
  const {x,z,w,d,h}=b
  const along=d>w
  const length=Math.max(w,d), f=kit.frame(x,z,along?-1:0,along?0:1)
  const ferry=x>=-26&&x<=26&&z>=-118&&z<=-102
  const base=ferry?green:dark
  for(const [y,height] of [[.097,.15],[.434,.037],[.735,.036],[h-.038,.076]]){
    f.box(0,y,0,length,height,.106,y>1?brass:base,'trim')
  }
  const n=Math.max(1,Math.round(length/(low?3.4:2.25)))
  for(let k=0;k<=n;k++){
    const u=-length*.5+(k+.034)/(n+.068)*length
    f.box(u,h*.5,0,.073,h,.077,ferry?ivory:base,'trim')
    if(!ferry&&k%2===0)fender(f,u,!along,low)
    if(k%6===1){
      f.box(u,h+.036,0,.156,.103,.16,base,'trim')
      f.box(u,h+.164,0,.117,.168,.117,light,'light')
      f.box(u,h+.269,0,.154,.042,.153,base,'trim')
    }
  }
}

function lamp(f,x,z,h){
  f.pipe(x,h*.5,z,.061,h,dark,'steel',7)
  f.pipe(x,.25,z,.095,.51,green,'trim')
  f.pipe(x,h-.26,z,.19,.195,light,'light',8)
  f.pipe(x,h-.41,z,.22,.095,brass,'trim')
  f.pipe(x,h-.09,z,.286,.115,dark,'steel')
  f.pipe(x,h+.01,z,.174,.093,green,'trim')
}

function house(kit,b,uv){
  const {x,z,w,d,h}=b
  const big=b.role==='shed'
  const f=kit.frame()
  f.box(x,h*.5,z,w,h,d,big?0xb6b3a6:0x51776f,big?'brick':'shell')
  f.box(x,h,z,w+.36,.207,d+.48,big?red:dark)
  for(const s of [-1,1]){
    const front=kit.frame(x,z+s*d*.5,0,s)
    front.face(0,h*.47,.039,w-.38,1.42,0xc19d72,'glass',uv.room2)
    for(let j=-2;j<=2;j++)front.box(j*w*.186,h*.47,.078,.068,1.49,.075,ivory,'trim')
    front.box(0,h*.47-.742,.102,w-.18,.117,.215,wood,'wood')
    front.face(0,h-.448,.026,3.173,.585,ivory,'paint',big?uv.shop8:uv.shop7)
    const side=kit.frame(x+s*w*.5,z,s,0)
    side.box(0,1.09,.031,1.28,2.18,.078,dark)
    side.face(0,1.49,.078,1.036,.8,paperTint,'glass',uv.room1)
    side.face(0,.571,.08,1.091,.789,wood,'wood')
  }
}
const paperTint=0xdacba5

function lighthouse(kit,b,uv,low){
  const f=kit.frame(b.x,b.z)
  const n=low?16:24
  const radius=y=>3.11-(y-2.56)*.169
  const vertex=(a,y)=>f.p(Math.sin(a)*radius(y),y,Math.cos(a)*radius(y))
  f.pipe(0,1.146,0,3.51,2.3,ivory,'concrete',n)
  f.pipe(0,2.339,0,3.765,.197,red,'steel',n)
  f.pipe(0,.157,0,3.585,.31,dark,'trim',n)
  f.pipe(0,2.497,0,3.317,.152,ivory,'shell',n)
  // A continuous tapered wall, raised courses and inset iron casements.
  for(let i=0;i<12;i++){
    const y=2.56+i*.495,r=radius(y)
    for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n,b=(j+1)*2*Math.PI/n
      const tint=i>=5&&i<9?red:ivory
      f.quad('shell',tint,vertex(a,y),vertex(b,y),vertex(b,y+.495),vertex(a,y+.495))
    }
    if(i%4===0)f.pipe(0,y+.019,0,r+.013,.038,i===8?red:ivory,'trim',n)
  }
  for(let i=0;i<3;i++){
    const y=3.709+i*1.72
    for(let j=0;j<4;j++){
      const a=(i+j*2.68)*.588+.31
      const side=kit.frame(b.x,b.z,Math.sin(a),Math.cos(a))
      const v=radius(y)
      side.box(0,y,v,.549,.918,.164,dark,'trim')
      side.face(0,y,v+.097,.401,.743,i===2?0xffd4a8:0x3a4344,i===2?'light':'trim')
      side.box(0,y-.434,v+.092,.653,.063,.224,brass,'trim')
      side.face(0,y,v+.104,.042,.761,dark,'trim')
      side.face(0,y+.122,v+.11,.419,.052,dark,'trim')
    }
  }
  f.pipe(0,8.57,0,2.72,.27,dark,'steel',n)
  f.pipe(0,9.73,0,1.61,2.1,light,'light',n)
  f.pipe(0,10.76,0,1.93,.25,dark,'steel',n)
  for(let i=0;i<7;i++)f.pipe(0,10.97+i*.181,0,1.96-.244*i,.184,red,'steel',n)
  f.pipe(0,12.46,0,.077,.89,dark,'trim')
  f.pipe(0,12.92,0,.09,.18,0xff430d,'light')
  const pos=(a,r,y)=>f.p(Math.sin(a)*r,y,Math.cos(a)*r)
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n, next=(i+1)*Math.PI*2/n
    const spot=f.p(0,8.44,0)
    f.quad('steel',dark,pos(next,2.72,8.44),pos(a,2.72,8.44),spot,spot)
    f.pipe(Math.sin(a)*1.605,9.68,Math.cos(a)*1.605,.064,2.23,dark,'steel',5)
    f.pipe(Math.sin(a)*2.66,9.138,Math.cos(a)*2.66,.044,.923,dark,'trim',4)
    cord(f,pos(a,2.66,9.608),pos(next,2.66,9.608),.036)
  }
  for(const s of [-1,1])f.box(.74*s,1.171,3.58,.091,2.34,.281,ivory,'trim')
  f.box(0,1.14,3.58,1.4,2.28,.22,green)
  f.box(0,2.319,3.764,1.793,.061,.724,green)
  f.box(-.492,.933,3.739,.082,.239,.114,brass,'trim')
  for(let j=-2;j<=2;j++)f.face(j*.194,.655,3.709,.146,.898,0x1d3837,'trim')
  f.box(0,2.257,3.94,.483,.057,.096,light,'light')
  for(const s of [-1,1]){
    f.box(3.26,1.23,s*.928,.117,2.486,.119,dark,'trim')
    f.beam(3.229,2.398,2.3,8.361,s*.248,.054,.056,dark,'trim')
  }
  for(let i=0;i<17;i++){
    const h=2.63+i*.337
    f.box(3.23-(h-2.4)*.155,h,0,.05,.051,.589,brass,'trim')
  }
  f.face(0,1.54,3.7,1.21,.41,ivory,'print',uv.plaque0)
}

function canopy(f,b,uv){
  const {x,z,w,d,h,y,tone}=b
  const color=tints[tone]
  f.box(x,y+h*.5,z,w,h,d,dark)
  for(const s of [-1,1]){
    const edge=z+s*d*.5
    f.box(x,y+.187,edge,w+.5,.46,.29,color,'shell')
    f.box(x,y-.069,edge,w+.56,.057,.31,ivory,'trim')
    for(let j=-2;j<=2;j++){
      const u=x+j*w*.17
      f.box(u,y-.073,z+s*d*.29,1.72,.067,.093,light,'light')
      f.box(u,y-.041,z,.093,.086,d,dark)
    }
    const cut=[uv.shop9,uv.plaque2,uv.plaque8][tone]
    const face=(u,v)=>f.p(x+s*u,v,edge+s*.168)
    f.box(x,y+.238,edge,5.78,1.13,.314,green)
    f.quad(tone?'print':'paint',ivory,face(-2.78,y-.238),face(2.78,y-.238),face(2.78,y+.74),face(-2.78,y+.74),cut)
  }
  // Pitched metal sheets stand proud of the rectangular collision crown.
  const rise=d*.105
  for(let j=0;j<16;j++){
    const u=x-w*.5+j*w/16,r=u+w/16
    for(const s of [-1,1]){
      const a=s>0?u:r,c=s>0?r:u,v=z+s*d*.5
      const y0=y+.31
      f.quad('shell',j%2?color:ivory,f.p(a,y0,v),f.p(c,y0,v),f.p(c,y0+rise,z),f.p(a,y0+rise,z))
    }
  }
  f.box(x,y+.31+rise,z,w+.13,.089,.143,color)
}

function fixtures(kit,uv,low){
  const f=kit.frame()
  for(const b of harbor){
    const {x,z,w,h,d,tone}=b
    switch(b.role){
      case 'roof':canopy(f,b,uv);break
      case 'kiosk':case 'shed':house(kit,b,uv);break
      case 'lighthouse':lighthouse(kit,b,uv,low);break
      case 'stall':
        f.box(x,h*.5,z,w,h,d,0x9c7350,'wood')
        f.box(x,h-.046,z,w+.12,.104,d+.12,ivory,'trim')
        for(const s of [-1,1])f.box(x+s*(w*.5-.08),1.79,z,.088,3.58,.079,tints[tone])
        break
      case 'post':
        f.box(x,h*.5,z,w,h,d,tints[tone])
        f.box(x,.28,z,w+.086,.56,d+.086,dark)
        break
      case 'lens':case 'winch':
        f.pipe(x,.21,z,.963,.42,dark,'steel',12)
        f.pipe(x,h*.5,z,.657,h,wood,'wood',12)
        for(const q of [.474,h-.086])f.pipe(x,q,z,.811,.18,green,'steel',12)
        break
      case 'mooring':
        f.pipe(x,.62,z,.158,1.24,dark,'steel',8)
        f.pipe(x,1.17,z,.207,.14,brass,'trim',8)
        f.pipe(x,1.276,z,.136,.087,light,'light',8)
    }
  }
  for(const x of [-47.88,-7.87,7.87,48.88])lamp(f,x,-57,3.61)
  for(let x=-35;x<=35;x+=10)lamp(f,x,-135.86,3.06)
}

export function boarding(kit,uv,low) {
  const f=kit.frame()
  for(const b of floors)deck(f,b,low)
  for(const b of railings)railing(kit,b,low)
  for(const b of landings)railing(kit,b,low)
  fixtures(kit,uv,low)
  stalls(kit,uv,low)
  passengerFerry(kit,uv,low)
}

// The renderer may outlive several trips between the menu and an expedition.
// Only the removable spans belong in their own batch.
export function boardingGates(scene,materials,low){
  const kit=streetscape(low), f=kit.frame()
  for(const [l,r] of gates){
    const x=(l+r)*.5
    for(const y of [.109,.451,.74,1.021])f.box(x,y,-52.104,r-l,.088,.104,y>1?brass:green,'trim')
    for(let k=l+.1;k<r;k+=1.613)f.box(k,.538,-52.104,.087,1.076,.105,dark,'trim')
  }
  for(const y of [.109,.451,.74,1.021])f.box(0,y,52.108,hillGate*2,.088,.104,y>1?brass:green,'trim')
  for(let k=-hillGate;k<=hillGate;k+=2)f.box(k,.538,52.108,.087,1.076,.105,dark,'trim')
  const west=kit.frame(-52.108,0,-1,0)
  for(const [a,b] of westGates){
    for(const y of [.109,.451,.74,1.021])west.box((a+b)*.5,y,0,b-a,.088,.104,y>1?brass:green,'trim')
    for(let k=a+.081;k<b;k+=1.62)west.box(k,.538,0,.087,1.076,.105,dark,'trim')
  }
  const road=kit.frame(52.108,0,-1,0)
  for(const y of [.109,.451,.74,1.021])road.box(0,y,0,104,.079,.114,y>1?brass:green,'trim')
  for(let k=-52;k<=52;k+=2.6)road.box(k,.54,0,.12,1.08,.13,dark,'trim')
  const gate=kit.finish('Pier 43 / access gates',materials)
  scene.add(gate)
  const refresh=()=>{gate.visible=boxes!==bayExplore.boxes}
  refresh()
  return refresh
}
