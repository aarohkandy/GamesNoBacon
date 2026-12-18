import { district } from '../../shared/bay-district.js'
import { cord } from '../bay-lines.js'
import { tram, promenade } from '../bay-street.js'
import { delivery } from '../bay-delivery.js'
import { cypress } from '../bay-cypress.js'

const ink=0x282821, iron=0x2f423d, ivory=0xe6dec9, oak=0x794a32
const brass=0xc89c5a, red=0x913b27, green=0x364832
const sides=[-1,1]

function shelter(kit,b,uv){
  const {x,z,w,d,h,tone}=b
  const f=kit.frame(x,z)
  const color=tone===1?iron:red
  f.box(0,1.47,0,w,2.94,d,color,'wood')
  f.box(0,h-.314,0,w+.427,.326,d+.53,ivory)
  f.box(0,h-.136,0,w+.47,.091,d+.65,color)
  for(const s of sides){
    const g=kit.frame(x,z+s*d*.5,0,s)
    g.box(0,2.921,.075,w-.35,.79,.127,brass)
    g.face(0,2.921,.151,w-.473,.66,ivory,'paint',uv['shop'+(tone===1?8:9)])
    g.face(0,1.583,.021,w-.432,1.73,ink,'trim')
    for(let k=-1;k<=1;k++)g.face(k*w*.301,1.59,.034,w*.285,1.559,0xa8afa0,'glass',uv['room'+(k+tone)])
    g.box(0,.808,.19,w-.164,.143,.478,oak,'wood')
    g.box(0,2.487,.217,w-.253,.126,.61,color)
    for(const side of sides){
      g.box(side*(w*.5-.043),1.501,.039,.138,3.01,.128,ivory,'trim')
    }
  }
}

function planting(f,b,low){
  const {x,z}=b
  f.box(x,.386,z,2,.742,2,0x918274,'concrete')
  f.box(x,.744,z,1.878,.133,1.893,green,'leaf')
  for(const s of sides) {
    f.box(x+s*.96,.759,z,.171,.204,2.118,0xccc39e,'concrete')
    f.box(x,.759,z+s*.973,1.792,.204,.157,0xccc39e,'concrete')
  }
  if(!low)for(let i=0;i<22;i++){
    const a=i*2.37,t=1+.212*Math.sin(i*1.46)
    const p=(s,r,y)=>f.p(x+Math.sin(a+s)*r,y,z+Math.cos(a+s)*r)
    f.quad('leaf',i%3===0?0x536536:0x86823e,p(-.26,.24,.79),p(.26,.24,.79),p(.09,.83,t),p(0,.91,t+.04))
  }
}

function bench(kit,b){
  const {x,z,w,d,y}=b
  const s=d>w?kit.frame(x,z,-1,0):kit.frame(x,z)
  const l=Math.max(w,d)
  for(const side of sides)s.box(side*l*.37,y+.269,0,.074,.538,.58,iron)
  for(let k=-2;k<=2;k++)s.box(0,y+.499,k*.129,l,.077,.109,oak,'wood')
  for(const u of [-.36,.36])s.box(l*u,y+.724,-.26,.089,.673,.088,iron)
  s.box(0,y+.917,-.266,l,.254,.077,oak,'wood')
}

function sculpture(kit,b){
  const f=kit.frame(b.x,b.z)
  f.box(0,.227,0,3.04,.454,3.04,0x847c70,'concrete')
  for(let i=0;i<15;i++){
    const a=i/15*Math.PI
    const frame=kit.frame(b.x,b.z,Math.sin(a),Math.cos(a))
    const y=.59+.344*i
    const w=1.41+.621*Math.cos(a*2)-.242*Math.cos(4*a)
    frame.box(0,y,0,w,.31,w*.85,i%3===0?0xc76838:0x8c321d,'steel')
    frame.box(w*.41,y,0,.062,.316,w*.87,brass,'trim')
  }
  f.face(0,.232,1.534,.71,.341,brass,'trim')
}

function catenary(kit,uv,low) {
  const f=kit.frame()
  for(const s of [-1,0,1]){
    f.box(91,.012,16+s*.765,78,.024,.17,ink)
    f.box(91,.03,16+s*.765,78,.018,.071,0xafa399)
  }
  const locations=[54.44,69,92,112,128.964]
  for(let i=0;i<locations.length;i++){
    const x=locations[i]
    for(const side of sides) {
      const z=16+side*5.484
      const p=kit.frame(x,z,-side,0)
      p.pipe(0,3,0,.078,6.06,iron,'steel',7)
      p.pipe(0,.486,0,.149,.972,iron,'steel',8)
      p.pipe(0,.974,0,.136,.086,brass,'trim',7)
      p.box(0,5.55,0,.171,.116,.171,brass)
      p.box(0,4.821,0,.33,.366,.31,ink)
      p.box(0,4.815,0,.278,.281,.347,0xffdea6,'light')
      if(!low||i===1){
        p.box(-.383,3.554,0,1.16,.343,.068,ivory)
        p.face(-.383,3.554,.042,1.115,.308,ivory,'district',uv.downtown16)
      }
    }
    cord(f,[x,5.68,10.516],[x,5.68,21.484],.023,.49,ink)
    const next=locations[i+1]
    if(next)for(const s of sides)cord(f,[x,5.19,16+s*.54],[next,5.19,16+s*.54],.024,.167,ink,11)
  }
}

function rotator(kit,b,s) {
  return {
    frame:(u=0,v=0,nx=0,nz=1)=>kit.frame(b.x+v*s,b.z-u*s,nz*s,-nx*s)
  }
}

export function avenue(kit,uv,low){
  const f=kit.frame()
  catenary(kit,uv,low)
  f.box(91,-.68,0,78,1.346,104,0x685e53,'concrete')
  for(const b of district){
    switch(b.role){
      case 'wharfStand': shelter(kit,b,uv);break
      case 'tree': planting(f,b,low);break
      case 'bench':case 'seat': bench(kit,b);break
      case 'sculpture': sculpture(kit,b);break
      case 'van':delivery(rotator(kit,b,b.tone===0?1:-1),{...b,x:0,z:0},uv,true);break
      case 'tram':tram(rotator(kit,b,-1),{...b,x:0,z:0,w:b.d,d:b.w},uv,low,true);break
      case 'cityRail':case 'seaRail':promenade(kit,b,low);break
    }
  }
}

export function avenueTrees(f,tiles,rand) {
  for(const b of district){
    if(b.role!=='tree')continue
    const grove=b.x>101&&b.z<10
    const h=grove?16.21+rand()*5.98:6.68+rand()*4.12
    cypress(f,tiles,b.x,.625,b.z,grove?3.7:3.1,h,rand)
    f.pipe(b.x,.48+.175*h,b.z,.187,.36*h,0x513923,'stone',6)
  }
}
