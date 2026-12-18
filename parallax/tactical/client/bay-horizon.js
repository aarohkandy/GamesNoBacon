import { boatyard } from './bay-boatyard.js'
import { marina, harborTug } from './bay-marina.js'
import { gates } from '../shared/bay-explore.js'
import { terraces } from './bay-terraces.js'
import { headlands } from './bay-headlands.js'
import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { goldenGate } from './bay-bridge.js'
import { seeded } from './bay-surfaces.js'
import { bayCoast } from './bay-coast.js'

function pyramid(f,x,z,h) {
  const points=(a,y,r)=>f.p(x+Math.sin(a*Math.PI/2+Math.PI/4)*r,y,z+Math.cos(a*Math.PI/2+Math.PI/4)*r)
  for(let side=0;side<4;side++) {
    for(let k=0;k<34;k++){
      const y=k*h/34, w=(1-k/34)*10.85
      const v=(u,t,offset=0)=>points(side+u,y+t*h/34,w-t*10.85/34+offset)
      f.quad('stone',0xc2bdb4,v(0,0),v(1,0),v(1,1),v(0,1))
      if(k<23)f.quad('glass',0x596977,v(0,.09,.045),v(1,.09,.045),v(1,.46,.045),v(0,.46,.045))
    }
  }
  for(const s of [-1,1])f.box(x,h*.29,z+s*4.67,3.09,h*.58,3,0xcac7bb,'stone')
}

function financial(f,rand,low) {
  pyramid(f,108,-32,72)
  f.pipe(128,41,12,8.9,82,0x506372,'glass',18)
  for(let k=0;k<8;k++) f.pipe(128,82+k*.87,12,8.9-k*.49,.9,0x7b8d92,'glass',18)
  for(let k=0;k<30;k++)f.pipe(128,k*2.74,12,9.01,.31,0x8f9c99,'stone',18)
  for(let i=0;i<71;i++){
    const x=78+rand()*124,z=-65+rand()*175
    if(Math.hypot(x-108,z+32)<12||Math.hypot(x-128,z-12)<13)continue
    const w=8+rand()*16,d=9+rand()*19,h=9+rand()*rand()*Math.min(50,(x-71)*.9)
    const color=[0x7c8585,0xb7aca0,0x536578,0x6e807f][i%4]
    f.box(x,h*.5,z,w,h,d,color,'stone')
    f.box(x,h+.81,z,w*.74,1.7,d*.45,0x5a5e5a,'stone')
    for(let y=2.5;y<h-.53;y+=2.55) {
      f.box(x,y,z,w+.12,.99,d+.115,i%2?0x495863:0x354658,'glass')
    }
    if(!low)for(let a=-d*.5+.71;a<d*.5;a+=2.87){
      f.box(x-w*.5,h*.5,z+a,.17,h,.35,0xbab5a9,'stone')
    }
  }
}

function shoreline(f) {
  f.box(0,-.72,0,104.1,1.43,104.1,0x615c4d,'stone')
  for(let i=-51;i<52;i+=2.8){
    if(!gates.some(([l,r])=>i>l-.12&&i<r+.12))f.pipe(i,-.53,-52.19,.17,2.76,0x3d3225,'stone',7)
    f.pipe(-52.2,-.56,i,.19,2.81,0x3c3326,'stone',7)
  }
}

export function baySky(scene,quality) {
  const low=quality==='low', rand=seeded(13019)
  const kit=streetscape(low), world=kit.frame()
  goldenGate(kit.frame(-9,-205,-.177,.984),low)
  financial(world,rand,low)
  const {material:terrace,tiles}=terraces(world,low)
  const tideline=headlands(scene,low,world,tiles)
  const sky=bayCoast(scene,low,tideline)
  shoreline(world)
  marina(kit,low)
  const boat=boatyard(low)
  const tug=harborTug(scene,low,boat)
  const material=(roughness,metalness=0)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})
  const group=kit.finish('San Francisco / Marin',{
    steel:material(.5,.29),light:new T.MeshBasicMaterial({ vertexColors:true }),
    leaf:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.71}),
    boat,terrace,stone:material(.86),glass:material(.27,.43)
  })
  group.traverse(o=>{o.castShadow=false})
  scene.add(group)
  return (time,camera)=>{
    sky(time,camera)
    tug(time)
  }
}
