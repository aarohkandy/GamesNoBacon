import { sprays, cypress } from './bay-cypress.js'
import * as T from 'three'
import { seeded } from './bay-surfaces.js'

// A block seen from a ferry needs crisp, irregular silhouettes and much
// finer detail than a mesh of individual windows would justify. Bake the
// shutters, awnings and cast shadows into a sheet of 13 elevations.
function rowhouses(low) {
  const r=seeded(728194), tiles=[]
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=low?512:1024
  const c=sheet.getContext('2d')
  if(low)c.scale(.5,.5)
  const paint=['#b89c7a','#bea28c','#7f8d8a','#d4c5ae','#a99271','#a15f4d','#9ca296','#c7bb9d']
  const trim=['#e4d7be','#c1b7a6','#c2ac89','#e0d3c7']
  const shade=['#26323a','#38464b','#463f3c','#333946']
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  for(let tile=0;tile<16;tile++){
    const x=tile%4*256,y=Math.floor(tile/4)*256
    const u=(x+3)/1024,v=1-(y+253)/1024, span=250/1024
    tiles.push([u,v,u+span,v,u+span,v+span,u,v+span])
    c.save()
    c.translate(x,y)
    c.beginPath()
    c.rect(0,0,256,256)
    c.clip()
    if(tile>12){
      sprays(c,r,tile-13)
      c.restore()
      continue
    }
    const tone=paint[tile%8],white=trim[(r()*4)|0]
    rect(0,0,256,256,tone)
    for(let k=0;k<256;k+=5)rect(0,k,256,.7,'#40311e45')
    const bays=tile%3===0?2:3,pitch=222/bays
    const projecting=tile%4<2
    for(let j=0;j<bays;j++){
      const left=17+j*pitch
      const bay=projecting&&j!==1
      if(bay){
        rect(left-5,12,pitch+4,187,white)
        rect(left-4,15,pitch+1,185,tone)
        rect(left-4,16,12,184,'#2027374e')
        rect(left+pitch-14,16,11,184,'#fcecc35f')
        rect(left-14,22,9,173,'#24191a77')
      }
      for(let row=0;row<2;row++){
        const top=26+row*85
        const window=(dx,w)=>{
          rect(dx-5,top+1,w+7,60,'#24191a77')
          rect(dx-3,top-3,w+6,62,white)
          rect(dx,top,w,55,shade[(r()*4)|0])
          rect(dx,top,w,17,r()>.5?'#a99b854e':'#aab9c839')
          if(r()<.5)rect(dx,top,w,9+30*r(),r()<.35?'#b98655':'#7d7972')
          rect(dx,top+21,w,2,white)
          rect(dx-6,top+56,w+12,4,white)
          rect(dx-6,top+60,w+12,6,'#3023276e')
        }
        if(bay||bays===2) {
          window(left+12,pitch/2-14)
          window(left+pitch/2+2,pitch/2-13)
        }else window(left+pitch/2-18,36)
        if(!bay&&r()<.45){
          rect(left+3,top+41,pitch-6,4,'#372e2c')
          rect(left+4,top+61,pitch-8,6,'#373228')
          for(let k=6;k<pitch-5;k+=5)rect(left+k,top+41,1.5,23,'#242521')
        }
      }
    }
    rect(0,193,256,63,'#332d2e56')
    rect(21,205,121,51,'#272927aa')
    rect(172,202,42,54,'#343535')
    rect(4,0,248,15,white)
    rect(-4,17,269,7,'#25202a80')
    rect(0,180,256,8,white)
    rect(0,0,6,256,'#2e262839')
    const tint=c.createLinearGradient(0,0,0,241)
    tint.addColorStop(0,'#2d42530a')
    tint.addColorStop(1,'#261f32b6')
    rect(0,0,256,256,tint)
    c.restore()
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  return { tiles,material:new T.MeshStandardMaterial({map,roughness:.92,vertexColors:true,alphaTest:.43,side:T.DoubleSide}) }
}

function coit(f,x,z){
  const stone=0xc2b59d
  f.pipe(x,36,z,3.33,49,stone,'stone',24)
  f.pipe(x,61.8,z,4.21,6.65,stone,'stone',24)
  const pos=(angle,r,y)=>f.p(x+Math.sin(angle)*r,y,z+Math.cos(angle)*r)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    const foot=pos(a,3.22,40)
    f.pipe(foot[0],40,foot[2],.24,39.6,0xd8cbb0,'stone',5)
    const x1=pos(a-.15,4.27,59.7),x2=pos(a+.15,4.27,59.7)
    const t1=pos(a-.15,4.27,63.1),t2=pos(a+.15,4.27,63.1)
    const tip=pos(a,4.27,63.81)
    f.quad('stone',0x47403c,x1,x2,t2,t1)
    f.quad('stone',0x504440,t1,t2,tip,tip)
  }
  for(const y of [58.8,64.8,65.32])f.pipe(x,y,z,4.43,.25,0xd7c8ad,'stone',24)
  f.pipe(x,67,z,.079,4,0x5b5f56,'stone')
}

