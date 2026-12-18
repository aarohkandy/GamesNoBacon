import { cabNose,cabRear } from './seattle/taxi-lamps.js'
import { wheel } from './seattle/taxi-wheels.js'

const mustard=0xf8ac20,gold=0xffba28,ochre=0xd58817,cream=0xffd47d,chrome=0xb8bec1
const asphalt=0x12181c,black=0x080f13,rubber=0x212424,aluminum=0x8a969e,glass=0xb9c5cd
const sides=[-1,1]

// A ring of rounded corners follows each change in the sill, beltline and
// canopy. Front and rear overhangs reference the shared freight footprint.
function body(f,u,low) {
  const steps=low?3:6
  const section=(height,front,rear,width,r)=>{
    const perimeter=[]
    for(let i=0;i<4;i++) {
      const x=i===0||i===3?-u+front+r:u-rear-r
      const z=i<2?width-r:-width+r
      for(let j=0;j<=steps;j++) {
        const t=(i+j/steps)*Math.PI/2
        perimeter.push(f.p(x-r*Math.cos(t),height,z+r*Math.sin(t)))
      }
    }
    return perimeter
  }
  let base=section(.247,.164,.167,.95,.29)
  function band(y,front,rear,width,r,color,surface='coach'){
    const next=section(y,front,rear,width,r)
    for(let i=0;i<base.length;i++) {
      const j=(i+1)%base.length
      f.quad(surface,color,base[i],base[j],next[j],next[i])
    }
    base=next
  }
  f.box(.061,.266,0,u*2-.297,.123,1.814,black)
  band(.295,.113,.088,1.016,.246,rubber,'steel')
  band(.379,.052,.041,1.067,.219,ochre)
  band(.413,.038,.031,1.082,.196,asphalt,'trim')
  band(.548,.021,.016,1.096,.184,rubber,'steel')
  band(.605,.008,.011,1.092,.179,mustard)
  band(.669,.016,.014,1.081,.184,gold)
  band(.691,.024,.027,1.074,.192,ochre)
  band(.728,.031,.032,1.08,.177,mustard)
  band(.97,.051,.039,1.079,.16,gold)
  band(1.038,.091,.042,1.087,.162,mustard)
  band(1.115,.118,.045,1.092,.166,gold)
  band(1.148,.142,.052,1.094,.145,cream)
  band(1.18,.18,.061,1.088,.112,mustard)
  band(1.213,.218,.074,1.074,.097,asphalt,'trim')
  band(1.649,.611,.129,1.008,.108,rubber,'steel')
  band(1.847,.791,.162,.976,.125,black,'trim')
  band(1.883,.812,.177,.97,.155,mustard)
  band(1.917,.868,.204,.948,.171,gold)
  band(1.94,.939,.26,.903,.19,cream)
  band(1.968,1.041,.336,.819,.225,mustard)
  const center=f.p(.29,1.993,0)
  for(let i=0;i<base.length;i++) {
    const next=base[(i+1)%base.length]
    f.quad('coach',mustard,base[i],next,center,center)
  }
}

function roof(f,front,back,loc,u){
  // Two low luggage bars seal the top of the cover silhouette. The
  // roof number lamp sits on rubber feet above the front seats.
  for(const s of sides) {
    f.box(-.821,1.99,s*.271,.305,.093,.091,asphalt)
    f.box(.391,1.956,s*.802,2.538,.064,.051,rubber,'trim')
    f.box(.407,1.982,s*.803,2.468,.028,.043,chrome,'trim')
  }
  for(const x of [0,.914]){
    f.box(x,2.029,0,.083,.065,1.656,asphalt)
    f.box(x,2.064,0,.071,.011,1.659,aluminum,'trim')
    for(const s of sides)f.box(x,1.992,s*.796,.101,.091,.073,black)
  }
  f.box(-.821,2.026,0,.328,.051,.75,black)
  f.box(-.821,2.112,0,.266,.153,.705,0xb17527)
  f.box(-.821,2.198,0,.232,.029,.66,asphalt)
  front.face(0,2.118,-u+.957,.671,.139,0xffedc9,'fares',loc.taxi)
  back.face(0,2.118,-u-.685,.671,.139,0xffedc9,'fares',loc.taxi)
  f.pipe(1.532,1.988,.331,.037,.063,rubber)
  f.pipe(1.532,2.144,.331,.007,.267,black)
  for(let j=0;j<6;j++)f.box(.346,1.984,(j-2.5)*.202,2.214,.018,.038,ochre,'coach')
}

