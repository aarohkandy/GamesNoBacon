import * as T from 'three'
import { streetscape } from './metro-kit.js'

// Front edge of the parapet, outward normal, roof height, span and maximum
// trailing length. The gap in the western planter leaves the ad mast exposed.
const ledges = [
  [-11,18.61, 1,0,5.1,2.06,1.17],
  [8.5,22.28, -1,0,5.75,3.12,1.62],
  [8.5,19.33, -1,0,5.75,1.49,1.84],
  [-4.81,7.5, 0,1,6.83,4.53,1.82],
  [1.51,7.5, 0,1,6.83,4.27,1.64],
  [-15.12,9, 0,1,5.35,4.17,1.3],
  [12,9.32, -1,0,4.7,4.53,.85],
  [2.6,-4.5, 0,-1,6.83,6.04,1.68],
  [-6.66,-20.5, 0,-1,6.2,4.26,1.72],
  [7.1,-17.9, 0,-1,5.1,4.74,1.16],
  [-21.7,-16, 0,1,6.15,6.8,1.74],
  [-27.5,3.12, -1,0,4.9,4.12,1.05],
  [14,-5.63, -1,0,5.53,4.73,1.03]
]

const foliage = [0x316655,0x347856,0x427b49,0x558647,0x6a994e,0x246a59,0x7b9b4c]
const trailers = [0x317363,0x42764c,0x418350,0x568b4e,0x6a994c,0x327e68]

