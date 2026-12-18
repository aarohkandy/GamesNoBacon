import * as T from 'three'
import { setGlassShader } from './metro-rooms.js'
import { seeded } from './bay-surfaces.js'

const night='#141b20',cream='#e9d7b0',brass='#c68b46',iron='#272420'

// Separate the vehicle interiors from shop interiors. The glass material
// projects each bay at a slight depth behind its real window frame.
export function transitPaint(materials,uv,low){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?512:1024
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  const random=seeded(84543)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const disc=(x,y,r,color,stroke=0)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2)
    if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}
    else {c.fillStyle=color;c.fill()}
  }
  function line(x,y,u,v,color,width=1){
    c.strokeStyle=color;c.lineWidth=width
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function shade(a,b,d){
    const g=c.createLinearGradient(77,6,97,248)
    g.addColorStop(0,a)
    g.addColorStop(.56,b)
    g.addColorStop(1,d)
    return g
  }
  const sky=shade('#465b6b','#7c9095','#243531')
  const wood=shade('#4a261d','#995d31','#4e2c22')
  const car=shade('#302a28','#172026','#0e1218')
  const dark=shade('#151f26','#294254','#191d1e')
  function mark(value,x,y,size,color,width) {
    c.fillStyle=color
    c.textAlign='center'; c.textBaseline='middle'
    c.font='bold '+size+'px Georgia'
    c.fillText(value,x,y,width)
  }
  function passenger(i){
    rect(0,0,256,256,wood)
    rect(19,32,218,127,night)
    rect(25,39,206,114,sky)
    for(let x=16;x<208;x+=15){
      const h=13+random()*41
      rect(x+9,152-h,19,h,'#242b3399')
    }
    rect(16,71,226,6,'#5c3923')
    rect(13,32,230,12,'#45291bd8')
    rect(0,1,256,17,'#291e18')
    rect(0,165,256,7,brass)
    for(let j=0;j<6;j++){
      rect(17,j*7+179,222,5,'#794128')
      rect(14,j*7+181,227,2,'#b87c43')
    }
    rect(4,223,248,18,'#2b1d19')
    rect(1,233,254,3,'#a26e39')
    const x=i%2?52:207
    rect(x,0,7,227,iron)
    rect(x+1,0,2,219,brass)
    if(i===1||i===3){
      rect(91,2,3,37,iron)
      disc(93,52,15,brass,4)
    }
    if(i===0){
      rect(149,0,4,32,iron)
      disc(151,42,14,'#fcd998')
    }
  }
  function cab(i) {
    rect(0,0,256,256,car)
    const van=i>=8
    const k=van?11:21
    rect(k,42,256-2*k,108,van?dark:sky)
    if(!van){
      for(const x of [34,74,166,206]){
        rect(x,36,12,131,wood)
        rect(x+1,37,2,123,brass)
      }
      rect(0,70,256,7,wood)
      rect(0,135,256,8,wood)
      for(const x of [9,49,208,247]){
        rect(x,5,4,226,iron); rect(x,7,1,207,brass)
      }
    }else{
      for(const x of [38,158]){
        rect(x+19,82,43,36,'#25272b')
        rect(x+22,85,35,31,'#171e26')
        rect(x+28,118,3,9,night);rect(x+52,118,3,9,night)
        rect(x+8,127,65,85,night)
        rect(x+13,128,56,41,'#1b2025')
        for(let j=0;j<5;j++)rect(x+21+j*8,137,2,44,'#48515a47')
      }
      rect(0,0,256,54,'#10161a')
      rect(126,42,4,26,iron)
      rect(111,63,34,13,'#12181e')
      rect(111,75,33,2,'#9e8f79')
    }
    rect(0,186,256,70,night)
    rect(5,186,246,5,'#64543f')
    const x=i%2?87:166
    if(van){
      const size=24
      disc(x,171,size,night,7)
      disc(x,171,size+2,'#80715c',1)
      for(let j=0;j<3;j++){
        const a=j*Math.PI*2/3
        line(x,171,x+Math.sin(a)*size,171+Math.cos(a)*size,iron,5)
      }
      disc(x,171,9,iron)
    }else if(i===5){
      // A grip lever and a track brake share the conductor's platform.
      for(const dx of [-1,1]){
        const u=128+dx*47
        line(u,118,128+dx*24,226,'#191d1e',12)
        line(u+3,118,131+dx*24,226,'#81715b',2)
        rect(u-6,81,14,42,'#151616')
        rect(u-6,92,14,5,'#9f7331')
        disc(u,81,7,brass)
      }
    }else{
      rect(x,132,8,78,'#373731')
      disc(x+4,132,11,brass)
    }
    for(let j=0;j<5;j++)rect(35+12*j,199,6,2,j===2?'#cc9855':'#7b8782')
    rect(0,217,256,36,'#10141b')
  }
  for(let i=0;i<16;i++){
    const x=i%4*256,y=Math.floor(i/4)*256
    c.save(); c.translate(x,y)
    c.beginPath();c.rect(0,0,256,256);c.clip()
    const u=(x+3)/1024,v=1-(y+253)/1024,w=250/1024
    uv['vehicle'+i]=[u,v,u+w,v,u+w,v+w,u,v+w]
    if(i<4)passenger(i)
    else if(i<11)cab(i)
    else if(i===11||i===12){
      const color=i===11?'#184638':'#671f16'
      disc(128,128,122,color)
      disc(128,128,122,brass,7)
      disc(128,128,112,cream,2)
      mark('S. F. M. R.',128,63,23,cream,144)
      mark(i===11?'62':'26',128,124,103,cream,151)
      mark('CABLE   CAR',128,191,21,cream,149)
      for(const t of [40,216])disc(t,128,5,brass)
    }else if(i===13){
      rect(0,0,256,256,'#9f321b')
      rect(10,9,236,238,cream)
      rect(15,14,226,228,'#90341d')
      mark('HOLD',128,83,74,cream,205)
      mark('ON',128,167,89,cream,183)
      line(43,215,212,215,cream,3)
    }else {
      rect(0,0,256,256,i===14?'#622216':'#1b382f')
      for(let j=0;j<16;j++) {
        rect(j*16,0,2,256,'#07141475')
        rect(j*16+2,0,2,256,'#db9d6b31')
      }
      for(const y of [14,232])rect(9,y,238,5,brass)
      const size=i===14?49:41
      mark(i===14?'POWELL':'CALIFORNIA',128,90,size,cream,219)
      mark('SAN   FRANCISCO',128,171,26,brass,193)
    }
    for(let k=0;k<626;k++)rect(random()*256,random()*256,1+random()*3,1+random()*3,
      random()<.21?'#ffefd428':'#1c191526')
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=low?2:5
  map.colorSpace=T.SRGBColorSpace
  const windows=new T.MeshBasicMaterial({vertexColors:true,map})
  setGlassShader(windows,random)
  materials.cab=windows
  materials.route=new T.MeshStandardMaterial({map,roughness:.58,vertexColors:true,alphaTest:.39})
}
