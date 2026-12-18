import * as THREE from 'three'
import { Parts } from './model-parts.js'
import { uniform, ALLOY, PLATE, RUBBER, GLASS } from './operator-mesh.js'

const soft = new Set([0x10181f,0x19232d,0x26333c])
const hard = new Set([0x52606a,0x738390,0x526571])

// Reuse the operator's calibrated atlas for the shells and the existing
// unlit batch for the lenses. Project each insert before it is rotated,
// so the grain stays with that particular grip, dial or side panel.
export class PeerParts extends Parts {
  constructor() {
    super(true)
    this.rolled = true
    this.uv = []
    this.detail = []
    this.panel = 0
    this.coat = null
  }

  mark(panel,coat=null) {
    this.panel = panel
    this.coat = coat
    return this
  }

  add(geometry, color, x=0, y=0, z=0, rotation=null, finish='shell') {
    const channel = this.coat ?? (soft.has(color) ? RUBBER : hard.has(color) || finish==='alloy' ? ALLOY : PLATE)
    const panel = this.panel
    this.panel = 0
    this.coat = null
    if(finish === 'light')return super.add(geometry,color,x,y,z,rotation,finish)
    const {position,normal}=geometry.attributes
    geometry.computeBoundingBox()
    const min=geometry.boundingBox.min
    const size=geometry.boundingBox.getSize(new THREE.Vector3())
    for(let i=0;i<position.count;i++){
      const nx=Math.abs(normal.getX(i)), ny=Math.abs(normal.getY(i)), nz=Math.abs(normal.getZ(i))
      const u=(position.getX(i)-min.x)/(size.x||1), v=(position.getY(i)-min.y)/(size.y||1)
      const w=(position.getZ(i)-min.z)/(size.z||1)
      const column=nx>Math.max(ny,nz)?w:u
      const row=ny>Math.max(nx,nz)?w:v
      this.uv.push(((channel&1)+.042+column*.916)/2,((channel>>1)+.065+row*.87)/4)
      this.detail.push(((panel&3)+.0625+.875*column)/4,((panel>>2)+.0625+.875*row)/4)
    }
    super.add(geometry,color,x,y,z,rotation,finish)
  }

  build(name){
    const result = super.build(name)
    const shell = result.getObjectByName(name+'/remote')
    if(!(shell instanceof THREE.Mesh))throw new Error('Missing shell on '+name)
    const g=shell.geometry
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2))
    g.setAttribute('detail',new THREE.Float32BufferAttribute(this.detail,2))
    const neutral=new Uint8Array(g.attributes.position.count*2)
    neutral.fill(32)
    g.setAttribute('seam',new THREE.Uint8BufferAttribute(neutral,2,true))
    shell.material=uniform
    return result
  }
}

// A shallow spherical cap picks up changing light along the observer's
// reflected ray. The launch aperture below it is the luminous component.
export function sensor(p,r,y,z){
  const position=[0,0,-r*.21], normals=[0,0,-1], indices=[]
  const n=12
  for(let ring=1;ring<=2;ring++){
    const radius=ring/2
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n, x=radius*Math.cos(a), h=radius*Math.sin(a)
      position.push(x*r,h*r,-.21*r*(1-radius*radius))
      normals.push(...new THREE.Vector3(.42*x,.42*h,-1).normalize().toArray())
      const j=i+1,k=(i+1)%n+1
      if(ring===1)indices.push(0,k,j)
      else indices.push(j,k,k+n,j,k+n,j+n)
    }
  }
  const glass=new THREE.BufferGeometry()
  glass.setAttribute('position',new THREE.Float32BufferAttribute(position,3))
  glass.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  glass.setIndex(indices)
  p.mark(0,GLASS).add(glass,0x406677,0,y,z)
}

// Moulded light pipes have a bright inner rim and a darkened outer edge.
// Both radial and angular variation are baked into the original two draws.
export function pipe(p,tint,r1,r2,y,z,n,reverse=false) {
  const ring=new THREE.RingGeometry(r1,r2,n)
  const color=new THREE.Color(tint), warm=new THREE.Color(0xfffcf3)
  const pixels=[]
  for(let j=0;j<2;j++)for(let i=0;i<=n;i++){
    const angle=i*2*Math.PI/n
    const light=.82+.18*Math.sin(angle+.21)
    const rgb=color.clone().lerp(warm,j?.035:.57).multiplyScalar(j?.35*light:light)
    pixels.push(...rgb.toArray())
  }
  ring.setAttribute('color',new THREE.Float32BufferAttribute(pixels,3))
  p.add(ring,tint,0,y,z,reverse?[0,Math.PI,0]:null,'light')
}
