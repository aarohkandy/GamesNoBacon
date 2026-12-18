import { harbor } from '../shared/bay-explore.js'
import { cord } from './bay-lines.js'
import { seeded } from './bay-surfaces.js'

const dark=0x1c2c2c, metal=0x647170, brass=0xb78647, rope=0xbd995f
const ink=0x27333a, white=0xffeccc, red=0xb74421, sea=0x38605e
const sides=[-1,1]

export function lifeRing(f,u,y,v,r,low,surface='trim'){
  const n=low?12:20
  const at=(angle,reach)=>[u+Math.sin(angle)*r*reach,y+Math.cos(angle)*r*reach]
  for(let j=0;j<n;j++){
    const a=j*2*Math.PI/n,b=(j+1)*2*Math.PI/n
    const [x1,y1]=at(a,.85),[x2,y2]=at(b,.85)
    const strapping=j%(n/4)===0
    f.beam(x1,y1,x2,y2,v,r*.32,r*.33,strapping?white:red,surface)
    if(!low){
      const [u,t]=at(a,strapping?.93:1.12),[q,m]=at(b,1.083)
      cord(f,f.p(u,t,v+r*.16),f.p(q,m,v+r*.16),.012,0,rope)
    }
  }
}

function paperBoat(f,x,y,z,scale){
  const point=(dx,dy,dz)=>f.p(x+scale*dx,y+scale*dy,z+scale*dz)
  for (const side of sides){
    const a=point(-.41,0,side*.16), b=point(.41,0,side*.16)
    const c=point(.68,.41,0), d=point(-.68,.41,0)
    const p=point(.39,.027,0), q=point(-.39,.027,0),tip=point(.09,.579,side*.04)
    f.quad('leaf',side>0?0xe2daba:0xe5cb93,a,b,c,d)
    f.quad('leaf',side>0?0xefe6c9:0xc2bca9,p,q,tip,tip)
    f.quad('leaf',0xb6a383,a,point(0,.377,.03*side),b,b)
  }
}

// A dark dorsal ridge and silver belly, with two folded tail lobes.
function catchOfDay(f,x,z,angle,tint){
  const cos=Math.cos(angle), sin=Math.sin(angle)
  const p=(u,v,y)=>f.p(x+u*cos-v*sin,1.234+y,z+v*cos+u*sin)
  const head=p(.224,0,.051),tail=p(-.217,0,.047)
  for(const s of sides){
    const q=p(.065,.095*s,.063), b=p(-.108,.072*s,.049)
    const top=p(.077,0,.126), rear=p(-.102,0,.109)
    const c=s>0?tint:0xa0b9b8
    f.quad('leaf',c,head,q,top,top)
    f.quad('leaf',c,top,q,b,rear)
    f.quad('leaf',c,tail,b,rear,rear)
    f.quad('leaf',0xc9d2c7,head,q,b,tail)
    const outer=p(-.311,.072*s,.088)
    f.quad('leaf',tint,tail,outer,p(-.269,0,.073),p(-.269,0,.073))
  }
  f.quad('leaf',ink,p(.132,0,.105),p(.162,0,.105),p(.157,.019,.112),p(.134,.019,.112))
}

function boxOfIce(f,u,z0,rand,low,tone) {
  const y=1.149
  f.box(u,y,z0,.966,.077,1.26,0xabc0bd,'trim')
  for(const s of sides){
    f.box(u+s*.499,y+.036,z0,.061,.158,1.31,0x976744,'wood')
    f.box(u,y+.036,z0+s*.621,1,.158,.057,0x895633,'wood')
  }
  for(let i=0;i<(low?9:33);i++){
    const x=u+rand()*.798-.399,z=z0+rand()*1.11-.53
    const p=f.p(x,y+.094,z)
    f.quad('leaf',i%3?0xe7ddc4:0x95b7b6,p,f.p(x-.038,y+.036,z-.15),f.p(x+.11,y+.04,z-.05),f.p(x+.11,y+.04,z-.05))
  }
  if(tone===2) {
    for(let k=0;k<5;k++)paperBoat(f,u+(k%2?.185:-.177),y+.094,z0+(k-2)*.216,.357)
  }else{
    for(let j=0;j<(low?3:5);j++){
      const hue=tone===0?0x4a696b:0xaa6351
      catchOfDay(f,u+.062*rand()-.027,z0+(j-2)*.231,.15+rand()*.33+(j%2?Math.PI:0),hue)
    }
  }
}

