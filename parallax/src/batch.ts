import * as THREE from 'three'
import { coastalMaterial, facadeFinish } from './weathering'

type Painted = THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial|THREE.MeshBasicMaterial>
type Batch = {meshes:Painted[];vertexCount:number;indexCount:number;lit:boolean;twoSided:boolean}

/** Static geometry is packed by spatial cell and shader. Reused primitives stay indexed.
 * This also avoids allocating thousands of temporary geometries during world construction. */
export function batchGeometry(input:THREE.Group,output:THREE.Scene) {
  const groups=new Map<string,Batch>()
  const custom:THREE.Mesh[]=[]
  input.updateMatrixWorld(true)
  input.traverse(node=>{
    if(!(node instanceof THREE.Mesh)) return
    const mat=node.material
    if(Array.isArray(mat)|| mat.transparent || mat.map || !(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)){
      custom.push(node)
      return
    }
    const lit=mat instanceof THREE.MeshStandardMaterial
    const p=node.matrixWorld.elements
    const key=[Math.floor((p[12]+18)/36),Math.floor((p[14]+18)/36),lit,mat.side===THREE.DoubleSide].join('/')
    let b=groups.get(key)
    if(!b){
      b={meshes:[],vertexCount:0,indexCount:0,lit,twoSided:mat.side===THREE.DoubleSide}
      groups.set(key,b)
    }
    const n=node.geometry.attributes.position.count
    b.meshes.push(node as Painted)
    b.vertexCount+=n
    b.indexCount+=node.geometry.index?.count??n
  })
  for(const node of custom) output.attach(node)
  const point=new THREE.Vector3(), normal=new THREE.Vector3(), transform=new THREE.Matrix3()
  for(const [key,group] of groups){
    const {vertexCount,indexCount,meshes,lit,twoSided}=group
    const pos=new Float32Array(vertexCount*3)
    const normals=new Float32Array(vertexCount*3)
    const colors=new Float32Array(vertexCount*3)
    const finishes=lit ? new Uint8Array(vertexCount*3):null
    const indices=vertexCount<65535?new Uint16Array(indexCount):new Uint32Array(indexCount)
    let base=0,i=0
    for(const obj of meshes){
      const {geometry,material,matrixWorld}=obj
      if(lit&&!geometry.attributes.normal) geometry.computeVertexNormals()
      transform.getNormalMatrix(matrixWorld)
      const {position,normal:norm,color}=geometry.attributes
      const c=material.color
      const finish=material instanceof THREE.MeshStandardMaterial ? facadeFinish(obj,material) : null
      for(let j=0;j<position.count;j++){
        const k=(base+j)*3
        if(finishes&&finish){finishes[k]=finish[0];finishes[k+1]=finish[1];finishes[k+2]=finish[2]}
        point.fromBufferAttribute(position,j).applyMatrix4(matrixWorld).toArray(pos,k)
        if(lit) normal.fromBufferAttribute(norm,j).applyNormalMatrix(transform).toArray(normals,k)
        // Ground contact tint is baked into the lowest vertices of architecture and props.
        const ao=lit ? .76+.24*THREE.MathUtils.smoothstep(point.y,0,1.25) : 1
        colors[k]=c.r*ao*(color?color.getX(j):1)
        colors[k+1]=c.g*ao*(color?color.getY(j):1)
        colors[k+2]=c.b*ao*(color?color.getZ(j):1)
      }
      const source=geometry.index
      const mirrored=matrixWorld.determinant()<0
      const n=source?.count??position.count
      for(let j=0;j<n;j+=3){
        const a=mirrored?j+2:j,b=mirrored?j:j+2
        indices[i++]=base+(source?source.getX(a):a)
        indices[i++]=base+(source?source.getX(j+1):j+1)
        indices[i++]=base+(source?source.getX(b):b)
      }
      base+=position.count
    }
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.BufferAttribute(pos,3))
    if(lit) g.setAttribute('normal',new THREE.BufferAttribute(normals,3))
    g.setAttribute('color',new THREE.BufferAttribute(colors,3))
    if(finishes)g.setAttribute('finish',new THREE.BufferAttribute(finishes,3,true))
    g.setIndex(new THREE.BufferAttribute(indices,1))
    g.computeBoundingSphere()
    const mat=lit ? coastalMaterial()
      :new THREE.MeshBasicMaterial({vertexColors:true})
    if(twoSided) mat.side=THREE.DoubleSide
    const mesh=new THREE.Mesh(g,mat)
    mesh.name='City / '+key
    mesh.castShadow=mesh.receiveShadow=lit
    mesh.matrixAutoUpdate=false
    output.add(mesh)
  }
  input.clear()
}