export function terraces(f,low) {
  const {tiles,material}=rowhouses(low)
  const r=seeded(743345)
  // Vary setbacks on a curved hillside. Narrow lanes stay open at the
  // breaks between rows, so the skyline shifts with the aircraft's bank.
  const climb=(x,z)=>{
    const h=Math.min(1,(z-53)/101)
    return Math.max(0,h*(18+14*Math.cos(x*.041+z*.011)+7*Math.sin(x*.082-z*.067)))
  }
  for(let j=0;j<10;j++){
    let x=-107+r()*3.2
    while(x<92){
      const w=6.48+r()*4.6
      const z=57+j*10.6+Math.cos(x*.073+j*.18)*2+r()*.87
      const base=climb(x,z), height=8+r()*2.83
      const h=base+height, d=7+r()*1.82
      const park=(Math.cos(.081*x+j*.34)+Math.sin(.33*x+j*.35)>.94&&j>1)||
        Math.hypot(x+39,z-115)<14 || (j>2&&r()<.09)
      const sideColor=[0x837465,0x5e554a,0x6a5956,0x4a4d48][(r()*4)|0]
      const l=x, end=x+w, mid=x+w/2
      const p=f.p
      // Omit back walls, which always face away from play and the flight.
      const top=park?base+3.65:h
      f.quad('stone',sideColor,p(l,0,z),p(l,0,z+d),p(l,top,z+d),p(l,top,z))
      f.quad('stone',sideColor,p(end,0,z+d),p(end,0,z),p(end,top,z),p(end,top,z+d))
      f.quad('stone',park?0x424735:0x736860,p(l,top,z+d),p(end,top,z+d),p(end,top,z),p(l,top,z))
      const topY=park?top:base
      if(topY>.01)f.quad('stone',park?0x414435:0x534a40,p(end,0,z),p(l,0,z),p(l,topY,z),p(end,topY,z))
      if(park){
        for(let n=0;n<(low?2:5);n++)cypress(f,tiles,x+w*r(),top-.1,z+d*r(),3+r()*3.2,6.3+r()*9.3,r)
      }else{
        const tint=[0xcfc8c6,0x909bab,0xbeb1a8,0xbfb8ab,0xd2cdc3][(r()*5)|0]
        f.quad('terrace',tint,p(end,base,z),p(l,base,z),p(l,h,z),p(end,h,z),tiles[(r()*13)|0])
        f.quad('stone',tint,p(end,h,z-.16),p(l,h,z-.16),p(l,h+.3,z-.16),p(end,h+.3,z-.16))
        if(r()<.49)f.box(mid-1.3,h+.48,z+d*.64,w*.38,.95,d*.36,sideColor,'stone')
        if(!low&&r()<.33)f.box(end-.72,h+.91,z+1,.87,1.8,.82,0x6f4e3e,'stone')
        if(r()<.22)cypress(f,tiles,x,base,z-1.4,2.24+r()*2,6.9+r()*4,r)
      }
      x+=w+.09
    }
  }
  coit(f,-39,115)
  f.box(0,-1,108,266,1.91,112,0x5a5648,'stone')
  f.box(146,-1,3,188,1.91,119,0x665f4d,'stone')

  return {material,tiles}
}
