import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { goldenGate } from './bay-bridge.js'
import { seeded } from './bay-surfaces.js'
import { bayCoast } from './bay-coast.js'

// Dark brush and folded potrero ridges on the far side of the channel.
// Fixed geometry gives the nearer rocks real parallax from a seaplane.
function hills(f,rand) {
  const colors=[0x4b5143,0x606253,0x494c42,0x3b4643,0x75694a]
  const hill=(x,z)=>Math.sin(x*.021+z*.023)+Math.cos(x*.033-z*.014)*.44+
    .24*Math.sin(x*.09+z*.142)+.08*Math.sin(x*.2-z*.3)
  const base=(x,z)=>39+hill(x,z)*16+12*Math.sin(z*.029)-29*Math.exp(-Math.pow(Math.abs(x)/107,2))
  const vertex=(i,j)=>{
    const x=i*7
    const z=-234-j*16
    return f.p(x,j===0?-2:base(x,z)*Math.min(1,j/4)+j*1.6,z)
  }
  for(let j=0;j<10;j++)for(let i=-74;i<74;i++){
    const color=colors[Math.floor(rand()*colors.length)]
    f.quad('ridge',color,vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1))
  }
  // Landfalls of the side spans. The near landfall is separated from the
  // piers by a narrow opening where the ferries pass.
  for(const s of [-1,1]) {
    for(let i=0;i<18;i++){
      const x=s*(169+i*9),z=-195+i*2
      const h=8+i*1.63+rand()*6
      f.box(x,h*.5-2,z,14,h,61+rand()*39,colors[i%4],'ridge')
    }
  }
}

function pyramid(f,x,z,h) {
  const points=(a,y,r)=>f.p(x+Math.sin(a*Math.PI/2+Math.PI/4)*r,y,z+Math.cos(a*Math.PI/2+Math.PI/4)*r)
  for(let side=0;side<4;side++) {
    for(let k=0;k<34;k++){
      const y=k*h/34, w=(1-k/34)*10.85
      const v=(u,t)=>points(side+u,y+t*h/34,w-t*10.85/34)
      f.quad('stone',0xc2bdb4,v(0,0),v(1,0),v(1,1),v(0,1))
      if(k<23)f.quad('glass',0x596977,v(0,.09),v(1,.09),v(1,.46),v(0,.46))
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

function neighborhoods(f,rand,low) {
  // Steep residential terraces rise above the southern ferry approach.
  const colors=[0x95a4ad,0xbdb594,0xd6cec1,0xb8765c,0xa0b8bc,0xdec6a7,0xa99e84]
  for(let j=0;j<10;j++) {
    const z=65+j*10
    for(let i=-13;i<19;i++) {
      if(i%5===0&&j<3)continue
      const x=i*7.3, h=6.5+j*2.29+(Math.sin(x*.043)+1)*j+rand()*5
      const w=6.8+rand()*.43,d=8.9
      f.box(x,h*.5,z,w,h,d,colors[(j+i+21)%7],'stone')
      f.box(x,h+.11,z,w+.22,.22,d+.33,0xa29382,'stone')
      for(let row=0;row<(low?1:2);row++){
        for(let k=-1;k<=1;k++)f.box(x+k*1.94,h-1.75-row*2.71,z-d*.5-.11,1.26,1.65,.3,0x354457,'glass')
      }
    }
  }
  const x=-39,z=115
  f.pipe(x,32,z,3.61,64,0xead5b6,'stone',18)
  f.pipe(x,63,z,4.71,6.33,0xe9d6bf,'stone',18)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    f.pipe(x+Math.sin(a)*4.6,63,z+Math.cos(a)*4.6,.58,3.8,0x5f5b58,'stone')
  }
  f.pipe(x,66.3,z,4.81,.48,0xedd7bb,'stone',18)
  f.pipe(x,68,z,.079,4,0x5b5f56,'stone')
  f.box(0,-1,98,360,1.91,92,0x5a5648,'stone')
  f.box(160,-1,3,216,1.91,119,0x665f4d,'stone')
  f.box(-90,-1,59,76,1.91,48,0x71675a,'stone')
}

function shoreline(f,low) {
  f.box(0,-.72,0,104.1,1.43,104.1,0x615c4d,'stone')
  for(let i=-51;i<52;i+=2.8){
    f.pipe(i,-.53,-52.19,.17,2.76,0x3d3225,'stone',7)
    f.pipe(-52.2,-.56,i,.19,2.81,0x3c3326,'stone',7)
  }
  for(let i=0;i<5;i++){
    const x=-42+i*21
    f.box(x,-.61,-66,2.6,.43,28,0x78604b,'stone')
    for(let j=0;j<9;j++)for(const s of [-1,1]){
      const z=-53-j*3.25
      f.pipe(x+s*1.18,-.83,z,.126,1.83,0x4c3a2a,'stone',6)
      if(!low)f.pipe(x+s*1.18,.11,z,.13,.22,0xb4aa9c,'stone',6)
    }
  }
}

export function baySky(scene,quality) {
  const low=quality==='low', rand=seeded(13019)
  const sky=bayCoast(scene,low)
  const kit=streetscape(low), world=kit.frame()
  goldenGate(kit.frame(-9,-205,-.177,.984),low)
  hills(world,rand)
  financial(world,rand,low)
  neighborhoods(world,rand,low)
  shoreline(world,low)
  const material=(roughness,metalness=0)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})
  const group=kit.finish('San Francisco / Marin',{
    steel:material(.5,.29),light:new T.MeshBasicMaterial({ vertexColors:true }),
    ridge:material(.94),stone:material(.86),glass:material(.27,.43)
  })
  group.traverse(o=>{o.castShadow=false})
  scene.add(group)
  return sky
}
