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

// Both the rowers and the displaced water sample this exact arc. The
// spray also needs the shaft at adjacent times, without building a crew.
export function shaftPose(t,side,oar){
  const drive=t<.399
  const travel=drive ? t/.399 : (t-.399)/.601
  const arc=drive?smoothstep(travel,0,1):1-smoothstep(travel,0,1)
  const angle=T.MathUtils.degToRad(51.5-85.5*arc)
  const lift=drive?0:smoothstep(travel,0,.137)*(1-smoothstep(travel,.81,1))
  const feather=lift*Math.PI*.46
  const yaw=side*(Math.PI/2-angle)
  oar.set(Math.sin(yaw),-.152+.119*lift,Math.cos(yaw)).normalize()
  return feather
}

// Phase 0 is the catch. Legs open before the back. The handle leaves
// the ribs before the knees rise on the longer return to the catch.
export function sweep(phase,z,side){
  const t=phase%1
  const drive=t<.399
  const travel=drive ? t/.399 : (t-.399)/.601
  const slide= drive?smoothstep(travel,0,.693):1-smoothstep(travel,.416,.956)
  const tilt= drive?smoothstep(travel,.267,.912):1-smoothstep(travel,.083,.558)
  const oar=v()
  const feather=shaftPose(t,side,oar)
  const yaw=Math.atan2(oar.x,oar.z)
  const pin=v(side*rigger,pinHeight,z)
  const tip=pin.clone().addScaledVector(oar,2.62)
  const hips=v(0,.244,z+.526*slide+.014)
  // Work from the two grips back towards the shoulders. Let the back
  // open as the seat approaches its stop and the elbows begin to fold.
  const reach=drive?1-smoothstep(travel,.483,.793):smoothstep(travel,.314,.54)
  const swing=side*(.098-.445*tilt*(1-tilt)-.027*tilt)
  const chest=v()
  const hands=[pin.clone().addScaledVector(oar,-1.113),pin.clone().addScaledVector(oar,-.877)]
  const leanRest=-.371+.842*tilt-(drive?.134:.265)*Math.sin(travel*Math.PI)**2
  let lean=leanRest,twist=0
  for(let k=0;k<3;k++){
    const y=hips.y+.524*Math.cos(lean)
    const far=hands[0],near=hands[1]
    const back=far.z+Math.sqrt(.68**2-(far.x-swing+.17*side)**2-(far.y-y)**2)
    const front=near.z+Math.sqrt(.68**2-(near.x-swing-.17*side)**2-(near.y-y)**2)
    const lift=Math.asin(clamp((.5*(back+front)-hips.z)/.524,-.63,.45))
    twist=.5*(front-back)*reach
    lean=leanRest+(lift-leanRest)*reach
  }
  chest.set(swing,hips.y+.524*Math.cos(lean),hips.z+.524*Math.sin(lean))
  const head=chest.clone().add(v(-.011*side,.172,-.066))
  const limbs=[-1,1].map(s=>{
    const kneeBase=hips.clone().add(v(.086*s,0,0))
    const foot=v(.099*s,.165,z-.326)
    const knee=joint(kneeBase,foot,.448,.433,v(.055*s,1,0))
    const shoulder=chest.clone().add(v(.17*s,0,twist*s*side))
    const hand=hands[s===side?1:0]
    const elbow=joint(shoulder,hand,.335,.356,v(1.26*s,.52-.69*tilt,1.18))
    return {kneeBase,knee,foot,shoulder,elbow,hand}
  })
  return {hips,chest,head,limbs,pin,tip,oar,yaw,feather,drive}
}
