import * as T from 'three'
import { tideBay,westWorks } from '../../shared/bay-west.js'
import { streetscape } from '../metro-kit.js'
import { cord } from '../bay-lines.js'

const dark=0x242827,teal=0x2a494a,steel=0x555858,brass=0xc99854
const flame=0xc9a449,oxide=0x913f2c,white=0xfff5da,light=0xffd799
const sides=[-1,1],tau=Math.PI*2

function gate(kit,b,uv){
  const f=kit.frame(b.x,b.z)
  f.box(0,b.y+b.h*.5,0,b.w,b.h,b.d,steel,'concrete')
  for(const s of sides){
    const side=kit.frame(b.x,b.z+b.d*.5*s,0,s)
    if(b.role==='gate'){
      side.box(0,3.25,.061,b.w-.371,6.237,.146,teal)
      side.box(0,4.169,.191,.873,3.102,.192,steel)
      side.face(0,1.714,.167,1.671,1.671,white,'trade',uv.notice3)
      side.box(0,5.279,.326,.677,1.26,.104,dark)
      for(const y of [4.964,5.61])side.box(0,y,.427,.521,.286,.187,light,'light')
      const jamb=Math.sign(tideBay.x-b.x)*s
      side.box(1.19*jamb,3.264,.217,.216,6.538,.244,brass)
    }else{
      side.box(0,3.491,.116,b.w,.595,.236,dark)
      for(let i=0;i<10;i++){
        const x=(i-4.5)*.416
        side.beam(x-.127,3.216,x+.127,3.751,.242,.176,.012,flame,'trim')
      }
      side.face(0,4.728,.12,3.98,1.016,white,'trade',uv.quay3)
      side.box(0,5.494,.147,3.861,.18,.366,dark)
      side.box(0,5.38,.268,3.414,.051,.188,light,'light')
    }
  }
}

function valve(kit,b,uv,low){
  const dir=Math.sign(tideBay.x-b.x)
  const f=kit.frame(b.x,b.z,dir,0)
  f.box(0,1.037,-.059,1.443,2.074,.773,teal)
  f.box(0,2.076,-.049,1.582,.11,.912,brass)
  f.face(0,1.65,.334,.716,.736,white,'trade',uv.pressure)
  f.box(0,.871,.465,.123,.126,.443,brass)
  const n=low?9:15
  const at=k=>[.366*Math.cos(k*tau/n),.871+.366*Math.sin(k*tau/n)]
  for(let i=0;i<n;i++){
    const [x,y]=at(i),[u,v]=at(i+1)
    f.beam(x,y,u,v,.574,.059,.079,oxide,'trim')
    if(i%(n/3)===0)f.beam(0,.871,x,y,.574,.041,.049,oxide)
  }
  for(const s of sides)f.pipe(s*.417,3.21,-.276,.078,2.447,brass,'steel',6)
}

export function tideLock(kit,uv,low){
  const f=kit.frame(tideBay.x,-82)
  for(const b of westWorks){
    const {x,z,w,d,h,y}=b
    if(b.role==='gate'||b.role==='hood')gate(kit,b,uv)
    if(b.role==='valve')valve(kit,b,uv,low)
    if(b.role==='lock'){
      for(const t of [0,3.244]){
        const height=t===0?1.09:h-t
        f.box(x-tideBay.x,t+height*.5,0,w,height,d,teal)
      }
      const side=kit.frame(x,z,Math.sign(tideBay.x-x),0)
      for(let i=0;i<12;i++){
        const u=i*d/12-d*.5+.174
        side.box(u,2.531,0,.241,5.07,.712,steel)
        side.box(u,1.22,0,.316,.357,.771,brass)
        side.box(u,3.126,0,.316,.231,.796,brass)
      }
      for(const height of [1.124,1.364,3.105,3.211]){
        side.box(0,height,0,d,.076,.638,dark)
      }
      side.box(0,4,.362,d,.169,.178,oxide)
      side.box(0,4.376,.281,d,.117,.174,brass)
    }
    if(b.role==='cap'){
      f.box(0,y+h*.5,0,w,h,d,dark)
      f.box(0,y+h,0,w+.267,.18,d+.127,teal)
    }
  }
  for(let j=0;j<7;j++){
    const z=-10.52+j*3.511
    f.box(0,4.583,z,9.127,.224,.215,steel)
    for(const s of sides){
      f.beam(4.224*s,3.277,2.556*s,4.475,z,.164,.167,brass)
    }
    f.box(0,4.427,z,2.67,.197,.354,dark)
    f.box(0,4.312,z,2.516,.064,.231,light,'light')
    if(j<6)cord(f,f.p(-1.92,4.57,z),f.p(-1.92,4.57,z+3.511),.039,.44,dark,6)
  }
}