function windshield(f,u,smoked,low) {
  const steps=low?7:15
  // Centre of the glass projects beyond each A pillar. Quad UVs form one
  // continuous image across this curve, including the parked wiper blades.
  const point=(q,t,d)=>f.p(-u+.191+.555*t-.073*(1.-q*q)-d,1.212+.649*t,q*(1.026-.093*t))
  function ribbon(l,r,t,h,v,color,key='trim',uv=null,slope=0){
    const coord=j=>l+(r-l)*j/steps
    for(let i=0;i<steps;i++){
      const a=coord(i),b=coord(i+1),ta=t+slope*i/steps,tb=t+slope*(i+1)/steps
      const st=j=>uv[0]+(uv[2]-uv[0])*j/steps
      const map=uv?[st(i),uv[1],st(i+1),uv[3],st(i+1),uv[5],st(i),uv[7]]:null
      f.quad(key,color,point(a,ta,v),point(b,tb,v),point(b,tb+h,v),point(a,ta+h,v),map)
    }
  }
  ribbon(-1,1,-.044,1.068,.004,black)
  ribbon(-.967,.967,.038,.907,.012,glass,'glass',smoked)
  ribbon(-.981,.981,.954,.023,.016,aluminum)
  ribbon(-.981,.981,-.037,.018,.017,aluminum)
  for(const l of [-.91,-.017]){
    ribbon(l,l+.814,.139,.019,.019,black,'trim',null,-.035)
    ribbon(l+.374,l+.867,.141,.022,.024,rubber,'trim',null,-.121)
    ribbon(l+.764,l+.879,.061,.026,.028,black,'trim',null,-.037)
  }
  for(const s of sides)ribbon(.986*s-.018,.986*s+.018,-.027,1.019,.021,ochre,'coach')
}

