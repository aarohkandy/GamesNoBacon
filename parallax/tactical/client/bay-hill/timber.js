import { nightRun } from './mural.js'
import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const shade='#332b28', gilt='#d4a251', chalk='#ede6d0', green='#203c36'

// The timber sheet holds ornament, shingles, sash-window casings and door
// panels. Weathering is baked here and the body colour varies per building.
export function timber(uv,low){
  const canvas=document.createElement('canvas'),r=seeded(8465)
  canvas.width=canvas.height=low?1024:2048
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  function tile(id,x,y,w,h,draw){
    const a=(x+2)/2048,b=1-(y+h-2)/2048,u=a+(w-4)/2048,v=b+(h-4)/2048
    uv[id]=[a,b,u,b,u,v,a,v]
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    draw()
    c.restore()
  }
  function rect(x,y,w,h,tint){c.fillStyle=tint;c.fillRect(x,y,w,h)}
  function line(x,y,u,v,tint,w=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v)
    c.strokeStyle=tint;c.lineWidth=w;c.stroke()
  }
  function disc(x,y,rad,tint){
    c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fillStyle=tint;c.fill()
  }
  function word(label,x,y,size,tint,width,font='Georgia'){
    c.font='bold '+size+'px '+font
    c.fillStyle=tint;c.textAlign='center';c.textBaseline='middle'
    c.fillText(label,x,y,width)
  }
  function frame(x,y,w,h,tint){
    rect(x,y,w,h,tint)
    rect(x+4,y+4,w-8,h-8,'#20181080')
    rect(x+8,y+8,w-16,h-16,'#fffbea22')
    rect(x+13,y+13,w-26,h-26,'#1b0f0c48')
    line(x+4,y+h-4,x+w-5,y+h-4,'#fffbed7a',2.1)
  }
  function wear(w=512,h=512,n=1500){
    for(let i=0;i<n;i++){
      rect(w*r(),h*r(),.5+r()*4,.5+r()*1.7,r()>.43?'#30271b26':'#fffbd72c')
    }
  }
  for(let j=0;j<2;j++){
    tile('siding'+j,j*512,0,512,512,()=>{
      const step=j===0?16:24
      for(let top=0;top<512;top+=step){
        rect(0,top,512,step,r()<.5?'#f1edeb':'#f8f8f6')
        rect(0,top,512,2,'#382c286b')
        rect(0,top+2,512,2,'#c5b7a960')
        rect(0,top+step-2,512,2,'#fffee9')
        if(r()<.31)rect(r()*492+6,top,.9,step,'#4830195e')
        for(let k=0;k<92;k++)rect(r()*512,top+r()*step,r()*91,.64,'#452f2012')
      }
      const dim=c.createLinearGradient(0,0,0,144)
      dim.addColorStop(0,'#22191383');dim.addColorStop(1,'#22191300')
      rect(0,0,512,147,dim)
      wear()
    })
    tile('shingle'+j,1024+j*512,0,512,512,()=>{
      rect(0,0,512,512,'#555352')
      for(let i=17;i>=0;i--){
        const y=(i-1)*31
        for(let x=i%2?-14:-32;x<512;x+=32){
          const base=r()<.46?'#f4f5ec':'#ded8d4'
          if(j===0){
            disc(x+15,y+27,16,'#24232094')
            disc(x+15,y+26,15,base)
          }
          rect(x,y,30,30,base)
          if(j===1)rect(x,y+28,30,2,'#4b4031a4')
          for(let p=0;p<21;p++)rect(x+r()*30,y+r()*13,1,8+r()*13,'#39281a18')
        }
      }
      wear()
    })
  }

  for(let i=0;i<4;i++){
    tile('door'+i,i*256,512,256,512,()=>{
      const base=['#785034','#264d47','#352d43','#7e2921'][i]
      rect(0,0,256,512,base)
      frame(9,9,238,59,base)
      for(let j=0;j<6;j++)rect(24+j*35,24,31,25,j%2?'#8ea19c':'#d4b579')
      frame(11,75,234,241,base)
      rect(34,98,188,194,'#132834')
      for(let j=-4;j<6;j++){
        const x=j*43
        if(x>=0&&x+68<212){
          line(34+x,98,103+x,293,'#bfad80',3)
          line(103+x,98,34+x,293,'#bfad80',3)
        }
      }
      disc(128,194,47,'#886d40')
      disc(128,194,41,'#48625a')
      for(let n=0;n<8;n++) {
        const a=n*Math.PI/4
        disc(128+21*Math.cos(a),194+21*Math.sin(a),9,n%2?'#d3a757':'#e0d3b1')
      }
      frame(11,317,111,145,base);frame(133,317,112,145,base)
      rect(11,475,234,26,gilt);rect(82,331,92,14,shade)
      disc(218,289,17,shade);disc(218,284,12,gilt);disc(214,279,5,chalk)
      wear(256,512,1207)
    })
  }
  tile('ornament',1024,512,512,512,()=>{
    // A turned fan and open scrollwork, silhouetted on the gable end.
    for(let s=0;s<2;s++){
      c.save()
      if(s){c.translate(512,0);c.scale(-1,1)}
      for(let i=0;i<7;i++){
        const x=14+34*i,y=479-62*i
        line(x,y,x,482,chalk,6)
        disc(x,417-41*i,17,chalk)
        disc(x,431-41*i,9,gilt)
        disc(x,476,8,chalk)
      }
      line(6,497,254,11,chalk,21)
      line(17,499,256,23,gilt,4)
      line(0,476,256,476,chalk,14)
      c.restore()
    }
    disc(256,331,114,chalk)
    disc(256,331,98,gilt)
    disc(256,331,88,green)
    for(let n=0;n<12;n++){
      const a=n*Math.PI/6
      line(256,331,256+85*Math.cos(a),331+85*Math.sin(a),chalk,5)
    }
    disc(256,331,34,gilt)
    disc(256,331,27,shade)
  })
  tile('cellar',1536,512,512,512,()=>{
    rect(0,0,512,512,shade)
    for(let x=0;x<6;x++)for(let y=0;y<3;y++){
      const u=19+79*x,v=16+162*y
      frame(u,v,76,157,'#665342')
      if(!y)rect(u+12,v+16,54,121,'#1e2527')
    }
    rect(13,318,488,10,gilt)
    wear()
  })
  for(let i=0;i<16;i++){
    tile('number'+i,(i%8)*128,1024+Math.floor(i/8)*96,128,96,()=>{
      rect(0,0,128,96,shade)
      rect(4,5,120,86,gilt)
      rect(8,9,112,78,green)
      word(String(1010+12*i+(i%3)),64,49,45,chalk,98)
    })
  }
  const signs=[
    ['LOMBARD','R U S S I A N   H I L L'],['TELEGRAPH','C A B L E   T I C K E T S'],
    ['PIONEER  PARK','C O I T   T O W E R'],['COIT  TOWER','S A N   F R A N C I S C O'],
    ['VISTA','C O F F E E    •    T E A'],['NORTH  BEACH','V I S I T O R   C E N T E R']
  ]
  signs.forEach(([a,b],i)=>tile('hillSign'+i,i%2*512,1216+Math.floor(i/2)*128,512,128,()=>{
    rect(0,0,512,128,gilt);rect(7,7,498,114,i%2?'#712d1f':green)
    word(a,256,52,56,chalk,464);word(b,256,96,19,'#e1c187',428,'Arial')
    for(const x of [16,496])for(const y of [16,112])disc(x,y,3,chalk)
    wear(512,128,514)
  }))
  for(let i=0;i<2;i++)tile('journey'+i,i*512,1600,512,448,()=>{
    const sky=i?'#536b72':'#ce9a63',land=i?'#27423f':'#663127'
    rect(0,0,512,448,sky)
    disc(329,106,64,'#e6c98d')
    rect(0,276,512,169,'#8daca2')
    for(let x=0;x<512;x+=4){
      const h=45*Math.sin((x+6)*.014)+27*Math.cos(x*.029)
      rect(x,186+h,5,91-h,'#718377')
      rect(x,245+h*.3,5,36-h*.3,land)
    }
    if(i){
      for(let x=0;x<512;x+=11){
        const h=r()*89
        rect(x,351-h,11,91+h,r()>.46?'#e1c5a4':land)
      }
      rect(111,103,51,216,chalk)
      rect(105,86,63,51,'#d6b781')
      for(let j=0;j<5;j++)rect(112+j*11,93,6,26,land)
    }else{
      for(const x of [104,342])rect(x,57,14,247,land)
      for(let x=0;x<512;x+=7){
        const y=63+144*Math.sin((x-104)*Math.PI/238)
        line(x,229,x,Math.min(229,Math.max(61,y)),land,2)
      }
      rect(0,216,512,21,land)
    }
    rect(0,356,512,92,land)
    word(i?'TELEGRAPH HILL':'THE GOLDEN GATE',256,402,42,chalk,451)
    wear()
  })
  nightRun(c,tile,rect,line,disc,word,wear,r)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=low?2:5
  return new T.MeshStandardMaterial({map,alphaTest:.41,roughness:.76,vertexColors:true})
}
