import { amber,blue,bronze,cyan,deep,gilt,ice,pearl,sides,slate,tar,zinc } from './palette.js'

const orange=0xd45e16,ochre=0xbf581a
const all=Math.PI*2
const at=(u,v,r,a,d)=>[u+r*Math.cos(a),v+r*Math.sin(a),d]

function pivot(f,u,v,d,r,low){
  const n=low?8:16
  f.beam([u,v,d-.13],[u,v,d+.13],r,deep,'trim',n,true)
  f.beam([u,v,d+.113],[u,v,d+.165],r*.843,orange,'hull',n,true)
  f.beam([u,v,d+.161],[u,v,d+.193],r*.591,slate,'trim',n,true)
  f.beam([u,v,d+.185],[u,v,d+.213],r*.331,tar,'trim',n,true)
  if(!low)for(let j=0;j<6;j++){
    const a=j*all/6
    f.beam(at(u,v,r*.687,a,d+.16),at(u,v,r*.687,a,d+.181),r*.052,zinc,'trim',5,true)
  }
}

function segment(f,length,low,forearm){
  const u=length/2
  f.box(u,0,-.062,length,.276,.345,tar,'hull',true)
  f.plate(u,.011,.095,length-.126,.407,.129,.137,forearm?ochre:orange)
  f.box(u,.019,.224,length*.489,.106,.031,deep,'trim',true)
  f.panel(u,.026,.243,length*.34,.026,pearl,'trim')
  f.beam([.09,-.196,.046],[length-.138,-.196,.046],.045,zinc,'trim',7,true)
  f.beam([.064,-.198,.046],[u+.034,-.198,.046],.077,deep,'trim',8,true)
  f.beam([.073,-.198,.046],[u-.06,-.198,.046],.081,bronze,'trim',8,true)
  for(let i=0;i<5;i++){
    const x=u+(i-2)*.088
    f.box(x,.177,.193,.052,.063,.106,forearm?tar:pearl,'trim',true)
  }
  f.box(.284,.21,-.01,.112,.16,.216,deep,'trim',true)
  f.box(length-.299,.211,-.01,.13,.196,.217,deep,'trim',true)
  for(const s of sides){
    const z=s*.033
    f.beam([.164,.18,z],[.354,.313,z],.026,tar,'trim',5)
    f.beam([.354,.313,z],[length-.349,.305,z],.026,s===1?tar:slate,'trim',5)
    f.beam([length-.349,.305,z],[length-.169,.17,z],.026,tar,'trim',5)
  }
  pivot(f,0,0,.152,.319,low)
  if(forearm)pivot(f,length,0,.142,.22,low)
}

function tool(f){
  f.beam([0,0,-.224],[0,0,.112],.183,slate,'hull',10,true)
  f.beam([0,0,-.424],[0,0,-.217],.105,gilt,'trim',8,true)
  f.beam([0,0,-.663],[0,0,-.423],.053,zinc,'trim',8,true)
  f.beam([0,0,-.684],[0,0,-.657],.077,cyan,'light',8,true)
  for(const s of sides){
    f.beam([s*.156,0,-.021],[s*.177,0,-.342],.033,orange,'trim',5)
    f.beam([s*.177,0,-.342],[s*.086,0,-.535],.028,slate,'trim',5)
  }
  f.halo(0,0,-.614,.969,cyan,.68)
  f.halo(0,0,-.607,.415,ice,.58)
}

// Two rigid, fixed-length links. An analytic elbow allows the head to follow
// a smooth pressure test around the service hatch without crossing the lane.
function pressureTest(scene,dock,scanner) {
  const a=1.626,b=1.774
  const upper=dock.mechanism(scene,'Arrival / shoulder drive',f=>segment(f,a,dock.low,false))
  const lower=dock.mechanism(scene,'Arrival / elbow drive',f=>segment(f,b,dock.low,true))
  const nose=dock.mechanism(scene,'Arrival / pressure head',tool)
  const x=8.44,y=2.914
  upper.position.set(x,y,24.482)
  return time=>{
    const theta=time*.717+.53*Math.sin(.911*time)
    const tx=5.708+.334*Math.cos(theta),ty=3.026+.336*Math.sin(theta)
    const dx=tx-x,dy=ty-y
    const r=Math.hypot(dx,dy)
    const angle=Math.atan2(dy,dx)-Math.acos((r*r+a*a-b*b)/(2*r*a))
    const ax=x+a*Math.cos(angle),ay=y+a*Math.sin(angle)
    upper.rotation.z=angle
    lower.position.set(ax,ay,24.669)
    lower.rotation.z=Math.atan2(ty-ay,tx-ax)
    nose.position.set(tx,ty,24.417)
    nose.rotation.z=theta
    scanner?.set(tx,ty)
  }
}