function movingGates(scene,materials){
  const kit=streetscape(false),f=kit.frame()
  f.box(0,1.508,0,4.171,3.041,.246,teal)
  for(const s of sides){
    f.box(0,1.519,.129*s,3.842,2.72,.123,steel)
    f.box(0,1.529,.195*s,3.428,2.381,.092,dark)
    for(let j=0;j<9;j++){
      f.box(0,.451+.268*j,.233*s,3.356,.215,.095,j%2===0?steel:teal)
    }
    f.box(1.966*s,1.53,0,.117,3.04,.597,brass)
    f.beam(-1.164,.952,-.133,1.918,s*.326,.219,.114,flame)
    f.beam(.133,1.918,1.164,.952,s*.326,.219,.114,flame)
    f.box(0,.11,.216*s,4.1,.203,.122,oxide)
  }
  const source=/** @type {T.Mesh} */(kit.finish('Pressure barrier',materials).children[0])
  const gates=new T.InstancedMesh(source.geometry,materials.steel,2)
  gates.name='West Wharf / tide gates'
  gates.boundingSphere=new T.Sphere(new T.Vector3(tideBay.x,3.2,-82),13.4)
  gates.receiveShadow=true
  gates.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(gates)
  const m=new T.Matrix4()
  return camera=>{
    let i=0
    for(const z of [tideBay.near,tideBay.far]){
      const p=camera.position
      const distance=Math.hypot(p.x-tideBay.x,p.z-z,Math.max(p.y-2,0))
      const lift=1-T.MathUtils.smootherstep(distance,4.63,11.46)
      gates.setMatrixAt(i++,m.makeTranslation(tideBay.x,3.083*lift,z))
    }
    gates.instanceMatrix.needsUpdate=true
  }
}

// Both labels wrap the curved body. The top and bottom sample a small
// rectangle of gold letterpress ink on the same sheet.
function products(scene,materials,uv,low){
  const kit=streetscape(low),f=kit.frame()
  const n=low?8:12
  const image=uv.sardine,u0=image[0],v0=image[1],w=image[2]-u0
  const point=(i,y)=>f.p(.147*Math.sin(tau*i/n),y,.147*Math.cos(tau*i/n))
  const sample=[u0,v0,u0,v0,u0,v0,u0,v0]
  for(let j=0;j<n;j++){
    const index=j%(n/2)
    const u=u0+w*index*2/n,v=u+w*2/n
    f.quad('trade',white,point(j,0),point(j+1,0),point(j+1,.178),point(j,.178),
      [u,v0,v,v0,v,v0+w,u,v0+w])
    const end=f.p(0,.178,0)
    f.quad('trade',white,point(j,.178),point(j+1,.178),end,end,sample)
  }
  const source=/** @type {T.Mesh} */(kit.finish('Night dispatch',materials).children[0])
  const count=low?7:11
  const tins=new T.InstancedMesh(source.geometry,materials.trade,count*2)
  tins.name='West Wharf / packing line'
  tins.boundingSphere=new T.Sphere(new T.Vector3(-91.5,1,20.455),9.739)
  tins.receiveShadow=true
  tins.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(tins)
  const m=new T.Matrix4()
  return seconds=>{
    let i=0
    for(const side of sides){
      for(let k=0;k<count;k++){
        const offset=9.27*((seconds*.117+k/count)%1-.5)
        const z=20.455+offset*side
        const x=-91.5+side*7.7+.192*Math.sin(k*2.313)
        const height=.968-.346*T.MathUtils.smoothstep(Math.abs(offset),3.76,4.34)
        m.makeRotationY(k*.6)
        m.setPosition(x,height,z)
        tins.setMatrixAt(i++,m)
      }
    }
    tins.instanceMatrix.needsUpdate=true
  }
}

export function machinery(scene,materials,uv,low){
  const gates=movingGates(scene,materials)
  const tins=products(scene,materials,uv,low)
  gates({position:new T.Vector3()})
  tins(0)
  return (time,camera)=>{
    gates(camera)
    tins(time)
  }
}
