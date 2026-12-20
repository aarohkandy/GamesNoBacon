import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { garden } from '../../shared/garden.js'

const tau=Math.PI*2

// One leaf sheet, grown outwards from the midrib. Small tears in the
// paddle leaves and drooping unequal leaflets break the outline up close.
export function foliage(low){
  const c=document.createElement('canvas')
  c.width=low?1024:2048
  c.height=c.width/2
  const g=c.getContext('2d'),r=seeded(90754)
  g.scale(c.width/2048,c.width/2048)
  function stroke(x,y,s,t,w,tint){
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(s,t)
    g.lineWidth=w
    g.strokeStyle=tint
    g.stroke()
  }
  for(let k=0;k<4;k++){
    const mid=512*k+256
    const n=[68,147,42,109][k]
    const narrow=k%2===0
    const count=k===0?5:3
    for(const s of [-1,1])for(let i=0;i<n;i++){
      const t=i/n
      const x=mid+Math.sin(8*t)*4,y=942-t*898
      const w=206*Math.pow(Math.sin(Math.PI*(.056+.94*t)),k===3?.97:.55)
      const length=w*(narrow?.62+r()*.39:.997+r()*.02)
      const reach=narrow ? (r()*.44+.17+.33*t)*length : length*.32
      if(!narrow&&i>16&&r()<.048)continue
      const a=narrow?13+r()*9:4.3
      const color=89+Math.floor(r()*43+71*t)
      for(let j=0;j<count;j++){
        const b=j/count,d=(j+1)/count
        const spread=phase=>a*Math.pow(Math.sin(.32+phase*2.85),.6)
        const tip=p=>y-p*reach-(narrow?Math.sin(Math.PI*p)*22:0)
        const tint=color+Math.floor(r()*9)-11*j
        g.beginPath()
        g.moveTo(x+s*length*b,tip(b)-spread(b))
        g.lineTo(x+s*length*d,tip(d)-spread(d))
        g.lineTo(x+s*length*d,tip(d)+spread(d))
        g.lineTo(x+s*length*b,tip(b)+spread(b))
        g.closePath()
        g.fillStyle='rgb('+Math.floor(tint*.9)+','+(tint+25)+','+Math.floor(tint*.69)+')'
        g.fill()
      }
      stroke(x,y,x+s*length*.83,y-reach*.83,narrow?2:1,'#e3f7988a')
    }
    for(let j=0;j<40;j++){
      const t=j/40
      const rib=p=>mid+Math.sin(8*p)*4
      stroke(rib(t),958-937*t,rib(t+.025),958-937*(t+.025),13-10*t,'#d7e19d')
    }
    stroke(mid,1024,mid,946,14,'#819754')
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:8
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0x2a3615,
    vertexColors:true,side:T.DoubleSide,roughness:.56,alphaTest:.31})
}

function leaf(f,x,y,z,a,h,length,width,k,tint,parts) {
  const dx=Math.sin(a),dz=Math.cos(a)
  const sag=length*(k===0?.49:.28)
  const sway=.16*Math.cos(8*a)
  function p(t,s){
    const w=s*width
    const run=length*t
    const bend=run*t*sway
    const rise=h*t+sag*4*t*(1-t)
    return f.p(x+dx*run+dz*(bend+w),y+rise-Math.abs(w)*.58+w*Math.sin(t*4+a)*.52,z+dz*run-dx*(bend+w))
  }
  for(let i=0;i<parts;i++){
    const b=i/parts,c=(i+1)/parts
    for(const s of [-1,0]){
      const u=(2*k+s+1)/8,v=u+.125
      f.quad('fronds',tint,p(b,s),p(b,s+1),p(c,s+1),p(c,s),[u,b,v,b,v,c,u,c])
    }
  }
}

function palm(f,r,low,x,y,z,h){
  const rings=low?11:25,lean=(r()-.5)*1.5,drift=(r()-.5)*1.2
  const thickness=.16+r()*.093
  const sides=low?7:11
  function circle(i,j,extra){
    const t=i/rings,angle=tau*j/sides
    const radius=thickness*(1.13-.47*t+.117*Math.sin(t*8)+.51*(1-t)**16+extra+.043*Math.cos(j*12))
    return f.p(x+lean*t*t+Math.cos(angle)*radius,y+h*t+.022*Math.sin(j*51+i),z+drift*t+Math.sin(angle)*radius)
  }
  for(let i=0;i<rings;i++){
    const t=i/rings
    const v=t*h,w=(i+1)*h/rings
    for(let j=0;j<sides;j++){
      const a=j/sides,b=(j+1)/sides
      const color=t<.2?0x88715b:0xd7bc92
      const uv=[a,v,a,w,b,w,b,v]
      f.quad('palm',color,circle(i,j,0),circle(i+1,j,0),circle(i+1,j+1,0),circle(i,j+1,0),uv)
      if(!low){
        const rise=.14+.12*Math.sin(i*4.1)
        f.quad('palm',0x9c8969,circle(i,j,.018),circle(i+rise,j,.083),circle(i+rise,j+1,.083),circle(i,j+1,.018),uv)
      }
    }
  }
  for(let i=0;i<(low?14:22);i++){
    const t=i/22,a=i*2.396+r()*.34
    const l=(2.4+r()*1.7)*(1-.47*t*t)
    leaf(f,x+lean,y+h,z+drift,a,l*(-.81+1.89*t),l,l*.23,0,
      [0x649453,0x88b55a,0xb8c551,0x91bf6b][i%4],low?3:6)
  }
}