function fixture(dock){
  const f=dock.frame(0,23.5)
  dock.locate(6.3,23.67)
  const x=5.708,y=3.026
  f.plate(x,y,.108,1.631,1.453,.114,.173,deep)
  f.beam([x,y,.21],[x,y,.229],.678,zinc,'trim',18,true)
  f.beam([x,y,.215],[x,y,.232],.607,tar,'hull',18,true)
  f.beam([x,y,.226],[x,y,.238],.441,slate,'trim',16,true)
  f.beam([x,y,.236],[x,y,.241],.231,deep,'trim',12,true)
  for(let i=0;i<14;i++){
    const a=all*i/14
    f.beam(at(x,y,.551,a,.235),at(x,y,.551,a,.256),.037,i%2?bronze:zinc,'trim',6,true)
    if(i%2===0)f.beam(at(x,y,.486,a,.241),at(x,y,.486,a+.293,.241),.019,amber,'light',4)
  }
  f.box(8.434,2.925,.307,.926,.782,.523,slate,'hull',true)
  f.beam([8.44,2.914,.533],[8.44,2.914,1.044],.321,tar,'trim',10,true)
  f.beam([8.44,2.914,.678],[8.44,2.914,.788],.345,orange,'hull',10,true)
  for(let i=0;i<3;i++) {
    const u=7.327+i*.176
    f.beam([u,2.488,.132],[u,4.716,.215],.052,i?deep:bronze,'trim',6)
    f.beam([u,4.716,.215],[u+.296,5.019,.134],.051,zinc,'trim',6)
  }
  // Two lowered status panels on the front of the protected pump chamber.
  f.plate(6.174,1.584,.169,2.784,1.018,.052,.082,blue)
  f.plate(6.174,1.584,.222,2.595,.864,.027,.075,tar)
  f.decal('monitor2',6.16,1.799,.252,2.478,.374,0xffffff,1.125)
  f.decal('chart0',5.50,1.376,.252,1.143,.36)
  f.decal('thermal',6.807,1.376,.252,1.126,.36)
  for(let i=0;i<6;i++)f.box(4.894+i*.512,1.113,.195,.074,.121,.121,i%3?zinc:ice,i%3?'trim':'light',true)
  f.box(6.174,2.26,.219,3.261,.115,.118,deep,'hull',true)
  f.box(6.174,2.218,.264,2.986,.023,.051,cyan,'light',true)
}

function pipeBundle(f,offset,side,count){
  for(let i=0;i<count;i++){
    const z=.121+i*.036
    const x=offset+side*.19*i
    const color=[bronze,deep,slate,tar][i%4]
    f.beam([x,.158,z],[x,2.611,z],.074,color,'trim',7)
    f.beam([x,2.611,z],[x+side*.208,2.819,z],.074,color,'trim',7)
    f.beam([x+side*.208,2.819,z],[x+side*1.412,2.819,z],.074,color,'trim',7)
    f.beam([x+side*1.412,2.819,z],[x+side*1.644,3.064,z],.074,color,'trim',7)
    for(const h of [.467,1.72,2.306]){
      f.beam([x,h,z],[x,h+.084,z],.098,slate,'trim',7,true)
    }
  }
}

// Feed lines hug the pressure wall. At standing height the entire bundle
// stays within the existing 30 cm service envelope around the collider.
function port(dock) {
  dock.locate(-8.74,22)
  const f=dock.frame(0,22)
  pipeBundle(f,-7.236,-1,3)
  f.decal('id6',-5.81,2.894,.154,1.801,.324)
  f.plate(-5.831,1.682,.155,2.218,1.011,.032,.062,deep)
  f.plate(-5.831,1.679,.189,1.971,.818,.043,.062,slate)
  f.decal('chart3',-5.831,1.677,.239,1.808,.69,0xffffff,1.31)
  for(const u of [-6.987,-4.678]) {
    f.box(u,1.403,.176,.106,1.884,.091,deep,'trim',true)
    f.box(u,1.912,.225,.08,.556,.041,u< -5?cyan:amber,'light',true)
  }
  const base=dock.frame(0,22.248)
  base.box(-5.826,2.357,.014,2.779,.076,.073,zinc,'trim',true)
  for(let i=0;i<9;i++)base.box(-6.87+i*.255,2.449,.019,.108,.086,.059,i%2?orange:deep,'trim',true)
  base.box(-5.833,2.529,.141,2.592,.104,.326,deep,'trim',true)
  base.box(-5.833,2.486,.312,2.167,.03,.049,cyan,'light',true)
  base.halo(-5.832,2.454,.344,.966,cyan,.206)
  const corner=dock.frame(-4,19,1,0)
  for(let i=0;i<3;i++){
    const x=.651+i*.308
    corner.box(x,2.964,.179,.318,.553,.097,tar,'hull',true)
    corner.box(x,2.961,.24,.116,.397,.069,amber,'light',true)
  }
}

export function serviceBay(scene,dock,scanner){
  port(dock)
  fixture(dock)
  return pressureTest(scene,dock,scanner)
}
