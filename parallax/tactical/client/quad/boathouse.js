import * as T from 'three'
import { pierSpans } from './pier-paint.js'
import { seeded } from '../bay-surfaces.js'

const canvasColour=0xf1eada,brass=0xd9b878,iron=0x413936,rust=0x82402e
const tau=Math.PI*2

// Station labels use one enamel sheet. They share a measured baseline so
// that lettering has the same size on both sides of the central fairway.
const plates=[
 ['LAKE WASHINGTON','UNIVERSITY OF WASHINGTON','01'],
 ['CREW HOUSE','VARSITY   /   LIGHTWEIGHT','02'],
 ['SHELL DOCK','VISITING EIGHTS','03'],
 ['FINISH LINE','MONTLAKE   /   CUT','04'],
 ['ROWING CLUB','SPRING REGATTA','05']
]
export function rowingPlate(low){
  const c=document.createElement('canvas')
  c.width=low?512:1024
  c.height=c.width*2
  const g=c.getContext('2d')
  g.scale(c.width/1024,c.width/1024)
  const rng=seeded(34)
  for(let i=0;i<plates.length;i++){
    const [large,small,number]=plates[i]
    g.save()
    g.translate(0,i*400)
    g.fillStyle='#291b40'
    g.fillRect(0,0,1024,402)
    g.strokeStyle='#e5c785'
    g.lineWidth=4
    g.strokeRect(16,16,992,368)
    g.fillStyle='#dfb767'
    g.font='bold 52px Georgia, serif'
    g.fillText('W',55,93)
    g.font='bold 32px Arial, sans-serif'
    g.fillText('SEATTLE     /     PUBLIC LANDING',147,88)
    g.font='bold 90px Georgia, serif'
    g.fillText(number,853,125)
    g.fillStyle='#fff4db'
    g.fillRect(57,127,711,3)
    g.font='bold 86px Georgia, serif'
    g.fillText(large,48,253,929)
    g.fillStyle='#e5c785'
    g.font='bold 40px Arial, sans-serif'
    g.fillText(small,58,333,893)
    for(let j=0;j<2900;j++){
      g.fillStyle=j%3?'#fdecd217':'#160e184d'
      g.fillRect(1024*rng(),400*rng(),3.8*rng(),6*rng())
    }
    g.restore()
  }
  const map=new T.CanvasTexture(c)
  map.anisotropy=low?2:8
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshStandardMaterial({map,roughness:.53,metalness:.07})
}

function enamel(f,index){
  const t=1-(index*400+4)/2048,b=t-392/2048
  for(const s of [-1,1]) {
    f.pipe(s*.52,.78,0,.027,1.56,iron,'metal')
    for(const v of [.57,.96])f.box(s*.52,v,.073,.106,.052,.144,iron,'metal')
  }
  f.box(0,1.196,0,1.42,.567,.058,brass,'enamel')
  f.quad('landing',0xffffff,f.p(-.697,.925,.032),f.p(.697,.925,.032),
    f.p(.697,1.47,.032),f.p(-.697,1.47,.032),[.004,b,.996,b,.996,t,.004,t])
  for(const s of [-1,1])for(const r of [-1,1])
    f.box(s*.669,1.19+r*.234,.036,.016,.016,.009,brass,'enamel')
}

function buoy(f,low){
  const seg=low?24:48,n=low?6:10
  const surface=(a,b)=>{
    const r=.337+.082*Math.cos(b)
    return f.p(Math.cos(a)*r,.775+Math.sin(a)*r,.177+.087*Math.sin(b))
  }
  for(let i=0;i<seg;i++){
    const a=i*tau/seg,b=(i+1)*tau/seg
    const ivory=Math.cos(4*(a+.04))>.64
    const paint=ivory?canvasColour:0xeb4c13
    for(let j=0;j<n;j++){
      const l=j*tau/n,h=(j+1)*tau/n
      f.quad('enamel',paint,surface(a,l),surface(b,l),surface(b,h),surface(a,h))
    }
    if(!low)f.beam(.463*Math.cos(a),.775+.442*Math.sin(a),.463*Math.cos(b),.775+.442*Math.sin(b),.163,.017,.018,canvasColour,'enamel')
  }
  for(const s of [-1,1]){
    f.box(.265*s,.966,.078,.032,.072,.183,iron,'enamel')
    f.box(s*.431,.775,.181,.065,.037,.088,canvasColour,'enamel')
  }
}

