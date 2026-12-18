import * as T from 'three'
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

export function hardware(e,length,low) {
  const count=Math.max(1,Math.round(length/2.16))
  const gap=length/count
  for(let i=0;i<count;i++){
    const x=i*gap-length/2
    e.pipe(x,.03,0,.11,2.3,0x886b54,'wood',8)
    e.pipe(x,1.162,0,.119,.092,iron,'enamel',8)
    e.pipe(x,1.21,0,.093,.013,0xa68865,'enamel',8)
    e.pipe(x,.104,0,.125,.219,0x414344,'enamel',8)
    if(low)continue
    for(const h of [.53,.96]){
      e.pipe(x,h,0,.116,.074,0x58524c,'enamel',8)
      for(const s of [-1,1])e.box(x,h,.114*s,.023,.023,.018,0xb7b1a5,'enamel')
    }
    // Paired ferrules pick up the sun at each end of the cable.
    for(const s of [-1,1])e.box(x+.176*s,.96,0,.139,.06,.057,brass,'enamel')
    if(i%3===0){
      e.pipe(x,.867,0,.12,.037,rust,'enamel',8)
      e.pipe(x,.831,0,.12,.026,canvasColour,'enamel',8)
    }
  }
  e.box(0,.18,0,length,.16,.13,0x836e55,'wood')
  for(const y of [.53,.96])e.box(0,y,0,length,.034,.037,0x717578,'enamel')
}

export function boardwalk(kit,docks,low){
  const f=kit.frame(),r=seeded(4209)
  for(const [l,t,right,b] of docks){
    if(b===-56)continue
    f.box((l+right)/2,-.222,(t+b)/2,right-l,.422,b-t,0x53433d,'wood')
    const rows=Math.ceil((b-t)/.309),d=(b-t)/rows
    for(let i=0;i<rows;i++){
      // Stagger saw cuts so no seam continues across adjacent planks.
      const z=t+i*d
      for(let x=l;x<right-.01;){
        const w=Math.min(right-x,x===l?1.32+3.21*r():3.76+1.79*r())
        const color=[0xc8b09d,0xd6c8b8,0xd3b898,0xd8c7b1,0xc1b1a2,0xd6cfc9][Math.floor(r()*6)]
        const y=.003+.002*r()
        f.quad('wood',color,f.p(x,y,z),f.p(x,y,z+d-.008),f.p(x+w-.007,y,z+d-.008),f.p(x+w-.007,y,z))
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
