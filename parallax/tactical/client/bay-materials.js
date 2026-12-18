import { transitPaint } from './bay-transit-paint.js'
import { albedo, weathering } from './bay-weathering.js'
import { printShop } from './bay-lettering.js'
import * as T from 'three'
import { interior, setGlassShader } from './metro-rooms.js'
import { scan, seeded } from './bay-surfaces.js'

const storefronts=[
  ['HOTEL  LUNA','NORTH BEACH • SINCE 1911','#244539','#f6e6bc'],
  ['GARIBALDI','BREAD  &  PASTRY','#842e26','#ffeed3'],
  ['BLACKBIRD','RECORDS   /   VINYL','#20222b','#e8ab51'],
  ['CALIFORNIA','NEWS     BOOKS     MAPS','#1a4b5e','#e3d7b3'],
  ['M . LEE  &  SONS','P R O D U C E','#92482f','#f6ece1'],
  ['LANDS  END','OUTFITTERS','#45554c','#e6d9ae'],
  ['CASCARA','ROASTED IN SAN FRANCISCO','#4a3023','#e1c190'],
  ['PIER  43','SAN  FRANCISCO   •   CA','#f2ddb0','#663121'],
  ['THE   CANNERY','SHIPWRIGHTS    EST.  1907','#4a322e','#efca84'],
  ['GOLDEN  WEST','DUNGENESS   &   OYSTERS','#182c35','#fff2d5'],
  ['FERRY  MARKET','ARRIVALS   /   EASTBOUND','#27444a','#fddea1'],
  ['FISHERMAN’S  WHARF','S A N    F R A N C I S C O','#702c1d','#f8eec3'],
  ['A   WHARF','UPLINK    01','#ad4722','#fff7de'],
  ['B   CLOCK','UPLINK    02','#18454d','#ffefcb'],
  ['POWELL  &  HYDE','FISHERMAN’S  WHARF','#181a19','#fff5d0'],
  ['SAN FRANCISCO','M U N I C I P A L    R A I L W A Y','#85351d','#f7e2ab']
]
const letters=['POWELL','FERRY','BAKERY','HOTEL','COFFEE','VINYL','MARINA','MARKET']
const paper='#ffeccc'
export function bayAtlas(low) {
  const rand=seeded(834)
  const canvas=document.createElement('canvas')
  const scale=low?.5:1
  canvas.width=canvas.height=2048*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  const uv={}
  function tile(key,x,y,w,h,draw) {
    c.save(); c.translate(x,y)
    c.beginPath(); c.rect(0,0,w,h); c.clip()
    draw()
    c.restore()
    const l=(x+2)/2048,r=(x+w-2)/2048,b=1-(y+h-2)/2048,t=1-(y+2)/2048
    uv[key]=[l,b,r,b,r,t,l,t]
  }
  function rect(x,y,w,h,tint) {
    c.fillStyle=tint
    c.fillRect(x,y,w,h)
  }
  function circle(x,y,r,color,width=0) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2)
    if (width) { c.lineWidth=width;c.strokeStyle=color;c.stroke() }
    else { c.fillStyle=color;c.fill() }
  }
  function word(text,x,y,size,color,w,font='Arial') {
    c.textBaseline='middle'
    c.textAlign='center'
    c.fillStyle=color
    c.font='bold '+size+'px '+font
    c.fillText(text,x,y,w)
  }
  for(let i=0;i<8;i++) tile('room'+i,i%4*512,Math.floor(i/4)*512,512,512,
    ()=>interior(i,c,rand,rect,circle))
  storefronts.forEach(([title,subtitle,base,ink],i)=>tile('shop'+i,i%4*512,1024+Math.floor(i/4)*128,512,128,()=>{
    rect(0,0,512,128,base)
    c.lineWidth=2;c.strokeStyle=ink
    c.strokeRect(8,8,496,112)
    for(const x of [15,497]) for(const y of [15,113]) circle(x,y,3,ink)
    word(title,256,53,59,ink,454,i%3===0?'Georgia':'Arial')
    word(subtitle,256,98,17,ink,336)
    rect(50,96,31,1.4,ink);rect(431,96,31,1.4,ink)
    for(let j=0;j<530;j++)rect(rand()*512,rand()*128,.25+rand()*3,rand()*2,'#ddd6b84d')
  }))
  tile('clock',0,1536,512,512,()=>{
    rect(0,0,512,512,'#544430')
    circle(256,256,251,'#ccb179')
    circle(256,256,236,'#221b1d')
    circle(256,256,228,'#ffefc4')
    circle(256,256,147,'#55392a',5)
    for(let i=0;i<60;i++){
      c.save()
      c.translate(256,256)
      c.rotate(Math.PI*i/30)
      rect(-2,-223,4,i%5===0?21:10,'#221b1d')
      if(i%5===0)word(String(i===0?12:i/5),0,-175,50,'#342d24',67,'Georgia')
      c.restore()
    }
    word('PORT OF',256,305,14,'#342d24',85)
    word('SAN FRANCISCO',256,324,17,'#342d24',152)
    for(const [rotation,w,length] of [[1.32,14,128],[-.42,9,206]]){
      c.save();c.translate(256,256)
      c.rotate(rotation)
      rect(-w*.5,-length,w,length+34,'#312821')
      circle(0,-length*.78,w,'#312821')
      c.restore()
    }
    circle(256,256,13,'#171c1b')
  })
  letters.forEach((s,i)=>tile('blade'+i,512+i*64,1536,64,512,()=>{
    const bg=['#802f1e','#153f41','#483938','#ad3518'][i%4]
    rect(0,0,64,512,bg)
    rect(4,0,2,512,paper); rect(58,0,2,512,paper)
    for(let j=0;j<s.length;j++)word(s[j],32,256+(j-s.length*.5+.5)*62,51,paper,45)
  }))
  const roads=['Powell','The Embarcadero','Hyde','Beach','Jefferson','Mason','Taylor','Columbus']
  roads.forEach((s,i)=>tile('street'+i,1024,1536+i*64,256,64,()=>{
    rect(0,0,256,64,'#18382f')
    c.strokeStyle='#e7e2d1'; c.lineWidth=1.5; c.strokeRect(5,5,246,54)
    word(s,128,33,36,'#f6efde',228)
  }))
  for(let i=0;i<2;i++)tile('post'+i,1280+i*256,1536,256,384,()=>{
    const sky=i?'#eab369':'#76aab0', shore=i?'#99472f':'#34454e'
    rect(0,0,256,384,sky)
    circle(151,170,72,'#fae6ba')
    for(let j=0;j<18;j++){
      const x=-5+j*15, h=rand()*60+15
      rect(x,289-h,14,h,shore)
      for(let row=0;row<h/10;row++)rect(x+2,292-h+row*10,8,2,sky)
    }
    rect(0,283,256,110,shore)
    for(const x of [56,181]){
      rect(x,88,10,184,'#b33116')
      rect(x+13,88,10,184,'#b33116')
    }
    rect(0,215,256,8,'#b33116')
    c.beginPath();c.moveTo(-5,190);c.lineTo(66,89)
    c.quadraticCurveTo(128,287,192,89);c.lineTo(266,190)
    c.lineWidth=5;c.strokeStyle='#b33116';c.stroke()
    word(i?'ALCATRAZ':'SAN FRANCISCO',128,37,32,paper,222,'Georgia')
    word(i?'NIGHT FERRIES':'B A Y    L I N E S',128,332,24,paper,224)
    c.lineWidth=6;c.strokeStyle=paper;c.strokeRect(5,5,246,374)
  })
  tile('stop',1792,1536,256,256,()=>{
    rect(0,0,256,256,'#9d361f')
    word('STOP',128,128,80,'#ffffef',224)
    c.strokeStyle='#fff4e5';c.lineWidth=6;c.strokeRect(8,8,240,240)
  })
  tile('load',1792,1792,256,160,()=>{
    rect(0,0,256,160,'#dcd1ba')
    word('PIER  43',128,51,39,'#393735',185)
    for(let i=0;i<119;i++)if(rand()<.61)rect(i*1.8+20,81,rand()*3,42,'#282625')
    word('0  4  6  8  5  7  2  0  5',128,136,13,'#393735',177)
  })
  tile('plate',1792,1952,256,96,()=>{
    rect(0,0,256,96,'#f5eee6')
    word('California',128,21,27,'#bc3929',136,'Georgia')
    word('9PYH381',128,62,53,'#1e303e',221)
  })
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=low?2:5
  map.colorSpace=T.SRGBColorSpace
  return { map,uv }
}

export function bayMaterials(low) {
  const { map,uv }=bayAtlas(low)
  const glass=new T.MeshBasicMaterial({vertexColors:true,map})
  setGlassShader(glass,seeded(307))
  const material=(roughness,metalness=0,params={})=>
    new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,...params})
  const materials={
    print:printShop(uv,low),
    shell:material(.86),
    steel:material(.58,.36),
    trim:material(.71,.12),
    concrete:material(.86,0,scan('concrete',.48,low,.53)),
    brick:material(.94,0,scan('brick_wall_02',.74,low,.84)),
    wood:material(.82,0,scan('wood_planks',.83,low,.61)),
    glass,
    paint:material(.66,0,{map}),
    neon:new T.MeshBasicMaterial({vertexColors:true,map,color:new T.Color(1.54,1.26,1.06)}),
    light:new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2.5,2,1.7)}),
    bark:material(.93,0,{map:albedo('palm_bark',low),color:new T.Color(1.45,1.23,.98)}),
    leaf:material(.82,0,{side:T.DoubleSide})
  }
  weathering(materials,low)
  transitPaint(materials,uv,low)
  return { materials,uv }
}