function rosette(f,r,low,x,y,z,size,k,n){
  const colors=k===1?[0x6e9d62,0x8fb34d,0xcadc63]:k===3?
    [0xb22f42,0xff8862,0x95a94c]:[0x6eaa5f,0x8ab44b,0x8ac887]
  const turn=r()*tau
  for(let i=0;i<n;i++){
    const h=size*(.19+i/n+r()*.17)
    const l=size*(1.13-i/n*.65)*(.88+r()*.22)
    leaf(f,x,y,z,i*2.4+turn,h,l,size*(k===1?.24:.185),k,colors[i%3],low?2:3)
  }
}

function flower(f,x,y,z,radius,n,inks){
  for(let i=0;i<n;i++){
    const a=i*2.4,dx=Math.sin(a),dz=Math.cos(a)
    const reach=radius*(1-i/n*.74),height=radius*(.32+i/n*.69)
    const p=(t,s,h)=>f.p(x+dx*t+dz*s,y+h,z+dz*t-dx*s)
    const w=.225*radius,b=reach*.56
    for(const side of [-1,1]){
      const point=p(reach,0,height)
      const edge=p(b,side*w,height*.72)
      const crease=p(b,0,height*.36)
      f.quad('petal',inks[i%inks.length],p(0,0,0),edge,point,crease)
    }
  }
  f.pipe(x,y+radius*.37,z,radius*.195,radius*.74,0xffba46,'cloth',6)
}
function lily(f,x,z,y,r){
  const start=x*z%tau
  const rim=t=>f.p(x+r*Math.sin(t+start),y+.021+.014*Math.cos(6*t),z+r*Math.cos(t+start))
  const origin=f.p(x,y,z)
  for(let i=0;i<14;i++){
    const a=i*.427
    f.quad('petal',i%3===0?0x689949:0x689446,origin,rim(a),rim(a+.427),rim(a+.427))
  }
}
export function collection(kit,low){
  const r=seeded(4158),verdant=[0xffc9c3,0xff769d,0xffede1]
  for(const b of garden){
    if(!['lily','palm','fern'].includes(b.kind))continue
    const f=kit.frame(b.x,b.z),level=b.h+.068
    if(b.kind==='lily'){
      for(let i=0;i<28;i++){
        const x=(r()-.5)*4.25,z=(r()-.5)*4.61
        lily(f,x,z,level+.016+.00039*i,.12+r()*.34)
        if(i%5===2)flower(f,x,level+.094,z,.22,14,verdant)
      }
      continue
    }
    if(b.kind==='palm'){
      palm(f,r,low,.34,level,-.94,6.28+r()*3.2)
      palm(f,r,low,-1.15,level,1.38,4.36+r()*1.9)
    }
    // Cast pebbles around the exposed roots, with an irregular bare rim.
    if(!low)for(let i=0;i<44;i++){
      const x=(r()-.5)*(b.w-.75),z=(r()-.5)*(b.d-.75)
      f.pipe(x,level+.012,z,.035+r()*.082,.035+r()*.063,i%2?0x675448:0x977655,'trim',5)
    }
    const n=low?14:28
    for(let j=0;j<n;j++){
      const x=(r()-.5)*(b.w-1.03),z=(r()-.5)*(b.d-.96)
      const k=j%9===0?3:(j%3===0?1:2)
      const tall=1.49+r()*1.32
      const height=k===1?tall:k===3?.53+r()*.55:.42+r()*.792
      rosette(f,r,low,x,level,z,height,k,low?5:8)
      if(j%4===1){
        f.pipe(x,level+height*.62,z,.014,height*1.24,0x59852d,'trim',4)
        flower(f,x,level+height*1.23,z,.144,9,j%3?[0xef4826,0xff8f22,0xf95e18]:verdant)
      }
    }
  }
}