function doors(f,loc,s){
  const box=(x,y,z,w,h,d,c,key='steel')=>f.box(x*s,y,z,w,h,d,c,key)
  const face=(x,y,z,w,h,c,key='steel',uv=null)=>f.face(x*s,y,z,w,h,c,key,uv)
  const p=(x,t,d)=>f.p(x*s,1.213+.626*t,-.019-.093*t+d)
  function pane(l,r,a,b,t,h,d,col,key='trim',uv=null){
    const pts=[p(l,t,d),p(r,t,d),p(b,t+h,d),p(a,t+h,d)]
    if(s===-1)pts.reverse()
    const rotated=s===-1&&uv?[uv[0],uv[7],uv[2],uv[5],uv[4],uv[3],uv[6],uv[1]]:uv
    f.quad(key,col,...pts,rotated)
  }
  const windows=[[-1.789,-.399,-1.329,-.399],[-.331,.818,-.331,.818],[.901,1.931,.901,1.859]]
  for(const [l,r,a,b] of windows){
    const u=x=>-.501-(x+2)*.061
    const st=(x,z)=>s>0?[u(x),.003,u(z),.003,u(z),.247,u(x),.247]:[u(-x),.003,u(-z),.003,u(-z),.247,u(-x),.247]
    pane(l-.024,r+.024,a-.024,b+.024,.022,.952,.011,black)
    pane(l,r,a,b,.061,.858,.019,0xc5d1dd,'glass',st(l,r))
    pane(l,r,a,b,.024,.028,.023,aluminum)
    pane(a,b,a,b,.911,.048,.023,rubber)
    pane(a,b,a,b,.956,.014,.027,aluminum)
  }
  pane(-1.94,-1.808,-1.467,-1.345,-.023,1.014,.024,mustard,'coach')
  pane(-1.87,-1.801,-1.41,-1.356,.018,.981,.031,rubber)
  pane(1.94,2.028,1.874,1.938,-.015,1.027,.029,mustard,'coach')
  box(.104,1.18,-.002,3.762,.029,.036,asphalt,'trim')
  box(.104,1.19,.014,3.764,.011,.009,chrome,'trim')
  for(const x of [-.362,.851]){
    box(x,.796,.006,.008,.772,.013,asphalt,'trim')
    box(x+.012,.784,.005,.009,.745,.014,cream,'coach')
  }
  for(const x of [-.547,-.146]){
    box(x,1.049,.018,.207,.068,.024,rubber,'trim')
    box(x,1.064,.041,.179,.032,.047,chrome,'trim')
    box(x+.016,1.075,.066,.108,.011,.009,0xd3dad5,'trim')
  }
  face(.252,.806,.023,1.029,.254,0xefd59f,'fares',loc.soundTaxi)
  face(-.637,.78,.022,.38,.191,0xd7c082,'fares',loc.cabTag)
  face(1.281,1.026,.021,.174,.174,0xd7e4f2,'fares',loc.access)
  for(const x of [-1.314,-.384,.546,1.476])face(x,1.134,.013,.93,.055,0xd9ae64,'fares',loc.checks)
  box(.015,.578,.011,1.841,.067,.036,asphalt,'trim')
  face(.006,.598,.032,1.774,.012,aluminum,'trim')
  box(.204,.346,.021,2.032,.087,.092,rubber)
  box(.236,.374,.071,1.972,.018,.021,aluminum,'trim')
  box(-1.738,1.253,.029,.109,.079,.142,asphalt,'trim')
  box(-1.681,1.357,.142,.117,.191,.194,black,'trim')
  box(-1.701,1.391,.142,.104,.109,.206,mustard,'coach')
  box(-1.702,1.337,.246,.091,.023,.01,0xffab36,'led')
  box(-1.998,.849,.008,.124,.047,.022,0xf4a453,'led')
  box(1.994,.916,-.02,.079,.41,.036,0xba3d25,'led')
}

export function courier(kit,b,loc,low) {
  const {x,z,w,d}=b,u=w/2
  const mid=kit.frame(x,z)
  const front=kit.frame(x-u,z,-1,0),back=kit.frame(x+u,z,1,0)
  const smoked=loc.w6.map((v,i)=>i%2?v:-v)
  body(mid,u,low)
  roof(mid,front,back,loc,u)
  windshield(mid,u,smoked,low)
  cabNose(front,loc,low)
  cabRear(back,loc,smoked)
  for(const s of sides){
    const f=kit.frame(x,z+s*(d/2-.206),0,s)
    doors(f,loc,s)
    for(const axle of [-1.38,1.397])wheel(f,s*axle,low)
  }
}

// Quads across adjacent fillets share a tangent plane. Preserve hard
// changes of direction at seals, roof ribs and separate door furniture.
export function smoothCoach(group) {
  const mesh=group.children.find(child=>child.name==='Rain District / coach')
  if(!mesh)return
  const {position:p,normal:n}=mesh.geometry.attributes
  const keys=new Map()
  for(let i=0;i<p.count;i++) {
    const key=Math.round(1e4*p.getX(i))+','+Math.round(1e4*p.getY(i))+','+Math.round(1e4*p.getZ(i))
    if(!keys.has(key))keys.set(key,[])
    keys.get(key).push([i,n.getX(i),n.getY(i),n.getZ(i)])
  }
  for(const edges of keys.values()){
    if(edges.length<2)continue
    for(const [i,a,b,c] of edges){
      let x=0,y=0,z=0
      for(const [,l,h,d] of edges){
        if(a*l+b*h+c*d>.792){x+=l;y+=h;z+=d}
      }
      const inv=1/Math.max(.0001,Math.hypot(x,y,z))
      n.setXYZ(i,x*inv,y*inv,z*inv)
    }
  }
}
