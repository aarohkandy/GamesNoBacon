import { seeded } from './bay-surfaces.js'

const steel=0x718086, charcoal=0x22232a, slate=0x3b525f, eye=0x0a141b
const lime=0x7c9632,leaf=0x3c692b
const flowerColors=[0xfeb43c,0xcc4137,0xf8b891,0xd73362,0xdf6558,0xfac464]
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

function dungeness(f,u,y,v,rand) {
  const ochre=0xdb6b2d, orange=0xab4221
  f.pipe(u,y,v,.105,.056,orange)
  f.pipe(u,y+.037,v,.079,.025,ochre)
  for(const s of sides) {
    for(let j=0;j<4;j++) {
      const a=u+s*(.125+.059*rand()),depth=v+(j-2)*.044
      f.beam(u+s*.056,y,a,y+.053,depth,.023,.025,orange)
      f.beam(a,y+.053,a+s*.031,y-.036,depth,.016,.021,ochre)
    }
    f.beam(u,y,u+s*.117,y+.096,v+.093,.043,.036,ochre)
    f.pipe(u+.117*s,y+.112,v+.093,.027,.057,orange)
    f.face(u+s*.051,y+.043,v+.091,.016,.013,eye)
  }
}

export function fishCounter(f,u,step,i,loc,low) {
  const rand=seeded(1412+i)
  f.box(u,1.004,.148,step-.131,.133,.262,0xabb8bd)
  f.box(u,1.057,.275,step-.129,.053,.052,steel)
  for(let j=0;j<(low?11:47);j++){
    const x=u+(rand()-.5)*(step-.2)
    f.box(x,1.064+.026*rand(),.13+rand()*.1,.04+rand()*.091,.06,.07,rand()>.4?0xc2d4d9:0x9eaeb0,'trim')
  }
  if(i%2){
    for(let j=-1;j<=1;j++)dungeness(f,u+step*.283*j,1.148,.149,rand)
  } else {
    sockeye(f,u-.189*step,1.189,.174,.91*step*.61,rand)
    sockeye(f,u+.216*step,1.179,.18,.68*step*.61,rand)
  }
  f.box(u,1.388,.124,.032,.398,.036,steel)
  f.face(u,1.415,.218,Math.min(.62,step-.25),.245,0xfad294,'enamel',loc['price'+i%2])
  f.box(u,1.415,.164,Math.min(.652,step-.21),.277,.096,charcoal)
}

export function petals(f,u,y,v,n,seed,low) {
  const rand=seeded(seed)
  const tint=flowerColors[seed%6],count=low?Math.ceil(n*.59):n
  f.pipe(u,y+.109,v,.113,.229,slate)
  f.pipe(u,y+.223,v,.124,.044,steel)
  for(let k=0;k<count;k++) {
    const x=u+(rand()-.5)*.344,top=y+.357+rand()*.32
    const depth=v+(rand()-.5)*.141,bottom=y+.204
    const tone=rand()<.18?0xf4d79e:tint
    f.beam(u,bottom,x,top,depth,.017,.014,leaf)
    if(!low)f.beam((x+u)*.5,(top+bottom)*.5,x+rand()*.23-.115,top-.058,depth,.039,.021,k%2?lime:leaf)
    f.pipe(x,top,depth,.038,.062,tone,'trim',5)
    if(!low)for(const d of sides)f.beam(x,top-.014,x+d*.044,top+.048,depth,.039,.041,tone,'trim')
  }
}

export function marketFlowers(f,u,step,i,low) {
  const n=Math.max(2,Math.floor(step/.36))
  for(let j=0;j<n;j++) {
    const x=u+step*.72*((j+.5)/n-.5)
    petals(f,x,.969,.181,10,i*43+j*13,low)
  }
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
