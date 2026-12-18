import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { needleAtlas,fir } from '../quad/evergreen.js'
import { material } from '../quad/ground.js'

const earth=0x564635, stone=0xaeb0ad, pale=0xe8d6aa

function mapleLeaf(g,x,y,r,tint,angle) {
  g.save()
  g.translate(x,y);g.rotate(angle);g.scale(r,r)
  g.fillStyle=tint
  g.beginPath()
  g.moveTo(0,.3)
  for(let i=-3;i<=3;i++){
    const a=i*.68
    const v=1-.054*i*i
    for(const [s,l] of [[-.29,.33],[-.205,.65],[-.11,.57],[0,1],[.11,.57],[.205,.65],[.29,.33]]){
      g.lineTo(Math.sin(a+s)*v*l,-Math.cos(a+s)*v*l)
    }
  }
  g.closePath()
  g.fill()
  g.strokeStyle='#ddb166a8';g.lineWidth=.043
  g.beginPath();g.moveTo(-.16,.67);g.lineTo(0,0);g.lineTo(.01,-.8);g.stroke()
  g.restore()
}

function mapleMaterial(low,clock) {
  const canvas=document.createElement('canvas')
  canvas.width=low?512:1024;canvas.height=canvas.width
  const g=canvas.getContext('2d'),r=seeded(26741)
  g.scale(canvas.width/1024,canvas.width/1024)
  const color=['#4b1a12','#6b2616','#893220','#993c1d','#b25c2e','#d5802e','#e4a440']
  function stem(x,y,t,span,i){
    const u=x+span*Math.cos(t),v=y+span*Math.sin(t)
    g.strokeStyle=i<2?'#6c331e':'#543426'
    g.lineCap='round'
    g.lineWidth=1+i*1.72
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
    if(i>0){
      for(const s of [-1,1])stem(u,v,t+s*(.31+r()*.54),span*(.61+r()*.22),i-1)
      if(i===2)stem(x+(u-x)*.6,y+(v-y)*.6,t+r()-.5,span*.77,i-1)
      return
    }
    for(let j=0;j<12;j++){
      const theta=r()*Math.PI*2,d=r()*63
      const shade=Math.max(0,Math.min(6,Math.floor(1+(290-v)*.008+r()*4.3)))
      mapleLeaf(g,u+Math.sin(theta)*d,v+Math.cos(theta)*d,14+r()*28,color[shade],r()*4.89)
    }
  }
  g.save()
  g.scale(1,.68)
  for(const a of [-2.43,-1.57,-.8])stem(512,857,a,241,5)
  g.restore()
  mapleLeaf(g,512,813,217,'#d26021',-.29)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  const m=new T.MeshStandardMaterial({vertexColors:true,map,alphaTest:.41,side:T.DoubleSide,roughness:.69,
    emissive:0xff8733,emissiveMap:map,emissiveIntensity:.26})
  m.onBeforeCompile=p=>{
    p.uniforms.courtyardTime=clock
    p.vertexShader='uniform float courtyardTime;\n'+p.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float branch=smoothstep(.414,1.,uv.y);
      float gust=sin(position.x*.64+position.z*.82+courtyardTime*1.74);
      transformed.xz+=vec2(.08,.037)*gust*branch;
      transformed.y+=branch*.033*sin(position.z*1.63+courtyardTime*3.57+gust);
    `)
  }
  return m
}

export function gardenMaterials(low,clock){
  const opts={vertexColors:true,roughness:.9}
  return {maple:mapleMaterial(low,clock),pine:needleAtlas(low),
    wood:typeof Image==='undefined'?new T.MeshStandardMaterial(opts):material('sakura_bark',.81,low,opts)}
}

// Radial branches use their own pitch, canopy height and spread. Thicker
// lower limbs start above the aiming line of players at the adjacent curb.
function maple(kit,x,z,y,h,r,low){
  const f=kit.frame()
  f.pipe(x,y+h*.337,z,.173,h*.674,0x967960,'wood',low?5:9)
  const layers=low?11:21
  const top=h*.69
  for(let i=0;i<layers;i++){
    const t=i/layers
    const a=2.399*i+r()*.524,b=kit.frame(x,z,Math.sin(a),Math.cos(a))
    const size=h*(.293+r()*.115)*(1-t*.42)
    const reach=size*(.9+r()*.56)
    const base=y+h*.378+top*.4*t
    const mid=base+h*(.097+.224*t)
    const level=y+h*(.524+.375*t+r()*.096)
    const face=kit.frame(x,z,-Math.cos(a),Math.sin(a))
    const width=size*1.24
    face.beam(0,base,reach*.416,mid,0,.122*(1-t*.73),.114*(1-t*.73),0x8c6142,'wood')
    face.beam(reach*.416,mid,reach*.78,level,0,.073,.07,0x955136,'wood')
    const tint=[0xf7dcb6,0xe8c0ae,0xffecd8,0xffddac,0xfff4e6][i%5]
    const card=(s,t,tilt)=>b.p(width*s*(1+.35*t),mid*(1-t)+level*t+tilt*t,reach*(.36+.83*t))
    for(const tilt of [size*.093, size*.516]){
      b.quad('maple',tint,card(-.5,0,tilt),card(.5,0,tilt),card(.5,1,tilt),card(-.5,1,tilt),[0,.417,1,.417,1,1,0,1])
    }
  }
}

function litter(f,x,z,y,r,n,extent) {
  const colors=[0xd5985c,0xeca963,0x9c5826,0xea8f46,0xffd69c]
  for(let i=0;i<n;i++){
    const a=r()*Math.PI*2,k=.29+r()*extent
    const dx=x+k*Math.sin(a),dz=z+k*Math.cos(a)
    const yaw=r()*Math.PI*2,size=.036+r()*.07
    const p=(u,v)=>[dx+size*(u*Math.cos(yaw)-v*Math.sin(yaw)),y+.008+size*.04*u,dz+size*(v*Math.cos(yaw)+u*Math.sin(yaw))]
    f.quad('maple',colors[i%5],p(-1,1),p(1,1),p(1,-1),p(-1,-1),[.27,0,.73,0,.73,.41,.27,.41])
  }
}

const fern=[0x508051,0x537655,0x356d48,0x537c40,0x9ca249,0x235843]
function fronds(kit,x,y,z,r,low){
  const tilt=r()*6.28,n=low?4:8
  for(let i=0;i<n;i++) {
    const a=tilt+i*2.399,h=.13+r()*.28
    const b=kit.frame(x,z,Math.sin(a),Math.cos(a)),p=b.p
    const tone=fern[Math.floor(r()*fern.length)]
    const len=.25+r()*.31, w=.056+r()*.038
    const base=p(0,y,.01),tip=p(0,y+.65*h,len),mid=p(0,y+h,.55*len)
    const l=p(-w,y+h*.92,.46*len),q=p(w,y+h*.93,.57*len)
    b.quad('wood',tone,base,l,tip,mid)
    b.quad('wood',fern[i%fern.length],base,mid,tip,q)
  }
}

export function planter(kit,b,low){
  const {x,z,w,d,h,y}=b,f=kit.frame(x,z)
  const top=y+h,r=seeded(Math.floor(8854334+x*171+z*41))
  const old=b.kind==='spruce'
  f.box(0,y+h/2,0,w,h,d,old?0x5e7074:stone,'concrete')
  f.box(0,top-.083,0,w+.017,.126,d+.017,old?0x658187:pale,'trim')
  f.box(0,top-.034,0,w-.21,.07,d-.21,earth,'mortar')
  for(const s of [-1,1]){
    const side=kit.frame(x,z,0,s)
    side.face(0,y+.12,d/2+.006,w-.38,.065,0x2a2d28,'trim')
    if(!old)side.face(0,y+.135,d/2+.012,w-.44,.025,0xffbe76,'led')
  }
  const special=x===-33||x===9.5||x===-10||x===32||x>40
  const firTree=(x<0||x===33||x>40&&z<-29)&&x!==-33
  if(special&&!firTree){
    maple(kit,x,z,top-.018,old?5.8:y?4.56:5.42,r,low)
    litter(kit.frame(),x,z,y,r,low?32:103,4.4)
  }else if(firTree&&x!==-10.5){
    f.pipe(0,top+.918,0,.148,1.84,0xa98b72,'wood',low?6:9)
    fir(kit.frame(),x,z,top+1.63,old?6.91:6.57,r,!low)
  }
  for(let i=0;i<(low?12:26);i++){
    fronds(kit,x+(r()-.5)*(w-.86),top,z+(r()-.5)*(d-.86),r,low)
  }
}

export function parkBench(kit,b){
  const f=kit.frame(b.x,b.z,b.w<b.d?1:0,b.d<b.w?1:0)
  const span=Math.max(b.w,b.d)
  for(const u of [-span*.38,0,span*.38]){
    f.box(u,b.y+.256,0,.095,.49,.577,0x204033)
    f.box(u,b.y+.62,-.278,.085,.58,.081,0x204033)
    f.box(u,b.y+.054,0,.206,.086,.679,0x172b28)
  }
  for(let i=0;i<5;i++){
    f.box(0,b.y+.477,-.22+.122*i,span,.074,.114,0xcf9052,'planks')
    if(i<3)f.box(0,b.y+.609+.135*i,-.226,span,.127,.054,0xb6713d,'planks')
  }
}
