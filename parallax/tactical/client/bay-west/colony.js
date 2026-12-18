import * as T from 'three'
import { colonyAtlas } from './pelage.js'
import { colonyMesh } from './colony-mesh.js'
import { floats,occupants,pontoon,swimPath } from './floats.js'
import { seaLion } from './sea-lion.js'

const hides=[0x624937,0x805d47,0xb08b62,0x735345]
const turn=new T.Matrix4(),angle=new T.Euler(0,0,0,'YXZ')
const pivot=new T.Vector3(),radius=new T.Vector3()

function rig(mesh,spec,low,index){
  const [x,z,yaw,size,coat,awake]=spec
  const part=mesh.part()
  part.head=new T.Matrix4()
  seaLion(mesh,awake,hides[coat],low,coat<2)
  const local=new T.Matrix4().makeRotationY(yaw)
  local.scale(new T.Vector3(size,size,size)).setPosition(x,0,z)
  return {part,local,yaw,awake,phase:index*2.378}
}

// Rotate around the root of the neck. A wash of motion travels from the
// shoulders into the head as a visitor approaches the edge of the pier.
function nod(part,awake,yaw,pitch,roll){
  pivot.set(0,awake?.553:.253,awake?.244:.52)
  turn.makeRotationFromEuler(angle.set(-pitch,yaw,roll))
  radius.copy(pivot).applyMatrix4(turn)
  turn.setPosition(radius.sub(pivot).negate())
  part.head.multiplyMatrices(part.base,turn)
}

function glance(animal,board,p,time){
  const {part,local,phase,awake}=animal
  part.base.multiplyMatrices(board,local)
  const m=part.base.elements
  const dx=p.x-m[12],dz=p.z-m[14],dy=p.y-m[13]
  const distance=Math.hypot(dx,dz,dy)
  const interest=awake?1-T.MathUtils.smoothstep(distance,4.7,13):0
  const relative=Math.atan2(dx,dz)-animal.yaw
  const target=Math.atan2(Math.sin(relative),Math.max(0,Math.cos(relative))+.28)
  // Breathe through the rib cage. Scale around the waterline so a
  // resting animal keeps its weight on the boards.
  const breath=1+.017*Math.sin(phase*2+time*1.82)+.005*Math.cos(phase+time*1.12)
  m[0]*=.75+.25*breath
  m[2]*=.75+.25*breath
  m[5]*=breath
  const sway=phase+time*(.48+.078*Math.sin(phase))
  const air=Math.sin(time*1.82+phase*2)
  const idle=awake?.281*Math.sin(sway)+.132*Math.sin(sway*2.9):.149*Math.cos(sway)
  const pitch=awake?.084+.125*Math.cos(sway*.76)+air*.021:.013+.026*air
  const sight=Math.atan2(dy-1.05,Math.hypot(dx,dz))
  nod(part,awake,
    T.MathUtils.lerp(idle,target*.748,interest),
    T.MathUtils.lerp(pitch,Math.min(.396,Math.max(-.12,sight))+.017*air,interest),
    (awake?.107:.032)*Math.sin(sway*1.36))
}

const track=new T.Vector4()
function swim(part,time){
  const dive=swimPath(time,track)
  const {x,y:z,z:h,w:heading}=track
  part.base.makeRotationFromEuler(angle.set(-.12+Math.sin(time*2.3)*.026,heading,.075*Math.sin(time*3.1)))
  part.base.setPosition(x,h,z)
  nod(part,false,Math.sin(time*.971)*.13,.278-.431*dive,.018)
}

export function seaLions(scene,low){
  const mesh=colonyMesh()
  let phase=0
  const moorings=floats.map(([x,z],i)=>{
    const {base}=mesh.part()
    pontoon(mesh,i,low)
    const animals=occupants[i].map(spec=>rig(mesh,spec,low,phase++))
    return {x,z,base,animals}
  })
  const swimmer=rig(mesh,[0,0,0,1,0,0],low,phase)
  const pose=mesh.finish(scene,colonyAtlas(occupants,low))
  function update(time,p){
    for(const {x,z,base,animals} of moorings){
      const pass=time*1.332+x*.238+z*.317
      const swell=time*.823-z*.368
      base.makeRotationFromEuler(angle.set(.021*Math.cos(pass),.036*Math.sin(swell),.017*Math.sin(pass*.89)))
      base.setPosition(x,-.812+.056*Math.sin(pass)+.021*Math.cos(swell),z)
      for(const animal of animals)glance(animal,base,p,time)
    }
    swim(swimmer.part,time)
    pose()
  }
  let previous=-100
  update(0,new T.Vector3())
  return (time,camera)=>{
    const p=camera.position
    const distance=Math.hypot(p.x+126,p.z,p.y)
    if(distance>107||distance>49&&Math.abs(time-previous)<.079)return
    previous=time
    update(time,p)
  }
}
