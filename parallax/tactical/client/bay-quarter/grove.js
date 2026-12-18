import * as T from 'three'
import { hill } from '../../shared/bay-hill.js'
import { district } from '../../shared/bay-district.js'
import { seeded } from '../bay-surfaces.js'

const tau=Math.PI*2
const broad=['#223123','#2c3b1c','#3a4a24','#4d5929','#67703b','#889043','#ada651']
const coast=['#142824','#1c3026','#23392a','#304933','#47552e','#5b6c42','#8c8c52']

// Small, irregular sprays form a crown around structural wood. No card
// contains a whole tree silhouette, so the trunk reads the same from the
// street below and from a plane looking down through the outer foliage.
function sprays(low,r){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?256:512
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  for(let index=0;index<4;index++){
    const soft=index<2,colors=soft?broad:coast
    c.save()
    c.translate((index%2)*256,Math.floor(index/2)*256)
    c.beginPath();c.rect(1,1,254,254);c.clip()
    const spurs=[]
    for(let i=0;i<57;i++){
      const a=i*2.39
      const u=Math.sqrt(r()),x=127+93*u*Math.cos(a),y=128+81*u*Math.sin(a)
      spurs.push([x,y])
      c.strokeStyle='#52432a'
      c.lineWidth=1+r()*2
      c.beginPath()
      c.moveTo(127,145)
      c.quadraticCurveTo(x*.76+28,y+15,x,y)
      c.stroke()
    }
    for(const [x,y] of spurs.sort((a,b)=>b[1]-a[1])){
      const radius=11+r()*19
      const k=(201-y)/79
      for(let l=0;l<72;l++){
        const a=l*2.39
        const reach=radius*Math.sqrt(r())
        const dx=reach*Math.cos(a),dy=reach*Math.sin(a)
        const shade=Math.min(6,Math.max(0,Math.floor(k+1.7+r()*2.85-dy*.123)))
        c.fillStyle=colors[shade]
        if(l<24&&soft){
          c.beginPath()
          c.ellipse(x+dx,y+dy,3+r()*4.2,2+r()*2.96,a,0,tau)
          c.fill()
        }else c.fillRect(x+dx,y+dy,1+r()*3.8,2+r()*6)
      }
    }
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:3
  return new T.MeshStandardMaterial({map,alphaTest:.43,roughness:.91,side:T.DoubleSide,vertexColors:true})
}

function section(f,a,b,start,end,n){
  const dir=new T.Vector3().subVectors(b,a).normalize()
  const normal=new T.Vector3().crossVectors(dir,new T.Vector3(0,0,1)).normalize()
  const side=new T.Vector3().crossVectors(normal,dir)
  function vertex(p,i,r){
    const pt=p.clone().addScaledVector(normal,Math.cos(tau*i/n)*r)
      .addScaledVector(side,Math.sin(tau*i/n)*r)
    return f.p(pt.x,pt.y,pt.z)
  }
  const length=Math.max(.34,a.distanceTo(b)*.59)
  for(let k=0;k<n;k++){
    const u=k/n,t=(k+1)/n
    f.quad('bark',0x92765a,vertex(a,k+1,start),vertex(a,k,start),vertex(b,k,end),vertex(b,k+1,end),
      [t,0,u,0,u,length,t,length])
  }
}

function tuft(f,p,index,reach,depth,angle,low,r){
  const u=index%2*.5+.003,v=.503-Math.floor(index/2)*.5
  const uv=[u,v,u+.494,v,u+.494,v+.494,u,v+.494]
  const tint=[0xddd0ac,0xffeed0,0xd4dbb2,0xdde0cd][Math.floor(r()*4)]
  for(let k=0;k<(low?2:3);k++){
    const a=angle+k*1.78,tilt=k===2?1.27:.33+r()*.58
    const along=Math.sin(tilt),rise=Math.cos(tilt)
    function corner(s,t){
      return f.p(p.x+Math.cos(a)*s*reach-Math.sin(a)*t*depth*along,
        p.y+t*depth*rise+s*.14,p.z+Math.sin(a)*s*reach+Math.cos(a)*t*depth*along)
    }
    f.quad('grove',tint,corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),uv)
  }
}

export function grove(kit,materials,low){
  const f=kit.frame(),r=seeded(4742431)
  materials.grove=sprays(low,r)
  for(const b of [...district,...hill]){
    const park=b.role==='yard'
    if(!park&&b.role!=='tree')continue
    const fir=park?b.z>160&&b.x<0:b.x>101&&b.z<10
    const height=fir?(park?10.12:14.54)+r()*5.74:6.89+r()*2.466
    const lean=r()*.46-.23,spread=fir?2.55:2.239
    const at=t=>new T.Vector3(b.x+lean*t,b.y+.71+height*t,b.z+Math.sin(3*t)*.127)
    const count=park?(fir?22:14):fir?(low?21:36):(low?12:20)
    const levels=[0,.061,.35,.66,.85,.994]
    for(let i=1;i<levels.length;i++){
      const width=t=>(.023+.189*(1-t)+(t===0?.086:0))*(fir?1.37:1)
      section(f,at(levels[i-1]),at(levels[i]),width(levels[i-1]),width(levels[i]),low?5:8)
    }
    for(let j=0;j<count;j++){
      const t=(j+r()*.52)/count
      const root=at((fir?.196:.334)+(fir?.754:.532)*t)
      const angle=j*2.397+lean+r()*.139
      const reach=spread*(.58+.45*r())*(fir?1.1-t*.94:1-.52*t)
      const rise=fir?.57+.14*r():1.236+.324*r()
      const tip=root.clone().add(new T.Vector3(Math.cos(angle)*reach,rise,Math.sin(angle)*reach))
      if(fir||low||park) section(f,root,tip,.063-t*.039,.023,4)
      else{
        const joint=root.clone().lerp(tip,.58)
        joint.y-=.28
        section(f,root,joint,.081-t*.049,.046,5)
        section(f,joint,tip,.046,.02,4)
      }
      const w=fir?2.143-t*1.116:1.425-t*.293
      const cluster=tip.clone().lerp(root,fir?.267:.166)
      tuft(f,cluster,(fir?2:0)+j%2,w,w*(fir?.699:.91),angle,low,r)
    }
    tuft(f,at(.96),fir?2:1,fir?.861:1.55,1.16,lean,low,r)
  }
}
