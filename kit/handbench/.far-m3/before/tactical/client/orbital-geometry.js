import * as THREE from 'three'
import { shipMaterials } from './orbital-materials.js'

const V = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
const unit = v => {
  const l = Math.hypot(...v)
  return l ? v.map(x => x / l) : v
}
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const white = 0xffffff

// Compile fittings in local facade coordinates. Nine spatial cells permit
// frustum culling without giving every pipe, plate and bolt its own draw call.
export function dockyard(quality,sharedMaterials=null) {
  const low = quality === 'low'
  const materials = sharedMaterials || shipMaterials(low)
  const batches = new Map(), tones = new Map()
  const halos = []
  let cell = 0
  const locate = (x,z) => {
    cell = Math.floor((x+39)/26) + Math.floor((z+39)/26)*3
  }
  const paint = colour => {
    if (!tones.has(colour)) tones.set(colour, new THREE.Color(colour))
    return tones.get(colour)
  }
  // Plate by plate, always the same run: a hull patched over many years.
  let run = 0
  const chance = () => Math.abs(Math.sin(++run*91.7)*43758.5453)%1
  const plane = (d, k) => Math.abs(Math.sin(d*12.9898 + k*78.233)*43758.5453)%1
  function polygon(points, color, kind = 'hull', uv = null, factor = 1, dish = null) {
    const key = kind + ((kind === 'hull' || kind === 'trim') ? cell : '')
    let out = batches.get(key)
    if (!out) {
      out = { pos: [], norm: [], color: [], uv: [], idx: [], kind }
      batches.set(key,out)
    }
    const a = points[0], u = V(a,points[1]), v = V(a,points[points.length-1])
    const n = unit(cross(u,v))
    if (!n[0]&&!n[1]&&!n[2]) return
    const side = Math.abs(n[0]) > Math.abs(n[2])
    const flat = Math.abs(n[1]) > .72
    const lit = kind === 'hull' || kind === 'trim'
    const tint = paint(color)
    const count=out.pos.length/3
    // Each wall takes its own part of the steel scan, so no two carry the same seams and runs.
    const d=Math.round((n[0]*a[0]+n[1]*a[1]+n[2]*a[2])*2), shiftU=plane(d,n[0]*3+n[2]), shiftV=flat?plane(d,7):0
    const mid=dish&&[0,1,2].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length)
    for(let j=1;j<points.length-1;j++)out.idx.push(count,count+j,count+j+1)
    for(let j=0;j<points.length;j++){
      const [x,y,z]=points[j]
      out.pos.push(x,y,z)
      // A dished plate: its normals lean from the middle, so every plate takes the lamp differently.
      if(dish){const l=unit([n[0]+(x-mid[0])*dish[0],n[1]+(y-mid[1])*dish[1],n[2]+(z-mid[2])*dish[0]]);out.norm.push(...l)}
      else out.norm.push(...n)
      const k=lit?(.51+.49*Math.min(1,Math.max(0,y)*1.76))*(n[1]<-.45?.76:1)*factor:factor
      out.color.push(tint.r*k,tint.g*k,tint.b*k)
      if(uv)out.uv.push(uv[j*2],uv[j*2+1])
      else out.uv.push((side&&!flat?-z:x)*.26+shiftU,(flat?-z:y)*.26+shiftV)
    }
  }
  const quad=(a,b,c,d,col,kind='hull',f=1)=>polygon([a,b,c,d],col,kind,null,f)
  function frame(x,z,nx=0,nz=1) {
    const p=(u,y,v)=>[x+u*nz+v*nx,y,z-u*nx+v*nz]
    function panel(u,y,v,w,h,col,kind='hull',factor=1,uv=null) {
      const l=u-w/2,r=u+w/2,b=y-h/2,t=y+h/2
      polygon([p(l,b,v),p(r,b,v),p(r,t,v),p(l,t,v)],col,kind,uv,factor)
    }
    function box(u,y,v,w,h,d,col,kind='hull',all=false) {
      const l=u-w/2,r=u+w/2,b=y-h/2,t=y+h/2,front=v+d/2,back=v-d/2
      const a=p(l,b,front),bb=p(r,b,front),c=p(r,t,front),dd=p(l,t,front)
      const e=p(l,b,back),f=p(r,b,back),g=p(r,t,back),k=p(l,t,back)
      quad(a,bb,c,dd,col,kind)
      if(all)quad(f,e,k,g,col,kind)
      quad(a,dd,k,e,col,kind,.83)
      quad(bb,f,g,c,col,kind,.87)
      quad(dd,c,g,k,col,kind,1.08)
      if(b>.018)quad(a,e,f,bb,col,kind,.61)
    }
    // Sloped bezel, closed face and a narrow rim catch key light at grazing angles.
    function plate(u,y,v,w,h,d,cut,col,kind='hull') {
      const edge=Math.min(cut,.44*h,.44*w)
      const bevel=Math.min(edge*.46,d*.61,.052)
      const shape=(inset,depth)=>{
        const a=w/2-inset,b=h/2-inset,e=edge-.48*inset
        return [[-a+e,-b],[a-e,-b],[a,-b+e],[a,b-e],[a-e,b],[-a+e,b],[-a,b-e],[-a,-b+e]]
          .map(([l,t])=>p(u+l,y+t,depth))
      }
      const front=shape(bevel,v+d),back=shape(0,v)
      // Paint of different years, a few plates still in red primer, and none of them flat.
      const age=chance(), primer=kind==='hull'&&w>.5&&age>.92
      if(primer)col=0x74503c
      const big=kind==='hull'&&w*h>.25
      polygon(front,col,kind,null,big?.72+.55*chance():1,big?[(chance()-.5)*.34/Math.max(.6,w),(chance()-.5)*.3/Math.max(.6,h)]:null)
      for(let i=0;i<8;i++)quad(front[(i+1)%8],front[i],back[i],back[(i+1)%8],col,kind,i<3?.68:1.05)
    }
    function beam(a,b,r,col,kind='trim',sides=6,cap=false) {
      const A=p(...a),B=p(...b),dir=unit(V(A,B))
      const right=unit(cross(Math.abs(dir[1])<.95?[0,1,0]:[0,0,1],dir))
      const up=cross(dir,right),start=[],end=[]
      for(let j=0;j<sides;j++){
        const angle=(j+.5)*Math.PI*2/sides
        const point=right.map((t,i)=>r*(Math.cos(angle)*t+Math.sin(angle)*up[i]))
        start.push(A.map((t,i)=>t+point[i]))
        end.push(B.map((t,i)=>t+point[i]))
      }
      for(let j=0;j<sides;j++){
        const k=(j+1)%sides
        quad(start[j],start[k],end[k],end[j],col,kind)
      }
      if(cap) {polygon(start.reverse(),col,kind);polygon(end,col,kind)}
    }
    function decal(name,u,y,v,w,h,tint=white,brightness=1) {
      const {uv,glass}=materials.stencil(name)
      panel(u,y,v,w,h,tint,glass?'glass':'marking',brightness,uv)
    }
    const glow=(u,y,v,w,h,c,brightness=3)=>panel(u,y,v,w,h,c,'light',brightness)
    const halo=(u,y,v,r,c,k=.4)=>halos.push({p:p(u,y,v),r,c:paint(c),k})
    function surface(points,col,kind='trim',factor=1){
      polygon(points.map(a=>p(...a)),col,kind,null,factor)
    }
    return {p,panel,box,plate,beam,decal,glow,halo,surface}
  }
  function finish(scene){
    const group=new THREE.Group()
    group.name='Carrier / pressure blocks'
    for(const [key,b] of batches){
      const geo=new THREE.BufferGeometry()
      const attr=(name,data,n)=>geo.setAttribute(name,new THREE.Float32BufferAttribute(data,n))
      attr('position',b.pos,3);attr('color',b.color,3);attr('normal',b.norm,3);attr('uv',b.uv,2)
      geo.setIndex(b.idx);geo.computeBoundingSphere()
      const mesh=new THREE.Mesh(geo,materials[b.kind])
      mesh.name='Carrier / '+key
      mesh.castShadow=b.kind==='hull'
      mesh.receiveShadow=b.kind==='hull'||b.kind==='trim'||b.kind==='marking'
      mesh.matrixAutoUpdate=false
      group.add(mesh)
    }
    batches.clear()
    if(halos.length)group.add(makeGlare(halos))
    scene.add(group)
    return group
  }
  // Moving machinery uses its own local origin and the same texture sets.
  function mechanism(scene,name,draw){
    const local=dockyard(quality,materials)
    draw(local.frame(0,0))
    const root=local.finish(scene)
    root.name=name
    for(const child of root.children){
      child.name=name+' / '+child.name.slice(10)
      child.castShadow=false
      child.userData.skipDeckReflection=true
    }
    return root
  }
  return {locate,frame,finish,low,mechanism}
}

