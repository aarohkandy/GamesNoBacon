import { wing, stretchers, seat, stowed, ties } from './shell-rigging.js'

const ink=0x1e1d25,carbon=0x343239,silver=0xd3d7d1,gold=0xffce57,white=0xfff8de
const station=1.395
export const thwarts=Array.from({length:8},(_,i)=>({z:(i-3.5)*station,side:i%2===0?-1:1}))
export const landing=-.49
export const rigger=.793
export const pinHeight=.367

function section(t){
  const width=.343*(1-.27*t*t-.704*t**8)
  return {width,height:.213+.105*t**8,z:t*8.38}
}

// Eight transverse slices at each end keep the stems fair. The extra
// tangent at the turn of the bilge catches the reflection from the lake.
function skin(f,color,low,team){
  const n=low?36:60
  const deckStart=Math.round(n*.15)
  const profile=[
    [0,-.33],[.543,-.292],[.813,-.229],[.919,-.17],
    [.969,-.112],[.995,-.051],[1,-.016],[.99,-.005]
  ]
  for(let j=0;j<n;j++){
    const a=section(j*2/n-1),b=section((j+1)*2/n-1)
    const closed=j<deckStart||j>=n-deckStart
    for(const s of [-1,1]){
      const l=s<0?b:a,r=s<0?a:b
      const p=(end,u,v)=>f.p(s*end.width*u,end.height+v,end.z)
      const cross=(u,v,x,y,tint,uv=null)=>{
        f.quad('enamel',tint,p(l,u,v),p(l,x,y),p(r,x,y),p(r,u,v),uv)
      }
      // UV 100 is the two sides, 110 the canvas and 120 the bow number.
      // The longitudinal sign makes painted text read from both banks.
      const u=100.5-s*l.z/16.76,k=100.5-s*r.z/16.76
      for(let i=1;i<profile.length;i++){
        const [x,y]=profile[i-1],[w,h]=profile[i]
        const t=team*2-y,q=team*2-h
        cross(x,y,w,h,i<3?ink:color,[u,t,u,q,k,q,k,t])
      }
      cross(.99,-.005,.955,.005,white)
      if(closed){
        const t=110.5+l.z/16.76,m=110.5+r.z/16.76
        const v=team*2+.5,h=v+.497*s
        cross(.955,.005,0,.023,color,[t,h,t,v,m,v,m,h])
      }else{
        cross(.955,.005,.87,.005,carbon)
        cross(.87,.005,.842,-.115,ink)
        cross(.842,-.115,0,-.115,0x453e39)
      }
    }
    if(j===deckStart||j===n-deckStart){
      const p=u=>f.p(a.width*u,a.height+.004,a.z)
      f.quad('enamel',carbon,p(-.943),p(.943),f.p(a.width*.836,.09,a.z),f.p(-a.width*.836,.09,a.z))
      f.quad('enamel',ink,p(-.943),p(.943),f.p(0,a.height+.023,a.z),f.p(0,a.height+.023,a.z))
    }
  }
}

function hatches(f,trim,low){
  for(const s of [-1,1]){
    const z=s*6.22
    f.pipe(0,.249,z,.132,.033,ink,'enamel',low?10:16)
    f.pipe(0,.267,z,.108,.012,0x716962,'enamel',low?9:16)
    f.box(0,.277,z,.132,.012,.032,ink,'enamel')
    if(!low){
      for(let i=0;i<6;i++){
        const t=i*Math.PI/3
        f.pipe(.121*Math.cos(t),.267,z+.121*Math.sin(t),.007,.007,silver,'enamel',4)
      }
      for(const k of [-1,1])f.box(k*.067,.283,z,.022,.016,.044,trim,'enamel')
    }
  }
  // Rounded white bow buffer with a dark rubber mounting collar.
  const count=low?6:10
  const point=(i,t)=>{
    const a=t*Math.PI*.5,r=.048*Math.cos(a),b=i*Math.PI*2/count
    return f.p(Math.cos(b)*r,.311+r*Math.sin(b),8.376+.052*Math.sin(a))
  }
  for(let i=0;i<count;i++)for(let j=-2;j<2;j++){
    const a=point(i,j/2),b=point(i+1,j/2),c=point(i+1,(j+1)/2),d=point(i,(j+1)/2)
    if(j===-2)f.quad('enamel',white,c,d,a,a)
    else f.quad('enamel',white,a,b,c,j===1?c:d)
  }
  f.box(0,.301,8.324,.051,.064,.067,ink,'enamel')
  f.box(0,.192,-8.374,.021,.252,.014,ink,'enamel')
}

function bowNumber(f,team){
  const v=team*2
  f.box(0,.286,7.69,.067,.064,.207,ink,'enamel')
  f.box(0,.415,7.69,.013,.228,.231,ink,'enamel')
  for(const s of [-1,1]){
    const p=(z,y)=>f.p(s*.0073,y,7.69-s*z)
    f.quad('enamel',white,p(-.106,.31),p(.106,.31),p(.106,.522),p(-.106,.522),
      [120,v,121,v,121,v+1,120,v+1])
  }
}

export function hull(f,color,low,trim=gold,team=0){
  skin(f,color,low,team)
  hatches(f,trim,low)
  if(team<2)bowNumber(f,team)
  for(const {z,side} of thwarts){
    wing(f,z,side,rigger,pinHeight,low,team===0?0x512e69:trim)
    stretchers(f,z,low)
  }
}

export function moorings(kit,low) {
  const fleet=[0x522a71,0xf7e0b9,0xaa4439,0xe8b637,0x254464,0xebe3cf]
  for(const [index,x] of [-15,-9,9,15,20,26].entries()){
    const f=kit.frame(x,x>18?-91:-119)
    const shift={
      box:(u,y,v,w,h,d,tint)=>f.box(u,y+landing,v,w,h,d,tint,'regatta'),
      pipe:(u,y,v,r,h,tint,_key,n)=>f.pipe(u,y+landing,v,r,h,tint,'regatta',n),
      quad:(_key,...args)=>f.quad('regatta',...args),
      p:(u,y,v)=>f.p(u,y+landing,v)
    }
    const trim=index%2?0x462758:gold
    hull(shift,fleet[index],low,trim,index+2)
    for(const {z} of thwarts)seat(shift,z,low)
    // A few pairs are already out on the lake. The pattern of grips and
    // empty slides breaks up the repetition along the mooring line.
    const pairs=index%3===0?[-1,1]:index%3===1?[-1,0,1]:[0]
    for(const s of [-1,1])for(const j of pairs){
      stowed(shift,j*3.65+s*.12,s,low,index%2?trim:fleet[index],gold)
    }
    ties(shift,x,low,trim)
  }
}

export { shellEnamel } from './shell-enamel.js'
