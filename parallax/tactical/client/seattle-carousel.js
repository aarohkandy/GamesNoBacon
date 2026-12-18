import * as T from 'three'
import { wharfShops } from '../shared/ridge-explore.js'
import { streetscape } from './metro-kit.js'

const oxblood=0x76231b, ivory=0xffebc3, fir=0x135649, gold=0xe3a548, walnut=0x512515, black=0x30211b
const lit=new T.Color(0xffac40).multiplyScalar(3.62),uv=[0,0,1,0,1,1,0,1]

// Turned, painted wooden ponies. Cross sections run from the haunches to
// the tip of the muzzle. Handrails and platform revolve together.
function horse(f,h,body,saddle,low) {
  const n=low?6:10
  function oval(section,i){
    const [u,y,r,d]=section
    const a=i/n*Math.PI*2
    return f.p(u,h+y+r*Math.cos(a),Math.sin(a)*d)
  }
  const spine=[
    [-.5,.03,.018,.011],[-.44,.023,.153,.138],[-.32,.025,.197,.176],
    [-.16,-.005,.148,.154],[.026,.006,.173,.17],[.214,.055,.195,.15],
    [.29,.188,.228,.122],[.36,.32,.225,.091],[.417,.463,.146,.092],
    [.492,.49,.108,.079],[.547,.451,.083,.081],[.636,.386,.067,.058],
    [.669,.395,.018,.038]
  ]
  for(let j=1;j<spine.length;j++){
    const a=spine[j-1],b=spine[j]
    for(let i=0;i<n;i++){
      const paint=j===12?walnut:(j===4||j===5)&&(i<n*.27||i>=n*.724)?saddle:body
      f.quad('trim',paint,oval(a,i),oval(a,i+1),oval(b,i+1),oval(b,i))
    }
  }
  f.beam(.266,h+.343,.394,h+.572,0,.055,.171,walnut,'trim')
  f.beam(.383,h+.53,.324,h+.695,0,.057,.059,body,'trim')
  for(let i=0;i<4;i++)f.beam(.269+i*.04,h+.354+i*.065,.155+i*.053,h+.244+i*.063,0,.076,.114,walnut)
  f.beam(-.422,h+.129,-.629,h+.017,0,.073,.126,walnut)
  f.beam(-.625,h+.043,-.76,h-.202,0,.116,.12,walnut)
  f.beam(-.736,h-.175,-.913,h-.243,0,.087,.115,walnut)
  f.box(.452,h+.523,0,.03,.032,.178,black)
  f.box(.576,h+.452,0,.038,.118,.153,saddle)
  f.box(-.049,h+.164,0,.326,.077,.26,walnut)
  for(const side of [-1,1]){
    const v=side*.09
    for(const hoof of [-1,1]){
      const a=hoof*.269-.042,b=a+hoof*(.122+side*.088),c=b+(.087+side*.21)*hoof
      f.beam(a,h,b,h-.23,v,.117,.081,body,'trim')
      f.beam(b,h-.197,c,h-.406,v,.062,.062,body,'trim')
      f.box(c,h-.418,v,.103,.069,.088,walnut)
    }
    if(!low){
      f.beam(.126,h+.202,.557,h+.433,v,.018,.02,gold)
      f.beam(.018,h+.153,-.047,h-.093,side*.168,.035,.032,gold,'trim')
      f.box(-.037,h-.094,side*.173,.088,.034,.058,gold,'trim')
    }
  }
}

