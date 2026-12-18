import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { boxes } from '../../shared/quad.js'

// Petals accumulate in small drifts under the canopy and on the edge stones.
export function fallen(group,low){
  const rand=seeded(52999)
  const pos=[],col=[],idx=[]
  function fleck(x,y,z,angle,width,length,color){
    const a=Math.cos(angle),b=Math.sin(angle),n=pos.length/3
    for(const [u,v] of [[-width,0],[0,length],[width,0],[0,-length]]){
      pos.push(x+u*a+v*b,y+rand()*.004,z+u*b-v*a)
      col.push(color.r,color.g,color.b)
    }
    idx.push(n,n+1,n+2,n,n+2,n+3)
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
  const rand=seeded(72420)
  const count=low?310:1210
  const points=new T.BufferGeometry()
  const pos=new Float32Array(count*3),seed=new Float32Array(count*3)
  for(let i=0;i<count;i++){
    seed[3*i]=rand()*38-19
    seed[3*i+1]=rand()*7.1
    seed[3*i+2]=2+rand()*43
  }
  points.setAttribute('position',new T.BufferAttribute(pos,3))
  const gust=new T.Points(points,new T.PointsMaterial({color:0xffc5d0,size:.038,opacity:.83,transparent:true,depthWrite:false}))
  gust.frustumCulled=false
  group.add(gust)
  const water=new T.BufferGeometry()
  const drops=new Float32Array((low?1500:4210)*3)
  water.setAttribute('position',new T.BufferAttribute(drops,3))
  const jets=new T.Points(water,new T.PointsMaterial({color:0xc7eefb,size:.115,transparent:true,opacity:.41,depthWrite:false}))
  jets.position.set(0,.772,-33)
  jets.frustumCulled=false
  group.add(jets)
  return (time,camera,reduced)=>{
    for(let i=0;i<(reduced?count/3:count);i++){
      const k=i*3,t=time*(.52+i%6*.044),phase=(seed[k+1]+t)%7.1
      pos[k]=seed[k]+Math.sin(t*2.4+i)*.49+phase*.4
      pos[k+1]=7.1-phase
      pos[k+2]=seed[k+2]+Math.sin(t*.42+i)*2.7+Math.cos(t*3.8+i)*.32
    }
    points.setDrawRange(0,reduced?count/3|0:count)
    points.attributes.position.needsUpdate=true
    const n=drops.length/3
    for(let i=0;i<n;i++){
      const a=i*2.399963
      const t=(time*(i%2?.59:.84)+i*.261273)%1
      const y=4*t*(1-t)
      const r=i%2?.18+(i%32)/32*t*1.46:2.71-2*t
      drops[3*i]=r*Math.sin(a)
      drops[3*i+1]=y*(i%2?6.24+.695*Math.sin(i*79):1.7)
      drops[3*i+2]=r*Math.cos(a)
    }
    water.attributes.position.needsUpdate=true
  }
}
