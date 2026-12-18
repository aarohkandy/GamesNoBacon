import { telescopeView } from './orbital-scope.js'
import { pressureDoors } from './orbital-airlock.js'
import { launchSystems } from '../shared/cape-explore.js'

const tar=0x111820,coal=0x23303a,steel=0x627782,zinc=0x9fa8ac,cream=0xe1d7bd
const brass=0xab6b32,orange=0xd06025,amber=0xff9d3e
const blue=0x65cbff,green=0x3fefd0,navy=0x244655
const sides=[-1,1]

function cell(dock,b) {
  const {x,h,z,w,d}=b,pump=b.role==='pump'
  const f=dock.frame(x,z),sign=Math.sign(x)
  f.box(0,.151,0,w,.3,d,tar,'hull',true)
  f.box(0,.28,0,w-.08,.263,d-.052,steel,'hull',true)
  f.box(0,h*.5,0,w-.36,h-.13,d-.26,coal,'hull',true)
  for(const side of sides){
    const face=dock.frame(x,z+side*d*.5,0,side)
    face.plate(0,h*.56,-.134,w-.09,h*.816,.119,.193,pump?steel:orange,'hull',3)
    face.plate(0,h*.61,-.012,w-.364,h*.614,.061,.116,tar)
    face.decal(pump?'station1':'launch',0,h*.819,.053,w*.684,h*.139)
    for(let j=0;j<7;j++){
      const y=h*(.346+j*.051)
      face.box(0,y,.052,w*.63,.036,.064,steel,'trim')
      if(!dock.low)face.panel(0,y+.009,.086,w*.622,.012,zinc,'trim')
    }
    face.glow(0,h*.748,.054,w*.655,.023,side>0?amber:blue)
    for(const s of sides)face.box(s*(w/2-.13),h*.59,.014,.092,h*.74,.137,side<0?coal:tar,'trim')
  }
  const near=dock.frame(x-sign*w*.5,z,-sign,0)
  near.panel(0,h*.53,-.054,d-.3,h*.69,tar)
  for(let i=0;i<(pump?9:6);i++){
    const u=(i-(pump?4:2.5))*.38
    near.beam([u,.33,-.089],[u,h-.133,-.089],.146,(i+1)%3?steel:brass,'trim',8)
    near.beam([u,h-.335,-.089],[u,h-.251,-.089],.169,coal,'trim',8)
    if(i%2===0)near.glow(u,h-.275,.087,.11,.042,pump?blue:amber)
  }
  near.box(0,h*.488,.091,d-.313,.111,.081,tar,'trim')
  near.decal('warning',0,h*.488,.134,d-.432,.091)
  f.box(0,h-.067,0,w,.139,d,coal,'hull',true)
  for(const s of sides) {
    f.box(s*w*.414,h+.008,0,.099,.04,d,steel,'trim',true)
    f.box(s*w*.413,h+.029,0,.077,.012,.734,pump?blue:amber,'light')
  }
}

