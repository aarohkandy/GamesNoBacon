import { cord } from './bay-lines.js'
import { seeded } from './bay-surfaces.js'

const brass=0xcd9a4c, coal=0x262724, ivory=0xffefc8
const rubber=0x171d20, copper=0xad6436, green=0x284c44
const sides=[-1,1]

// Counterweights, the downward lip of a bell and a little brass clapper.
export function bell(f,x,y,z,scale){
  const large=scale>2,sides=large?36:12
  // Sweep a cast profile from the inner mouth up over the raised lip
  // to the crown. The bronze ribs carry separate tarnish and glint.
  const profile=[
    [.196,.017,0x4d3019],[.225,.0,0xa16d38],[.227,.018,brass],
    [.19,.052,0xf2bf6c],[.184,.066,brass],[.178,.071,0x775024],
    [.159,.108,brass],[.134,.216,brass],[.123,.277,0xc59242],
    [.12,.29,0x99622b],[.124,.293,0xe8ae59],[.123,.302,brass],
    [.109,.319,brass],[.061,.34,0xd5a354],[.033,.341,0x95602b]
  ]
  const ring=(k,i)=>{
    const [r,h]=profile[k],a=i*Math.PI*2/sides
    return f.p(x+Math.sin(a)*scale*r,y+h*scale,z+Math.cos(a)*scale*r)
  }
  for(let j=1;j<profile.length;j++)for(let i=0;i<sides;i++){
    f.quad('steel',profile[j][2],ring(j-1,i),ring(j-1,i+1),ring(j,i+1),ring(j,i))
  }
  f.pipe(x,y+.374*scale,z,.036*scale,.078*scale,brass,'trim',10)
  f.pipe(x,y+.043*scale,z,.014*scale,.218*scale,coal,'trim',8)
  f.pipe(x,y-.068*scale,z,.034*scale,.054*scale,brass,'trim',8)
  f.pipe(x,y-.068*scale,z,.04*scale,.034*scale,0x92512a,'trim',8)
}

function cordage(kit) {
  const f=kit.frame()
  bell(f,-.832,3.181,15.31,.895)
  f.box(-.833,3.093,15.19,.093,.24,.49,coal,'trim')
  f.box(-.833,3.267,15.104,.081,.561,.083,coal,'trim')
  f.box(-.833,3.548,15.229,.081,.062,.298,coal,'trim')
  cord(f,[-.833,3.151,15.293],[-1.16,2.528,15.514],.009,.013,brass)

  // An old ship's bell hangs just outside the gate. The line curls over
  // a worn sheave before vanishing below the waterline.
  f.pipe(-48.086,1.487,-52.092,.058,2.974,green,'steel')
  f.box(-48.522,2.926,-52.091,.978,.076,.092,brass,'trim')
  f.beam(-48.086,2.179,-48.738,2.915,-52.09,.044,.062,coal,'trim')
  bell(f,-48.898,2.447,-52.091,1.06)
  const rope=[[-48.898,2.35,-52.091],[-48.492,1.27,-52.273],[-48.531,1.08,-52.41],[-49.21,-1.4,-53.61]]
  for(let j=1;j<rope.length;j++)cord(f,rope[j-1],rope[j],.024,j===2?.02:.083,0xba995d)
  for(let j=0;j<4;j++)f.pipe(-48.086,1.43+j*.059,-52.091,.083,.052,0xc6a66a,'trim')

  // Steam whistle on the outer post, out of the crossing line.
  f.box(-40.61,3.611,-9,.274,.208,.359,green)
  for(let j=-1;j<=1;j++){
    const z=-9+j*.126
    f.pipe(-40.704,3.933+j*.031,z,.046,.591+j*.073,brass,'trim')
    f.pipe(-40.704,4.221+j*.063,z,.073,.061,copper,'trim')
    f.pipe(-40.704,4.259+j*.063,z,.059,.014,coal,'trim')
  }
  cord(f,[-40.71,3.59,-9],[-40.681,.38,-10.19],.049,.118,copper)
}

