import { block } from './walkway.js'

// In the glTF's local axes the rescue hatch starts at z = -7.34, 1.59 m
// above the apron. Work in a basis pointing aft, directly out of that hatch.
export const shuttle={
  x:1,y:1.1,z:49,yaw:-Math.PI+.94,
  nx:Math.sin(.94),nz:Math.cos(.94),
  near:7.345,far:11.61,width:2.84,rise:1.59
}
export function belowRamp(u,v) {
  const {x,z,nx,nz}=shuttle
  return {x:x+nz*u+nx*v,z:z-nx*u+nz*v}
}

// Fold consecutive cells with identical stair heights into single slabs.
// The small steps keep diagonal capsule sweeps below the 0.20 m climb limit.
export function boardingSteps() {
  const {x,z,y,nx,nz,near,far,rise,width}=shuttle
  const pitch=.175, count=17
  function level(px,pz){
    const u=nz*(px-x)-nx*(pz-z)
    const v=nx*(px-x)+nz*(pz-z)
    if(Math.abs(u)<1.77&&v>5.28&&v<near)return -1
    if(Math.abs(u)>width*.5-.024||v<near||v>far)return 0
    return Math.max(1,Math.ceil(count*(far-v-.246)/(far-near)))
  }
  const solids=[]
  for(let j=0;j<46;j++){
    const front=50+j*pitch
    let previous=0,start=0
    for(let i=0;i<48;i++){
      const left=4+i*pitch
      const step=level(left+pitch/2,front+pitch/2)
      if(step===previous)continue
      if(previous!==0) {
        const b=block(previous<0?'craft':'ramp',start,front,left,front+pitch,previous<0?4.08:rise*previous/count,y)
        b.step=previous>0
        solids.push(b)
      }
      previous=step
      start=left
    }
  }
  return solids
}
