import { launchSystems } from '../shared/cape-explore.js'

const shadow=0x0b1c21,black=0x16262d,steel=0x70828c,zinc=0x9ca8aa,bone=0xc6ccbf
const teal=0x157271,green=0x4adfbc,copper=0x91502d,red=0xe54619
const amber=0xffaf4b,ice=0xbdfffa,cream=0xe8e3d9,sides=[-1,1]

function chest(f,u,low) {
  f.plate(u,1.61,.061,1.729,2.427,.094,.241,black)
  f.plate(u,1.61,.154,1.62,2.337,.041,.22,bone,'hull',2)
  f.plate(u,1.69,.196,1.39,1.836,.022,.112,teal,'hull')
  f.decal('medic',u,2.192,.222,1.162,.276)
  f.panel(u,1.587,.222,1.13,.708,black)
  f.decal('thermal',u,1.781,.226,1.074,.253)
  f.decal('chart2',u,1.409,.225,1.069,.259)
  for(const side of sides){
    const x=u+side*.594
    f.plate(x,.918,.224,.12,.234,.016,.018,black,'trim')
    f.box(x,.922,.243,.11,.091,.051,red,'trim')
    f.box(x,2.459,.227,.071,.105,.038,zinc,'trim')
  }
  f.glow(u,2.44,.228,.621,.027,green)
  if(!low)for(let i=-2;i<=2;i++)f.panel(u+.143*i,.584,.206,.113,.073,shadow)
}

function sensors(f,u,low) {
  f.plate(u,1.582,.086,2.17,2.162,.09,.264,shadow)
  f.plate(u,1.72,.174,1.961,1.672,.043,.135,black)
  f.panel(u,1.704,.221,1.701,1.531,teal)
  f.decal('scan',u,2.184,.225,1.66,.412)
  f.decal('pulse0',u,1.651,.23,1.662,.433,cream,1.46)
  f.decal('pulse1',u,1.159,.23,1.662,.433,cream,1.46)
  for(const side of sides) {
    f.glow(u+side*.912,1.623,.233,.031,.623,ice)
    f.box(u+side*.995,1.523,.171,.132,.859,.163,zinc,'trim')
  }
  f.plate(u,.698,.183,1.362,.241,.039,.067,black,'trim')
  for(let i=-4;i<=4;i++){
    const x=u+.132*i
    f.plate(x,.695,.222,.103,.109,.022,.022,steel,'trim')
    f.glow(x,.707,.246,.069,.032,i===-1||i===3?green:amber,1.87)
    if(!low)f.panel(x,.672,.245,.048,.019,black)
  }
}

function reserve(f,u,low,hot) {
  f.plate(u,1.644,.042,1.648,2.196,.088,.142,shadow)
  f.plate(u,1.78,.135,1.51,1.776,.032,.146,black)
  for(let i=-2;i<=2;i++) {
    const x=u+i*.257,r=.089
    f.beam([x,.813,.174],[x,2.634,.174],r,i%2?steel:hot?copper:teal,'trim',low?6:9,true)
    for(const y of [1.19,2.33]){
      f.beam([x,y-.035,.174],[x,y+.035,.174],r+.023,zinc,'trim',7)
      if(i%2===0)f.glow(x,y+.061,.264,.063,.029,hot?amber:ice)
    }
    if(!low)f.panel(x,1.495,.261,.072,.153,cream,'trim')
  }
  f.panel(u,1.668,.291,1.47,1.716,ice,'crystal')
  f.decal(hot?'station1':'station3',u,2.543,.294,1.28,.312)
  f.box(u,1.107,.256,1.51,.09,.057,black,'trim')
  f.glow(u,1.11,.288,1.272,.021,hot?amber:green)
}

// Sections are built in the inward-facing wall's coordinates. Flanking
// knee braces and window sills stay behind the capsule's 0.36 m clearance.
function treatmentBay(dock,b) {
  const {x,z,d,h,w}=b
  const inward=-Math.sign(x)
  const f=dock.frame(x+inward*w/2,z,inward,0)
  f.box(0,h/2,-w/2,d,h,w,black,'hull',true)
  f.box(0,.197,0,d,.352,.261,shadow,'trim',true)
  f.box(0,3.266,0,d,.527,.23,teal,'hull',true)
  f.box(0,2.861,.072,d,.149,.181,steel,'trim',true)
  f.box(0,.343,.064,d,.063,.11,zinc,'trim')
  f.glow(0,.208,.139,d-.19,.036,ice,2.19)
  const pitch=d/7
  for(let j=0;j<7;j++) {
    const u=(j-3)*pitch
    f.plate(u,1.627,0,pitch-.037,2.57,.073,.257,j===3?teal:bone,'hull',j%4)
    f.panel(u,2.971,.126,pitch-.236,.205,shadow)
    f.glow(u,2.984,.128,pitch-.516,.088,j===0||j===6?amber:ice,3.26)
    f.halo(u,2.996,.24,1.57,j===0||j===6?amber:ice,.129)
    if(j===3)sensors(f,u,dock.low)
    else if(j===1||j===5)chest(f,u,dock.low)
    else reserve(f,u,dock.low,(j===0||j===6))
    // Wrap narrow tactile strips around every service recess.
    for(const side of sides){
      const a=u+side*(pitch*.5-.11)
      f.box(a,1.715,.116,.126,2.783,.123,steel,'trim',true)
      f.box(a,.96,.187,.093,1.519,.128,shadow,'trim')
      f.glow(a,.752,.259,.022,.543,j%2?amber:green,2.29)
      if(!dock.low)for(const y of [.695,1.258,2.708])f.panel(a,y,.269,.046,.043,cream)
    }
  }
  for(const side of sides){
    const u=side*(d/2-.14)
    f.box(u,1.784,.011,.267,3.49,.429,teal,'hull',true)
    f.box(u,1.922,.181,.232,1.756,.19,bone,'trim',true)
    f.glow(u,1.781,.283,.044,.831,green,2.12)
  }
}

