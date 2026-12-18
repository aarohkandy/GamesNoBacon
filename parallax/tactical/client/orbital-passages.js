import { habitat } from './aphelion/habitat.js'
import { rescueTrail,rescueSignal } from './orbital-rescue.js'
import { rescueRamp } from './orbital-gangway.js'
import { wardLighting } from './orbital-ward-light.js'
import { launch,launchEdge,recovery,capeExplore } from '../shared/cape-explore.js'
import { boxes } from '../shared/arena.js'
import { dockyard } from './orbital-geometry.js'
import { shipMaterials } from './orbital-materials.js'
import { buildOrbital } from './orbital.js'
import { isolationWard } from './orbital-ward.js'
import { launchMachinery } from './orbital-launch.js'

const tar=0x131c24,black=0x202c35,graphite=0x3e515f,steel=0x7b8c96,zinc=0x98a6aa
const brass=0xdd8d32,rust=0x963912,amber=0xffb347,red=0xff481a,cream=0xd3cec2,ice=0xd2f4ff
const sides=[-1,1]

function grating(f,x,z,w,d,tone,low) {
  f.box(x,-.077,z,w-.029,.164,d-.026,tone,'hull',true)
  for(const s of sides) {
    const u=x+s*(w*.5-.23),v=z+s*(d*.5-.227)
    f.box(u,.007,v,.241,.005,.063,tar,'trim')
    f.box(u,.009,v,.184,.005,.031,steel,'trim')
    if(!low){
      const latch=z-s*(d*.5-.14)
      f.beam([u,.005,latch],[u,.013,latch],.061,black,'trim',6,true)
      f.box(u,.015,latch,.041,.004,.01,zinc,'trim')
    }
  }
}

function bridge(dock,b,stencil) {
  const l=b.l,t=b.t,r=b.r,back=Math.min(b.b,-36.996)
  const x=(r+l)*.5,z=(t+back)*.5,w=r-l,d=back-t
  dock.locate(x,z)
  const f=dock.frame(0,0)
  f.box(x,-.371,z,w,.507,d,black,'hull',true)
  f.box(x,-.76,z,w-.612,.415,d,graphite,'hull',true)
  f.box(x,-1.34,z,Math.min(w-.7,6.33),.821,d,black,'trim',true)
  const n=Math.round(w/2.14),rows=Math.max(2,Math.round(d/2.56))
  for(let i=0;i<n;i++)for(let j=0;j<rows;j++) {
    const px=l+(i+.5)*w/n,pz=t+(j+.5)*d/rows
    const tone=[0x4c5f6b,0x485761,0x687984,0x536570,0x536473][(i+3*j)%5]
    grating(f,px,pz,w/n,d/rows,tone,dock.low)
  }
  const ward=z<-56&&z>-76
  for(const s of sides){
    const u=x+s*1.52
    f.box(u,.01,z,.076,.006,d-.17,ward?0x55b2b2:cream,'trim')
    f.box(u+s*.157,.012,z,.168,.012,d-.07,tar,'trim')
    f.box(u+s*.331,.009,z,.068,.008,d-.2,black,'trim')
    f.box(x+s*(w/2-.312),.01,z,.084,.01,d-.134,brass,'trim')
    for(let k=0;k<rows;k++) {
      const v=t+(k+.5)*d/rows
      f.box(u+s*.154,.019,v,.065,.013,.932,ward?ice:amber,'light')
      f.box(u+s*.154,.021,v+.667,.077,.012,.186,steel,'trim')
      if(!dock.low)for(let j=0;j<7;j++)f.box(u+s*.154,.017,v-.691-.065*j,.161,.014,.028,graphite,'trim')
      if(w>12) {
        const side=x+s*(w*.5-.53)
        for(let j=0;j<4;j++) {
          const z0=v+(j-1.5)*.59
          f.surface([[side-.134,.014,z0+.131],[side+.146,.014,z0-.139],
            [side+.146,.014,z0-.314],[side-.134,.014,z0-.044]],k%3?brass:cream,'hull')
        }
      }
    }
    // Lateral buttresses span the hollow keel. The lower runs feed the
    // ignition strips on the two catapults alongside the footway.
    for(let i=0;i<Math.ceil(d/5);i++) {
      const v=t+(i+.5)*d/Math.ceil(d/5)
      f.beam([s*(w*.5-.93),-.53,v],[s*13,-4.23,v],.558,graphite,'hull',5)
      f.beam([s*(w*.5-.76),-.61,v],[s*2.38,-3.7,v],.406,black,'hull',5)
      f.beam([s*1.43,-2.14,v+.78],[s*13,-3.06,v+.78],.19,rust)
    }
    f.box(s*2.01,-2.443,z,3.606,1.899,d,black,'hull',true)
    f.beam([s*3.99,-2.363,t],[s*3.99,-2.363,back],.26,steel)
  }
  const id=z>-47?'launch':z>-55?'quarantine':z>-76?'hold':z>-92?'lifeboat':'telescope'
  const span=1.34,zz=back-2.17
  f.surface([[-span,.014,zz+.34],[span,.014,zz+.34],[span,.014,zz-.34],[-span,.014,zz-.34]],
    cream,'marking',.831,stencil(id).uv)
  for(const side of sides)for(let i=0;i<2;i++){
    const a=side*.422,v=t+1.07+i*.224
    if(side<0)f.surface([[a,.013,v+.21],[0,.013,v],[0,.013,v-.13],[a,.013,v+.081]],cream,'trim')
    else f.surface([[0,.013,v],[a,.013,v+.21],[a,.013,v+.081],[0,.013,v-.13]],cream,'trim')
  }
}

