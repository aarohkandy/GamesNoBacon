import * as T from 'three'
import { grade,hill } from '../../shared/bay-hill.js'

// A parked sedan follows the pitch of its lane. Use a rigid rotation,
// so wheel rims remain round and both axles touch the same inclined plane.
const enamel=[0x31546b,0x8b3326,0xb1b6ae,0x405e54]
const dark=0x202020,rubber=0x272624,chrome=0xbaa98c,steel=0x80868c
const red=0xb6261e,orange=0xd07421,white=0xf1dfc5
const signs=[-1,1]
const tau=Math.PI*2

function tire(f,p,side,z,low){
  const n=low?10:16
  const point=(i,r,x)=>p(side*x,.321+Math.sin(i*tau/n)*r,z-side*Math.cos(i*tau/n)*r)
  const hub=p(side*.946,.321,z)
  for(let i=0;i<n;i++){
    const span=(a,b,u,v,tint,surface='trim')=>f.quad(surface,tint,
      point(i,a,u),point(i+1,a,u),point(i+1,b,v),point(i,b,v))
    span(.336,.307,.869,.911,dark)
    span(.307,.274,.911,.927,rubber)
    span(.274,.191,.927,.928,rubber)
    span(.191,.162,.928,.933,chrome,'steel')
    span(.162,.057,.932,.937,i%2===0?steel:dark,'steel')
    f.quad('steel',chrome,point(i,.057,.937),point(i+1,.057,.937),hub,hub)
    if(i<n*.5&&!low)span(.399,.362,.883,.886,steel,'steel')
  }
}

