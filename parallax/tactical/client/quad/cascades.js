import { mercer } from './mercer.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// Panoramic ridgelines in several layers. Wind-cut ribs run from the
// summit down to the lake. Steeper faces shed snow and expose blue rock.
function noise(seed) {
  const r=seeded(seed)
  const values=Float32Array.from({length:65536},()=>r()*2-1)
  const at=(x,y)=>values[(x&255)+(y&255)*256]
  const blend=x=>(3-2*x)*x*x
  const lerp=(a,b,t)=>a+(b-a)*t
  return (x,y)=>{
    const i=Math.floor(x),j=Math.floor(y)
    const u=blend(x-i),v=blend(y-j)
    return lerp(lerp(at(i,j),at(i+1,j),u),lerp(at(i,j+1),at(i+1,j+1),u),v)
  }
}
const sq=x=>x*x
const smooth=T.MathUtils.smoothstep
function mountain(group,low){
  const rand=noise(32797)
  const w=low?196:414, h=low?21:51
  const pos=[],index=[],colors=[]
  for(let i=0;i<=w;i++) {
    const x=2*i/w-1
    const u=Math.abs(x+.017*rand(x*4,12))
    const cone=Math.exp(-Math.pow(u*3.05,1.46))
    const summit=cone*.91+.103*Math.exp(-sq((x-.127)*14))+.037*Math.exp(-sq((x+.047)*24))
    const rim=4*rand(18*x,2)+1.3*rand(47*x,8)+.84*rand(x*145,1)
    for(let j=0;j<=h;j++){
      const v=j/h,a=x*(1.13+.86*v)+.12*rand(x*3,v*.94)
      const ridge=1-Math.abs(rand(a*14,v*3))-.47*Math.abs(rand(a*36,v*6))
      const crags=rand(a*78,v*14)*1.75+rand(a*161,v*24)*.85
      const height=(summit*77+11+rim)*Math.pow(v,.79)+(16*ridge+crags)*Math.sin(Math.PI*v)
      const y=height-2
      const n=pos.length/3
      pos.push(x*265+28,y,-271-107*v+ridge*5)
      if(i&&j)index.push(n-h-2,n-1,n,n-h-2,n,n-h-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const sun=new T.Vector3(-.85,.45,.5).normalize()
  const norm=new T.Vector3()
  for(let j=0;j<pos.length/3;j++){
    const x=pos[j*3],y=pos[j*3+1],z=pos[j*3+2]
    norm.fromBufferAttribute(geo.attributes.normal,j)
    const slope=norm.y
    const light=Math.max(0,norm.dot(sun))
    const snow=smooth(y+slope*16+rand(x*.16,z*.13)*9+rand(x*.61,z*.41)*4,47,56)
    const rock=new T.Color(0x3c5573).lerp(new T.Color(0xa79891),light*.67)
    const ice=new T.Color(0x7188a8).lerp(new T.Color(0xfff6e5),light)
    const tint=rock.lerp(ice,snow).lerp(new T.Color(0xb5c9dd),.71-.62*smooth(y,5,67))
    colors.push(tint.r,tint.g,tint.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeBoundingSphere()
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}))
  mesh.name='Rainier / ice and volcanic rock'
  group.add(mesh)
  // A small procedural ridge keeps the horizon intact during startup
  // and on low graphics. The detailed surface has baked 3DEP relief.
  if(low || typeof window==='undefined')return
  new GLTFLoader().load('/quad/rainier.glb',gltf=>{
    const terrain=gltf.scene.children[0]
    if(!(terrain instanceof T.Mesh))return
    terrain.material.dispose()
    if(!mesh.parent || !group.parent){
      terrain.geometry.dispose()
      return
    }
    mesh.geometry.dispose()
    mesh.geometry=terrain.geometry
    // The west rim catches the last sun. Cool shadow and distance haze
    // keep the snow below the brightness of the solar reflection.
    const rgb=terrain.geometry.getAttribute('color')
    const pos=terrain.geometry.getAttribute('position')
    const haze=new T.Color(0xa1999e),ice=new T.Color()
    for(let i=0;i<rgb.count;i++){
      const r=rgb.getX(i),g=rgb.getY(i),b=rgb.getZ(i)
      const exposure=smooth(g,.18,.72)
      ice.setRGB(r*(.6+.45*exposure),g*(.563+.16*exposure),b*(.665-.136*exposure))
      const height=pos.getY(i)
      const glow=Math.exp(-(((pos.getX(i)+92)/130)**2))
      const mist=.094+.65*(1-smooth(height,5,71))+.27*glow
      ice.lerp(haze,Math.min(mist,.9))
      // Packed normalized byte attributes wrap on overbright highlights.
      rgb.setXYZ(i,Math.min(1,ice.r+.174*glow),Math.min(1,ice.g+.062*glow),Math.min(1,ice.b))
    }
    mesh.scale.y=.922
    mesh.material.needsUpdate=true
    mesh.name='Rainier / survey relief'
  }, undefined, ()=>{ /* The procedural ridge remains visible. */ })
}

function foothills(group,layer,low){
  const n=low?550:1200
  const rand=noise(662+layer*834)
  const index=[],pos=[],colors=[]
  const distance=449-layer*57
  const bands=low?9:19
  const dark=new T.Color(['#786f75','#625866','#423e55'][layer])
  const evening=new T.Color(0xfac99c)
  const light=new T.Color(['#aaa0a3','#a39791','#8f8186'][layer])
  for(let i=0;i<=n;i++){
    const a=i*Math.PI*2/n
    const x=Math.sin(a),z=Math.cos(a)
    const cut=.78-.42*Math.pow(Math.max(0,-z),5)
    const tall=rand(x*6,z*6)*.28+rand(x*13,z*13)*.23+rand(x*38,z*38)*.11+rand(x*97,z*97)*.05
    const h=(36-layer*9)*(.92+tall)*cut
    for(let j=0;j<=bands;j++){
      const t=j/bands
      const r=distance+(t-1)*38+15*rand(x*8,z*9)
      const conifer=rand(x*255+t*19,z*255+t*8)
      const y=h*Math.pow(t,1.3)+rand(x*15,t*2)*t*2.1+conifer*t*.62-1.56
      const p=pos.length/3
      pos.push(x*r,y,z*r)
      const weather=rand(x*8+t*.95,z*9-t*2)
      const crags=rand(x*49+t*3,z*73+t*3.5)
      const c=dark.clone().lerp(light,.43+.3*(1-t)+.075*conifer+.16*weather+.078*crags)
      c.lerp(evening,.32*Math.exp(-(((x+.44)/.38)**2))*Math.max(0,-z))
      colors.push(c.r,c.g,c.b)
      if(i&&j)index.push(p-bands-2,p-1,p,p-bands-2,p,p-bands-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}))
  mesh.name='Washington / foothills'
  group.add(mesh)
}

export function cascades(group,low){
  for(let layer=0;layer<3;layer++)foothills(group,layer,low)
  mountain(group,low)
  if(typeof document!=='undefined')mercer(group,low)
}
