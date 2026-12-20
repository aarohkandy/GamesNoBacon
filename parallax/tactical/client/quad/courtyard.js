import { fountain } from './fountain.js'
import { petals } from './spring.js'
import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { boxes } from '../../shared/quad.js'

// Petals accumulate in small drifts under the canopy and on the edge stones.
export function fallen(group,low){
  const rand=seeded(52999)
  const pos=[],col=[],idx=[]
  function fleck(x,y,z,angle,width,length,color){
    const a=Math.cos(angle),b=Math.sin(angle),n=pos.length/3
    for(const [u,v] of [[-width,0],[-.62*width,.88*length],[.42*width,length],
      [width,.22*length],[.84*width,-.64*length],[0,-length]]){
      pos.push(x+u*a+v*b,y+rand()*.004,z+u*b-v*a)
      col.push(color.r,color.g,color.b)
    }
    idx.push(n,n+1,n+2,n,n+2,n+3,n,n+3,n+4,n,n+4,n+5)
  }
  const pink=new T.Color()
  for(const b of boxes.filter(b=>b.kind==='cherry')){
    for(let i=0;i<(low?186:545);i++){
      const t=rand()*Math.PI*2
      const r=rand()**.66*6.66
      const x=b.x+r*Math.sin(t),z=b.z+r*Math.cos(t)
      const hue=rand()*.57+.43
      if(i%3===0&&Math.abs(b.x)===5)fleck(Math.sign(x)*(2.14+rand()**.42*.865),.012,z,t,.024,.043,pink.setRGB(hue,hue*.49,hue*.54))
      else fleck(x,.03,z,t,.012+rand()*.019,.022+rand()*.026,pink.setRGB(hue,hue*.56,hue*.61))
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
  group.add(m)
  m.receiveShadow=true
}

export function springAir(group,low){
  const drift=petals(group,low)
  const spray=fountain(group,low)
  return (time,camera,reduced)=>{
    drift(time,camera,reduced)
    spray(time,camera,reduced)
  }
}
