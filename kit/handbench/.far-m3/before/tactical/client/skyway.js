import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { skywayMaterials,lampHalos } from './skyway-light.js'
import { skywayTraffic } from './skyway-traffic.js'

const charcoal=0x1e2b35,ink=0x101b29,gunmetal=0x425563,steel=0x788891
const rail=0x99b1bd,brass=0x9d6941,gold=0xff8d2a,pearl=0xffcc78,ice=0x84d8e6

// The arc clears the east-west train at the Exchange and the two in-bounds
// viaduct piers bear on existing roofs. Its endpoints sit inside tunnels.
function route(){
  const line=new T.CatmullRomCurve3([
    [-12,16.7,-66],[-6.8,16.3,-50],[-1,15.35,-32],[3,14.88,-19],
    [5.5,14.82,-10.25],[8.8,15.18,-.2],[14.5,15.72,7.8],
    [23.4,16.22,11.9],[35,16.65,13.35],[52,17.2,12.3],[68,17.58,10.5],
  ].map(p=>new T.Vector3(...p)))
  line.arcLengthDivisions=768
  const length=line.getLength()
  // Table lookup is shared by the bridge surfaces and both fleets. No new
  // vectors, transforms or spline evaluations are needed in the frame loop.
  const n=Math.ceil(length*4),points=line.getSpacedPoints(n)
  const tangents=points.map((_,i)=>line.getTangentAt(i/n))
  const bounds=new T.Sphere().setFromPoints(points)
  bounds.radius+=7
  function sample(distance,p,t){
    const k=T.MathUtils.clamp(distance*n/length,0,n),i=Math.min(n-1,Math.floor(k))
    p.lerpVectors(points[i],points[i+1],k-i)
    t.lerpVectors(tangents[i],tangents[i+1],k-i).normalize()
  }
  function station(x,z){
    let best=Infinity,distance=0
    for(const [i,p] of points.entries()){
      const delta=(p.x-x)**2+(p.z-z)**2
      if(delta<best){best=delta;distance=i*length/n}
    }
    return distance
  }
  return {length,bounds,sample,station}
}

