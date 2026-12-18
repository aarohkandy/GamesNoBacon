import * as T from 'three'
import { streetscape } from './metro-kit.js'

// A rail can have thousands of little metal faces planted into the
// concrete. Record only full, opaque boxes as occluders. A three-metre
// grid keeps these tests local to one building, even in the big batches.
const opaque=new Set(['wood','steel','shell','concrete','trim','brick','bark','light'])
const cell=value=>Math.floor(value/3)
const key=(x,z)=>x+1024*z
// Positions in this scene stay within 200 m. Leave a small tolerance
// for coordinates converted to float32 in the shared geometry kit.
const epsilon=.00002
const offset=.00015

function exposed(geometry,grid){
  const p=geometry.attributes.position.array
  const normal=geometry.attributes.normal.array
  const index=geometry.index.array
  let count=0
  for(let j=0;j<index.length;j+=3){
    const a=index[j]*3,b=index[j+1]*3,c=index[j+2]*3
    // A slight shift in the direction that can see the front face keeps
    // the outside of a wall and culls only its buried, inward neighbours.
    const dx=normal[a]*offset,dy=normal[a+1]*offset,dz=normal[a+2]*offset
    const bucket=grid.get(key(cell(p[a]+dx),cell(p[a+2]+dz)))
    let covered=false
    if(bucket){
      const l=Math.min(p[a],p[b],p[c])+dx+epsilon,r=Math.max(p[a],p[b],p[c])+dx-epsilon
      const t=Math.min(p[a+2],p[b+2],p[c+2])+dz+epsilon,end=Math.max(p[a+2],p[b+2],p[c+2])+dz-epsilon
      const lo=Math.min(p[a+1],p[b+1],p[c+1])+dy+epsilon,hi=Math.max(p[a+1],p[b+1],p[c+1])+dy-epsilon
      for(const volume of bucket){
        if(volume[0]<=l&&volume[1]<=lo&&volume[2]<=t&&volume[3]>=r&&volume[4]>=hi&&volume[5]>=end){
          covered=true
          break
        }
      }
    }
    if(!covered){
      index[count++]=index[j]
      index[count++]=index[j+1]
      index[count++]=index[j+2]
    }
  }
  if(count===index.length)return
  // Repack the surviving attribute rows in place. Triangles share
  // consecutive groups of four vertices, but no rows between groups.
  const remap=new Uint32Array(geometry.attributes.position.count)
  for(let j=0;j<count;j++)remap[index[j]]=1
  let kept=0
  for(let j=0;j<remap.length;j++)if(remap[j])remap[j]=++kept
  for(const [name,attribute] of Object.entries(geometry.attributes)){
    const {array,itemSize}=attribute
    const data=new Float32Array(kept*itemSize)
    for(let i=0;i<remap.length;i++){
      if(remap[i]===0)continue
      const k=(remap[i]-1)*itemSize
      for(let t=0;t<itemSize;t++)data[k+t]=array[i*itemSize+t]
    }
    geometry.setAttribute(name,new T.BufferAttribute(data,itemSize))
  }
  for(let j=0;j<count;j++)index[j]=remap[index[j]]-1
  geometry.setIndex(new T.BufferAttribute(index.slice(0,count),1))
}

export function cityBatch(low){
  const kit=streetscape(low),grid=new Map()
  function frame(x=0,z=0,nx=0,nz=1){
    const out=kit.frame(x,z,nx,nz)
    if(nx*nz!==0||Math.abs(nx)+Math.abs(nz)!==1)return out
    const box=out.box
    out.box=(u,y,v,w,h,d,color,surface='steel')=>{
      box(u,y,v,w,h,d,color,surface)
      if(!opaque.has(surface)||Math.min(w,h,d)<.02)return
      const [cx,cy,cz]=out.p(u,y,v),rx=nx===0?w/2:d/2,rz=nx===0?d/2:w/2
      const bounds=[cx-rx,cy-h*.5,cz-rz,cx+rx,cy+h*.5,cz+rz]
      for(let i=cell(cx-rx);i<=cell(cx+rx);i++)for(let j=cell(cz-rz);j<=cell(cz+rz);j++){
        const id=key(i,j)
        let bucket=grid.get(id)
        if(!bucket)grid.set(id,bucket=[])
        bucket.push(bounds)
      }
    }
    return out
  }
  function finish(name,materials){
    const group=kit.finish(name,materials)
    for(const mesh of group.children){
      if(mesh instanceof T.Mesh && opaque.has(mesh.name.slice(name.length+3))){
        exposed(mesh.geometry,grid)
      }
    }
    grid.clear()
    return group
  }
  return {frame,finish}
}
