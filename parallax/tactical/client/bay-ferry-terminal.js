const dark=0x28312e, iron=0x6a675a, gold=0xcb9750, green=0x344d46
const enamel=0xe2d6b5, red=0x763326, ivory=0xffefdc

// Glazed ticket hut facing the harbour. The truss carries the port name
// above the roof against the sky, visible on approach from water or land.
function roofSign(kit,b,uv) {
  const f=kit.frame(b.x,b.z)
  for(const z of [-1.07,1.07]){
    const y=b.h
    f.box(0,y+.41,z,9.86,.09,.095,iron)
    f.box(0,y+1.83,z,9.81,.091,.095,iron)
    for(let i=-3;i<=3;i++){
      const x=i*1.53
      f.box(x,y+.9,z,.088,1.88,.086,iron)
      if(i<3)f.beam(x,y+.43,x+1.53,y+1.78,z,.052,.057,iron)
    }
    const face=kit.frame(b.x,b.z,0,Math.sign(z))
    face.face(0,y+1.69,1.16,9.76,2.44,ivory,'print',uv.port)
    for(let k=-4;k<=4;k++){
      face.box(k*1.093,y+.543,1.28,.17,.13,.22,dark)
      face.box(k*1.093,y+.62,1.28,.124,.036,.11,0xffc785,'light')
    }
  }
  for(let j=-3;j<=3;j++)f.box(j*1.53,b.h+1.66,0,.076,.071,2.14,iron)
}

function bayLamps(f,w) {
  for(const side of [-1,1]){
    const x=side*w
    f.box(x,3.45,.19,.21,.31,.12,dark)
    f.box(x,3.51,.43,.09,.09,.51,iron)
    f.pipe(x,3.388,.624,.147,.162,dark,'trim')
    f.pipe(x,3.29,.624,.247,.067,green,'trim')
    f.pipe(x,3.206,.624,.115,.107,0xffd386,'light')
  }
}

function ticketWindow(f,u,width,uv,i) {
  for(const sign of [-1,1]){
    f.box(u+sign*(width-.09)*.5,1.55,.07,.13,3.1,.13,green)
    f.face(u+sign*(width-.09)*.5,1.55,.137,.041,3.1,gold,'trim')
  }
  f.box(u,.472,.139,width-.081,.922,.213,green)
  f.face(u,.481,.25,width-.295,.657,iron,'trim')
  f.face(u,.481,.256,width-.369,.599,dark,'trim')
  f.box(u,.974,.139,width,.1,.295,enamel)
  f.box(u,2.64,.067,width,.135,.137,dark)
  f.box(u,2.26,.063,width,.073,.121,green)
  if(i===0){
    for(const s of [-1,1]){
      f.box(u+s*.592,1.64,.081,.08,1.343,.136,gold)
      f.box(u+s*.92,1.64,.075,.03,1.343,.13,gold)
    }
    for(let j=-4;j<=4;j++)f.box(u+j*.111,1.83,.083,.024,.84,.047,gold,'trim')
    f.box(u,1.399,.089,1.06,.05,.054,iron)
    f.box(u+.312,1.033,.219,.28,.018,.126,0x484341,'trim')
    for(let k=0;k<4;k++)f.pipe(u+.33-k*.05,1.046+k*.003,.182+.027*(k%3),.029,.007,gold,'trim',8)
    f.face(u,2.45,.156,1.04,.434,ivory,'print',uv.ticket)
    f.face(u,.492,.261,1.22,.62,ivory,'print',uv.pier)
  } else {
    const center=1.638
    if(Math.abs(i)===1){
      f.box(u,center,.08,1.147,1.147,.127,dark)
      f.face(u,center,.147,1.095,1.095,ivory,'print',i<0?uv.timetable:uv.menu)
      f.box(u,center-.55,.18,1.102,.031,.119,gold)
      f.face(u,2.469,.127,.859,.351,ivory,'print',i<0?uv.baggage:uv.burst)
    } else{
      f.face(u,1.631,.094,.733,1.118,ivory,'paint',i<0?uv.post0:uv.post1)
      for(const s of [-1,1]){
        f.box(u+s*.433,1.64,.113,.059,1.266,.046,iron)
        f.box(u,center+s*.608,.113,.861,.049,.05,iron)
      }
    }
  }
}

export function ferryTerminal(kit,b,uv){
  roofSign(kit,b,uv)
  for(const side of [-1,1]){
    const f=kit.frame(b.x,b.z+side*b.d*.5,0,side)
    const pitch=(b.w-.58)/5
    f.box(0,3.44,.178,b.w-.5,.945,.257,green)
    for(const y of [2.99,3.91])f.box(0,y,.196,b.w-.4,.076,.297,gold)
    f.face(0,3.45,.32,4.32,.812,0xfffdf5,'paint',uv.shop10)
    for(const s of [-1,1]){
      for(let j=0;j<3;j++)f.face(s*3.51,3.44+(j-1)*.062,.314,2.07,.027,gold,'trim')
      f.box(s*5.48,1.61,.131,.251,3.24,.252,red)
      f.box(s*5.48,.295,.148,.309,.578,.273,iron)
    }
    f.box(0,2.901,.48,b.w-.35,.074,1.12,green)
    f.box(0,2.865,1.037,b.w-.35,.207,.073,red)
    f.box(0,2.895,1.082,b.w-.26,.044,.062,gold,'trim')
    for(let i=-2;i<=2;i++){
      ticketWindow(f,pitch*i,pitch,uv,i)
      f.box(pitch*i,2.847,.68,.881,.045,.072,0xffd49b,'light')
    }
    bayLamps(f,4.81)
  }
  for(const side of [-1,1]){
    const f=kit.frame(b.x+side*b.w*.5,b.z,side,0)
    f.face(0,3.513,.216,2.5,.664,ivory,'paint',uv.shop7)
  }
}