// Roll the top of the casting into a narrow polished lip. The compass
// on every insert points the same way, including along the side arms.
function piling(f,x,height,fine,low,paint){
  const n=fine?20:8
  const foot=(i,r,y)=>f.p(x+r*Math.sin(i*tau/n),y,r*Math.cos(i*tau/n))
  const course=(r,h,u,v,tint,material='bronze')=>{
    for(let j=0;j<n;j++){
      const a=foot(j,r,h),b=foot(j+1,r,h),c=foot(j+1,u,v),d=foot(j,u,v)
      const uv=material==='wharf'?
        [0,.47+j*.066/n,0,.47+(j+1)*.066/n,.781,.47+(j+1)*.066/n,.781,.47+j*.066/n]:null
      f.quad(material,tint,a,b,c,d,uv)
    }
  }
  course(.11,-1.12,.11,height,paint,'wharf')
  course(.119,height-.067,.119,height+.013,0x83766a)
  course(.119,height+.013,.107,height+.028,0xcfaa73)
  if(fine)course(.107,height+.028,.094,height+.024,0x624e39)
  const y=height+(fine?.024:.028),r=fine?.094:.107
  const centre=f.p(x,y,0)
  const uv=p=>[100.5+(p[0]-centre[0])/(2*r),.5-(p[2]-centre[2])/(2*r)]
  for(let j=0;j<n;j++){
    const a=foot(j,r,y),b=foot(j+1,r,y)
    f.quad('bronze',0xf3bf77,centre,a,b,b,[...uv(centre),...uv(a),...uv(b),...uv(b)])
  }
  if(low)return
  if(fine)course(.121,height-.044,.121,height-.037,0xb8ad93)
  for(const h of [.53,.96]){
    course(.116,h-.039,.116,h+.039,0x887869)
    for(const s of [-1,1])f.box(x,h,.114*s,.023,.023,.017,0xb7b1a5,'bronze')
  }
}

// Six-sided steel cable, brass swage sleeves and slim tensioning nuts.
// Each cable is continuous. Its couplings and the posts meet at the pin.
function wire(f,x,y,z,width,r,tint,n=6){
  const point=(side,j)=>f.p(x+side*width/2,y+r*Math.cos(tau*j/n),z+r*Math.sin(tau*j/n))
  for(let j=0;j<n;j++)f.quad('bronze',tint,point(-1,j),point(-1,j+1),point(1,j+1),point(1,j))
}

export function hardware(e,length,low) {
  const [cx,,cz]=e.p(0,0,0)
  const span=pierSpans.find(b=>b.x===cx&&b.z===cz)
  const r=seeded(Math.floor(1261*length))
  for(const [i,{t:x,x:u,z:v}] of span.posts.entries()){
    const fine=!low&&Math.abs(u)<20&&v< -87
    const height=1.176+.017*r()
    piling(e,x,height,fine,low,i%3===0?0xc49d7e:0xd0ad8c)
    e.pipe(x,.104,0,.125,.219,0x757171,'bronze',8)
    if(low)continue
    for(const s of [-1,1]){
      if(Math.abs(x+.245*s)>span.length*.5)continue
      wire(e,x+.172*s,.96,0,.154,.032,brass)
      if(fine){
        wire(e,x+.245*s,.96,0,.029,.037,0xa49580)
        wire(e,x+.16*s,.53,0,.113,.026,0xb6ac9a)
      }
    }
    if(i%3===0){
      e.pipe(x,.867,0,.12,.037,rust,'enamel',8)
      e.pipe(x,.831,0,.12,.026,canvasColour,'enamel',8)
    }
  }
  e.box(0,.18,0,span.length,.16,.13,0xb9a590,'wharf')
  for(const y of [.53,.96])wire(e,0,y,0,span.length,y>.8?.018:.013,0xb4b6b0)
}

// Sample whole planks from the timber scan. Align the photographed seams
// with the real gaps, and vary the starting knot from one cut to another.
function board(f,x,y,z,w,d,color,rng){
  const cuts=[0,72,131,193,246,300,363,414,512]
  const row=Math.floor(rng()*8),a=rng(),b=a+(rng()>.5?1:-1)*w*.46
  const top=(508-cuts[row])/512,base=(516-cuts[row+1])/512
  f.quad('wharf',color,f.p(x,y,z),f.p(x,y,z+d-.008),f.p(x+w-.007,y,z+d-.008),f.p(x+w-.007,y,z),
    [a,top,a,base,b,base,b,top].map(v=>v/.94))
}

export function boardwalk(kit,docks,low){
  const f=kit.frame(),r=seeded(4209),grain=seeded(1172)
  for(const [l,t,right,b] of docks){
    if(b===-56)continue
    f.box((l+right)/2,-.222,(t+b)/2,right-l,.422,b-t,0x53433d,'wharf')
    const rows=Math.ceil((b-t)/.309),d=(b-t)/rows
    for(let i=0;i<rows;i++){
      // Stagger saw cuts so no seam continues across adjacent planks.
      const z=t+i*d
      for(let x=l;x<right-.01;){
        const w=Math.min(right-x,x===l?1.32+3.21*r():3.76+1.79*r())
        const color=[0xc8b09d,0xd6c8b8,0xd3b898,0xd8c7b1,0xc1b1a2,0xd6cfc9][Math.floor(r()*6)]
        const y=.003+.002*r()
        board(f,x,y,z,w,d,color,grain)
        if(!low&&w>.11)for(const u of [x+.036,x+w-.043])
          f.box(u,y+.001,z+d*.52,.018,.003,.023,iron,'enamel')
        x+=w
      }
    }
  }
  for(const [i,x,z,nx,nz] of [[0,-7.39,-82,0,1],[1,6,-95,-1,0],[2,-6,-112,1,0],[3,6,-128,-1,0],[4,12,-139.98,0,1]]){
    enamel(kit.frame(x,z,nx,nz),i)
  }
  for(const [x,z,nx,nz] of [[-6,-87,1,0],[6,-99,-1,0],[6,-114,-1,0],[-6,-127,1,0],
    [-13,-140,0,1],[18.9,-136,-1,0],[-49,-95,1,0],[35,-106,0,1],[-26,-100,0,-1]]){
    buoy(kit.frame(x,z,nx,nz),low)
  }
}
