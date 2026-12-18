import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Cover, measure } from './geometry'

type Grip=ReturnType<typeof measure>['grip']
const forward=new T.Vector3(0,0,-1)
const up=new T.Vector3(0,1,0)
const orange=0xff5a19, ink=0x202932, light=0xf6f2e8

// A two-point optical trainer. No trigger, opponent or match logic.
export function createTrainer(scene:T.Scene,cover:Cover){
  const handle=new T.Group(),rail=new T.Group()
  scene.add(handle,rail)
  const materials=new Map<number,T.Material>()
  function part(parent:T.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,r=.006){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.48,metalness:.26}))
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),materials.get(color))
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  part(handle,ink,0,.015,0,.046,.161,.05).rotation.x=-.14
  part(handle,light,0,.08,0,.068,.068,.16)
  part(handle,ink,0,.119,0,.031,.015,.125)
  for(let i=-3;i<4;i++)part(handle,ink,0,.13,i*.017,.038,.012,.008,.001)
  part(handle,orange,0,.081,.081,.047,.024,.004,.002)
  part(rail,ink,0,.068,-.5,.05,.05,1)
  part(rail,orange,0,.063,-.68,.057,.066,.45)
  part(rail,ink,0,.077,-.94,.065,.08,.11)
  part(rail,light,0,.096,-.45,.052,.02,.69)
  for(let i=0;i<6;i++)part(rail,ink,0,.067,-.52-i*.052,.061,.036,.021,.002)
  part(rail,orange,0,.08,-.996,.04,.04,.018,.01)

  const line=new T.Mesh(new T.CylinderGeometry(.003,.004,1,6),
    new T.MeshBasicMaterial({color:0xff3914,transparent:true,opacity:.8,depthWrite:false}))
  const dot=new T.Mesh(new T.SphereGeometry(.03,20,12),new T.MeshBasicMaterial({color:0xff4311}))
  line.frustumCulled=false
  scene.add(dot,line)

  // High-contrast discs give the beam a verifiable point in space.
  const targets=[[-.86,1.43,-4],[2.4,1.65,-4.4],[-3.3,1.6,1],[1.14,1.24,-12.5]].map(([x,y,z])=>{
    const post=new T.Group()
    post.position.set(x,y,z)
    scene.add(post)
    part(post,ink,0,-y/2,-.06,.035,y,.052)
    part(post,ink,0,-y+.035,0,.44,.075,.36)
    const face=new T.Mesh(new T.CylinderGeometry(.31,.31,.064,56),new T.MeshStandardMaterial({color:ink}))
    face.rotation.x=Math.PI/2
    face.castShadow=true
    post.add(face)
    const center=new T.MeshBasicMaterial({color:orange})
    for(const [i,r] of [.283,.23,.19,.128,.066].entries()){
      const ring=new T.Mesh(new T.CircleGeometry(r,64),i===4?center:new T.MeshStandardMaterial({color:i%2?ink:light}))
      ring.position.z=.034+i*.001
      post.add(ring)
    }
    return {x,y,z:z+.04,center}
  })

  function render(grip:Grip,base:T.Vector3,origin:T.Vector3,rotation:T.Quaternion){
    handle.visible=rail.visible=line.visible=dot.visible=false
    for(const {center} of targets)center.color.setHex(orange)
    if(!grip)return 'Free hands'
    const axis=grip.axis.clone().applyQuaternion(rotation)
    const rear=grip.rear.clone().applyQuaternion(rotation).add(origin)
    const length=grip.rear.distanceTo(grip.front)+.19
    const emitter=rear.clone().addScaledVector(axis,length)
    const q=new T.Quaternion().setFromUnitVectors(forward,axis)
    emitter.add(new T.Vector3(0,.08,0).applyQuaternion(q))
    const contact=cover.clip(rear,emitter,.035)
    const obstructed=cover.clip(base,rear,.04).distanceTo(rear)>.01 || contact.distanceTo(emitter)>.01
    handle.visible=rail.visible=true
    handle.position.copy(rear)
    rail.position.copy(rear)
    handle.quaternion.copy(q)
    rail.quaternion.copy(q)
    // Keep the grip visible against a wall. The beam must never start
    // beyond cover, including when the camera peeks out ahead of the hands.
    rail.scale.z=obstructed?Math.min(length,rear.distanceTo(contact)):length
    if(obstructed)return 'Behind cover'
    let lengthRay=cover.distance(emitter,axis,21)
    if(axis.y<0)lengthRay=Math.min(lengthRay,-emitter.y/axis.y)
    let active
    for(const target of targets){
      const t=(target.z-emitter.z)/axis.z
      if(t>0 && t<lengthRay){
        const hit=emitter.clone().addScaledVector(axis,t)
        if(Math.hypot(hit.x-target.x,hit.y-target.y)<.31){
          active=target
          lengthRay=t
        }
      }
    }
    if(active)active.center.color.setHex(0x53ffd0)
    if(lengthRay<=0)return 'Behind cover'
    line.visible=true
    line.position.copy(emitter).addScaledVector(axis,lengthRay*.5)
    line.scale.y=lengthRay
    line.quaternion.setFromUnitVectors(up,axis)
    dot.visible=lengthRay<21
    dot.position.copy(emitter).addScaledVector(axis,lengthRay)
    return active?'On target':'Two-hand grip'
  }
  return render
}
