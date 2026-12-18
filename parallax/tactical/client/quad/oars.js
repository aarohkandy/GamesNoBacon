import * as T from 'three'
import { athlete } from './oars-athlete.js'
import { kitMesh } from './oars-mesh.js'
import { sweepOar } from './oars-spoon.js'
import { sweep,shaftPose } from './sweep.js'
import { thwarts,rigger,pinHeight } from './rowing-shell.js'

const v=(x,y,z)=>new T.Vector3(x,y,z)
const up=v(0,1,0)

export const strokeOffset=i=>.004*Math.sin(i*1.2)
const strokeAt=(phase,i)=>(phase+strokeOffset(i)+1)%1
const turn=new T.Quaternion(), plane=new T.Matrix4(), normal=v(), width=v()

function bladeWidth(oar,feather,across){
  return across.copy(up).addScaledVector(oar,-oar.y).normalize()
    .applyQuaternion(turn.setFromAxisAngle(oar,feather))
}

// All three outputs use shell-local coordinates. Sample the submerged
// centre of pressure midway along the spoon and return the drive flag.
export function bladePose(phase,index,centre,axis,across){
  const {z,side}=thwarts[index]
  const t=strokeAt(phase,index)
  const feather=shaftPose(t,side,axis)
  centre.set(side*rigger,pinHeight,z).addScaledVector(axis,2.38)
  bladeWidth(axis,feather,across)
  return t<.399
}

function batch(group,geometry,material,name){
  const mesh=new T.InstancedMesh(geometry,material,thwarts.length)
  mesh.name=name
  mesh.boundingSphere=new T.Sphere(v(0,.7,0),8.1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.castShadow=true
  mesh.receiveShadow=true
  group.add(mesh)
  return mesh
}

export function crew(group,palette,low){
  const m=kitMesh(palette,low)
  const rowers=thwarts.map((_,i)=>athlete(m,palette,i))
  group.add(m.finish())
  const spoons=batch(group,sweepOar(palette,low),new T.MeshStandardMaterial({
    metalness:.21,roughness:.28,vertexColors:true,
  }),'UW / sweep oars')
  const seats=batch(group,new T.BoxGeometry(.255,.036,.215),
    new T.MeshStandardMaterial({color:0x24252c,roughness:.62}),'UW / sliding seats')
  return phase=>{
    for(const [i,{z,side}] of thwarts.entries()){
      const t=strokeAt(phase,i)
      const p=sweep(t,z,side)
      rowers[i](p,t)
      seats.setMatrixAt(i,plane.makeTranslation(p.hips.x,p.hips.y-.066,p.hips.z))
      // Rotate the concave face towards the stern on both banks.
      bladeWidth(p.oar,p.feather,width).multiplyScalar(side)
      normal.crossVectors(width,p.oar)
      spoons.setMatrixAt(i,plane.makeBasis(normal,width,p.oar).setPosition(p.pin))
    }
    seats.instanceMatrix.needsUpdate=true
    spoons.instanceMatrix.needsUpdate=true
  }
}
