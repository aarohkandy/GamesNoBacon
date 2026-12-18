import { boxes } from '../shared/bay.js'
import { extensions } from '../shared/extensions.js'
import { faces } from './bay-buildings.js'
import { seeded } from './bay-surfaces.js'

const rubber=0x201e1c, gold=0xd99b48, cream=0xefd6a3, red=0xad3424, brass=0xcd9761
const iron=0x4a4844, milk=0xe2e1da, dark=0x333632
const sides=[-1,1]
function wheel(f,u,y,v,r,tint,surface='steel',n=20) {
  const p=a=>f.p(u+Math.sin(a)*r,y+Math.cos(a)*r,v)
  const c=f.p(u,y,v)
  for(let j=0;j<n;j++){
    const a=j*Math.PI*2/n,b=(j+1)*Math.PI*2/n
    f.quad(surface,tint,c,p(b),p(a),p(a))
  }
}

function delivery(kit,b,uv,low) {
  const {x,z,w,h,d,tone}=b
  const paint=[0xd2d3c9,0x527577,0xc6914b][tone], f=kit.frame(x,z)
  f.box(0,.61,0,w-.15,.44,d-.12,rubber)
  f.box(0,1.4,-.8,w,1.66,d-1.6,paint,'shell')
  f.box(0,1.03,1.71,w-.08,.84,1.64,paint)
  f.box(0,1.41,2.24,w-.07,.095,.55,paint)
  f.box(0,h-.06,-.25,w-.06,.12,d-.52,milk)
  f.box(0,1.83,1.33,w-.12,.715,.79,dark)
  f.quad('glass',0x99b1be,f.p(-.91,1.45,2.41),f.p(.91,1.45,2.41),
    f.p(.91,2.2,2),f.p(-.91,2.2,2),uv.room7)
  for(const s of sides){
    f.box(.934*s,1.828,1.76,.098,.747,.58,paint)
    f.box(0,.47,2.52*s,w+.036,.24,.12,dark)
    f.box(s*.78,1.14,2.539,.264,.23,.051,0xfed896,'light')
    f.box(s*.93*.93,.94,2.54,.12,.069,.069,0xc55827)
    const side=kit.frame(x+s*w*.5,z,s,0)
    side.face(.62*s,1.53,.008,2.39,.49,0xffffe4,'paint',uv['shop'+(tone+7)])
    side.face(-1.29*s,1.829,.008,1.039,.56,0xacc4c5,'glass',uv.room7)
    side.box(-1.12*s,1.406,.025,.22,.04,.052,iron)
    side.box(-1.97*s,1.62,.083,.15,.281,.176,dark)
    for(const t of sides){
      const u=1.574*t
      wheel(side,u,.467,.023,.492,rubber)
      wheel(side,u,.467,.028,.31,iron)
      wheel(side,u,.467,.031,.21,milk)
      wheel(side,u,.467,.034,.12,dark)
      if(!low)for(let i=0;i<6;i++){
        const angle=i*Math.PI/3
        wheel(side,u+.157*Math.sin(angle),.467+.157*Math.cos(angle),.038,.022,iron,'trim',7)
      }
    }
    for(const t of [-1,1])side.box(0,.82+t*.044,.008,w+.47,.035,.014,t<0?gold:cream)
  }
  f.box(0,1.087,2.537,1.05,.42,.04,iron)
  for(let i=0;i<5;i++)f.face(0,.958+.061*i,2.56,.926,.026,rubber,'trim')
  const rear=kit.frame(x,z-d*.5,0,-1)
  for(const s of sides) {
    rear.box(.452*s,1.445,.01,.874,1.46,.04,paint)
    rear.box(.279*s,1.109,.041,.21,.049,.037,dark)
    rear.box(.942*s,.872,.023,.12,.367,.071,red)
    rear.face(.449*s,1.74,.034,.633,.49,0x9ea5a2,'glass',uv.room7)
  }
  rear.face(0,.61,.08,.354,.204,milk,'paint',uv.load)
}