function pavilion(kit,x,z,low) {
  const f=kit.frame(x,z)
  f.box(0,.148,0,6.49,.295,5.189,oxblood)
  f.box(0,.315,0,6.51,.089,5.21,gold,'trim')
  f.box(0,3.266,0,6.5,.413,5.2,oxblood)
  f.box(0,3.728,0,6.72,.161,5.45,black)
  for(const [nx,nz] of [[1,0],[0,-1],[-1,0],[0,1]]){
    const face=kit.frame(x+nx*3.206,z+nz*2.537,nx,nz),w=nx?5.154:6.46
    const s=Math.round(w/.353),p=w/s
    for(const side of [-1,1]) {
      const u=side*(w/2-.09)
      face.box(u,1.865,0,.189,3.72,.196,oxblood)
      face.box(u,1.866,.087,.081,3.69,.067,gold)
      face.beam(u,2.403,u-side*.667,3.095,.006,.14,.151,oxblood)
      for(const y of [.526,2.362,2.49,2.933])face.box(u,y,0,.213,.064,.217,gold)
    }
    for(let i=0;i<s;i++){
      const u=(i+.5)*p-w/2
      face.box(u,.615,0,.019,.584,.019,gold)
      if(!low)face.pipe(u,2.968,.101,.055,.081,lit,'led')
      face.box(u,3.571,0,p-.006,.237,.085,i%2?oxblood:ivory)
    }
    for(const y of [.89,3.049,3.688])face.box(0,y,0,w,.071,.132,gold)
    face.face(0,2.981,.091,w,.021,lit,'led')
    face.face(0,2.966,.127,w*.98,.433,0xffaf44,'haze',uv)
    if(nx!==1)face.box(0,3.244,.047,w-.564,.074,.081,ivory)
  }
  f.pipe(0,3.999,0,.154,.657,gold)
  const n=20
  const p=(i,y,r)=>f.p(r*Math.sin(i*2*Math.PI/n),y,r*Math.cos(i*2*Math.PI/n))
  for(let i=0;i<n;i++){
    f.quad('trim',i%2?ivory:oxblood,p(i,3.797,2.74),p(i+1,3.797,2.74),p(i+1,4.78,.107),p(i,4.78,.107))
  }
  f.pipe(0,4.916,0,.121,.368,gold)
  f.pipe(0,5.106,0,.136,.152,lit,'led')
}

export function carousel(kit,scene,materials,low) {
  const {x,z}=wharfShops.find(b=>b.role==='grill')
  pavilion(kit,x,z,low)
  const revolve=streetscape(low), f=revolve.frame()
  f.pipe(0,.41,0,2.441,.189,oxblood,'planks',36)
  f.pipe(0,.526,0,2.451,.044,gold,'trim',36)
  f.pipe(0,1.81,0,.72,2.6,oxblood,'trim',16)
  for(const y of [.604,.783,2.543,2.81])f.pipe(0,y,0,.769,.079,gold,'trim',16)
  for(let j=0;j<8;j++) {
    const a=j*Math.PI*.25, nx=Math.sin(a),nz=Math.cos(a)
    const flank=revolve.frame(1.838*nx,1.838*nz,nx,nz)
    const h=1.49+.137*Math.sin(3*a)
    flank.pipe(0,1.791,0,.032,2.593,gold,'trim',7)
    flank.pipe(0,h+.466,0,.051,.056,lit,'led',7)
    const body=[ivory,0xd67a3a,0x833e21,0xffda96][j%4]
    horse(flank,h,body,j%2?fir:oxblood,low)
    const organ=revolve.frame(.734*nx,.734*nz,nx,nz)
    organ.box(0,1.736,0,.536,1.693,.102,walnut)
    for(let i=0;i<7;i++) {
      const height=1.373-.069*Math.abs(i-3)
      organ.pipe((i-3)*.064,.976+height/2,.062,.032,height,i===3?ivory:gold,'trim',6)
      organ.box((i-3)*.064,1.49,.094,.049,.089,.017,black)
    }
    for(let k=0;k<4;k++)organ.box((k-1.5)*.127,2.739,0,.053,.083,.072,lit,'led')
  }
  const ring=revolve.finish('Seattle / brass carousel',materials)
  ring.userData.skipDeckReflection=true
  ring.position.set(x,0,z)
  scene.add(ring)
  return time=>{ring.rotation.y=.267*time}
}