// The lower sling is a separate moulded support. Clear pressure covers
// expose both sets of belts through the same uninterrupted canopy.
function pod(dock,b) {
  const {x,z,w,d}=b
  const f=dock.frame(x,z)
  const count=dock.low?12:20
  const section=(i,r,v)=>{
    const a=i*2*Math.PI/count
    return [Math.sin(a)*r*1.065,1.179+Math.cos(a)*r,v]
  }
  const segments=[
    [-2.49,.316],[-2.312,.684],[-1.982,.897],[-1.773,.946],[-1.664,.962],
    [1.432,.96],[1.61,.963],[1.96,.867],[2.346,.539],[2.452,.251]
  ]
  for(let j=1;j<segments.length;j++){
    const [v,r]=segments[j], [back,s]=segments[j-1]
    for(let i=0;i<count;i++){
      const angle=(i+.5)/count
      const clear=j===5&&(angle<.296||angle>.704)
      const band=j===3||j===6
      const paint=clear?blue:band?orange:j===4||angle>.238&&angle<.762?coal:cream
      f.surface([section(i,s,back),section(i,r,v),section(i+1,r,v),section(i+1,s,back)],
        paint,clear?'crystal':band?'trim':'hull')
    }
  }
  f.beam([0,1.139,-2.486],[0,1.139,2.412],.241,coal,'hull',12,true)
  f.box(0,.152,0,w,.304,d,tar,'hull',true)
  f.box(0,.32,0,w-.104,.131,d-.103,zinc,'trim',true)
  for(const dir of sides){
    const face=dock.frame(x,z+dir*2.486,0,dir)
    face.beam([0,1.179,-.132],[0,1.179,0],.432,coal,'hull',16,true)
    face.beam([0,1.179,0],[0,1.179,.039],.256,steel,'trim',16,true)
    face.decal('id'+(x<0?0:1),0,1.179,.042,.354,.126)
    face.glow(0,1.463,.027,.201,.041,green)
    const flank=dock.frame(x+dir*1.056,z,dir,0)
    flank.plate(0,.772,-.172,3.057,.431,.205,.13,tar)
    flank.decal('lifeboat',0,.783,.044,1.59,.342,cream,1.34)
    for(const s of sides) {
      flank.plate(s*1.722,.668,-.296,.26,.929,.389,.118,steel,'trim')
      flank.box(s*1.722,.813,.105,.282,.267,.104,orange,'trim',true)
      flank.glow(s*1.722,.811,.161,.146,.047,amber)
      flank.glow(s*1.116,.834,.039,.432,.029,green)
      if(!dock.low)flank.decal('warning',s*1.119,.725,.041,.502,.064)
    }
    // Brass transverse retaining hoops.
    for(let i=0;i<count;i++) {
      const a=section(i,.965,dir*1.476),b=section(i+1,.965,dir*1.476)
      f.beam(a,b,.033,brass,'trim',5)
    }
    f.beam([dir*.791,.949,-1.43],[dir*.791,.949,1.43],.043,steel)
    f.beam([dir*.891,1.091,-1.421],[dir*.891,1.091,1.421],.021,blue,'light')
  }
  const seat=dock.frame(x,z,-Math.sign(x),0)
  seat.box(0,1.024,.029,2.849,.161,1.369,tar,'hull',true)
  seat.plate(0,1.426,-.559,2.738,.844,.219,.154,navy,'trim')
  seat.box(0,1.112,.026,2.421,.148,.892,navy,'hull',true)
  seat.plate(0,1.803,-.271,1.876,.159,.081,.063,cream)
  for(const i of [0,1]){
    const u=i?.691:-.534,k=i?.676:1
    seat.plate(u,1.53,-.341,1.041*k,.694*k,.069,.092,tar,'trim')
    for(const side of sides){
      const a=[u+side*.336*k,1.723,-.182],b=[u,1.296,-.086]
      seat.beam(a,b,.043*k,i?amber:orange,'trim',5)
      seat.beam(b,[u+side*.349*k,1.184,.126],.043*k,i?amber:orange,'trim',5)
      seat.box(a[0],1.733,-.193,.147,.091,.128,zinc,'trim')
    }
    seat.plate(u,1.318,-.081,.161*k,.159*k,.051,.031,zinc,'trim')
    seat.glow(u,1.328,-.024,.083,.035,green,2.18)
  }
}

function telescope(dock,b){
  const {x,z,w,d,h}=b
  const f=dock.frame(x,z)
  f.box(0,.23,0,w,.46,d,coal,'hull',true)
  f.box(0,.712,0,w-.116,.706,d-.121,steel,'hull',true)
  f.box(0,h-.082,0,w,.164,d,tar,'trim',true)
  f.plate(0,.71,.342,w-.242,.647,.039,.11,tar,'trim')
  f.decal('telescope',0,.71,.389,2.05,.532)
  for(const s of sides){
    f.box(s*1.224,.659,.37,.169,.841,.113,orange,'trim',true)
    f.glow(s*1.224,.852,.429,.097,.253,blue)
    f.box(s*.693,h+.022,0,.792,.047,d-.261,navy,'trim',true)
  }
}

export function launchMachinery(dock,scene) {
  const pressure=pressureDoors(dock,scene)
  for(const b of launchSystems){
    dock.locate(b.x,b.z)
    if(b.role==='cell'||b.role==='pump')cell(dock,b)
    if(b.role==='capsule')pod(dock,b)
    if(b.role==='scope')telescope(dock,b)
  }
  const b=launchSystems.find(b=>b.role==='scope')
  const track=telescopeView(dock,scene,b)
  return (time,camera)=>{
    pressure(camera)
    track(time,camera)
  }
}
