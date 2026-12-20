import { center,height as y } from '../../shared/cupola.js'
import { amber,cyan,slate,zinc,tar,ice,deep,bronze,teal,sides,red,pearl,copper,olive,shell,gilt } from './palette.js'
import { label,paperUV } from './panels.js'

function cup(f,x,h,z,tone=pearl) {
  f.beam([x,h,z],[x,h+.153,z],.067,tone,'hull',9,true)
  f.beam([x,h+.151,z],[x,h+.155,z],.058,0x291908,'trim',9,true)
  f.beam([x+.073,h+.04,z],[x+.073,h+.12,z],.023,tone,'hull',6,true)
}

function table(f,x,z,w,d,h,low){
  for(const u of sides){
    const a=x+u*(w*.5-.261)
    f.box(a,y+h*.47,z,.173,h*.9,d-.51,slate,'trim',true)
    f.box(a,y+.064,z,.328,.128,d-.32,tar,'trim',true)
    f.box(a,y+h-.132,z,.259,.15,d-.144,deep,'trim',true)
  }
  f.box(x,y+h-.073,z,w,.146,d,bronze,'hull',true)
  f.box(x,y+h+.006,z,w-.064,.031,d-.052,0xa67552,'hull',true)
  if(!low){
    for(let i=0;i<5;i++)f.box(x,y+h+.022,z+d*((i+.5)/5-.5),w-.084,.008,d*.2-.017,
      [0x88523a,0xb07446,0xa16945,0x955a3e,0xb5734d][i],'hull',true)
  }
}
function stool(f,u,z){
  f.beam([u,y,z],[u,y+.072,z],.313,tar,'trim',9,true)
  f.beam([u,y+.07,z],[u,y+.69,z],.077,zinc,'trim',8,true)
  f.beam([u,y+.65,z],[u,y+.71,z],.311,deep,'trim',10,true)
  f.beam([u,y+.7,z],[u,y+.814,z],.297,0x893915,'hull',10,true)
}
function bunks(f,count,low){
  const w=(count===2?6.2:4.7)
  const width=count===2?2.89:3.54
  f.box(0,y+1.963,-1.668,w,3.994,.197,deep,'hull',true)
  for(let j=0;j<count;j++){
    const u=(j-.5*(count-1))*w/count
    for(const s of sides)f.box(u+s*(width*.5),y+1.934,-.785,.14,3.883,1.562,slate,'hull',true)
    for(let i=0;i<2;i++){
      const h=y+i*1.757
      f.box(u,h+.223,-.823,width-.039,.421,1.603,deep,'hull',true)
      f.box(u,h+.472,-.825,width-.258,.262,1.257,shell,'hull',true)
      f.box(u+.25,h+.614,-.746,width-.653,.052,1.25,i?teal:olive,'hull',true)
      f.box(u-width*.31,h+.667,-.792,.469,.209,.794,pearl,'hull',true)
      f.plate(u,h+1.249,-1.524,width-.25,1.42,.117,.132,slate)
      f.box(u,h+1.694,-1.246,width-.472,.097,.043,ice,'light',true)
      f.box(u+.33,h+.867,-.144,width-.855,.061,.059,zinc,'trim',true)
      for(let k=0;k<4;k++) {
        const a=u+width*.453-.107*k
        f.box(a,h+1.085,-.069-.063*(k%2),.118,1.238,.097,0x835348,'hull',true)
      }
      if(!low){
        for(let k=0;k<4;k++){
          f.panel(u-width*.337+k*.23,h+.25,-.007,.109,.066,k===1?red:zinc,'trim')
        }
        label(f,i?'postcard':'data3',u-width*.21,h+1.171,-1.357,.712,.473,1.04)
      }
    }
    f.box(u,y+3.87,-.763,width,.297,1.73,slate,'hull',true)
  }
}

function oxygenBay(f,b,low) {
  const n=b.role==='reservoir'?4:12
  const dx=(Math.max(b.w,b.d)-.1)/n
  for(let i=0;i<n;i++) {
    const u=(i-(n-1)*.5)*dx, v=-.551
    const color=i%4===0?0xb25216:i%3===1?teal:0xb8bfa8
    const side=low?8:11
    const cylinder=(h,t,r,c)=>f.beam([u,y+h,v],[u,y+t,v],r,c,'hull',side,true)
    cylinder(0,.193,.413,deep)
    cylinder(.191,2.352,.382,color)
    cylinder(2.35,2.491,.316,zinc)
    cylinder(2.49,2.62,.218,slate)
    cylinder(2.59,2.925,.085,gilt)
    for(const h of [.47,1.94,2.23])cylinder(h,h+.125,.397,h===1.94?pearl:deep)
    f.beam([u,y+2.72,v],[u,y+2.72,-.26],.117,slate,'trim',8,true)
    f.beam([u,y+2.72,-.26],[u,y+2.72,-.225],.078,red,'hull',8,true)
    f.box(u,y+1.28,-.166,.416,.612,.09,deep,'hull',true)
    f.decal('medic',u,y+1.433,-.113,.392,.127,0xffffff,1.66)
    f.decal('thermal',u,y+1.129,-.113,.359,.134)
    f.glow(u,y+.777,-.122,.173,.032,i%4===2?red:cyan,2.7)
  }
  f.beam([-n*dx*.49,y+2.93,-.551],[n*dx*.49,y+2.93,-.551],.126,zinc,'trim',8,true)
  f.box(0,y+3.23,-.432,n*dx,.299,.812,deep,'hull',true)
  f.box(0,y+3.164,-.022,n*dx-.244,.057,.044,teal,'light',true)
}

