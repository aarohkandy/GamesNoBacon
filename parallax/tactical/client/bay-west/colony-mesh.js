import * as T from 'three'

// The dock, boards, flippers and faces live in one indexed mesh. A rigid
// transform moves each float, and a second joint turns each animal's head.
// Blend weights run continuously up the neck so the hide never separates.
export function colonyMesh(){
  const positions=[],uv=[],colors=[],indices=[],weights=[],parts=[]
  const color=new T.Color()
  function vertex(x,y,z,tint,shade=1,weight=0,u=.875,v=.5){
    color.setHex(tint)
    colors.push(color.r*shade,color.g*shade,color.b*shade)
    positions.push(x,y,z)
    weights.push(weight)
    uv.push(u,v)
    return weights.length-1
  }
  function quad(a,b,c,d){
    indices.push(a,b,c)
    if(c!==d)indices.push(a,c,d)
  }
  function part(){
    const item={start:positions.length,end:0,base:new T.Matrix4(),head:null}
    if(parts.length)parts[parts.length-1].end=item.start
    parts.push(item)
    return item
  }
  function skin(a,b){
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length
      quad(a[j],a[k],b[k],b[j])
    }
  }
  function oval(x,y,z,rx,ry,rz,tint,weight,n=7){
    let last=null
    for(const b of [-1.5,-.51,.51,1.5]){
      const ring=[],h=Math.sin(b),w=Math.cos(b)
      for(let i=0;i<n;i++){
        const angle=i*(Math.PI*2/n)
        ring.push(vertex(x+rx*w*Math.cos(angle),y+ry*w*Math.sin(angle),z+h*rz,tint,1,weight))
      }
      if(last)skin(last,ring)
      last=ring
    }
  }

  function finish(scene,atlas){
    parts[parts.length-1].end=positions.length
    const geometry=new T.BufferGeometry()
    const source=new Float32Array(positions),blend=new Float32Array(weights)
    const position=new T.BufferAttribute(source.slice(),3)
    position.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position',position)
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const normal=/** @type {T.BufferAttribute} */(geometry.getAttribute('normal'))
    normal.setUsage(T.DynamicDrawUsage)
    const normals=normal.array.slice()
    const material=new T.MeshStandardMaterial({
      map:atlas,vertexColors:true,roughness:.697,metalness:.014,side:T.DoubleSide
    })
    const colony=new T.Mesh(geometry,material)
    colony.name='West Wharf / sea lions'
    colony.receiveShadow=true
    geometry.boundingSphere=new T.Sphere(new T.Vector3(-126,-.52,0),24.5)
    scene.add(colony)

    // Iterate only occupied vertex ranges. Both matrices contain uniform
    // scale plus rotation so Three's interpolated normals are renormalized
    // in the fragment shader. No rebuilding normals or per-frame garbage.
    const p=position.array,n=normal.array,diff=new Float32Array(16)
    return ()=>{
      for(const {base,head,start,end} of parts){
        const a=base.elements
        if(head){
          const b=head.elements
          for(let k=0;k<16;k++)diff[k]=b[k]-a[k]
        }
        for(let i=start;i<end;i+=3){
          const x=source[i],y=source[i+1],z=source[i+2]
          const nx=normals[i],ny=normals[i+1],nz=normals[i+2]
          const f=blend[i/3]
          for(let j=0;j<3;j++){
            const u=f?a[j]+diff[j]*f:a[j],v=f?a[j+4]+diff[j+4]*f:a[j+4]
            const w=f?a[j+8]+diff[j+8]*f:a[j+8]
            p[i+j]=u*x+v*y+w*z+a[j+12]+(f?diff[j+12]*f:0)
            n[i+j]=u*nx+v*ny+w*nz
          }
        }
      }
      position.needsUpdate=true
      normal.needsUpdate=true
    }
  }
  return {vertex,quad,skin,oval,part,finish}
}