function build(f,b,uv,low){
  const {x,z,tone}=b
  const front=Math.sign(x)*Math.sign(Math.abs(x)-36)
  const y=grade(z)+.006
  const cs=1/Math.sqrt(1.04),sn=cs*.2
  const paint=enamel[tone]
  const p=(u,h,v)=>f.p(x+u*front,y+h*cs+v*sn*front,z+v*cs*front-h*sn)
  // Each section runs from left sill to right sill. The four middle
  // rings form the deck, raked rear screen, roof and windscreen.
  const shape=[
    [-2.296,.383,.739],[-2.183,.821,.839],[-1.528,.872,.837],
    [-.877,1.385,.726],[-.519,1.459,.714],[.354,1.439,.709],
    [1.191,.897,.828],[2.016,.776,.806],[2.237,.648,.798],[2.271,.34,.743]
  ]
  const tip=(i,s,t=0)=>{
    const [v,h,w]=shape[i]
    const trim=(1-t)*.078
    return p((w-trim)*s,h-.046*t,v)
  }
  const shoulder=(i,s)=>{
    const [v,h,w]=shape[i]
    return p((.874-2*(w<.792&&h<1?.048:0))*s,Math.min(.806,h-.136),v)
  }
  for(let i=0;i<shape.length-1;i++){
    const screen=i===2||i===5
    f.quad(screen?'cab':'coach',screen?0x8b99a1:paint,
      tip(i+1,-1),tip(i+1,1),tip(i,1),tip(i,-1),screen?uv.vehicle9:null)
  }
  function end(s,h,v,w,d,tint){
    const l=-w*.5*s,r=-l,near=v*s
    f.quad('steel',tint,p(l,h,near),p(r,h,near),p(r,h+d,near),p(l,h+d,near))
  }
  for(const s of signs){
    const side=(n,h,v,w,t,tint,surface='steel')=>{
      f.quad(surface,tint,p(n*s,h,v+s*w*.5),p(n*s,h,v-s*w*.5),
        p(n*s,h+t,v-s*w*.5),p(n*s,h+t,v+s*w*.5))
    }
    const top=i=>tip(i,s,1)
    for(let i=0;i<shape.length-1;i++){
      const base=i=>p((i===0||i===shape.length-1?.728:.833)*s,.273,shape[i][0])
      const [a,b]=s===1?[i+1,i]:[i,i+1]
      f.quad('coach',paint,base(a),base(b),shoulder(b,s),shoulder(a,s))
      f.quad('coach',paint,shoulder(a,s),shoulder(b,s),top(b),top(a))
      f.quad('coach',paint,top(a),top(b),tip(b,s),tip(a,s))
    }
    side(.842,.278,0,4.321,.063,dark)
    side(.846,.334,0,4.192,.013,steel)
    side(.886,.774,0,3.937,.014,dark)
    side(.881,.789,0,3.776,.026,chrome)
    // A thin light around each pane separates paint from the rubber seal.
    for(const left of [true,false]){
      const l=left?-1.32:-.141,r=left?-.207:1.042
      const roofL=left?-.842:-.145,roofR=left?-.214:.353
      const pane=(h,w,a)=>p((.876-.129*a)*s,h,w)
      const lowerA=pane(.904,l,0), lowerB=pane(.904,r,0)
      const topA=pane(1.347,roofL,1),topB=pane(1.347,roofR,1)
      if(s>0)f.quad('cab',0x8899a7,lowerB,lowerA,topA,topB,uv.vehicle10)
      else f.quad('cab',0x8999a9,lowerA,lowerB,topB,topA,uv.vehicle8)
      side(.873,.664,left?-.995:.013,.217,.06,dark)
      side(.881,.699,left?-.995:.013,.202,.034,chrome)
      side(.876,.313,left?-1.239:-.164,.013,.51,dark)
    }
    // The mirror housing throws a slim shadow across the wing.
    const am=(u,h,v)=>p(s*u,h,v)
    side(.886,.341,1.23,.014,.476,dark)
    const mirror=(v,tint)=>{
      const l=(v<.71)===(s>0)?1.017:.837,r=1.854-l
      f.quad('trim',tint,am(l,.952,v),am(r,.952,v),am(r,1.041,v),am(l,1.028,v))
    }
    mirror(.633,steel);mirror(.754,paint)
    side(1.017,.952,.692,.131,.082,dark)
    side(.884,.882,.695,.132,.083,dark)
    const wind=(u,h)=>p(u,.918+h,1.199-1.503*h)
    f.quad('trim',dark,wind(s*.022,.009),wind(s*.542,.086),wind(s*.542,.098),wind(s*.022,.027))
    tire(f,p,s,-1.431,low);tire(f,p,s,1.427,low)
    const color=s===1?white:red
    for(const t of signs){
      const x=t*.58
      f.quad('trim',color,p(x-s*.194,.58,s*2.284),p(x+s*.194,.58,s*2.284),
        p(x+s*.178,.729,s*2.248),p(x-s*.176,.729,s*2.248))
      if(!low){
        for(let j=0;j<9;j++){
          const u=x-.157+j*.036
          f.quad('trim',s===1?steel:0xe25832,p(u-s*.006,.588,s*2.288),p(u+s*.006,.588,s*2.288),
            p(u+s*.005,.714,s*2.255),p(u-s*.005,.714,s*2.255))
        }
      }
      f.quad('trim',orange,p(x-s*.174,.546,s*2.29),p(x+s*.174,.546,s*2.29),
        p(x+s*.174,.578,s*2.29),p(x-s*.174,.578,s*2.29))
    }
    // Return the bumper to the fenders and close the underside.
    const corner=s>0?shape.length-1:0
    const hood=tip(corner,1)
    const opposite=tip(corner,-1)
    const ca=s>0?hood:opposite,cb=s>0?opposite:hood
    f.quad('trim',dark,p(-.797*s,.271,s*2.308),p(.797*s,.271,s*2.308),ca,cb)
    for(const t of signs){
      const r=t*.797
      const a=s*t===1?2.308:2.106,b=4.414-a
      f.quad('trim',dark,p(r,.27,a*s),p(r,.27,b*s),p(r,.472,b*s),p(r,.472,a*s))
    }
    end(s,.286,2.308,1.589,.185,dark)
    end(s,.429,2.313,1.581,.034,chrome)
    end(s,.348,2.317,.48,.151,chrome)
    f.quad('paint',white,p(-s*.217,.358,s*2.32),p(s*.217,.358,s*2.32),
      p(s*.217,.488,s*2.32),p(-s*.217,.488,s*2.32),uv.plate)
    if(s>0){
      end(s,.557,2.282,.74,.131,dark)
      for(let k=0;k<3;k++)end(s,.575+.041*k,2.289,.697,.009,chrome)
    }
  }
  f.quad('trim',dark,p(-.842,.275,-2.24),p(.842,.275,-2.24),
    p(.842,.275,2.24),p(-.842,.275,2.24))
}

export function parked(kit,materials,uv,low){
  materials.coach=new T.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.527})
  const f=kit.frame()
  for(const b of hill)if(b.role==='sedan')build(f,b,uv,low)
}