function galley(f,zincCount){
  const w=10.05
  f.box(0,y+.488,-.51,w,.957,.886,slate,'hull',true)
  f.box(0,y+1.014,-.42,w,.111,.956,pearl,'hull',true)
  f.box(0,y+1.927,-.977,w,1.712,.088,teal,'hull',true)
  f.box(0,y+2.658,-.42,w,.123,.768,zinc,'trim',true)
  f.box(0,y+2.53,-.411,w,.043,.104,ice,'light',true)
  for(let i=0;i<8;i++){
    const u=(i-3.5)*w/8
    f.plate(u,y+.536,-.066,1.102,.746,.081,.045,deep)
    f.box(u,y+.794,.04,.401,.059,.065,zinc,'trim',true)
    f.plate(u,y+3.186,-.61,1.186,.963,.369,.059,i%3?bronze:copper)
    f.box(u+.343,y+3.041,-.211,.048,.39,.046,slate,'trim',true)
    if(i%3===0){
      f.box(u,y+1.583,-.529,.989,.933,.591,deep,'hull',true)
      label(f,i===3?'night':'data1',u,y+1.821,-.223,.865,.287,1.083)
      f.box(u,y+1.551,-.157,.574,.08,.257,zinc,'trim',true)
      cup(f,u,y+1.087,-.104,copper)
    }else{
      for(let j=0;j<zincCount;j++){
        const x=u-.364+.232*j
        f.beam([x,y+1.083,-.539],[x,y+1.263,-.539],.092,i%2?pearl:bronze,'hull',7,true)
        f.beam([x,y+1.262,-.539],[x,y+1.365,-.539],.059,i%2?teal:red,'trim',7,true)
      }
    }
  }
}

function lockers(f){
  for(let i=0;i<6;i++){
    const x=i*1.058-2.645
    f.box(x,y+1.852,-.36,1.043,3.68,.651,deep,'hull',true)
    f.plate(x,y+1.847,-.028,.975,3.397,.09,.126,i%3===1?bronze:slate)
    f.plate(x,y+1.56,.081,.877,2.104,.034,.087,0x213240)
    f.decal('id'+i,x,y+2.942,.071,.713,.243)
    f.box(x-.314,y+1.382,.141,.072,.36,.111,zinc,'trim',true)
    f.glow(x+.175,y+1.516,.13,.245,.038,i===2?amber:cyan,1.73)
    for(let j=0;j<4;j++)f.box(x,y+.32+j*.043,.073,.61,.024,.019,tar,'trim',true)
  }
}
export function equipment(dock,b){
  const {x,z,w,d,role}=b
  const f=dock.frame(0,0)
  const low=dock.low
  switch(role){
    case 'bunk':bunks(dock.frame(x+w*.5,z,1,0),d>6?2:1,low);break
    case 'tank':
    case 'reservoir':oxygenBay(role==='tank'?dock.frame(x-w*.5,z,-1,0):dock.frame(x,z+d*.5),b,low);break
    case 'galley':galley(dock.frame(x+w*.5,z,1,0),low?1:3);break
    case 'locker': {
      const s=z<13?1:-1
      lockers(dock.frame(x,z+s*d*.5,0,s))
      break
    }
    case 'counter':
      table(f,x,z,w,d,1.064,low)
      for(let i=0;i<4;i++){
        stool(f,x+.751,z+i*1.822-2.743)
        cup(f,x+.068,y+1.097,z+i*1.822-2.743,i%2?pearl:teal)
      }
      break
    case 'desk':
    case 'table':{
      table(f,x,z,w,d,.856,low)
      const roleDesk=role==='desk'
      const h=y+.894
      cup(f,x-.704,h,z+.25,roleDesk?teal:pearl)
      if(roleDesk){
        f.box(x,y+1.171,z-.51,.273,.626,.211,slate,'trim',true)
        f.box(x,y+1.449,z-.47,1.461,.849,.094,tar,'hull',true)
        label(f,x<center?'data3':'data1',x,y+1.449,z-.417,1.358,.746,1.197)
        f.box(x,h+.033,z+.119,.686,.052,.291,deep,'hull',true)
        for(let j=0;j<4;j++)f.box(x,h+.063,z+.016+j*.066,.629,.019,.03,zinc,'trim',true)
      }
      const u=x+.56
      f.surface([[u-.42,h,z+.41],[u+.32,h,z+.47],[u+.35,h,z-.05],[u-.39,h,z-.116]],
        0xffffff,'paintwork',.881,paperUV(roleDesk?'chart':'postcard'))
      break
    }
    case 'settee': {
      const width=w/3
      f.box(x,y+.336,z,w,.672,d,deep,'hull',true)
      for(let i=0;i<3;i++){
        const u=x+(i-1)*width
        f.box(u,y+.706,z-.17,width-.036,.307,1.14,0x925339,'hull',true)
        f.box(u,y+1.142,z+.464,width-.036,1.074,.416,0xa86543,'hull',true)
        f.box(u,y+1.691,z+.489,width-.163,.192,.393,bronze,'hull',true)
      }
      for(const s of sides)f.box(x+s*(.5*w-.1),y+.931,z,.211,.444,1.89,slate,'trim',true)
      break
    }
  }
}