function makeGlare(lights){
  const geo=new THREE.BufferGeometry(),positions=[],colors=[],sizes=[],coords=[],indices=[]
  for(const {p,r,c,k} of lights){
    const i=positions.length/3
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      positions.push(...p);colors.push(c.r*k,c.g*k,c.b*k);sizes.push(r);coords.push(u,v)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setAttribute('size',new THREE.Float32BufferAttribute(sizes,1))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2))
  geo.setIndex(indices)
  const mat=new THREE.ShaderMaterial({
    vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute float size;
      varying vec2 tex;
      varying vec3 tint;
      void main(){
        vec4 pt=modelViewMatrix*vec4(position,1.);
        tex=uv;tint=color*smoothstep(.1,1.,-pt.z);
        pt.xy+=uv*size;
        gl_Position=projectionMatrix*pt;
      }`,
    fragmentShader:`
      varying vec2 tex;
      varying vec3 tint;
      void main(){
        float edge=length(tex);
        vec3 intensity=tint*(.88*exp(-edge*5.)+.42*exp(-edge*18.)+.19*exp(-abs(tex.y)*50.-abs(tex.x)*3.));
        gl_FragColor=vec4(intensity,1.-smoothstep(.32,1.,edge));
        #include <colorspace_fragment>
      }`
  })
  const m=new THREE.Mesh(geo,mat)
  m.name='Carrier / lens scatter'
  return m
}
