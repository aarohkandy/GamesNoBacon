import * as T from 'three'
import { emergency,hatch } from '../shared/cape-explore.js'

const tar=0x111820,coal=0x23303a,zinc=0x9fa8ac,steel=0x627782,cream=0xe1d7bd
const orange=0xd06025,rust=0x993827,amber=0xff9d3e,ice=0xdff4ff
const sides=[-1,1]

// A transparent, human-height section keeps the survey line of sight true
// even before the approaching player has woken the pair of blast doors.
function leaf(face) {
  const w=hatch-.007
  for(const s of sides) {
    face.box(s*(w/2-.046),1.365,0,.095,2.73,.108,coal,'trim',true)
    face.box(s*(w/2-.046),1.365,.071,.042,2.71,.043,zinc,'trim',true)
    face.glow(s*(w/2-.047),1.872,.102,.019,.38,ice)
  }
  face.box(0,.329,0,w,.66,.122,steel,'hull',true)
  face.box(0,2.494,0,w,.498,.122,steel,'hull',true)
  face.panel(0,1.438,0,w-.084,1.647,cream,'crystal')
  face.plate(0,.378,.069,w-.156,.452,.047,.083,rust)
  face.plate(0,2.485,.069,w-.156,.356,.047,.071,coal)
  face.decal('warning',0,.363,.119,w-.232,.157)
  face.decal('id7',0,2.469,.119,w-.283,.178)
  face.box(0,.839,.041,w,.081,.047,zinc,'trim',true)
  for(let i=-3;i<=3;i++)face.glow(i*.102,.846,.072,.049,.009,ice)
  face.glow(0,2.202,.058,w-.19,.022,ice)
}

function lockFrame(dock,b) {
  const {x,z,w,d,h}=b,f=dock.frame(x,z)
  const arch=(w-2*hatch)/2
  f.box(0,3.304,0,w,1.152,d,coal,'hull',true)
  f.box(0,h-.13,0,w,.256,d,tar,'hull',true)
  for(const s of sides){
    const u=s*(w/2-arch*.5)
    f.box(u,1.712,0,arch,3.424,d,steel,'hull',true)
    f.box(u,.221,0,arch,.442,d,coal,'hull',true)
    // In the pressure chamber, double gaskets flank two status displays.
    const inner=dock.frame(s*hatch,z,-s,0)
    inner.plate(0,1.383,0,2.274,2.611,.072,.167,coal,'hull',1)
    inner.decal('monitor0',0,1.623,.079,1.479,.394)
    inner.decal('hold',0,2.185,.079,1.613,.387)
    inner.glow(0,1.133,.078,1.74,.044,ice)
    for(const side of sides){
      inner.box(side*1.067,1.341,.079,.082,2.566,.053,zinc,'trim')
      inner.box(side*.982,.503,.096,.041,.552,.034,orange,'trim')
    }
    const face=dock.frame(x,z+s*d/2,0,s)
    for(const dir of sides){
      const u=dir*(w/2-arch*.5)
      face.plate(u,1.588,-.016,arch-.018,3.207,.127,.153,rust,'hull',3)
      face.plate(u,1.59,.113,arch-.112,2.926,.079,.176,coal)
      face.plate(u,1.502,.196,.633,2.187,.019,.063,steel)
      face.decal('monitor2',u,2.162,.218,.574,.181)
      face.box(u,1.108,.226,.212,.998,.064,tar,'trim')
      face.glow(u,1.123,.262,.089,.757,amber)
      face.box(dir*(hatch+.036),1.372,.06,.061,2.749,.183,zinc,'trim',true)
      for(const y of [.483,1.728,2.434])face.panel(u,y,.222,.264,.039,tar)
      if(!dock.low)for(let i=0;i<5;i++)face.box(u+dir*.34,.588+i*.458,.189,.067,.143,.038,steel,'trim')
    }
    face.plate(0,3.328,.014,3.486,.889,.117,.112,steel)
    face.plate(0,3.333,.132,2.891,.742,.078,.126,tar)
    face.decal('emergency',0,3.339,.216,2.667,.623,cream,1.49)
    face.box(0,3.781,.154,2.814,.096,.222,tar,'trim',true)
    face.glow(0,3.781,.276,2.441,.032,ice)
    const flank=dock.frame(x+s*w*.5,z,s,0)
    flank.plate(0,h*.49,-.083,d-.049,3.491,.147,.193,steel)
    flank.plate(0,1.829,.058,d-.41,2.914,.067,.189,coal,'hull',2)
    flank.decal('fire',0,2.817,.131,1.621,.412)
    for(let j=0;j<6;j++)flank.box(0,.691+.261*j,.153,2.21,.059,.117,zinc,'trim')
    flank.decal('monitor0',0,2.361,.131,1.571,.378)
  }
  for(let i=-1;i<=1;i++){
    f.box(0,2.724,i*.538,1.527,.051,.262,tar,'trim',true)
    f.box(0,2.691,i*.538,1.282,.021,.198,ice,'light',true)
  }
}

export function pressureDoors(dock,scene){
  dock.locate(emergency.x,emergency.z)
  lockFrame(dock,emergency)
  const first=dock.mechanism(scene,'Aphelion / pressure leaf',leaf)
  const lamps=new T.MeshBasicMaterial({vertexColors:true})
  for(const child of first.children)if(child.name.endsWith('/ light'))child.material=lamps
  const leaves=[]
  for(const s of sides)for(const side of sides){
    const root=leaves.length===0?first:first.clone()
    if(root!==first)scene.add(root)
    root.position.set(s*hatch/2,0,emergency.z+side*(emergency.d/2-.148))
    root.rotation.y=side<0?Math.PI:0
    leaves.push({root,s})
  }
  const sealed=new T.Color(0xff4314),open=new T.Color(0x60ffb3)
  // The chase camera can trail by 3.35 m. Give it the same clear volume
  // as first person and leave a further 2.35 m to either sliding panel.
  return camera=>{
    const p=camera.position
    const range=Math.hypot(p.x-emergency.x,p.z-emergency.z)
    const access=1-T.MathUtils.smoothstep(range,7.2,11.3)
    for(const {root,s} of leaves)root.position.x=s*(hatch*.5+access*(hatch+.019))
    lamps.color.lerpColors(sealed,open,access)
  }
}
