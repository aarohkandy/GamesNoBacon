import { height as y } from '../../shared/cupola.js'
import { cyan,slate,zinc,tar,ice,deep,bronze,sides,amber,gilt } from './palette.js'
import { label } from './panels.js'

const turn=Math.PI*2
const polar=(t,r,z)=>[Math.cos(t)*r,Math.sin(t)*r,z]
function rim(f,r,h,z,color,kind,n){
  for(let i=0;i<n;i++)f.beam(polar(turn*i/n,r,z),polar(turn*(i+1)/n,r,z),h,color,kind,6)
}

// The bridge crosses in front of the oxygen plant. Exterior machinery is
// sealed behind the glass. Its hub and vanes rotate as one balanced impeller.
export function blower(scene,dock) {
  const x=-55.84,h=y+1.67,z=11.038
  const n=dock.low?18:36
  const f=dock.frame(x,z)
  dock.locate(x,z)
  f.box(0,h,-.207,10.65,5.97,.391,deep,'hull',true)
  for(const side of sides){
    f.box(4.998*side,h,.047,.393,6.371,.262,slate,'trim',true)
    f.box(5.017*side,h+.38,.183,.133,4.11,.048,ice,'light',true)
    f.plate(3.558*side,h,.017,2.426,3.717,.187,.218,slate)
    f.plate(3.558*side,h+.016,.207,2.121,3.081,.076,.115,deep)
    label(f,'oxygen',3.557*side,h+1.108,.285,1.846,.422,1.34)
    for(const j of [-1,0,1]){
      const u=3.557*side+.54*j
      f.box(u,h-.227,.31,.482,1.957,.037,bronze,'hull',true)
      f.box(u,h-.227,.34,.351,1.821,.042,tar,'trim',true)
      for(let i=0;i<5;i++){
        f.box(u,h+.473-.358*i,.38,.347,.049,.061,zinc,'trim',true)
        f.glow(u,h+.344-.358*i,.367,.198,.021,(i+j)%3?cyan:amber,1.35)
      }
    }
  }
  f.beam([0,h,.006],[0,h,.043],2.181,tar,'hull',n,true)
  for(let i=0;i<20;i++){
    const t=turn*i/20
    const [u,v]=polar(t,1.98,0)
    f.beam([u,h+v,.048],[u,h+v,.329],.097,slate,'trim',6,true)
    f.beam([u,h+v,.329],[u,h+v,.367],.058,gilt,'trim',6,true)
  }
  // A swept root and a shallow scoop keep the blades legible in silhouette.
  const turbine=dock.mechanism(scene,'Aphelion / port air plant',g=>{
    const count=dock.low?11:17
    for(let i=0;i<count;i++){
      const t=turn*i/count
      for(let j=0;j<3;j++){
        const a=t+.061*j*j,b=t+.061*(j+1)*(j+1)
        const r=.42+j*.443,s=r+.443
        g.surface([polar(a,r,.241),polar(b,s,.241),polar(b+.228,s,.138),polar(a+.228,r,.138)],
          j===1?zinc:slate,'trim')
        g.beam(polar(a,r,.241),polar(b,s,.241),.019,bronze,'trim',4)
      }
      g.beam(polar(t,.38,.188),polar(t,.49,.198),.036,gilt,'trim',5)
    }
    g.beam([0,0,.052],[0,0,.287],.427,deep,'hull',n,true)
    g.beam([0,0,.285],[0,0,.314],.284,slate,'trim',n,true)
    for(const s of sides)g.beam([s*.124,0,.317],[s*.223,0,.317],.029,ice,'light',4,true)
  })
  turbine.position.set(x,h,z)
  const shell=dock.mechanism(scene,'Aphelion / air plant housing',g=>{
    rim(g,2.082,.196,.171,slate,'hull',n)
    rim(g,1.872,.059,.251,gilt,'trim',n)
    rim(g,1.793,.032,.221,cyan,'light',n)
    rim(g,.517,.021,.294,amber,'light',n)
  })
  shell.position.copy(turbine.position)
  return time=>{turbine.rotation.z=-time*.728}
}