// One small leaf, reused over the entire district. The midrib and tapering
// lateral veins pick up cold sky glints against the darker undersides.
function leafMap() {
  const w=64,h=128, data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=Math.abs((x+.5)/w*2-1),v=(y+.5)/h
    const phase=v*15-u*(.85+v*.65)
    const rib=Math.exp(-u*55), veins=Math.pow(Math.max(0,Math.cos(phase*Math.PI*2)),9)
    const shade=191+16*v+45*rib+26*veins-12*u
    data.set([shade,Math.min(255,shade+4),shade-4,255],4*(y*w+x))
  }
  const map=new T.DataTexture(data,w,h)
  map.name='Rain District / leaf veins'
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function leafBatch(low) {
  const positions=[], color=[], uv=[], flex=[], index=[]
  function vertex(p,tint,shade,u,v,weight){
    const n=positions.length/3
    positions.push(...p)
    color.push(tint.r*shade,tint.g*shade,tint.b*shade)
    uv.push(u,v)
    flex.push(weight)
    return n
  }
  // Every blade curves along its length and folds across the midrib. Separate
  // root and tip vertices prevent degenerate triangles at the narrowing ends.
  function blade(f,root,delta,arch,width,tilt,tint,n,weight){
    const [x,y,z]=root,[dx,dy,dz]=delta
    const c=new T.Color(tint)
    const len=Math.hypot(dx,dz)
    const sideX=dz/len,sideZ=-dx/len
    const at=(t,s)=>{
      const k=width*Math.sin(t*Math.PI)
      return f.p(x+dx*t+sideX*k*s,y+dy*t+4*arch*t*(1-t)+k*(tilt*s-.38*Math.abs(s)),z+dz*t+sideZ*k*s)
    }
    let start=vertex(at(0,0),c,.39,.5,0,weight)
    for(let i=1;i<n;i++){
      const t=i/n,shade=.61+.56*Math.sqrt(t),swing=weight+(1-weight)*t
      const left=vertex(at(t,-1),c,shade*.86,0,t,swing)
      const mid=vertex(at(t,0),c,shade*1.12,.5,t,swing)
      const right=vertex(at(t,1),c,shade,1,t,swing)
      if(i===1)index.push(start,left,mid,start,mid,right)
      else index.push(start,left,mid,start,mid,start+1, start+1,mid,right,start+1,right,start+2)
      start=left
    }
    const tip=vertex(at(1,0),c,1.29,.5,1,1)
    index.push(start,tip,start+1,start+1,tip,start+2)
  }
  function stem(f,a,b,t0,t1){
    const c=new T.Color(0x568251)
    const knot=([x,y,z],offset,t)=>vertex(f.p(x+offset,y,z),c,.85,.5,t,t)
    const i=knot(a,-.009,t0)
    knot(a,.009,t0);knot(b,.006,t1);knot(b,-.006,t1)
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  function finish(group) {
    const geometry=new T.BufferGeometry()
    const attribute=(name,array,size)=>geometry.setAttribute(name,new T.Float32BufferAttribute(array,size))
    attribute('position',positions,3)
    attribute('color',color,3)
    attribute('uv',uv,2)
    attribute('flex',flex,1)
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const material=new T.MeshStandardMaterial({
      vertexColors:true,map:leafMap(),side:T.DoubleSide,roughness:.34,
      emissive:0x091b10,metalness:0,envMapIntensity:.87
    })
    const clock={value:0}
    material.onBeforeCompile=shader=>{
      shader.uniforms.canopyClock=clock
      shader.vertexShader='uniform float canopyClock; attribute float flex;\n'+shader.vertexShader
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float phase = dot(position.xz, vec2(.72, .38)) + position.y*.4;
        float gust = .024*sin(phase + canopyClock*1.67) + .009*sin(phase*2.6 + canopyClock*3.12);
        transformed.xz += vec2(.91,-.44)*gust*flex;
      `)
    }
    const leaves=new T.Mesh(geometry,material)
    leaves.name='Rain District / windblown leaves'
    leaves.userData.skipDeckReflection=low
    group.add(leaves)
    return (time,_camera)=>{clock.value=time}
  }
  return { blade, stem, finish }
}

export function buildCanopy(group,quality='medium') {
  const low=quality==='low',kit=streetscape(low),leaves=leafBatch(low)
  let seed=81127
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=palette=>palette[Math.floor(rand()*palette.length)]
  for(const [x,z,nx,nz,h,span,drop] of ledges){
    const f=kit.frame(x,z,nx,nz)
    f.box(0,h+.034,.211,span,.238,.57,0x273e42)
    f.box(0,h+.149,.211,span+.052,.057,.625,0x718280)
    f.box(0,h+.18,.204,span-.083,.012,.511,0x192e25)
    f.face(0,h+.012,.503,span-.09,.045,0x948464)
    for(const side of [-1,1]){
      const u=side*(span*.5-.15)
      f.box(u,h-.178,.153,.092,.389,.342,0x293d49)
      f.box(u,h-.068,.288,.091,.101,.493,0x698588)
      f.face(u,h+.006,.511,.13,.046,0xffd29d,'lamp')
    }
    // Staggered rosettes grow both outward and up, each with its own scale.
    const count=Math.ceil(span*(low?1.3:1.83))
    for(let j=0;j<count;j++){
      const u=((j+.2+.6*rand())/count-.5)*(span-.1),v=.082+.25*rand(),scale=.58+rand()*.67
      const n=low?4:7
      for(let i=0;i<n;i++){
        const angle=(i+(rand()-.5)*.62)/(n-1)*Math.PI
        const spread=scale*(.35+.57*rand())
        const dir=[Math.cos(angle)*spread,scale*(.45-rand()*.72),.14+Math.sin(angle)*spread]
        leaves.blade(f,[u,h+.186,v],dir,(.23+rand()*.38)*scale,.053+rand()*.093,rand()-.5,pick(foliage),low?3:4,0)
      }
    }
    const curtains=Math.ceil(span*(low?.98:1.68))
    for(let i=0;i<curtains;i++){
      const x0=(i+.25+.5*rand())/curtains*span-span/2
      const fall=drop*(.28+.72*rand()),sway=rand()*.27-.135
      const knot=t=>[x0+Math.sin(t*5.6)*sway,h+.184-fall*t,.496+.112*Math.min(1,t*9)+t*.067]
      const steps=Math.ceil((low?4:6.4)*fall)+2
      for(let j=1;j<=steps;j++){
        const t=j/steps,root=knot(t),sign=j%2?1:-1
        leaves.stem(f,knot((j-1)/steps),root,(j-1)/steps,t)
        leaves.blade(f,root,[sign*(.078+rand()*.156),-.086-.188*rand(),.045+rand()*.156],.065,
          .053+rand()*.056,rand()*1.3-.65,pick(trailers),2,t)
      }
    }
  }
  const gardens=kit.finish('Rain District / parapet gardens',{
    steel:new T.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.52}),
    lamp:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  })
  group.add(gardens)
  return leaves.finish(gardens)
}