function tram(kit,b,uv,low) {
  const {x,z,w,h,d}=b
  const f=kit.frame(x,z)
  const wine=0x84291c, ochre=0xc58d45, stained=0x79401f
  f.box(0,.56,0,w-.29,.69,d-.25,dark)
  f.box(0,1.058,0,w-.07,.936,d-.136,wine,'shell')
  f.box(0,2.13,0,w-.35,1.16,d-.91,stained)
  f.box(0,2.81,0,w-.15,.184,d-.15,ochre)
  f.box(0,2.98,0,w+.19,.17,d+.095,wine,'shell')
  f.box(0,3.18,0,w-.79,.3,d-1.05,iron)
  f.box(0,h-.07,0,w-.64,.14,d-.88,0x6d3420,'shell')
  for(const s of sides){
    const side=kit.frame(x+s*w*.5,z,s,0)
    side.box(0,.681,0,d,.11,.12,rubber)
    side.box(0,.807,0,d-.035,.077,.11,ochre)
    for(const y of [.944,1.47,2.56,2.86])side.box(0,y,-.007,d-.11,.066,.098,cream)
    for(let i=-5;i<=5;i++){
      const u=i*.825
      side.box(u-.41,2.085,-.087,.071,1.1,.15,ochre)
      side.face(u,2.081,-.071,.719,.838,0xafbdc3,'glass',uv['room'+((i+12)%5)])
      side.box(u,2.345,-.055,.73,.056,.065,ochre,'trim')
      side.face(u,1.194,-.029,.726,.348,0x9e3525,'trim')
      if(!low)for(let k=-3;k<=3;k++)side.face(u+k*.093,1.194,-.024,.018,.334,wine,'trim')
    }
    side.face(0,1.187,.012,2.74,.482,milk,'paint',uv.shop15)
    for(const t of sides){
      side.box(t*4.21,.395,.034,1.155,.083,.25,dark)
      side.pipe(t*4.53,1.626,.134,.04,2.526,cream)
      for(const offset of [-.469,.469]){
        wheel(side,t*3.11+offset,.394,-.072,.394,rubber)
        wheel(side,t*3.11+offset,.394,-.06,.271,iron)
      }
    }
    const front=kit.frame(x,z+s*d*.5,0,s)
    front.box(0,.568,.006,2.41,.18,.161,dark)
    front.box(0,.825,-.035,2.614,.096,.164,ochre)
    front.box(0,1.434,-.074,2.617,.081,.179,ochre)
    front.box(0,2.084,-.244,2.548,1.2,.176,ochre)
    for(let j=-1;j<=1;j++){
      front.face(j*.82,2.063,-.135,.725,1.016,0xbbc8c7,'glass',uv.room5)
      front.box(j*.82,2.34,-.105,.711,.045,.071,wine)
    }
    front.box(0,2.735,-.066,1.838,.406,.13,rubber)
    front.face(0,2.735,.007,1.802,.361,milk,'neon',uv.shop14)
    wheel(front,0,1.123,.006,.227,brass)
    wheel(front,0,1.123,.015,.174,0xffd498,'light')
    for(const t of sides) {
      front.pipe(t*1.28,2.09,-.025,.047,1.54,cream)
      front.face(t*.935,1.165,-.042,.186,.116,red,'light')
    }
  }
}

function crates(kit,b,uv,low) {
  const {x,y,z,w,h,d,tone}=b
  const world=kit.frame()
  const steel=tone===1, tint=[0xffdba9,0x596f6d,0xb8c9c3][tone]
  world.box(x,y+h*.5,z,w,h,d,tint,steel?'steel':'wood')
  const corner=steel?0x384344:0x694d31
  faces(kit,b,(f,width)=>{
    if(steel){
      for(let u=-width*.5+.2;u<width*.5-.15;u+=.21) {
        if(low)f.face(u,h*.5,.02,.087,h-.21,corner)
        else f.box(u,h*.5,.014,.079,h-.24,.041,tint)
      }
    }else{
      f.beam(-width*.5+.082,.064,width*.5-.082,h-.064,.039,.123,.024,0x967859,'trim')
    }
    for(const s of sides) {
      f.box(s*(width*.5-.055),h*.5,.016,.11,h,.053,corner)
      f.box(0,h*.5+s*(h*.5-.064),.043,width,.128,.045,corner)
      for(const t of sides)if(!low)f.face(s*(width*.5-.084),h*.5+t*(h*.5-.066),.07,.031,.031,iron)
    }
    f.face(width*.233,h*.62,.072,Math.min(.431,width*.31),.238,milk,'paint',uv.load)
    if(!low&&h>1.2)f.face(-width*.345,h*.745,.067,.085,.28,gold,'trim')
  })
}

