import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { boxes } from '../../shared/quad.js'
import { material } from './ground.js'

const tau=Math.PI*2
const V=(...args)=>new T.Vector3(...args)

// Each tile has a branch with flower spurs. Alpha gaps admit patches of
// sunlight all the way through the tree, including in the sun depth pass.
function flowers(low) {
  const c=document.createElement('canvas'), n=low?256:512
  c.width=c.height=n*2
  const g=c.getContext('2d'),rand=seeded(52531)
  const berry=['#a14358','#c2566f','#d67389','#e6a3b2']
  const petals=['#f294a5','#ffb5c6','#ffc7cf','#ffccd4','#ffe0de','#fff5e9']
  const color=(a,t=rand())=>a[Math.min(a.length-1,Math.floor(t*a.length))]
  function stroke(x0,y0,x1,y1,w,ink){
    g.strokeStyle=ink
    g.lineCap='round'
    g.lineWidth=w
    g.beginPath()
    g.moveTo(x0,y0)
    g.lineTo(x1,y1)
    g.stroke()
  }
  function oval(x,y,w,h,a,ink){
    g.fillStyle=ink
    g.beginPath()
    g.ellipse(x,y,w,h,a,0,tau)
    g.fill()
  }
  function cluster(x,y,r,w){
    const alpha=rand()*tau
    for(let s=0;s<6;s++){
      const a=alpha+rand()*tau,dist=rand()*r
      const cx=x+Math.cos(a)*dist,cy=y+Math.sin(a)*dist
      const base=(5+rand()*8)*w
      const tint=rand()*.68+(1-y/512)*.32
      oval(cx,cy+1.4,base*1.1,base*.96,0,color(berry))
      for(let i=0;i<5;i++){
        const b=a+i*tau/5
        const ink=color(petals,Math.max(0,tint+rand()*.29-.09))
        oval(cx+Math.cos(b)*base*.61,cy+Math.sin(b)*base*.61,base*.73,base*.51,b,ink)
      }
      oval(cx,cy,base*.31,base*.33,0,color(berry))
      oval(cx,cy,base*.142,base*.102,0,'#fbe094')
    }
  }
  for(let tile=0;tile<4;tile++){
    g.save()
    g.translate(n*(tile%2),tile>1?n:0)
    g.scale(n/512,n/512)
    const heads=[]
    for(let b=0;b<9;b++){
      const a=b/9*tau+rand()*.41
      const l=143+rand()*69
      let x=256,y=256
      for(let k=0;k<5;k++){
        const px=x,py=y
        x=256+l*.2*(k+1)*Math.cos(a)+rand()*22-11
        y=256+l*.2*(k+1)*Math.sin(a)+rand()*21-10
        stroke(px,py,x,y,3.8-k*.62,'#532c2b')
        for(const s of [-1,1]){
          const t=a+s*(.46+rand()*1.3)
          const w=10+rand()*36
          const u=T.MathUtils.clamp(x+Math.cos(t)*w,32,480)
          const v=T.MathUtils.clamp(y+Math.sin(t)*w,32,480)
          stroke(x,y,u,v,1.46,'#73403b')
          if(rand()>.87)oval(u,v,12,5,t,'#88754a')
          if(rand()>(tile===3?.36:.15))heads.push([u,v,13+rand()*10,.59+rand()*.54])
        }
      }
    }
    for(const a of heads)cluster(...a)
    g.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function buffer(){
  const pos=[],uv=[],ink=[],indices=[]
  function vertex(p,u,v,c){
    pos.push(p.x,p.y,p.z)
    uv.push(u,v)
    ink.push(c.r,c.g,c.b)
  }
  function join(a,b,c,d) {indices.push(a,b,c,a,c,d)}
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(ink,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  return {vertex,join,finish,size:()=>pos.length/3}
}

function grove(trunks,low,seed,bark,blooms,group){
  const rand=seeded(seed), limbs=buffer(), sprays=buffer()
  const jitter=k=>(rand()-.5)*k
  const shade=new T.Color()
  function limb(points,radii,sides) {
    let offset=0,normal
    const idx=limbs.size()
    const angle=rand()*tau
    for(let i=0;i<points.length;i++){
      const prev=points[i-1]||points[0]
      const dir=(points[i+1]||points[i]).clone().sub(prev).normalize()
      normal??=Math.abs(dir.y)<.85?V(0,1,0):V(0,0,1)
      const binormal=V().crossVectors(dir,normal).normalize()
      normal=V().crossVectors(binormal,dir)
      offset+=prev.distanceTo(points[i])
      const r=radii[i]
      const base=Math.min(1,.39+.41*points[i].y)
      for(let j=0;j<=sides;j++){
        const a=angle+j/sides*tau
        const width=r*(1+.08*Math.sin(4*a)+.06*Math.sin(a*3))
        const p=points[i].clone().addScaledVector(normal,width*Math.cos(a)).addScaledVector(binormal,width*Math.sin(a))
        shade.setRGB(base*.89,base*.73,base*.62)
        limbs.vertex(p,j/sides,offset*.62,shade)
        const k=idx+i*(sides+1)+j
        if(i&&j)limbs.join(k-sides-2,k-sides-1,k,k-1)
      }
    }
  }

  function spray(p,size,tint) {
    const angle=rand()*tau,tip=jitter(2.45)
    const up=V(-Math.sin(angle)*Math.sin(tip),Math.cos(tip),Math.cos(angle)*Math.sin(tip))
    const right=V(Math.cos(angle),0,Math.sin(angle))
    const start=sprays.size(),tu=rand()<.5?0:.5,tv=rand()<.5?0:.5
    const radius=size*(.42+rand()*.21)
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const q=p.clone().addScaledVector(right,u*radius).addScaledVector(up,v*radius*.79)
      const c=shade.setRGB(1,tint,.978).multiplyScalar(T.MathUtils.clamp((q.y-2)*.21+.33,.36,1.19))
      sprays.vertex(q,tu+.25+u*.246,tv+.25+v*.246,c)
    }
    sprays.join(start,start+1,start+2,start+3)
  }

  for(const tree of trunks) {
    const {x,z}=tree
    const scale=tree.tone?.81+rand()*.24:.93+rand()*.15
    const a=rand()*tau,r0=.29+rand()*.11
    const lean=V(Math.cos(a),0,Math.sin(a))
    const origin=V(x,-.059,z)
    const fork=origin.clone().addScaledVector(lean,.29).add(V(.1,1.76*scale,0))
    limb([origin,V(x,.22,z),V(x+jitter(.12),.72,z+jitter(.11)),origin.clone().addScaledVector(lean,.24).add(V(0,1.19,0)),fork],
      [r0*1.58,r0*1.19,r0,r0*.88,r0*.77],low?7:12)
    for(let i=0;i<7;i++){
      const t=a+i*2.4,dir=V(Math.cos(t),0,Math.sin(t))
      if(!low)limb([origin.clone().add(V(0,.33,0)),origin.clone().addScaledVector(dir,.47).add(V(0,.18,0)),
        origin.clone().addScaledVector(dir,.88+rand()*.46)],[.192,.138,.027],6)
      const base=fork.clone().add(V(0,jitter(.31),0))
      const run=(i<4?1.31+rand()*.81:.48+rand()*.73)*scale
      const joint=base.clone().addScaledVector(dir,run*.38).add(V(jitter(.35),.65+rand()*.6,jitter(.43)))
      const end=base.clone().addScaledVector(dir,run).add(V(0,(i<4?1.31:2.5)+rand()*.66,0))
      limb([base,joint,joint.clone().lerp(end,.57).add(V(jitter(.23),-.125,jitter(.27))),end],
        [.161,.113,.094,.067],low?5:8)
      for(let j=-1;j<=1;j++){
        const phi=t+j*.93+jitter(.58)
        const anchor=joint.clone().lerp(end,j?rand()*.49+.41:1)
        const twig=anchor.clone().addScaledVector(V(Math.cos(phi),0,Math.sin(phi)),scale*(.79+rand()*.94))
        twig.y+=.36+rand()*1.04
        limb([anchor,anchor.clone().lerp(twig,.61).add(V(jitter(.34),.23,jitter(.27))),twig],[.069,.045,.022],low?4:6)
        const tint=.764+rand()*.24
        spray(twig,low?2.14:1.76,tint)
        for(let k=0;k<(low?3:6);k++){
          const th=phi+jitter(3.63)
          const point=twig.clone().addScaledVector(V(Math.cos(th),0,Math.sin(th)),.5+rand()*.97)
          point.y+=jitter(1.78)+.13
          const spur=twig.clone().lerp(point,.62).add(V(0,.13,0))
          if(!low)limb([twig,spur,point],[.028,.015,.004],3)
          spray(point,low?1.94:1.43,tint)
          if(!low)spray(spur,1.24,tint)
        }
      }
    }
  }
  for(const [geo,mat] of [[limbs,bark],[sprays,blooms]]){
    const mesh=new T.Mesh(geo.finish(),mat)
    mesh.name=mat===bark?'Yoshino / branching wood':'Yoshino / blossoms'
    mesh.castShadow=true
    mesh.receiveShadow=true
    group.add(mesh)
  }
}

export function cherries(group,low){
  const bark=material('sakura_bark',1,low,{vertexColors:true},.94)
  const blooms=new T.MeshStandardMaterial({vertexColors:true,map:flowers(low),alphaTest:.34,side:T.DoubleSide,
    roughness:.82,emissive:0xff9fa4,emissiveIntensity:.076})
  const trees=boxes.filter(b=>b.kind==='cherry')
  const seed=5620
  for(let i=0;i<trees.length;i+=4)grove(trees.slice(i,i+4),low,seed+i,bark,blooms,group)
}
