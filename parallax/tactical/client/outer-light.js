import { garden } from '../shared/garden.js'
import { traceLightField } from './light-bake.js'
import { kingLights,dockLights } from './seattle/fixtures.js'

function conservatory(){
  // Glass admits sunlight. Only the bridge, posts and opaque furnishings
  // interrupt the sky and the plant lights beneath the arched roof.
  const buildings=garden.filter(b=>!['wall','arch','lamp','pine'].includes(b.kind))
  const lamps=[]
  for(const x of [92,108])for(const z of [-27,-9,-1,15]){
    lamps.push([[x,8.4,z],[x,.9,z],3.24,0xffc489,.685])
  }
  return {buildings,lamps}
}

// Project from origins aligned to whole voxels. Cutting only X columns out of
// each temporary bake keeps the parent sampler, the independent hand camera and
// all shader programs on one shared texture with the same vertical precision.
function extend(columns,field){
  const {size,span,data,layers}=field
  const pitch=span/size,ratio=74/span
  const left=columns.filter(c=>c.side<0).reduce((n,c)=>n+c.count,0)
  const width=size+columns.reduce((n,c)=>n+c.count,0)
  const target=new Uint8Array(width*size*layers*4)
  function insert(source,start,offset,n){
    for(let row=0;row<size*layers;row++){
      const begin=(row*size+start)*4
      target.set(source.subarray(begin,begin+n*4),(row*width+offset)*4)
    }
  }
  insert(data,0,left,size)
  for(const {side,count,light} of columns){
    const {buildings,lamps}=light()
    const first=side>0?left+size:0
    const start=Math.floor((size-count)/2)
    const origin=(first-left-start)*pitch
    const point=([x,y,z])=>[(x-origin)*ratio,y,z*ratio]
    const solids=buildings.map(b=>({...b,
      x:(b.x-origin)*ratio,z:b.z*ratio,w:b.w*ratio,d:b.d*ratio,
    }))
    const fixtures=lamps.map(([a,b,r,tint,power])=>[point(a),point(b),r*ratio,tint,power])
    insert(traceLightField(solids,fixtures).data,start,first,count)
  }
  return {...field,width,left,data:target}
}

export function surroundingLights(id,field){
  if(id==='ridge')return extend([
    {side:-1,count:108,light:dockLights},
    {side:1,count:92,light:kingLights}
  ],field)
  if(id==='quad')return extend([{side:1,count:110,light:conservatory}],field)
  return field
}
