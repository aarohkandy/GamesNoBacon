import { seeded } from './bay-surfaces.js'

const steel=0x718086, charcoal=0x22232a, slate=0x3b525f, eye=0x0a141b
const sides=[-1,1]

function sockeye(f,u,y,v,scale,rand) {
  // Scales catch the light over the fillet, turning dark towards the back.
  const colors=[0x586269,0x394953,0x263a41,0x2c3840,0x897f73,0xcbc6ae,0xd7c8b7,0xc69b8b]
  const sections=[[-.41,.018],[-.33,.059],[-.19,.093],[.047,.083],[.213,.048],[.302,.029],[.401,.106]]
  const section=(k,i)=>{
    const [x,r]=sections[k],a=i*Math.PI/4
    return f.p(u+scale*x,y+scale*r*Math.sin(a),v+scale*r*Math.cos(a)*(k===6?.034:.831))
  }
  for(let k=0;k<6;k++)for(let i=0;i<8;i++){
    const c=k===5?slate:k===0?steel:colors[i]
    f.quad('trim',c,section(k,i),section(k+1,i),section(k+1,i+1),section(k,i+1))
  }
  f.face(u-.321*scale,y+.023*scale,v+.053*scale,.027,.027,0xcf9c63,'trim')
  f.face(u-.321*scale,y+.023*scale,v+.055*scale,.018,.017,eye)
  f.beam(u-.4*scale,y-.006,u-.314*scale,y-.016,v+.044,.007,.012,eye)
  for(let i=0;i<11;i++){
    const x=(rand()-.5)*.36
    f.face(u+x*scale,y+scale*(.031+rand()*.024),v+scale*.061,.011,.011,charcoal)
  }
}

function dungeness(f,u,y,v,rand,low) {
  const orange=0xbc482a,ochre=0xe66b33,ivory=0xead39e,brick=0x96391f
  const shell=(x,h,z,width,height,depth,colors,steps)=>{
    const bands=[[-.61,.63],[-.11,.96],[.28,1],[.71,.77],[1,.24]]
    const p=(i,j)=>{
      const a=i*2*Math.PI/steps,[b,r]=bands[j]
      return f.p(x+r*width*Math.sin(a),h+b*height,z+r*depth*Math.cos(a))
    }
    for(let i=0;i<steps;i++){
      for(let j=0;j<4;j++)f.quad('trim',colors[j],p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1))
      const center=f.p(x,h+height,z)
      f.quad('trim',colors[3],p(i,4),p(i+1,4),center,center)
    }
  }
  const toned=[0xe9ae73,orange,0xc44d27,ochre]
  shell(u,y,v,.127,.061,.079,toned,low?8:14)
  for(const s of sides) {
    for(let j=0;j<4;j++) {
      const x=u+s*(.149+.077*rand()),depth=v+(j-2)*.036
      const h=y+.012+rand()*.033
      f.beam(u+s*.083,y+.005,x,h,depth,.018,.018,j%2===0?ochre:orange)
      const k=x+s*.025
      f.beam(x,h,k,y-.031,depth,.013,.017,orange)
      if(!low)f.beam(k,y-.031,k+s*.024,y-.055,depth,.008,.011,ivory)
    }
    // Two folded claws, separate pincers and a pale tip.
    const x=u+s*(.112+rand()*.024),z=v+.067
    f.beam(u+s*.087,y-.023,x+s*.042,y+.009,z,.042,.026,brick)
    f.beam(x+s*.042,y+.009,x,y+.027,z,.027,.024,orange)
    shell(x,y+.031,z+.011,.041,.029,.031,[ivory,0xe47c4c,orange,ochre],low?5:8)
    for(const j of [-1,1]){
      const a=x-s*.021,b=x-s*.056,c=x-s*.078
      const h=y+.042+j*.017
      f.beam(a,y+.031+j*.011,b,h,z+.018,.016,.023,j===1?ivory:ochre)
      f.beam(b,h,c,y+.047+j*.006,z+.021,.01,.014,ivory)
    }
    const x0=u+s*.036
    f.pipe(x0,y+.018,v+.069,.008,.019,brick,'steel',5)
    f.face(x0,y+.033,v+.078,.011,.012,eye)
    if(!low)for(let j=0;j<4;j++) {
      const x=u+s*(.053+j*.013)
      f.face(x,y+.02+rand()*.018,v+(.071-j*.006),.008,.005,j%2?brick:0xefa25a,'trim')
    }
  }
}