function spool(f,x,z,low,tint){
  f.pipe(x,1.413,z,.211,.603,tint,'trim',10)
  for(const y of [1.132,1.718])f.pipe(x,y,z,.27,.056,dark,'steel',10)
  if(!low)for(let h=1.173;h<1.698;h+=.063){
    f.pipe(x,h,z,.219,.043,tint===rope?0xd9b27d:metal,'trim',10)
  }
  f.pipe(x,1.762,z,.068,.057,brass,'trim',7)
}

function marineStall(f,uv,low,i){
  if(i===0){
    for(const u of [-1.16,-.36,.44,1.24])spool(f,u,.472,low,u<0?metal:rope)
    f.face(-.36,1.439,.701,.177,.179,white,'print',uv.manifest)
    for(const s of sides)spool(f,.749*s,-.381,low,dark)
  }else if(i===1){
    for(let j=0;j<3;j++){
      const u=-1.024+j*1.037
      f.box(u,1.427,.19,.94,.622,.942,[sea,red,0x857565][j])
      f.box(u,1.793,.19,1.016,.13,1,white,'shell')
      f.box(u,1.597,.678,.293,.094,.081,dark)
      f.face(u,1.348,.67,.517,.219,white,'print',uv.fragile)
    }
  }else{
    for(let j=0;j<3;j++){
      const x=(j-1)*1.151
      f.pipe(x,1.401,-.11,.353,.585,j%2?dark:red,'steel')
      f.pipe(x,1.703,-.11,.383,.066,brass,'trim')
      f.pipe(x,1.748,-.11,.327,.041,ink,'trim')
      for(let k=-2;k<=2;k++) {
        const dx=x+k*.084
        f.beam(dx,1.791,dx+k*.187,2.798+Math.sin(k*7)*.27,-.11,.024,.025,rope,'trim')
      }
    }
  }
}

export function stalls(kit,uv,low){
  const rand=seeded(1024)
  let west=0,east=0
  for(const b of harbor.filter(b=>b.role==='stall')){
    const {x,z}=b
    const fish=x<0, side=x<(fish?-42:41)?1:-1
    const f=kit.frame(x,z,side,0)
    const index=fish?west++:east++
    const finish=fish?0x843327:sea
    for(const s of sides){
      for(const t of sides)f.box(s*1.224,1.514,t*1.683,.074,2.944,.102,finish)
      f.box(s*1.188,2.996,0,.1,.091,3.44,finish)
      f.box(s*1.07,2.893,.58,.116,.114,.114,0xffcd96,'light')
    }
    f.box(0,2.929,1.603,2.582,.462,.088,finish)
    const key=fish?(index===0?'plaque5':'burst'):index===0?'plaque2':'pier'
    f.face(0,2.927,1.654,index===0?2.23:.917,index===0?.417:.396,white,'print',uv[key])
    // The ice boxes face the passing crowd. The marine spools and
    // tall rods run along the long axis to keep the sight line open.
    if(fish){
      for(const s of sides)for(const t of sides){
        const boats=index===1&&t>0
        boxOfIce(f,s*.544,t*.775,rand,low,boats?2:(s*t>0?0:1))
      }
      if(index===1)f.face(0,.746,1.886,.62,.621,white,'print',uv.manifest)
    }else{
      marineStall(kit.frame(x,z),uv,low,index)
      if(index===1||index===3)lifeRing(f,.241,.597,1.899,.39,low)
    }
    for(let j=-2;j<=2;j++){
      f.box(j*.464,.553,1.822,.382,.891,.068,finish,'trim')
      f.face(j*.464,.546,1.863,.32,.791,0x825d3a,'wood')
    }
  }
}