function palm(kit,b,rand,low) {
  const f=kit.frame(),{x,z,h,w}=b
  f.box(x,h*.5,z,w,h,w,0xb8ada2,'concrete')
  f.box(x,h-.045,z,w+.08,.09,w+.08,ash)
  f.box(x,h+.001,z,w-.193,.01,w-.193,0x3b3528,'trim')
  const height=5.1+rand()*3.55
  f.pipe(x,h+height*.5,z,.173,height,0x8a724c,'wood',9)
  for(let i=0;i<height/.24;i++)f.pipe(x,h+i*.24,z,.181,.038,0x513828,'trim',7)
  for(let i=0;i<8;i++)f.pipe(x,h+height-i*.104,z,.29-.013*i,.129,0x6c5334,'trim')
  const top=h+height
  const count=low?11:17
  for(let i=0;i<count;i++){
    const angle=6.28*i/count+rand()*.17
    const dy=rand()*2.5-1.9,length=1.75+rand()*1.46
    const tint=[0x776428,0x465b22,0x486031,0x678245,0x98a557][i%5]
    const vert=(u,v,t)=>[
      x+Math.cos(angle)*u*length-Math.sin(angle)*v,
      top+dy*u+2.9*u*(1-u)-Math.abs(v)*.45+t,
      z+Math.sin(angle)*u*length+Math.cos(angle)*v
    ]
    const steps=low?5:10
    for(let k=0;k<steps;k++){
      const t=k/steps,e=(k+1)/steps
      const breadth=.094+Math.sin(t*3.12)*.37
      for(const s of sides){
        const m=s*breadth*(.78+rand()*.29)
        f.quad('leaf',tint,vert(t,0,0),vert(t+.097,m,-.15),vert(e+.061,m*.75,-.19),vert(e,0,0))
      }
    }
  }
}

const ash=0x70675b
function promenade(kit,b,low) {
  const {x,z,w,d,h}=b
  const alongZ=d>w
  const f=kit.frame(x,z,alongZ?-1:0,alongZ?0:1)
  const length=Math.max(w,d)
  for(const [y,t] of [[.077,.15],[.39,.052],[.7,.052],[h-.044,.088]]){
    f.box(0,y,0,length,t,.143,y===h-.044?brass:iron)
  }
  for(let k=0;k<length;k+=low?4:2.62){
    const u=k-length*.5
    f.box(u,h*.5,0,.095,h,.137,dark)
    f.box(u,.124,0,.21,.248,.217,iron,'trim')
  }
}

function rails(f) {
  for(const s of [-1,0,1]){
    f.box(s*.765,.008,17.24,.167,.016,54.48,rubber)
    f.box(s*.765,.021,17.24,.068,.018,54.48,0xaba79b)
  }
  for(let i=0;i<56;i++){
    const angle=Math.PI*i/28
    const x=3.71*Math.cos(angle),z=45+3.71*Math.sin(angle)
    const t=(i+1)*Math.PI/28
    const p=(a,r)=>[r*Math.cos(a),.034,45+r*Math.sin(a)]
    f.quad('steel',dark,p(angle,3.58),p(t,3.58),p(t,3.76),p(angle,3.76))
    f.box(x,.039,z,.087,.014,.087,brass,'trim')
  }
}

function elevated(f,b) {
  const {role,x,y,z,w,d,h}=b
  const stair=role==='stair'
  const timber=x<0
  const beam=role==='strut'||role==='guard'||role==='back'
  const base=timber?0x856846:0x3c534e
  f.box(x,y+h*.5,z,w,h,d,beam?base:0xe4ddc6,beam?'steel':timber?'wood':'concrete')
  if(stair)f.box(x,h-.018,z,w+.01,.033,d+.009,base,'steel')
  if(role==='deck'){
    for(const s of sides)f.box(x+s*(w/2-.036),y+h-.072,z,.081,.14,d,base)
    for(let j=-d*.5+.12;j<d*.5;j+=.8)f.box(x,y-.044,z+j,w,.086,.086,base,'trim')
  }
  if(beam&&role!=='strut'){
    f.box(x,y+h-.044,z,w+.083,.087,d+.04,brass)
    for(let j=-d*.5+.11;j<d*.5;j+=1.24)f.box(x,y+h*.5,z+j,w+.046,h,.09,iron)
  }
}

export function street(kit,uv,low) {
  const rand=seeded(9876)
  for(const b of boxes){
    switch(b.kind){
      case 'tram':tram(kit,b,uv,low);break
      case 'van':delivery(kit,b,uv,low);break
      case 'goods':crates(kit,b,uv,low);break
      case 'palm':palm(kit,b,rand,low);break
      case 'rail':promenade(kit,b,low);break
    }
  }
  const f=kit.frame()
  for(const b of extensions.bay)elevated(f,b)
  rails(f)
}

export { wheel }