function radiator(dock,b) {
  const {x,z,d,w,h}=b
  const side=Math.sign(x)
  const f=dock.frame(x+side*w/2,z,side,0)
  const pitch=d/7
  f.box(0,h-.312,.096,d,.401,.194,shadow,'trim',true)
  f.box(0,.156,.107,d,.319,.234,black,'trim',true)
  for(let j=-3;j<=3;j++){
    const u=j*pitch
    f.plate(u,1.652,0,pitch-.104,2.95,.132,.29,j===2?teal:steel,'hull',j%2===0?0:1)
    f.plate(u,1.982,.129,pitch-.441,1.681,.083,.164,black)
    if(j%2===0) {
      for(let n=0;n<10;n++)f.box(u,1.298+n*.149,.234,1.968,.066,.086,zinc,'trim')
    } else {
      f.plate(u,2.013,.208,1.976,1.479,.057,.143,teal,'hull',2)
      f.decal(j===1?'quarantine':'station3',u,2.181,.271,1.791,.451)
      f.decal('warning',u,1.53,.271,1.786,.154)
    }
    f.box(u-pitch*.5,1.874,.181,.133,3.474,.241,black,'trim',true)
    f.box(u,3.196,.227,1.696,.127,.107,black,'trim')
    f.glow(u,3.196,.282,1.256,.039,ice,2.37)
    f.box(u,.718,.304,.135,.801,.123,zinc,'trim')
    f.beam([u-pitch*.5,.246,.15],[u-pitch*.5,3.711,.552],.095,steel,'trim',5)
  }
  for(let i=0;i<3;i++) {
    const y=.481+i*.234
    f.beam([-d*.49,y,.229],[d*.49,y,.229],.096,i===1?copper:steel,'trim',8,true)
  }
}

function soffit(dock,roof) {
  const {x,y,z,d,w,h}=roof,f=dock.frame(x,z)
  f.box(0,y+h/2,0,w,h,d,black,'hull',true)
  const pitch=d/7
  for(let i=-3;i<=3;i++){
    const u=i*pitch
    f.box(0,y-.045,u,2.94,.088,pitch-.061,bone,'hull',true)
    for(const side of sides){
      f.box(side*2.117,y-.134,u,1.118,.253,pitch-.049,steel,'trim',true)
      f.box(side*2.117,y-.272,u,.712,.044,pitch*.74,black,'trim',true)
      f.box(side*2.117,y-.303,u,.468,.034,pitch*.693,ice,'light',true)
      f.beam([side*2.518,3.519,u],[side*3.363,2.658,u],.157,bone,'hull',6)
      f.beam([side*2.612,3.289,u],[side*3.186,2.742,u],.051,teal,'trim',5)
    }
    f.box(0,y-.178,u,2.331,.176,.286,black,'trim',true)
    f.box(0,y-.272,u,1.721,.039,.13,i===0?green:zinc,i===0?'light':'trim',true)
    if(!dock.low)for(let j=-5;j<=5;j++){
      const v=u+j*.177
      if(j)f.box(0,y-.107,v,1.908,.052,.053,steel,'trim')
    }
  }
  for(const s of sides){
    const face=dock.frame(0,z+s*d/2,0,s)
    face.plate(0,3.83,-.427,7.911,1.128,.652,.239,steel)
    face.plate(0,3.883,.234,6.631,.963,.12,.154,shadow)
    face.decal('quarantine',0,3.881,.366,3.623,.847,cream,1.4)
    face.box(0,3.363,.224,6.252,.114,.244,black,'trim')
    face.glow(0,3.363,.349,4.869,.026,ice,2.34)
    for(const a of sides){
      face.plate(a*3.672,1.856,-.191,.618,3.727,.283,.092,teal)
      face.box(a*3.681,2.029,.113,.197,2.867,.205,black,'trim')
      face.glow(a*3.67,2.198,.218,.063,1.679,green)
      face.decal('warning',a*2.572,3.88,.371,1.056,.332)
      face.decal('id4',a*3.678,1.383,.227,.467,.123)
    }
  }
}

export function isolationWard(dock,scene){
  const roof=launchSystems.find(b=>b.role==='ceiling')
  dock.locate(roof.x,roof.z)
  for(const b of launchSystems)if(b.role==='isolation'){
    treatmentBay(dock,b)
    radiator(dock,b)
  }
  soffit(dock,roof)
  const scanner=dock.mechanism(scene,'Aphelion / paired scan',f=>{
    for(const s of sides){
      f.box(s*2.071,3.099,0,1.072,.235,.366,teal,'hull',true)
      f.box(s*2.071,2.964,0,.832,.106,.186,black,'trim',true)
      f.box(s*2.071,2.895,0,.758,.041,.104,green,'light',true)
      f.halo(s*2.071,2.856,0,1.215,green,.256)
      f.box(s*2.997,1.728,0,.016,2.836,.029,green,'light',true)
      f.box(s*1.47,.041,0,2.95,.009,.027,green,'light',true)
    }
  })
  return time=>{
    scanner.position.z=roof.z+Math.sin(.729*time)*5.37
    return scanner.position.z
  }
}
