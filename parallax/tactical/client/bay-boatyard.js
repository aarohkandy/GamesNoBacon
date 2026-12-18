import * as T from 'three'
import { seeded } from './bay-surfaces.js'

const names=['Allegra','Serafina','Mistral','Blue Hour','Solstice','Osprey','Flynn','Half Moon','Resolute']

// A single paint sheet for the fleet. The low cells contain aged brass,
// inset windows, and crab-trap wire. Each remaining cell belongs to one hull.
export function boatyard(low){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=low?512:1024
  const ctx=sheet.getContext('2d')
  if(low)ctx.scale(.5,.5)
  const r=seeded(287153)
  function rect(x,y,w,h,c){
    ctx.fillStyle=c
    ctx.fillRect(x,y,w,h)
  }
  function disc(x,y,rad,c){
    ctx.fillStyle=c
    ctx.beginPath()
    ctx.arc(x,y,rad,0,Math.PI*2)
    ctx.fill()
  }
  function line(x,y,u,v,w,c){
    ctx.beginPath()
    ctx.lineWidth=w
    ctx.strokeStyle=c
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.stroke()
  }
  function grain(n) {
    for(let i=0;i<n;i++)rect(r()*256,r()*256,1+r()*4,1+r()*3,r()>.7?'#16161339':'#ffe5b31e')
  }
  const gradient=(start,mid,end)=>{
    const k=ctx.createLinearGradient(40,0,76,248)
    k.addColorStop(0,start)
    k.addColorStop(.58,mid)
    k.addColorStop(1,end)
    return k
  }
  const metal=gradient('#443d30','#eab154','#76532a')
  const glass=gradient('#10191e','#64868c','#162126')
  for(let k=0;k<16;k++){
    ctx.save()
    ctx.translate((k%4)*256,Math.floor(k/4)*256)
    ctx.beginPath()
    ctx.rect(0,0,256,256)
    ctx.clip()
    if(k<4){
      rect(0,0,256,256,'#53443a')
      rect(4,4,248,248,'#cbc096')
      rect(7,8,242,242,'#1c1717')
      rect(13,11,230,232,glass)
      // A dim wheel and desk glimpsed through the reflected shore.
      for(let x=-36;x<232;x+=23) {
        const h=6+r()*34
        rect(x+49,149-h,23,h,'#29354367')
      }
      rect(12,6,230,34,'#251a1382')
      line(226,22,169,221,8,'#c1bdb124')
      line(196,16,118,229,49,'#ded7c616')
      if(k===1){
        disc(99,223,54,'#11191e73')
        disc(99,223,42,'#6c838e54')
        for(let t=0;t<Math.PI*2;t+=Math.PI/3)line(99,223,99+51*Math.cos(t),223+51*Math.sin(t),6,'#171e2287')
      }
      if(k===2||k===3){
        rect(k===2?46:149,152,49,63,'#20242b95')
        rect(36,205,130,22,'#1d201f8a')
        rect(88,211,9,3,'#fed18f')
      }
      if(k!==2){
        line(194,242,64,123,5,'#151e25')
        line(61,71,65,191,7,'#1a1b18')
      }
      grain(541)
    }else if(k===4){
      for(const [rad,tint] of [[123,'#151411'],[119,metal],[91,'#32291e'],[86,'#141918'],[82,glass]])disc(128,128,rad,tint)
      for(let a=0;a<2*Math.PI;a+=Math.PI/6){
        const x=128+102*Math.sin(a),y=128+102*Math.cos(a)
        disc(x,y,7,'#3c2c1b')
        disc(x,y-2,5,'#e7bd74')
        line(x-2,y-2,x+2,y+1,1.5,'#513a27')
      }
      line(160,61,85,172,18,'#adc3c834')
      line(180,89,108,199,5,'#cacfbd63')
    }else if(k===5){
      // Crab-pot mesh. Empty cells cut away to reveal floats and ropes.
      for(let k=-260;k<520;k+=31)for(const s of [-1,1]){
        line(k,0,k+s*213,256,5,'#33271e')
        line(k+2,0,k+2+s*213,256,2,'#bc9561')
      }
      for(let k=3;k<257;k+=62)rect(k,0,6,256,'#463224')
      rect(0,0,256,12,'#4a382a')
      rect(0,243,256,13,'#352719')
    }else if(k===6){
      rect(0,0,256,256,gradient('#694d36','#a78561','#654932'))
      for(let j=0;j<256;j+=15){
        rect(j,0,1.4,256,'#332b22')
        rect(j+2,0,1,256,'#d7b8888c')
        for(let m=0;m<11;m++)rect(j+2+r()*10,r()*256,1,8+r()*61,'#3124162c')
      }
      grain(2711)
    }else{
      rect(0,0,256,256,'#38261d')
      rect(4,7,248,242,metal)
      rect(7,17,242,222,k%3===0?'#1b3433':'#1e2b38')
      ctx.fillStyle='#f5e5b9'
      ctx.font='bold 46px Georgia'
      ctx.textBaseline='middle'
      ctx.textAlign='center'
      ctx.fillText(names[k-7].toUpperCase(),128,99,212)
      rect(57,148,142,4,'#ac8951')
      ctx.font='bold 24px Helvetica'
      ctx.fillText('S A N   F R A N C I S C O',128,192,175)
      for(const x of [14,242])for(const y of [38,217])disc(x,y,3.1,'#c3a360')
      grain(413)
    }
    ctx.restore()
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:4
  return new T.MeshStandardMaterial({
    map,roughness:.46,metalness:.16,vertexColors:true,alphaTest:.58,side:T.DoubleSide
  })
}

export function cabinTile(k){
  const u=(k%4)*.25+.002,v=.752-Math.floor(k/4)*.25
  const s=.246
  return [u,v,u+s,v,u+s,v+s,u,v+s]
}
