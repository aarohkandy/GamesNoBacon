import { marketSign } from './seattle-market.js'

// Raised structures are supported on existing collision roofs. The horizontal
// cues in the platform signs line up with the foundry and concourse entrances.
const ink=0x152530,slate=0x486172,silver=0x9faeb2,brass=0xb18f61
const orange=0xff6d37,cyan=0x54e0fa,pearl=0xffcd89

export function addDistrictDetails(kit,loc,low){
  marketSign(kit)
  const f=kit.frame()
  function billboard(x,z,y,angle,width,height,id) {
    const face=kit.frame(x,z,Math.sin(angle),Math.cos(angle))
    const color=[orange,cyan,0xec5d9a,0x6af9da][id%4]
    face.box(0,y,0,width+.31,height+.35,.26,ink)
    face.box(0,y,.14,width+.11,height+.11,.055,slate,'trim')
    face.face(0,y,.182,width,height,0xffffff,'screen',loc['a'+id])
    face.face(0,y,.203,width*1.76,height*1.58,color,'haze',[0,0,1,0,1,1,0,1])
    for(const s of [-1,1]){
      face.box(s*(width/2+.091),y,.17,.054,height+.12,.059,silver,'trim')
      face.face(s*(width/2+.091),y,.204,.021,height-.25,color,'led')
      face.box(0,y+s*(height/2+.109),0,width+.45,.12,.41,brass,'trim')
      face.box(s*width*.36,y,-.22,.1,height+.33,.21,slate,'trim')
      face.box(s*width*.36,y-height*.336,-.76,.122,.196,1.41,slate)
      face.box(s*width*.36,y-height*.45,-.76,.107,.191,1.41,ink)
      face.box(s*width*.36,y-height*.448,-1.39,.216,1.12,.255,slate)
      for(const h of [-.38,0,.38]) {
        face.box(s*(width/2+.128),y+h*height,.09,.145,.137,.234,ink,'trim')
      }
    }
    face.box(0,y,-.23,width+.23,.13,.15,slate,'trim')
    face.beam(-width*.42,y-height*.4,width*.42,y+height*.4,-.199,.118,.103,silver,'trim')
    if(low)return
    for(let j=0;j<7;j++) {
      const px=(j-3)*width*.119
      face.box(px,y-height*.5-.2,.21,.15,.063,.085,ink,'trim')
      face.face(px,y-height*.5-.2,.265,.084,.03,color,'led')
    }
  }
  billboard(6.17,8.22,6.92,-.27,2.85,5.59,0)
  billboard(-6.14,-5.08,6.34,Math.PI-.22,2.58,4.87,3)
  billboard(-10.46,21.51,7.42,1.31,2.9,5.56,2)
  billboard(23.04,14.1,7.71,-1.43,2.83,5.45,1)
  billboard(-15.07,-18.66,7.99,1.38,3.08,5.93,3)
  billboard(12.42,-33.83,7.63,-1.14,2.56,4.92,6)
  // Bronze arch trusses over the platform. All low-level bracing lands on
  // physical service walls; the three pedestrian doors keep their headroom.
  for(const side of [-1,1]){
    const track=kit.frame(0,side>0?7.68:-4.68,0,side)
    for(const s of [-1,1]){
      track.box(s*8.03,5.55,0,.36,3.33,.32,ink)
      track.box(s*8.03,5.55,.158,.18,3.29,.105,brass,'trim')
      track.face(s*8.03,5.55,.226,.079,2.62,side>0?cyan:orange,'led')
      track.beam(s*8.02,5.81,s*6.7,6.89,.18,.173,.118,slate)
      track.beam(s*8.19,5.21,s*6.71,6.74,.177,.115,.103,silver,'trim')
    }
    track.box(0,6.86,.04,17.37,.23,.66,slate)
    track.box(0,6.941,.091,17.21,.061,.75,brass,'trim')
    track.face(0,6.878,.386,15.98,.048,cyan,'led')
    track.box(0,4.06,.14,16.84,.093,.63,brass,'trim')
    for(const [x,dir,color] of [[-4.77,-1,orange],[4.8,1,cyan]]){
      const offset=x*side
      track.box(offset,4.31,.426,2.15,.47,.13,ink)
      for(let j=0;j<4;j++){
        const u=offset+(j-1.5)*.45
        for(const k of [-1,1])track.beam(u-.11*dir*side,4.31+k*.14,u+.07*dir*side,4.31,.499,.048,.013,color,'led')
      }
    }
    if(!low)for(let i=-8;i<=8;i++){
      track.box(i*.961,4.01,.14,.053,.157,.79,0x263a4a,'trim')
      track.face(i*.961,4.01,.547,.038,.068,pearl,'led')
    }
  }
  // Electrical feeder lines sag gently under their own weight and fan out
  // from the central roof. Spacers on the catenary rhythm catch the sky.
  function cable(a,b,slack,kind='trim'){
    const [ax,ay,az]=a,[bx,by,bz]=b
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)
    const front=kit.frame(ax,az,-dz/len,dx/len)
    const n=low?9:18
    const height=t=>ay+(by-ay)*t-slack*t*(1-t)*4
    for(let j=0;j<n;j++){
      const u=j/n,v=(j+1)/n
      front.beam(len*u,height(u),len*v,height(v),0,.023,.023,ink,kind)
      if(!low&&j%5===2)front.box(len*u,height(u),0,.068,.061,.073,brass,'trim')
    }
  }
  for(const i of [-1,1]){
    cable([-11.27,5.91,20.23+i*.12],[8.96,6.05,20.23+i*.12],1.47+i*.06)
    cable([7.9,7.05,7.42+i*.1],[12.75,5.62,13.53+i*.18],.79)
    cable([-8.06,7.08,7.16+i*.17],[-12.83,6.11,8.48+i*.2],.74)
    cable([-9.22,6.64,-17.82+i*.13],[7.21,5.67,-16.56+i*.13],.88-i*.05)
  }
  for(const x of [-11.27,8.96]){
    f.pipe(x,5.5,20.23,.067,1.64,slate)
    f.pipe(x,6.28,20.23,.11,.145,orange,'led')
  }
  for(const [x,c] of [[-7.08,orange],[4.66,cyan]]) {
    const y=x<0?4.82:4.59
    f.box(x,y-.21,20.26,.04,.45,.06,ink)
    f.box(x,y-.49,20.26,1.31,.21,.49,ink)
    f.box(x,y-.58,20.26,1.12,.062,.423,c,'led')
    f.face(x,y-.61,20.55,2.1,1.08,c,'haze',[0,0,1,0,1,1,0,1])
  }
  // Deep steel gussets and an inlaid reflective track avert a detached slab
  // silhouette in between the station and its warehouse supports.
  for(const [x,z,y0,y1] of [[-14.9,-1.34,5.27,7.17],[0,.28,6.8,7.2]]){
    f.box(x,(y0+y1)*.5,z,1.17,y1-y0,1.52,slate)
    f.box(x,y1-.22,z,2.95,.48,3.7,ink)
    for(const i of [-1,1])f.beam(x+i*.42,y0+.14,x+i*1.95,y1-.27,z,.295,1.17,slate)
  }
  // Concrete-mounted planter palms frame the perimeter routes. Individual
  // drooping fronds have folded pinnae facing both sides of the street.
  let seed=21780
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function palm(x,z,height,scale){
    const n=low?8:16
    const endX=x+rand()*.84-.42
    const center=t=>x+(endX-x)*Math.sin(t*1.5)
    for(let i=0;i<n;i++) {
      const t=i/n,s=(i+1)/n
      const cx=center(t),bx=center(s),r=.21-.093*t
      f.beam(cx,.42+t*height,bx,.42+s*height,z,r*2,r*2,i%2?0x645244:0x735c49,'trim')
      f.pipe(cx,.43+t*height,z,r*1.28,.071,0x453f3b,'trim',7)
    }
    const color=[0x1c6053,0x397759,0x337562,0x285f50,0x185345]
    const span=low?8:13
    for(let j=0;j<span;j++){
      const angle=(j+rand()*.5)*2*Math.PI/span
      const axis=kit.frame(endX,z,Math.sin(angle),Math.cos(angle))
      const length=(1.55+rand()*1.34)*scale
      const rise=.92+rand()*.85
      const fall=1.21+rand()*.85
      const top=height+.42
      const point=(t,s=0)=>axis.p(s,top+rise*t*2.4-fall*t*t*2.1,t*length)
      const steps=low?8:18
      for(let i=0;i<steps;i++){
        const a=i/steps,b=(i+1)/steps
        const left=point(a,-.024),right=point(a,.024),l=point(b,-.021),r=point(b,.021)
        axis.quad('trim',0x536749,left,l,r,right)
        axis.quad('trim',0x7b934a,right,r,l,left)
        for(const side of [-1,1]){
          const w=Math.sin((a*.95+.047)*Math.PI)*(.25+.17*rand())*scale
          const tip=axis.p(w*side,point(a+.037)[1]-w*.75,(a+.063)*length)
          const edge=axis.p((w+.016)*side,tip[1]-.03,(a+.102)*length)
          const start=point(a,side*.016),end=point(a+.046,side*.016)
          const tint=color[(i+j+(side>0?1:0))%color.length]
          axis.quad('trim',tint,start,tip,edge,end)
          axis.quad('trim',tint,end,edge,tip,start)
        }
      }
    }
  }
  for(const [x,z,h,s] of [[-33.2,28.96,5.1,1.05],[-34.65,-21.2,5.31,.97],[-10.68,-34,5.44,.97],[32.42,21.4,4.65,1.03],[9.28,33.6,5.85,1.12],[32.3,-30.2,5.12,.94]])palm(x,z,h,s)
}
