import * as T from 'three'
import { rigger,pinHeight } from './rowing-shell.js'

const {clamp,smoothstep}=T.MathUtils
const v=(x,y,z)=>new T.Vector3(x,y,z)

// Place the joint on the intersection of two spheres. A pole selects
// the side of the chain so a knee always folds up, an elbow back and out.
function joint(a,b,upper,lower,pole) {
  const axis=b.clone().sub(a)
  const d=clamp(axis.length(),.01,upper+lower)
  axis.normalize()
  const x=(upper*upper-lower*lower+d*d)/(2*d)
  const y=Math.sqrt(Math.max(0,upper*upper-x*x))
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  return a.clone().addScaledVector(axis,x).addScaledVector(pole,y)
}

// Phase 0 is the catch. Legs open before the back. The handle leaves
// the ribs before the knees rise on the longer return to the catch.
export function sweep(phase,z,side){
  const t=phase%1
  const drive=t<.399
  const travel=drive ? t/.399 : (t-.399)/.601
  const arc=drive?smoothstep(travel,0,1):1-smoothstep(travel,0,1)
  const slide= drive?smoothstep(travel,-.038,.833):1-smoothstep(travel,.194,.958)
  const tilt= drive?smoothstep(travel,.276,.946):1-smoothstep(travel,.084,.78)
  const angle=T.MathUtils.degToRad(51.5-85.5*arc)
  const lift=drive?0:smoothstep(travel,0,.137)*(1-smoothstep(travel,.81,1))
  const feather=lift*Math.PI*.46
  const yaw=side*(Math.PI/2-angle)
  const oar=v(Math.sin(yaw),-.152+.119*lift,Math.cos(yaw)).normalize()
  const pin=v(side*rigger,pinHeight,z)
  const tip=pin.clone().addScaledVector(oar,2.62)
  const hips=v(0,.244,z+.509*slide-.055)
  const lean=-.489+.881*tilt
  const chest=hips.clone().add(v(side*.055*(1-tilt),.524*Math.cos(lean),.524*Math.sin(lean)))
  const head=chest.clone().add(v(0,.201,-.075))
  const limbs=[-1,1].map(s=>{
    const kneeBase=hips.clone().add(v(.086*s,0,0))
    const foot=v(.099*s,.165,z-.326)
    const knee=joint(kneeBase,foot,.448,.433,v(.115*s,1,0))
    const shoulder=chest.clone().add(v(.182*s,0,.045*s*side*(1-tilt)))
    const hand=pin.clone().addScaledVector(oar,s===side?-.877:-1.113)
    const elbow=joint(shoulder,hand,.335,.356,v(.52*s,-.71,.9))
    return {kneeBase,knee,foot,shoulder,elbow,hand}
  })
  return {hips,chest,head,limbs,pin,tip,oar,yaw,feather,drive}
}
