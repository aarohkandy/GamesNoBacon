import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// The projection of the spoon's lower edge changes as it rolls flat on
// recovery. Water can drain from that edge for a few tenths of a second.
// Sample it at the actual release time of each successive parcel.
function fromLip(state,along,age,lift,out){
  const {waterHeight,axis,across,heave,x,z,dx,dz,cosine:c,sine:s}=state
  const edge=-.105
  const h=waterHeight+along*axis.y+edge*across.y
  const vx=(across.x*c+across.z*s)*edge
  const vz=(across.z*c-across.x*s)*edge
  out.set(x+along*dx+vx,h+age*(lift-4.905*age)-heave,z+along*dz+vz+age*2.89)
}

export function strandCounts(low){
  const threads=low?3:6,steps=low?3:5,crests=low?6:11,stations=low?12:27
  return {threads,steps,crests,stations,limit:8*(threads*steps+crests)+2*stations}
}

export function strands(trace,lane,counts,line){
  const rand=seeded(2791+lane)
  const prev=new T.Vector3(),curr=new T.Vector3()
  const {threads:count,steps,crests:n,stations}=counts
  const threads=Array.from({length:8},()=>Array.from({length:count},(_,i)=>({
    start:.401+.021*rand(),length:.132+.098*rand(),
    along:.418*((i+rand())/count-.49),r:.004+.008*rand(),lift:.105+.36*rand()
  })))
  function drain(seat){
    for(const {start,length,along,r,lift} of threads[seat]){
      const elapsed=trace.ageOf(seat,start)
      if(elapsed>length+.181)continue
      const first=Math.max(0,elapsed-length)
      const last=Math.min(elapsed,.248)
      for(let i=0;i<=steps;i++){
        const t=i/steps,age=first+(last-first)*t
        const pose=trace.sample(seat,age)
        fromLip(pose,along,age,lift,curr)
        const stop=curr.y< -pose.heave
        if(i>0&&prev.y> -pose.heave){
          if(stop)curr.lerp(prev,(-pose.heave-curr.y)/(prev.y-curr.y))
          line(prev,curr,r*(1-.55*t),.53*(1-t*.61))
        }
        if(stop&&i>0)break
        prev.copy(curr)
      }
    }
  }
  // A fractured ridge sits on the pressure side only while submerged.
  function crest(seat){
    const {x,z,dx,dz,side,depth,phase,heave}=trace.sample(seat,0)
    const wet=T.MathUtils.smoothstep(depth,0,.108)
    if(wet<=0)return
    const speed=phase*129.83+seat*29.1
    for(let k=0;k<=n;k++){
      const u=k/n-.5
      const rise=Math.sin(4.68*k+speed)+.62*Math.cos(2.38*k-speed*.76)
      const h=wet*(.029+.016*rise)*(1-1.91*u*u)
      const deflect=side*(.038+h*.421)
      curr.set(x+dx*.488*u+dz*deflect,h-heave,z+dz*.488*u-dx*deflect)
      if(k>0)line(prev,curr,.011+.017*wet,.38*wet)
      prev.copy(curr)
    }
  }
  // A narrow wet ridge climbs the curved bow above the mean waterline.
  // Use the stem section before the sheet peels away into the first wave.
  function cutwater(side){
    const {phase,heave}=trace.state
    const flow=phase*19.2+side*.67
    for(let i=0;i<=stations;i++){
      const t=i/stations,d=.026+1.934*t*(.63+.37*t),z=8.38-d
      const a=z*z/(8.38*8.38),b=a**4
      const width=.343*(1-.27*a-.704*b)
      const flutter=Math.sin(18.8*d-flow)+.55*Math.cos(38.3*d-flow*1.71)
      const crest=(1-.82*t)*Math.min(1,5*d)*(.047+.014*flutter)
      const peel=.017+.028*d+.045*d*d+.14*crest
      curr.set(side*(width*(.912-.208*b)+peel),crest-heave,z)
      if(i>0){
        const light=(.31+.164*flutter)*(1-.85*t)
        line(prev,curr,.012+.167*crest,light)
      }
      prev.copy(curr)
    }
  }
  return ()=>{
    cutwater(-1)
    cutwater(1)
    for(let seat=0;seat<8;seat++){
      crest(seat)
      drain(seat)
    }
  }
}
