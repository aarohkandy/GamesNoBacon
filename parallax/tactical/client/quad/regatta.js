import { spray } from './spray-drops.js'
import { strokeTrace } from './spray-motion.js'
import { wakeUniforms } from './wake-field.js'
import { streetscape } from '../metro-kit.js'
import { hull, landing, shellEnamel } from './rowing-shell.js'
import { crew } from './oars.js'

const tau=Math.PI*2
const schools=[
  {top:0x42245f,trim:0xffc654,blade:0x502174,shell:0xf9d548,pace:4.82},
  {top:0xe4ddd1,trim:0x173f61,blade:0xf9e9c2,shell:0x1c4967,pace:4.68}
]

export function racingEight(low,palette=schools[0]) {
  const kit=streetscape(low)
  const lane=palette===schools[1]?1:0
  hull(kit.frame(),palette.shell,low,palette.trim,lane)
  const enamel=shellEnamel(low)
  const boat=kit.finish('UW / rowing eight',{enamel})
  const row=crew(boat,palette,low)
  const pace=palette.pace??schools[0].pace
  const trace=strokeTrace(lane,pace)
  const droplets=spray(boat,trace,lane,pace,low)
  const update=(stroke,metres,uniforms=null)=>{
    row(stroke)
    trace.begin(stroke,metres)
    droplets(uniforms)
    if(uniforms)trace.write(uniforms,stroke/trace.state.rate,boat)
  }
  update(0,0)
  return {boat,update}
}

// Two parallel lanes clear the very end of the lookout. Turns happen far
// offshore. A first trip down the pier catches the near crew approaching.
export function regatta(group,low){
  const field=schools.map((palette,i)=>{
    const shell=racingEight(low,palette)
    group.add(shell.boat)
    return {...shell,pace:palette.pace,i}
  })
  let previous=0,local=0
  return (time,camera,reduced)=>{
    const dt=Math.max(0,Math.min(.2,time-previous))
    previous=time
    const watching=camera.position.z< -81
    if(watching)local+=dt
    let root=group
    while(root.parent)root=root.parent
    const state=wakeUniforms(root)
    for(const {boat,update,pace,i} of field){
      const phase=local*(i?.523:.512)+i*.142
      const travelled=local*pace-.136*Math.sin(phase*tau)
      const turn=travelled/136-.513-i*.038
      const x=Math.sin(turn)*136
      const z=-146.9-i*8.72-26*(1-Math.cos(turn))
      const y=landing+.012*Math.sin(phase*tau+.82)
      boat.position.set(x,y,z)
      boat.rotation.y=Math.atan2(136*Math.cos(turn),-26*Math.sin(turn))
      boat.visible=watching&&Math.hypot(camera.position.x-x,camera.position.z-z)<(reduced?67:105)
      if(boat.visible)update(phase,travelled,state)
      else state.wakeRun.value[4*i+3]=0
    }
  }
}
