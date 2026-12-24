import { Vector3 } from 'three'

const tau=2*Math.PI
const gunmetal=0x263341
const steel=0x637784
const anodized=0x9d9c90
const sill=0x16222f
const skins=[0x223846,0x253945,0x47464d,0x254354,0x333b52]
const luminaires=[0x55fff0,0xff9438,0xff4c38,0x8ed7fe,0xfd8bb4,0x74e0fa,0xffbe75]
const point=(X,Y,Z)=>new Vector3(X,Y,Z)
const edge=(a,b)=>new Vector3().subVectors(b,a)
const curved=(value,power)=>Math.sign(value)*Math.abs(value)**power

// Each tower is a closed loft rather than a stack of storeys. All balcony
// soffits, mullions and maintenance rails follow the same helical envelope.
export function buildLoft(g,x,z,w,d,h,family,seed,near) {
  const code=seed%7
  const light=luminaires[code]
  const skin=skins[seed%skins.length]
  const n=near?20:12
  const steps=near?6:4
  const clock=seed%2?1:-1
  const rotation=(seed*.598)%tau
  const shape=[1,.59,.9,.67,1][family]
  const shear=[.032,.076,.052,.003,.019][family]*clock
  const slant=[.035,.112,.013,.07,.009][family]*clock
  const twist=[.03,.08,.26,.016,.17][family]*clock
  const curve=t=>{
    if(family===0)return 1.04-.24*t*t*t+.04*Math.sin(t*4.84)
    if(family===1)return 1.07-.48*t+.105*Math.sin(t*4.7)
    if(family===2)return .91+.137*Math.sin(8*t+.28)-.06*t
    if(family===3)return 1-.08*t-.1*Math.pow(t,8)
    return .81+.23*Math.sin(t*3.44)
  }
  const at=(t,i,offset=0,rise=0)=>{
    const a=tau*i/n, lean=rotation+tau*twist*t
    const rx=curved(Math.sin(a),shape)*(w*.5*curve(t)+offset)
    const rz=curved(Math.cos(a),shape)*(d*.5*curve(t)+offset)
    const height=(h+4)*t-4+h*slant*Math.sin(a)*t**5+rise
    return point(
      x+h*shear*t*t+rx*Math.cos(lean)-rz*Math.sin(lean),
      height,
      z+rz*Math.cos(lean)+rx*Math.sin(lean))
  }
  const stripe=(a,b,c,e,color,u,v,wide,tall,style)=>{
    const normal=edge(a,b).cross(edge(a,e)).normalize()
    g.quad(a.toArray(),b.toArray(),c.toArray(),e.toArray(),normal.toArray(),color,u,v,wide,tall,style,seed)
    // A canted parapet cuts across the top storeys. Window sills stay level.
    if(style>0 && style<5) {
      const end=g.uv.length
      g.uv[end-7]=a.y;g.uv[end-5]=b.y
      g.uv[end-3]=c.y;g.uv[end-1]=e.y
    }
  }
  const span=(w+d)*Math.PI*.5/n
  const strip=(bottom,top,lo,hi,color,style,first=0,last=n)=>{
    for(let j=first;j<last;j++) {
      stripe(at(bottom,j,lo),at(bottom,j+1,lo),at(top,j+1,hi),at(top,j,hi),
        color,j*span,bottom*h,span,(top-bottom)*h,style)
    }
  }
  const lip=(t,rim,thickness,color,style,first=0,last=n)=>{
    for(let i=first;i<last;i++){
      const b0=at(t,i,rim),b1=at(t,i+1,rim)
      const t1=at(t,i+1,rim,thickness),t0=at(t,i,rim,thickness)
      stripe(b0,b1,t1,t0,color,i*span,t*h,span,thickness,style)
      if(rim>.36){
        stripe(at(t,i),at(t,i+1),b1,b0,sill,0,0,span,rim,0)
        stripe(t0,t1,at(t,i+1,0,thickness),at(t,i,0,thickness),steel,0,0,span,rim,0)
      }
    }
  }
  for(let i=0;i<steps;i++){
    const low=i/steps,high=(i+1)/steps
    strip(low,high,0,0,skin,1+(seed%3))
    if(i===steps-1 || (i===2 && family===1)) {
      lip(high,.32,.72,gunmetal,0)
      lip(high,.347,.155,light,7)
    }
    // A few swept blades of structural steel catch the reflection of the sky.
    for(let j=0;j<n;j+=near?5:6) {
      const a=at(low,j,.043),b=at(high,j,.043)
      g.link(a,b,near?.18:.114,steel)
      if(near && (family===1||family===3) && j%2===0){
        g.link(at(low,j,.225),at(high,j,.225),.086,light,5)
      }
    }
  }
  if(near){
    // The public decks deliberately stop short of a complete circle, so their
    // projecting end plates and glass rails are visible against the skyline.
    const tiers=family===2||family===4?6:3
    for(let i=0;i<tiers;i++){
      const t=.18+i*.72/tiers
      const begin=(seed+(family===2?i*2:0))%n
      const end=begin+(family===2?11:7)
      lip(t,1.09,.25,steel,0,begin,end)
      lip(t+.2/(h+4),1.13,.073,i%2?anodized:light,i%2?0:5,begin,end)
      for(let j=begin;j<end;j++){
        const a=at(t,j,1.01,.25),b=at(t,j,1.01,1.06)
        g.link(a,b,.066,anodized)
        g.link(b,at(t,j+1,1.01,1.06),.079,steel)
      }
    }
    if(family===1 || family===3) {
      for(let i=1;i<steps-1;i++){
        for(let j=0;j<n;j+=5) {
          const a=at(i/steps,j,.17)
          const b=at((i+1)/steps,j+2,.17)
          const c=at(i/steps,j+4,.17)
          g.link(a,b,.14,anodized)
          g.link(c,b,.14,anodized)
        }
      }
    }
  }
  // Tapered lantern and illuminated split roof. The edge LED follows the
  // sloping profile, while the beacon is set on the highest side of the roof.
  const roof=family===0?.035:family===1?.028:.018
  strip(1,1+roof,-.04,-.1,gunmetal,3)
  lip(1+roof,-.08,.14,sill,0)
  const crest=at(1+roof,slant>0?n/4:n*.75,-.45,.09)
  const deck=at(1+roof,0,-.1).y
  const top=point(x+h*shear,deck,z)
  for(let i=0;i<n;i+=2){
    const a=at(1+roof,i,-.1),b=at(1+roof,i+1,-.1),c=at(1+roof,i+2,-.1)
    stripe(a,b,c,top,sill,0,0,1,1,0)
  }
  // Lift houses, tanks and an aerial: every roof differs.
  for(let i=0;i<3;i++){
    const u=((seed*7+i*5)%11)/11-.5, v=((seed*3+i*7)%13)/13-.5
    g.shell(x+h*shear+u*w*.42,deck-.4,z+v*d*.42,w*(.16+((seed+i)%3)*.07),1.4+((seed*2+i)%4)*.9,d*(.14+((seed+i*2)%3)*.06),0,i===1?steel:gunmetal)
  }
  g.shell(x+h*shear-w*.2,deck,z+d*.16,.14,3+(seed%5)*1.3,.14,0,steel)
  if(near||family===0){
    const mast=h*(family===0?.14:.077)+.94
    g.shell(crest.x,crest.y,crest.z,.21,mast,.21,0,steel)
    g.shell(crest.x,crest.y+mast,crest.z,.35,.38,.35,0,0xff3427,6)
    g.shell(crest.x,crest.y+mast*.73,crest.z,.38,.49,.42,0,sill)
  }
}