export function fishCounter(f,u,step,i,loc,low) {
  const rand=seeded(1412+i)
  f.box(u,1.004,.148,step-.131,.133,.262,0xabb8bd)
  f.box(u,1.057,.275,step-.129,.053,.052,steel)
  for(let j=0;j<(low?11:47);j++){
    const x=u+(rand()-.5)*(step-.2)
    const y=1.052+rand()*.023,z=.102+rand()*.153,r=.017+rand()*.043
    const a=f.p(x-r,y,z+r*.46),b=f.p(x+r*.45,y,z+r),c=f.p(x+r,y,z-r*.73),d=f.p(x-r*.62,y,z-r)
    const tip=f.p(x+r*.43,y+.022+rand()*.033,z)
    f.quad('trim',0xb8d1d6,a,b,tip,tip)
    f.quad('trim',0xa0b5be,b,c,tip,tip)
    f.quad('trim',0x9baaaf,c,d,tip,tip)
    f.quad('trim',0xe4eced,d,a,tip,tip)
  }
  if(i%2){
    for(let j=-1;j<=1;j++)dungeness(f,u+step*.283*j,1.144,.149,rand,low)
  } else {
    sockeye(f,u-.189*step,1.189,.174,.91*step*.61,rand)
    sockeye(f,u+.216*step,1.179,.18,.68*step*.61,rand)
  }
  f.box(u,1.388,.124,.032,.398,.036,steel)
  f.face(u,1.415,.218,Math.min(.62,step-.25),.245,0xfad294,'enamel',loc['price'+i%2])
  f.box(u,1.415,.164,Math.min(.652,step-.21),.277,.096,charcoal)
}

// Weathered palettes and insulated boxes occupy the original load-block
// footprint. Recess straps into their runners, flush with the cover height.
export function fishFreight(kit,b,loc,low){
  const {x,z,w,d,h}=b
  const f=kit.frame(x,z)
  const oak=0xb98a57, old=0xaf9474,ink=0x292727,cedar=0xcc9451
  f.box(0,h*.52,0,w-.18,h*.87,d-.16,ink,'steel')
  f.box(0,h-.064,0,w-.05,.128,d-.06,0x696055,'steel')
  for(const s of sides) {
    for(const alongX of [false,true]){
      const wall=alongX?kit.frame(x,z+d*.5*s,0,s):kit.frame(x+w*.5*s,z,s,0)
      const length=alongX?w:d
      for(const y of [.036,.168])wall.box(0,y,0,length,.065,.114,oak,'planks')
      for(let j=-2;j<=2;j++)wall.box(length*.22*j,.097,-.021,.21,.109,.09,ink,'planks')
      const step=length/3
      for(let i=0;i<3;i++) {
        const u=step*(i-1)
        for(let row=0;row<3;row++) {
          const y=.221+(row+.5)*(h-.224)/3,tone=(i+row)%3===1?old:cedar
          wall.box(u,y,-.026,step-.032,.286,.137,tone,'planks')
          for(const k of sides){
            wall.box(u+k*(step*.5-.088),y,.063,.092,.302,.057,oak,'planks')
            wall.box(u,y+.127*k,.051,step-.021,.049,.042,ink,'planks')
            if(!low)wall.face(u+k*(step*.5-.092),y+.082*k,.095,.024,.024,steel,'trim')
          }
          wall.face(u,y+.057,.064,.193,.062,ink)
          if((i+row+(s>0?1:2))%3===1)wall.face(u+.227,y-.014,.068,.176,.186,0xcba379,'poster',loc.label)
          else wall.face(u-.26,y-.017,.065,.163,.061,old,'poster',loc.ticket)
        }
      }
      for(const side of sides) {
        const u=length*.304*side
        wall.box(u,h*.56,.09,.058,h*.837,.023,0x194943)
        wall.box(u,.411,.116,.111,.152,.032,steel,'trim')
      }
    }
    f.box(.304*w*s,h+.013,0,.058,.029,d+.172,0x194943)
    f.box(0,h+.015,.304*d*s,w+.18,.028,.058,0x194943)
  }
  for(let j=-4;j<=4;j++)f.box(j*w*.108,h-.014,0,w*.103,.067,d-.031,j%3?old:oak,'planks')
}