function handrail(dock,b) {
  const {x,y,z,w,d}=b,across=w>d,span=Math.max(w,d)
  if(span<.11)return
  dock.locate(x,z)
  const f=dock.frame(x,z,across?0:-Math.sign(x),across?1:0)
  f.box(0,y+.108,0,span,.215,.174,graphite,'hull',true)
  f.box(0,y+.229,0,span,.045,.186,brass,'trim',true)
  f.beam([-span/2,y+1.177,0],[span/2,y+1.177,0],.061,zinc,'trim',7,true)
  for(const high of [.59,.916])f.box(0,y+high,0,span,.045,.052,steel,'trim',true)
  const posts=Math.max(1,Math.round(span/2))
  for(let i=0;i<=posts;i++) {
    const u=(i/posts-.5)*(span-.11),lamp=i%3===0
    f.box(u,y+.637,0,.116,1.155,.154,black,'trim',true)
    f.plate(u,y+.712,.077,.104,.671,.038,.022,steel,'trim')
    f.box(u,y+.209,0,.191,.249,.171,black,'hull',true)
    f.box(u,y+1.158,0,lamp?.23:.149,.138,.161,lamp?rust:graphite,'trim',true)
    if(lamp) {
      f.box(u,y+1.184,0,.176,.05,.184,y?amber:ice,'light',true)
      if(!dock.low)f.halo(u,y+1.18,.097,.32,y?amber:ice,.061)
    }
    if(!dock.low)f.box(u,y+.829,0,.127,.072,.167,brass,'trim',true)
  }
}

function approach(dock) {
  const f=dock.frame(0,0)
  for(const b of recovery) {
    const {x,h,z,w,d}=b
    if(b.role==='bridge')handrail(dock,b)
    if(b.role==='stair'){
      f.box(x,h-.122,z,w,.239,d,black,'hull',true)
      f.box(x,h-.055,z,w,.112,d-.007,steel,'hull',true)
      f.box(x,h-.015,z-d/2,w,.043,.048,brass,'trim',true)
      f.box(x,h-.089,z-d/2-.002,1.03,.031,.01,ice,'light',true)
      if(!dock.low)for(let j=0;j<5;j++)f.box(x,h-.001,z+(j-2)*.054,w-.08,.009,.024,graphite,'trim')
      for(const dir of sides)f.box(x+dir*(w*.5-.31),h-.044,z,.383,.103,d-.004,rust,'hull',true)
    }
  }
  for(const x of [-2.09,4.09]) {
    for(const h of [.046,.681,1.212]){
      f.beam([x,h,35.2],[x,h+1.1,37.73],h<.1?.143:.056,h<.1?black:zinc,'trim',8,true)
    }
    for(let i=0;i<3;i++){
      const z=35.26+1.2*i,h=1.22+.55*i
      f.box(x,h*.5,z,.143,h,.152,graphite,'trim',true)
      f.box(x,h,z,.181,.144,.183,rust,'trim',true)
      f.box(x,h+.046,z,.19,.05,.19,i===0?ice:red,'light',true)
    }
  }
}

export function buildCarrierArea(scene,quality='medium') {
  const stock=shipMaterials(quality==='low')
  const architecture=buildOrbital(scene,quality,stock)
  const gallery=habitat(scene,stock,quality)
  const lighting=wardLighting(stock)
  const dock=dockyard(quality,lighting.materials)
  for(const b of launch)bridge(dock,b,stock.stencil)
  for(const b of launchEdge)handrail(dock,b)
  const scan=isolationWard(dock,scene)
  const cycle=launchMachinery(dock,scene)
  const fore=dock.finish(scene)
  fore.name='Aphelion / forward service decks'
  fore.userData.skipDeckReflection=true
  const stairs=dockyard(quality,stock)
  approach(stairs)
  rescueRamp(stairs)
  const landing=stairs.finish(scene)
  const fragments=dockyard(quality,stock)
  rescueTrail(fragments)
  const trail=fragments.finish(landing)
  trail.name='Aphelion / second heartbeat'
  const signal=rescueSignal(trail,fragments)
  landing.name='Aphelion / Tern service stairs'
  landing.userData.skipDeckReflection=true
  landing.visible=boxes===capeExplore.boxes
  return function update(time,camera){
    architecture(time,camera)
    gallery(time,camera)
    landing.visible=boxes===capeExplore.boxes
    if(landing.visible)signal(time)
    lighting.update(time,scan(time))
    cycle(time,camera)
  }
}