function oilskin(kit){
  const f=kit.frame(20.967,-45.67,1,0)
  const yellow=0xd09024, shadow=0x966018
  f.box(0,1.983,.094,.94,.093,.132,0x613924,'wood')
  for(const x of [-.379,0,.379])f.pipe(x,1.961,.177,.028,.14,brass,'trim')
  for(const s of sides){
    f.beam(0,1.885,s*.251,1.693,.118,.047,.052,0x514233,'trim')
    f.beam(s*.203,1.723,s*.343,1.32,.157,.164,.16,yellow,'trim')
    f.beam(s*.343,1.362,s*.308,1.033,.19,.149,.143,0xba7920,'trim')
    f.box(s*.307,1.004,.187,.159,.07,.161,shadow,'trim')
  }
  // The coat hangs empty from a hook. Alternating folds widen and settle
  // toward the damp hem and the collar sags into a shallow hollow.
  const rand=seeded(535)
  const p=(j,t)=>{
    const x=j/13*2-1
    return f.p(x*(.215+.046*t),1.804-.109*Math.abs(x)-1.077*t+.045*Math.sin(j*1.55)*t,
      .193+.043*(j%2)+.046*t)
  }
  for(let j=0;j<13;j++){
    f.quad('trim',j%3?yellow:0xc88623,p(j,1),p(j+1,1),p(j+1,0),p(j,0))
    f.quad('trim',shadow,p(j,1.04),p(j+1,1.04),p(j+1,1),p(j,1))
  }
  f.face(0,1.158,.294,.029,.964,shadow,'trim')
  for(let i=0;i<6;i++)f.face(.004,.773+i*.157,.298,.019,.021,brass,'trim')
  for(const s of sides){
    f.beam(s*.202,1.72,0,1.593,.246,.106,.048,0xefad32,'trim')
    f.beam(s*.197,1.08,s*.069,1.044,.282,.055,.031,shadow,'trim')
    for(let j=0;j<10;j++)f.face(s*(.061+rand()*.12),.763+rand()*.123,.291,.007,.027,0x986c35,'trim')
  }
}

function mechanism(kit,uv,low){
  const f=kit.frame(35,-24,-1,0)
  f.box(0,1.455,.134,1.424,1.774,.121,green,'steel')
  f.face(0,1.473,.201,1.282,1.615,rubber,'trim')
  f.face(0,.861,.21,.734,.188,ivory,'print',uv.shipmark)
  function gear(u,y,r,num,tint){
    for(let i=0;i<num;i++){
      const pos=(j,scale)=>[u+r*scale*Math.cos(j*Math.PI*2/num),y+r*scale*Math.sin(j*Math.PI*2/num)]
      const [x1,y1]=pos(i,1),[x2,y2]=pos(i+1,1)
      f.beam(x1,y1,x2,y2,.249,.041,.052,tint,'trim')
      f.box(x1,y1,.249,.046,.065,.071,tint,'trim')
      if(i%4===0)f.beam(u,y,x1,y1,.252,.023,.029,tint,'trim')
    }
    f.box(u,y,.231,.115,.115,.161,brass,'trim')
  }
  gear(-.182,1.728,.351,low?12:24,brass)
  gear(.324,1.475,.168,12,copper)
  gear(-.152,1.192,.117,8,brass)
  f.face(.427,2.024,.221,.285,.285,ivory,'print',uv.gauge)
}

function logbook(kit,uv){
  const f=kit.frame()
  const x=38.173,z=-4.91,y=3.722
  f.box(x,y-.048,z,.396,.074,.767,0x5e3522,'wood')
  for(const s of sides){
    f.box(x,y,z+s*.155,.383,.048,.306,0xbba977,'trim')
    const a=f.p(x+.19,y+.027,z+s*.155-.15),b=f.p(x+.19,y+.027,z+s*.155+.15)
    const c=f.p(x-.19,y+.027,z+s*.155+.15),d=f.p(x-.19,y+.027,z+s*.155-.15)
    f.quad('print',ivory,b,a,d,c,uv.log)
  }
  f.box(x+.146,y+.036,z+.18,.014,.013,.198,brass,'trim')
}

export function evidence(kit,uv,low) {
  cordage(kit)
  oilskin(kit)
  mechanism(kit,uv,low)
  logbook(kit,uv)
  const cargo=kit.frame(-34,22,1,0)
  cargo.box(0,.607,.091,.607,.61,.02,0x49351f,'wood')
  cargo.face(0,.607,.104,.582,.57,ivory,'print',uv.manifest)
  const cabinet=kit.frame(15,8,-1,0)
  cabinet.face(-1.149,1.641,.196,.581,.294,ivory,'print',uv.volts)
  for(let j=0;j<3;j++) {
    const z=6.116+j*.093
    cord(cabinet,[14.94,.28,z],[14.949,2.289,z],.031,0,j===2?copper:coal)
    cord(cabinet,[14.94,.28,z],[14.912,.312,7.78],.034,.113,coal)
  }
  const shed=kit.frame(45,29.35,-1,0)
  shed.box(0,1.513,.114,.774,.77,.186,0x774a29,'wood')
  shed.face(0,1.513,.213,.687,.687,ivory,'print',uv.plate1926)
  shed.box(0,1.982,.127,.796,.044,.19,green)
  shed.box(0,1.936,.197,.6,.038,.045,0xffdc91,'light')
}
