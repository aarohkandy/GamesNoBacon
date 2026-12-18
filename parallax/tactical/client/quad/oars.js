import * as T from 'three'
import { athlete } from './oars-athlete.js'
import { kitMesh } from './oars-mesh.js'
import { sweep,shaftPose } from './sweep.js'
import { thwarts,rigger,pinHeight } from './rowing-shell.js'

const v=(x,y,z)=>new T.Vector3(x,y,z)
const up=v(0,1,0)
const offset=(a,x,y,z)=>a.clone().add(v(x,y,z))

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

function batch(group,geo,n,material){
  const mesh=new T.InstancedMesh(geo,material,n)
  mesh.boundingSphere=new T.Sphere(v(0,.7,0),9.1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const color=new T.Color(), m=new T.Matrix4(), unit=new T.Quaternion()
  let count=0,paint=true
  group.add(mesh)
  return {
    add(point,x,y,z,tint,q=unit){
      m.compose(point,q,v(x,y,z))
      mesh.setMatrixAt(count,m)
      if(paint)mesh.setColorAt(count,color.setHex(tint))
      count++
    },
    flush(){
      mesh.count=count
      mesh.instanceMatrix.needsUpdate=true
      paint=false
      count=0
    }
  }
}

export function crew(group,palette,low){
  const m=kitMesh(palette,low)
  const rowers=thwarts.map((_,i)=>athlete(m,palette,i))
  group.add(m.finish())
  const lacquer=new T.MeshStandardMaterial({metalness:.22,roughness:.32})
  const rods=batch(group,new T.CylinderGeometry(1,1,1,low?5:9),72,lacquer)
  const flat=batch(group,new T.BoxGeometry(),64,lacquer)
  const delta=v(),pivot=v(),q=new T.Quaternion()
  const segment=(layer,a,b,x,r,color)=>{
    const length=delta.copy(b).sub(a).length()
    pivot.copy(a).lerp(b,.5)
    q.setFromUnitVectors(up,delta.normalize())
    layer.add(pivot,x,length,r,color,q)
  }
  function blade(p){
    const {pin,oar,feather}=p
    const at=distance=>pin.clone().addScaledVector(oar,distance)
    segment(rods,at(-1.166),at(-.836),.024,.024,0xa25e31)
    segment(rods,at(-.84),at(2.176),.025,.025,0x272832)
    segment(rods,at(-.313),at(.227),.035,.035,0xeeae35)
    segment(rods,at(-.069),at(-.015),.049,.049,0x1c2331)
    bladeWidth(oar,feather,width)
    normal.crossVectors(width,oar)
    q.setFromRotationMatrix(plane.makeBasis(normal,width,oar))
    flat.add(at(2.28),.027,.19,.342,palette.blade,q)
    flat.add(at(2.45),.029,.208,.064,palette.trim,q)
    flat.add(at(2.553),.026,.218,.175,palette.blade,q)
  }
  return phase=>{
    for(const [i,{z,side}] of thwarts.entries()){
      const t=strokeAt(phase,i)
      const p=sweep(t,z,side)
      rowers[i](p,t)
      flat.add(offset(p.hips,0,-.066,0),.27,.042,.208,0x22232a)
      blade(p)
    }
    for(const set of [rods,flat])set.flush()
  }
}
