import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// An evergreen is made of radial sprays. Side-on cards form the silhouette,
// a second span under each tier fills out the canopy for the high ride.
export function needleAtlas(low) {
  const c=document.createElement('canvas')
  c.width=low?512:1024
  c.height=c.width*.5
  const g=c.getContext('2d'),r=seeded(782),shift=k=>(r()-.5)*k
  g.scale(c.width/1024,c.width/1024)
  function limb(x,y,dx,dy,width,shade){
    g.strokeStyle=shade
    g.lineWidth=width
    g.lineCap='round'
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(x+dx,y+dy)
    g.stroke()
  }
  const palette=['#1d382d','#28462e','#3d5335','#516649','#6d7148','#849161']
  let ux=15,uy=182
  for(let j=1;j<54;j++){
    const t=j/54,x=15+t*969
    const y=204+114*Math.sin(t*2.39)-78*t+shift(12)
    limb(ux,uy,x-ux,y-uy,14*(1-t)+2,'#453b2e')
    ux=x
    uy=y
    for(const sign of [-1,1]){
      const reach=(42+146*r())*(1.24-t*.8)
      const dx=84+shift(69),dy=sign*reach
      limb(x,y,dx,dy,4,'#4d5038')
      for(let k=0;k<14;k++){
        const b=k/14, px=x+dx*b,py=y+dy*b
        for(const side of [-1,1]){
          const bx=side*31*(1-b)+shift(33), by=sign*(19+shift(29))
          const pct=Math.max(0,Math.min(.96,.49+shift(.72)-sign*.12))
          limb(px,py,bx,by,4,palette[Math.floor(pct*5)])
          for(let m=0;m<10;m++){
            const d=m/10
            const angle=sign*(Math.PI*.37+shift(1.81))
            const size=6+r()*14
            limb(px+bx*d,py+by*d,size*Math.cos(angle),size*Math.sin(angle),2.15,palette[Math.floor(r()+pct*5)])
          }
        }
      }
    }
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return new T.MeshStandardMaterial({vertexColors:true,map,side:T.DoubleSide,roughness:1,alphaTest:.33})
}

export function fir(f,x,z,y,h,rand,detail=false){
  f.pipe(x,y+h*.47,z,h*.016,h*.94,0x5e4432,'wood',detail?9:5)
  const n=detail?22:11
  const steps=detail?8:5
  for(let i=0;i<n;i++){
    const t=i/n
    const width=h*(.032+Math.pow(1-t,.78)*.17)
    const base=y+h*(.16+.82*t)
    const a0=rand()*6.28
    for(let j=0;j<steps;j++){
      const a=a0+6.283*j/steps,dx=Math.cos(a),dz=Math.sin(a)
      const r=width*(.81+rand()*.49)
      const spread=r*.37
      const offset=base+(.2*t-.15+rand()*.25)*r
      const c=[0xb0bd9b,0xcdd6b8,0xb0b5a4,0xd4e5bb,0xbfc7c1][(i+j)%5]
      const q=(u,v,tilt)=>f.p(x+dx*u-dz*v*tilt,offset+v,z+dz*u+dx*v*tilt)
      const tilt=(rand()-.5)*1.3
      f.quad('pine',c,q(-.08,-spread,tilt),q(r,-spread,tilt),q(r,spread,tilt),q(-.08,spread,tilt),[0,0,1,0,1,1,0,1])
      if(detail||j%2===0){
        const p=(u,v)=>f.p(x+dx*u-dz*v,base-u*.131+v*.2,z+dz*u+dx*v)
        f.quad('pine',c,p(0,-spread),p(r,-spread),p(r,spread),p(0,spread),[0,0,1,0,1,1,0,1])
      }
    }
  }
}
