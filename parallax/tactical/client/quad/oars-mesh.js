import * as T from 'three'
import { knit, raceFinish, swatch } from './oars-paint.js'

const tau=2*Math.PI
const shade=new T.Color()

// The entire eight is one indexed draw. Bones are bound in straight
// segment space, in metres. Sections use millimetres from that joint.
export function kitMesh(palette,low){
  const points=[],tints=[],faces=[],uv=[],indices=[],weights=[],bones=[],seams=[]
  function bone(name,y=0){
    const joint=new T.Bone()
    joint.name=name
    joint.userData.index=bones.length
    joint.position.y=y*.001
    bones.push(joint)
    return joint
  }
  function bind(vertex,scope,tile,u,v,color,k=1){
    points.push(vertex.x*.001,vertex.y*.001,vertex.z*.001)
    tints.push(color.r*k,color.g*k,color.b*k)
    swatch(uv,tile,u,v)
    indices.push(scope[0].userData.index,scope[1].userData.index,0,0)
    weights.push(1-scope[2],scope[2],0,0)
  }
  // Ring order: height, lateral radius, fore-aft radius, fore-aft centre,
  // ambient shading and lateral centre. The front of the crew faces -Z.
  function loft(part,color,rows,options={}){
    const {tile=knit,n=low?7:10,caps=3,shape,profile=1}=options
    const start=points.length/3, last=rows.length-1
    const c=new T.Color(color)
    const vertex=new T.Vector3()
    const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),profile)
    const rigid=[part,part,0]
    for(let j=0;j<=last;j++){
      const [y,w,d,z=0,gain=1,x=0]=rows[j]
      const v=(y-rows[0][0])/(rows[last][0]-rows[0][0])
      const scope=typeof part==='function'?part(y):rigid
      const at=start+j*(n+1)
      seams.push([at,at+n])
      for(let i=0;i<=n;i++){
        const u=i/n, angle=tau*(u-.25), sin=Math.sin(angle), cos=Math.cos(angle)
        vertex.set(x+w*curve(sin),y,z-d*curve(cos))
        shade.copy(c)
        if(shape)shape(vertex,shade,sin,cos,j)
        bind(vertex,scope,tile,u,v,shade,gain)
        if(j<last&&i<n){
          const a=at+i,b=a+n+1
          faces.push(a,b,a+1,a+1,b,b+1)
        }
      }
      if(!j&&caps&1 || j===last&&caps&2){
        const k=points.length/3
        // Caps use a fan on the rim, avoiding any repeated centre poles.
        for(let i=1;i<n-1;i++){
          if(!j)faces.push(at,at+i,at+i+1)
          else faces.push(k-n-1,k-n+i,k-n+i-1)
        }
      }
    }
  }
  function strip(part,color,rows,tile=knit){
    const start=points.length/3, v=new T.Vector3()
    for(const [j,[a,b,k=1]] of rows.entries()){
      for(const [i,pos]of [a,b].entries())bind(v.fromArray(pos),[part,part,0],tile,j/(rows.length-1),i,shade.set(color),k)
      const l=start+j*2
      if(j)faces.push(l-2,l-1,l,l-1,l+1,l)
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setIndex(faces)
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    g.computeVertexNormals()
    const normal=g.attributes.normal, a=new T.Vector3(), b=new T.Vector3()
    for(const [i,j] of seams){
      a.fromBufferAttribute(normal,i).add(b.fromBufferAttribute(normal,j)).normalize()
      normal.setXYZ(i,a.x,a.y,a.z)
      normal.setXYZ(j,a.x,a.y,a.z)
    }
    const team=new T.SkinnedMesh(g,raceFinish(palette))
    team.name='UW / racing crew'
    team.castShadow=true
    team.receiveShadow=true
    team.boundingSphere=new T.Sphere(new T.Vector3(0,.65,0),6.61)
    team.boundingBox=new T.Box3(new T.Vector3(-.92,-.05,-6.45),new T.Vector3(.92,1.35,6.45))
    team.add(...bones)
    team.bind(new T.Skeleton(bones))
    return team
  }
  return {bone,loft,strip,finish,low}
}

export function band(a,b,from,to) {
  return y=>[a,b,T.MathUtils.smoothstep(y,from,to)]
}
export function flex(a,b,c,at,r) {
  const start=band(a,b,at-r,at), end=band(b,c,at,at+r)
  return y=>y<at?start(y):end(y)
}
