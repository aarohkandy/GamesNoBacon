import * as T from 'three'
import { bladePose,strokeOffset } from './oars.js'
import { thwarts } from './rowing-shell.js'

const turn=Math.PI*2
const impact=[.961,.211,.405]

// Evaluate a parcel in the moving boat's coordinates. At the catch it
// shares the blade's exact position. After release it stays in lake space
// as the shell accelerates away, even around the bends at either end.
export function strokeTrace(lane,pace){
  const rate=lane?.523:.512
  const centre=new T.Vector3(),axis=new T.Vector3(),across=new T.Vector3()
  const state={
    centre,axis,across,rate,phase:0,travelled:0,heave:0,waterHeight:0,side:0,
    u:0,v:0,sine:0,cosine:1,age:0,depth:0,
    x:0,z:0,dx:0,dz:0
  }
  let originX=0,originZ=0,right=1,ahead=0,angle=0,oscillation=0
  function begin(phase,travelled){
    state.phase=phase
    state.travelled=travelled
    state.heave=.012*Math.sin(phase*turn+.82)
    const current=travelled/136-.513-lane*.038
    angle=Math.atan2(136*Math.cos(current),-26*Math.sin(current))
    originX=136*Math.sin(current)
    originZ=-146.9-lane*8.72-26*(1-Math.cos(current))
    right=Math.cos(angle);ahead=Math.sin(angle)
    oscillation=.136*Math.sin(phase*turn)
  }
  function past(seconds){
    const phase=state.phase-seconds*rate
    const d=state.travelled-pace*seconds+oscillation-.136*Math.sin(phase*turn)
    const curve=d/136-.513-lane*.038
    const s=Math.sin(curve),c=Math.cos(curve)
    const dx=136*s-originX,dz=-146.9-lane*8.72-26*(1-c)-originZ
    state.u=right*dx-ahead*dz
    state.v=ahead*dx+right*dz
    const diff=Math.atan2(136*c,-26*s)-angle
    state.sine=Math.sin(diff)
    state.cosine=Math.cos(diff)
  }
  function ageOf(seat,event){
    const cycles=state.phase+strokeOffset(seat)-event
    return (cycles-Math.floor(cycles))/rate
  }
  function sample(seat,age){
    const phase=state.phase-age*rate
    bladePose(phase,seat,centre,axis,across)
    if(age>0)past(age)
    else{
      state.u=state.v=state.sine=0
      state.cosine=1
    }
    const {u,v,cosine:c,sine:s}=state
    state.x=centre.x*c+centre.z*s+u
    state.z=centre.z*c-centre.x*s+v
    state.dx=axis.x*c+axis.z*s
    state.dz=axis.z*c-axis.x*s
    state.side=thwarts[seat].side
    state.age=age
    state.waterHeight=centre.y+.012*Math.sin(phase*turn+.82)
    state.depth=.109*Math.abs(across.y)+.24*Math.abs(axis.y)-state.waterHeight
    return state
  }

  // Keep one row per event. The GPU uses the station spacing to pick
  // just the nearest blade on the correct side for each fragment.
  function write(uniforms,time,boat){
    const base=lane*4
    const {wakeCourse,wakeRun,wakeBlades}=uniforms
    const path=wakeCourse.value,travel=wakeRun.value,packets=wakeBlades.value
    path[base]=boat.position.x;path[base+1]=boat.position.z
    path[base+2]=ahead;path[base+3]=right
    travel[base]=time
    travel[base+1]=state.travelled
    travel[base+2]=pace-.136*rate*turn*Math.cos(state.phase*turn)
    travel[base+3]=1
    for(let seat=0;seat<8;seat++){
      for(let k=0;k<4;k++){
        const i=(32*lane+8*k+seat)*4
        const age=k===0?0:ageOf(seat,impact[k-1])
        const {x,z,dx,dz,depth,side}=sample(seat,age)
        packets[i]=x+(k===0?0:side*.066*age)
        packets[i+1]=z-(k===0?0:.27*(1-Math.exp(-age*2.37)))
        packets[i+2]=k===0?T.MathUtils.smoothstep(depth,0,.121):age
        packets[i+3]=Math.atan2(dx,dz)
      }
    }
  }
  return {begin,past,ageOf,sample,write,state}
}