export function buildSkyway(scene,quality='medium'){
  const low=quality==='low',kit=streetscape(low),path=route()
  const materials=skywayMaterials(low),halo=lampHalos(),ground=kit.frame()
  function at(distance){
    const p=new T.Vector3(),t=new T.Vector3()
    path.sample(distance,p,t)
    const norm=Math.hypot(t.x,t.z),nx=t.x/norm,nz=t.z/norm
    const f=kit.frame(p.x,p.z,nx,nz)
    const edge=(side,offset)=>{
      const [x,,z]=f.p(side*offset,0,0)
      return kit.frame(x,z,side*nz,-side*nx)
    }
    return {f,y:p.y,edge,point:(u,v)=>f.p(u,p.y+v,0)}
  }
  // A closed steel box cross-section with overhanging service trays. Section
  // edges share positions, including on the tightest bend above the station.
  const sections=Math.ceil(path.length/(low?2.1:1.17))
  let prev=at(0)
  for(let j=1;j<=sections;j++){
    const next=at(j*path.length/sections)
    const run=(u,y,v,h,tint,material='steel')=>{
      ground.quad(material,tint,prev.point(u,y),next.point(u,y),next.point(v,h),prev.point(v,h))
    }
    run(-3.81,0,3.81,0,0x2b3540)
    const soffit=low?[2.44,0,-2.44]:[2.44,1.64,.82,-.82,-1.64,-2.44]
    for(let k=1;k<soffit.length;k++)run(soffit[k-1],-1.16,soffit[k],-1.16,charcoal)
    run(-.071,.012,.071,.012,0xe1b775,'trim')
    for(const s of [-1,1]){
      const strip=(u,y,v,h,tint,mat='steel')=>run(u*s,y,v*s,h,tint,mat)
      strip(3.81,0,3.83,-.34,rail)
      strip(3.83,-.34,3.46,-.56,gunmetal)
      strip(3.46,-.56,3.11,-.56,brass,'trim')
      strip(3.11,-.56,2.44,-1.16,steel)
      strip(3.845,-.079,3.845,-.151,j%11===1?pearl:gold,'lights')
      strip(3.838,-.22,3.84,-.33,ink)
      strip(3.74,-.414,3.63,-.476,brass,'trim')
      strip(2.69,-.965,2.56,-1.085,charcoal,'trim')
      strip(2.21,-1.16,2.21,-1.33,ink)
      strip(2.21,-1.33,2.02,-1.33,rail,'trim')
      strip(2.02,-1.33,2.02,-1.16,gunmetal)
      strip(1.13,-1.165,1.13,-1.27,steel,'trim')
      strip(1.13,-1.27,.981,-1.27,brass,'trim')
      if(!low)strip(.415,-1.165,.345,-1.165,steel,'trim')
      // Slender crash rails leave the side glass and running lights visible.
      strip(3.66,0,3.7,.21,steel)
      strip(3.7,.21,3.57,.25,gunmetal)
      strip(3.82,.275,3.82,.374,gunmetal)
      strip(3.82,.375,3.715,.383,rail,'trim')
      strip(3.815,.801,3.815,.895,steel,'trim')
      strip(3.815,.895,3.73,.903,rail)
      strip(3.84,.821,3.84,.856,j%7===0?gold:ice,'lights')
      if(!low)strip(3.25,.012,3.33,.012,rail,'trim')
    }
    prev=next
  }
  for(let i=0,d=2;d<path.length-1;i++,d+=low?3.4:2.51){
    const {f,y}=at(d)
    f.box(0,y-1.21,0,4.95,.157,.118,gunmetal,'trim')
    if(!low){
      f.box(0,y-1.293,0,4.99,.056,.192,steel,'trim')
      f.box(0,y-1.205,.3,.325,.101,.505,charcoal,'trim')
    }
    for(const s of [-1,1]){
      f.box(s*3.753,y+.471,0,.099,.88,.101,rail,'trim')
      f.beam(s*2.334,y-1.25,s*3.742,y-.346,0,.166,.195,steel,'trim')
      if(!low)f.box(s*3.715,y-.386,0,.263,.211,.314,ink,'trim')
      if(i%2===0){
        f.box(s*3.832,y-.349,0,.211,.132,.409,gold,'lights')
        halo.add(f.p(s*3.947,y-.41,0),.93,gold)
      }
      if(i%5===0){
        // Underslung lamps on their own circuit trace the bridge from below.
        f.box(s*1.64,y-1.307,.52,.435,.143,.785,charcoal,'trim')
        f.box(s*1.64,y-1.39,.52,.277,.04,.648,pearl,'lights')
        halo.add(f.p(s*1.64,y-1.435,.52),1.35,gold)
      }
      if(i%6===0){
        f.box(s*3.81,y+.406,0,.17,1.013,.28,gunmetal)
        f.box(s*3.918,y+.52,0,.09,.497,.167,pearl,'lights')
      }
    }
    if(i%6===0){
      f.box(0,y-.661,0,6.23,.25,.27,charcoal)
      f.box(0,y+.017,0,7.35,.045,.228,ink,'trim')
      for(const z of [-.16,.16])f.box(0,y+.037,z,7.36,.056,.043,rail,'trim')
    }
  }
  // Alternating cantilever poles follow the road, rather than a world axis.
  for(let i=0,d=14;d<path.length-12;d+=6.92,i++){
    const {f,y}=at(d),s=i%2?1:-1
    f.box(s*3.815,y+.27,0,.352,1.23,.314,gunmetal)
    f.beam(s*3.815,y+.82,s*3.91,y+3.34,0,.122,.135,steel,'trim')
    f.beam(s*3.91,y+3.34,s*3.49,y+3.83,0,.123,.134,rail,'trim')
    f.beam(s*3.49,y+3.83,s*2.52,y+4.03,0,.132,.137,gunmetal)
    f.box(s*2.41,y+4.034,0,.794,.146,.384,charcoal)
    f.box(s*2.41,y+3.933,0,.723,.079,.352,pearl,'lights')
    halo.add(f.p(s*2.41,y+3.816,0),1.75,gold)
  }
  function pier(x,z,base){
    const {f,y}=at(path.station(x,z))
    const cap=y-1.45
    f.box(0,(base+cap)/2,0,1.364,cap-base,1.457,gunmetal)
    f.box(0,base+.282,0,2.184,.616,1.83,steel)
    f.box(0,base+.663,0,1.722,.177,1.67,charcoal)
    f.box(0,cap-.176,0,5.37,.441,1.71,steel)
    f.box(0,cap+.043,0,5.73,.17,1.84,ink)
    for(const s of [-1,1]){
      f.beam(.3*s,cap-2.96,2.47*s,cap-.235,0,.493,1.322,steel)
      f.beam(.31*s,cap-2.88,2.52*s,cap-.225,.684,.187,.093,charcoal,'trim')
      f.box(s*.695,(base+cap)/2,0,.137,cap-base,.93,steel,'trim')
      f.box(s*.774,(base+cap)/2,0,.085,cap-base-1,.434,ink,'trim')
      f.box(s*.821,(base+cap)/2,0,.032,cap-base-1.6,.07,gold,'lights')
      f.box(0,(base+cap-1)/2,s*.754,.93,cap-base-2,.1,charcoal,'trim')
      f.box(.49*s,(base+cap-1)/2,s*.776,.077,cap-base-2,.088,rail,'trim')
      f.box(.36*s,(base+cap-1)/2,s*.812,.06,cap-base-2.4,.034,ice,'lights')
    }
    for(const h of [base+1.13,cap-3.16,cap-2.94])f.box(0,h,0,1.814,.133,1.76,brass,'trim')
  }
  pier(-4.92,-43.92,-.18)
  pier(5.5,-10.25,5.06)
  pier(14.5,7.8,4.66)
  pier(34.41,13.35,4.74)

  function panel(face,y,w,index){
    const h=w/4,v=1-index*.25
    face.box(0,y,0,w+.16,h+.196,.213,ink)
    face.box(0,y,.116,w+.083,h+.091,.081,steel,'trim')
    face.face(0,y,.164,w,h,0xffffff,'signs',[0,v-.248,1,v-.248,1,v-.002,0,v-.002])
    face.box(0,y+h*.5+.093,.083,w+.224,.081,.437,charcoal)
    for(const s of [-1,1]){
      face.box(s*w*.405,y+h*.5+.05,.245,w*.117,.056,.123,pearl,'lights')
      face.box(s*w*.285,y,-.17,.123,h+.34,.151,gunmetal)
    }
  }
  // Full overhead exits are legible from either approach. The wide-facing
  // interchange markers below the outer rail are visible from street level.
  for(const [x,z,id] of [[2,-23,2],[18,10,0],[39,13,1]]){
    const {f,y}=at(path.station(x,z))
    for(const s of [-1,1]){
      f.box(s*3.735,y+2.58,0,.247,5.64,.36,steel)
      f.box(s*3.735,y+4.84,0,.395,.392,.487,gunmetal)
      f.box(s*3.735,y+5.468,0,.239,.14,.293,gold,'lights')
      f.beam(s*3.729,y+3.706,s*2.359,y+5.077,0,.175,.241,gunmetal)
    }
    f.box(0,y+5.23,0,7.7,.329,.321,gunmetal)
    f.box(0,y+5.413,0,7.76,.074,.382,rail,'trim')
    panel(f,y+4.648,5.38,id)
  }
  for(const [x,z,s,id] of [[8.57,-1,-1,3],[24,12,-1,1],[3.82,-15,1,2],[17,9,1,0]]){
    const {y,edge}=at(path.station(x,z)),face=edge(s,3.983)
    panel(face,y-.836,5.63,id)
  }

  for(const d of [6.1,path.length-6.1]){
    const {f,y}=at(d)
    f.box(0,y+5.76,0,10.18,1.24,12.7,gunmetal)
    f.box(0,y-1.04,0,10.18,1.65,12.7,steel)
    f.box(0,y+2.5,d<10?-6.3:6.3,9.6,5.78,.3,ink)
    for(const s of [-1,1]){
      f.box(s*4.635,y+2.43,0,1.04,5.54,12.7,steel)
      for(const z of [-5.91,-3.02,0,3.02,5.91]){
        f.box(s*4.04,y+2.68,z,.218,5.42,.29,charcoal)
        f.box(s*3.91,y+3.04,z,.051,3.4,.187,gold,'lights')
        f.box(s*2.05,y+4.975,z,4.1,.247,.289,charcoal)
        f.box(s*2.05,y+4.84,z,3.81,.069,.187,pearl,'lights')
      }
    }
  }
  const group=kit.finish('Rain District / Skyway',materials)
  halo.bake(group)
  group.add(halo.finish())
  const drive=skywayTraffic(group,path,low,materials)
  scene.add(group)
  drive(0)
  return (time,_camera,reduced=false)=>drive(time,reduced)
}
