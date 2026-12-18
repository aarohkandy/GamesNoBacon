import { rescueStencils } from './orbital-rescue.js'
import * as THREE from 'three'
import { weatherPlates } from './orbital-wear.js'

const clamp = x => Math.max(0, Math.min(255, x))
const seed = n => () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296

// The brushed surface, tangent-space relief and ORM texture come from the same
// height field so even hairline scratches catch the carrier's light coherently.
export function hullFinish(size,architecture=false) {
  const rng=seed(61483)
  const n=size*size
  const color=new Uint8Array(n*4),normal=new Uint8Array(n*4),orm=new Uint8Array(n*4)
  const height=new Float32Array(n),mottle=new Float32Array(n)
  for(const scale of [8,32,128]){
    const values=Float32Array.from({length:scale**2},()=>rng()-.5)
    const w=scale-1
    const sample=(x,y)=>values[(x&w)+(y&w)*scale]
    for(let i=0;i<n;i++){
      const u=i%size/size*scale,v=(i/size|0)/size*scale,x=u|0,y=v|0,a=u-x,b=v-y
      mottle[i]+=(sample(x,y)*(1-a)+sample(x+1,y)*a)*(1-b)+(sample(x,y+1)*(1-a)+sample(x+1,y+1)*a)*b
    }
  }
  const grid=size/2
  const lines=Float32Array.from({length:size},()=>rng()-.5)
  for(let i=0;i<n;i++){
    const a=i%size,b=(i/size)|0,x=a%grid,y=b%grid
    const dx=Math.min(x,grid-x),dy=Math.min(y,grid-y)
    const seam=Math.min(dx,dy),bolt=Math.hypot(dx-grid*.04,dy-grid*.04)/grid
    const v=mottle[i],grit=rng()-.5
    // Recesses collect a narrow band of residue. Keep the flat plate smooth
    // enough for the deck's broad reflected light to read at eye level.
    const edge=Math.max(0,1-seam/(grid*.065))
    const dirt=10*v+3*lines[a]+7*grit-26*edge*edge
    const scratch=bolt<.009||seam<grid*.004
    const ridge=seam>grid*.004&&seam<grid*.014 || (bolt>.009&&bolt<.016)
    height[i]=v*.095+grit*.018+lines[b]*.009+(scratch?-.95:ridge?.28:0)
    const shade=clamp(222+dirt+(scratch?-129:ridge?24:0))
    color.set([shade,shade,clamp(shade+2),255],i*4)
    orm.set([255,clamp(164+dirt*2+v*34),clamp(210-dirt*1.4),255],i*4)
  }
  // Dust settles on the mechanical seams and washes down the alloy in streaks.
  for(let streak=0;streak<size*.26;streak++){
    const x0=rng()*size,y0=(rng()>.5?0:grid)+rng()*.027*size
    const length=(.1+rng()**2*.37)*size,w=.54+rng()**3*size*.018
    const dirt=6+rng()*23
    for(let j=0;j<length;j++){
      const center=x0+Math.sin(.13*streak+j*.053)*w*.29
      for(let x=Math.floor(center-w);x<=center+w;x++){
        const idx=((x&size-1)+((y0-j)&size-1)*size)*4
        const t=(1-Math.abs(x-center)/w)*(1-j/length)
        if(t<=0)continue
        color[idx]=clamp(color[idx]-dirt*t*.59)
        color[idx+1]=clamp(color[idx+1]-dirt*t*.87)
        color[idx+2]=clamp(color[idx+2]-dirt*t)
        orm[idx+1]=clamp(orm[idx+1]+46*t)
      }
    }
  }
  for(let n=0;n<size*2.4;n++){
    const x=rng()*size,y=rng()*size,sw=(rng()-.5)*.5,l=2+rng()**4*size*.09
    const dir=rng()>.26
    for(let j=0;j<l;j++){
      const i=((x+(dir?j:j*sw))&size-1)+((y+(dir?j*sw:j))&size-1)*size
      height[i]-=.16
      for(let c=0;c<3;c++)color[i*4+c]=clamp(color[i*4+c]+16)
      orm[i*4+1]=105
    }
  }
  if(architecture)weatherPlates(size,color,orm,height,mottle,rng)
  for(let i=0;i<n;i++){
    const x=i%size,y=(i/size)|0
    const gx=height[((x-1)&size-1)+y*size]-height[((x+1)&size-1)+y*size]
    const gy=height[x+((y-1)&size-1)*size]-height[x+((y+1)&size-1)*size]
    const scale=127/Math.hypot(gx,gy,.72)
    normal.set([128+gx*scale,128+gy*scale,128+.72*scale,255],i*4)
  }
  function image(data){
    const map=new THREE.DataTexture(data,size,size)
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.minFilter=THREE.LinearMipmapLinearFilter
    map.magFilter=THREE.LinearFilter
    map.generateMipmaps=true
    map.anisotropy=4
    map.needsUpdate=true
    return map
  }
  const map=image(color)
  map.colorSpace=THREE.SRGBColorSpace
  return {map,normalMap:image(normal),roughnessMap:image(orm)}
}

// Painted arrows are independent of the active font and text encoding.
export function deckArrow(ctx,x,y,dir,color){
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.moveTo(x-18*dir,y-26)
  ctx.lineTo(x-2*dir,y-26)
  ctx.lineTo(x+20*dir,y)
  ctx.lineTo(x-2*dir,y+26)
  ctx.lineTo(x-18*dir,y+26)
  ctx.lineTo(x+3*dir,y)
  ctx.closePath()
  ctx.fill()
}

// Painted logistics labels and deep-set observation galleries share one atlas.
// Glass is opaque behind the mullions, with distant lit pipes, desks and slats.
function graphics(low){
  const size=low?1024:2048
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  ctx.scale(size/2048,size/2048)
  const rng=seed(7812)
  const cells={}
  let index=0
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  const label=(s,x,y,size,col,width=480,align='center')=>{
    ctx.fillStyle=col;ctx.font='900 '+size+'px Arial, Helvetica, sans-serif';ctx.textAlign=align==='left'?'left':'center'
    ctx.textBaseline='middle';ctx.fillText(s,x,y,width)
  }
  const tile=(id,fn,glass=false)=>{
    const x=index%4*512,y=(index>>2)*128
    index++
    const u=(x+2)/2048,v=1-(y+126)/2048,r=(x+510)/2048,t=1-(y+2)/2048
    cells[id]={glass,uv:[u,v,r,v,r,t,u,t]}
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,512,128);ctx.clip();fn()
    // Broken edges on paint and printed labels, without adding draw calls.
    if(!glass){
      ctx.globalAlpha=.47
      ctx.globalCompositeOperation='destination-out'
      for(let j=0;j<175;j++){
        const a=rng()*512,b=rng()*128,r=rng()**4
        ctx.fillRect(a,b,1+9*r,.4+rng()*1.51)
      }
      ctx.globalAlpha=.65
      for(let j=0;j<19;j++)ctx.fillRect(rng()*512,rng()*128,.4+rng()*.99,4+rng()*12)
    }
    ctx.restore()
  }
  const paper='#e8e1ca',navy='#11202c',gold='#ffad40',aqua='#93ecff'
  tile('transfer',()=>{
    box(0,0,512,128,'#1a2933')
    box(22,17,12,94,'#d5772b')
    label('01',86,69,88,'#c5c9c2',80)
    label('TRANSFER',153,68,58,'#b6c0bd',238,'left')
    for(let i=0;i<6;i++)box(438+i*8,22,3,84,'#46545b')
  })
  tile('aft',()=>{
    box(0,0,512,128,'#1a3042');box(4,6,504,4,aqua)
    label('02    OPERATIONS',256,57,54,paper)
    label('NORTH   /   COMMAND LINK',256,102,22,aqua)
  })
  tile('flight',()=>{
    box(0,0,512,128,navy);box(0,0,36,128,'#c55814')
    label('APHELION',274,63,82,paper,418)
  })
  for(const id of ['counter','junction'])tile(id,()=>{
    box(0,0,512,128,'#11212b')
    box(255,21,2,86,'#42505a')
    for(const side of [-1,1]){
      const port=(id==='counter'?1:-1)===side
      const color=port?gold:aqua,x=256+side*107
      deckArrow(ctx,256+side*211,64,side,color)
      label(port?'A':'B',x,51,93,color,100)
      label(port?'TURBINE':'ARRAY',x,104,22,paper,134)
      for(const y of [13,115])box(254+side*242,y-2,5,5,'#68717a')
    }
  })
  for(const [name,title,c] of [['A','TURBINE',gold],['B','ARRAY',aqua]]){
    tile(name,()=>{
      box(0,0,512,128,navy);box(0,0,132,128,c)
      label(name,66,70,118,navy);label(title,320,50,58,paper,322)
      label('SIGNAL   /   UPLINK',317,99,24,c,330)
    })
    tile(name+'mark',()=>{
      label(name,251,69,138,c,140)
    })
    tile(name+'via',()=>{
      box(0,0,512,128,navy);box(0,0,512,6,c)
      const left=name==='A',dir=left?-1:1
      deckArrow(ctx,left?28:484,65,dir,c)
      deckArrow(ctx,left?61:451,65,dir,c)
      label(left?'A    TURBINE':'ARRAY    B',left?289:223,70,64,c,381)
    })
  }
  for(const [id,str] of [['bay','CARGO  /  05'],['lock','AIR LOCK  /  07'],['reactor','POWER  /  03'],['port','PORTSIDE'],['star','STARBOARD'],['react','REACTOR  03']]){
    tile(id,()=>{
      box(0,0,512,128,'#1a2b38')
      box(3,8,12,112,gold);label(str,270,54,63,paper,441)
      label('ACCESS RESTRICTED  •  P / 7B',268,101,23,'#9eafbc',421)
    })
  }
  tile('warning',()=>{
    box(0,0,512,128,'#1c2733')
    for(let i=-2;i<11;i++){
      ctx.beginPath();ctx.moveTo(i*64,128);ctx.lineTo(i*64+27,128);ctx.lineTo(i*64+92,0);ctx.lineTo(i*64+65,0)
      ctx.fillStyle='#eeb13a';ctx.fill()
    }
  })
  tile('freight',()=>{
    box(0,0,512,128,'#cdd1c6');label('FX / 38',118,56,54,navy,194)
    label('LOW GRAVITY',118,100,21,navy,182)
    for(let j=0;j<45;j++)box(243+j*5,16,1+rng()*4,82,navy)
    label('0 3 7 2 1 5 8 5',351,108,15,navy)
  })
  tile('service',()=>{
    box(0,0,512,128,navy);box(12,10,87,107,'#8a3914')
    label('!',55,69,96,paper);label('CAUTION',302,49,59,paper,340)
    label('PRESSURIZED SYSTEM',302,98,25,'#a2bfca')
  })
  for(let i=0;i<6;i++)tile('glass'+i,()=>{
    const c=i%3===0?'#f1ba75':i%3===1?'#85c9ed':'#aaddeb'
    const back=i%3===0?'#6c432f':i%3===1?'#21475a':'#264052'
    box(0,0,512,128,'#0e1c28')
    for(let j=0;j<8;j++)box(j*66,20+rng()*16,64,87,rng()>.5?back:'#192733')
    for(let j=0;j<5;j++){
      const x=rng()*528
      box(x,16,14,115,'#0c1620');box(x+2,16,2,115,'#496277')
    }
    for(let j=0;j<18;j++){
      const x=rng()*512,y=63+rng()*27
      box(x,y,15+rng()*28,44,'#0f1923');box(x+1,y+1,19,6,rng()>.63?c:'#344354')
      box(x+3,y+14,15,3,'#263947')
    }
    box(0,27,512,2,c);box(0,102,512,8,'#132330');box(0,106,512,1,'#607582')
    for(let j=0;j<3;j++){
      const x=j*172+rng()*18
      box(x,16,140,7,c);box(x+3,17,126,3,'#fff9e8')
      for(let k=0;k<4;k++)box(x+80+k*11,42,6,3,c)
    }
    box(0,0,512,7,'#060b10');box(0,115,512,14,'#101922')
    ctx.globalAlpha=.11
    for(let j=0;j<4;j++)box(j*131+22,0,39,128,c)
    ctx.globalAlpha=.7
    for(let j=0;j<4;j++)box(j*128,0,6,128,'#06121b')
    ctx.globalAlpha=.82
    for(let desk=0;desk<5;desk++){
      const x=13+desk*101
      box(x,64,41,18,'#07131f');box(x+4,68,32,9,c)
      box(x-9,85,89,4,'#3a525e')
      for(let t=0;t<6;t++)box(x+43+t*5,70,1+rng()*3,5,rng()>.5?c:'#d56922')
      if((desk+i*2)%5===0){
        ctx.fillStyle='#111c25'
        ctx.beginPath();ctx.arc(x+47,58,7,0,Math.PI*2);ctx.fill()
        ctx.beginPath();ctx.ellipse(x+47,83,13,18,0,0,Math.PI*2);ctx.fill()
      }
    }
    ctx.globalAlpha=.7
    for(let t=0;t<29;t++){
      const x=rng()*512,y=20+rng()*80
      box(x,y,1+rng()*7,1,rng()>.42?'#192832':c)
    }
  },true)
  for(let i=0;i<9;i++)tile('id'+i,()=>{
    label('0'+(i+1),126,67,129,'#dbcdb2',174)
    box(228,8,5,111,'#bd8144')
    label(['LIFT','M-11','AUTH','BAY','PRESS','DECK','CH-12','SEAL','COOL'][i],257,32,38,paper,206,'left')
    label('FL / 78B  –  0'+(i+1),257,72,21,'#a6b5b9',222,'left')
    for(let k=0;k<25;k++)box(257+k*8,93,2+rng()*4,14,'#b6c1ba')
    ctx.globalCompositeOperation='destination-out'
    for(let j=0;j<32;j++)box(22+rng()*176,rng()*114,rng()*6+1,1+rng()*2,'#000')
  })
  for(let j=0;j<4;j++)tile('monitor'+j,()=>{
    const tint=j%2?'#7edee9':'#f4bf67'
    box(0,0,512,128,'#071923')
    box(4,5,504,2,tint);box(4,122,504,2,'#375660')
    label(['HULL / KPA','PUMP   03','AIR /  RCS','SYS. LINK'][j],20,27,27,tint,208,'left')
    label(['101.32','29.72','69.80','09:14'][j],21,78,60,'#ddebec',204,'left')
    for(let k=0;k<8;k++)box(251+k*34,15,1,98,'#314555')
    for(let k=0;k<4;k++)box(249,16+k*31,238,1,'#273e4a')
    for(let k=0;k<63;k++){
      const y=34+Math.sin(k*.31+j*1.22)*13+Math.sin(k*.067)*19+rng()*8
      box(251+k*3.7,y,3.1,4,tint);box(251+k*3.7,94-rng()*10,2.85,7,tint)
    }
  },true)
  for(let j=0;j<4;j++)tile('chart'+j,()=>{
    box(0,0,512,128,'#122733')
    label(['18R','02X','651','HX1'][j],61,52,47,gold,96)
    label('7B  /  LOWER',64,94,15,paper,104)
    for(let a=0;a<4;a++){
      const x=123+a*94
      box(x,12,2,108,'#415760')
      for(let k=0;k<8;k++)box(x+7,15+k*13,rng()*45+29,k===0?5:2,k===0?paper:'#82969d')
    }
  })
  tile('fire',()=>{
    box(0,0,512,128,'#9e3f23');box(6,6,500,4,paper);box(6,117,500,4,paper)
    label('FIRE   /   MANUAL',256,66,48,paper,455)
  })
  tile('chevron',()=>{
    box(0,0,512,128,'#213644')
    for(let j=0;j<9;j++){
      const x=j*61
      ctx.fillStyle=paper;ctx.beginPath();ctx.moveTo(x,6);ctx.lineTo(x+24,6);ctx.lineTo(x+54,64)
      ctx.lineTo(x+24,122);ctx.lineTo(x,122);ctx.lineTo(x+31,64);ctx.closePath();ctx.fill()
    }
  })
  for(let j=0;j<4;j++)tile('station'+j,()=>{
    const c=j===2?'#304a5d':j===1?'#824d25':'#172b3a'
    box(0,0,512,128,c)
    box(12,10,64,6,paper);box(12,111,107,3,'#b4a68a')
    label(['PRESSURE TEST','VENT  /  3B','OPEN CIRCUIT','LIFE SUPPORT'][j],20,64,46,paper,375,'left')
    for(let k=0;k<4;k++)box(424+k*21,26,8,73,k===3?gold:paper)
  })
  const stations=[
    ['quarantine','QUARANTINE','SUIT SCAN   /   MEDICAL    •    01','#18444a'],
    ['lifeboat','ESCAPE POD','MANUAL RELEASE    •    02','#843511'],
    ['emergency','EMERGENCY LOCK','AUTO   /   APPROACH    •    03','#912414'],
    ['telescope','OBSERVATORY','AIM   /   TRACK THE POD    •    04','#1e3641'],
    ['launch','LAUNCH RAILS','ACCESS   /   SERVICE ONLY','#17364a'],
    ['berth','TERN   /   09','RECOVERY   /   CLEAR RAMP','#3f4346'],
    ['hold','CLEAR OF DOORS','PRESSURE DIFFERENTIAL','#784416'],
    ['scan','SCAN   /   02','TWO BIOSIGNATURES','#1b4b51'],
    ['medic','OXYGEN','BREATHING AIR   /   PULL','#2c5459']
  ]
  for(const [id,name,sub,color] of stations)tile(id,()=>{
    box(0,0,512,128,color);box(6,7,7,114,paper)
    for(let j=0;j<5;j++)box(430+j*13,101,4,13,paper)
    label(name,252,53,63,paper,450)
    label(sub,33,102,22,paper,361,'left')
  })
  for(const i of [0,1])tile('pulse'+i,()=>{
    box(0,0,512,128,'#08191b')
    const color=i?aqua:'#67dda0'
    label(i?'B  /  02':'A  /  01',18,29,21,color,110,'left')
    label(i?'118':'74',18,83,69,paper,112,'left')
    box(141,11,2,104,'#254244')
    for(let j=0;j<19;j++)box(161+j*18,17,1,91,'#172e2e')
    for(let j=0;j<6;j++)box(161,17+j*18,326,1,'#172e2e')
    for(let j=0;j<328;j++) {
      const a=(j/328*(i?4:3))%1
      const pulse=(c,w)=>Math.exp(-((a-c)**2)/(w*w))
      const v=-8*pulse(.15,.05)+6*pulse(.32,.02)-45*pulse(.37,.024)+14*pulse(.414,.022)-14*pulse(.65,.085)
      box(161+j,68+v+rng()*2,2.3,3.6,color)
    }
  },true)
  tile('thermal',()=>{
    box(0,0,512,128,'#08242a')
    label('THERMAL',24,34,28,aqua,198,'left')
    label('O₂  98%',24,83,44,paper,209,'left')
    for(let j=0;j<18;j++)box(268+j*12,15,8,93,j<12?'#70b0a6':j<15?gold:'#e96e49')
  },true)
  rescueStencils(tile,ctx,box,label)
  if(index>64)throw Error('Flight deck label atlas overflow')
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=8
  return {map,stencil:name=>cells[name]}
}

export function shipMaterials(low){
  const atlas=graphics(low)
  const maps=hullFinish(low?256:512,true)
  const stock={vertexColors:true,...maps,metalnessMap:maps.roughnessMap}
  const hull=new THREE.MeshStandardMaterial({...stock,normalScale:new THREE.Vector2(.69,.69),metalness:.48,roughness:.96})
  const trim=new THREE.MeshStandardMaterial({...stock,normalScale:new THREE.Vector2(.37,.37),metalness:.91,roughness:.72})
  const glass=new THREE.MeshStandardMaterial({map:atlas.map,vertexColors:true,metalness:.37,roughness:.16,
    emissiveMap:atlas.map,emissive:0xffffff,emissiveIntensity:.58})
  const marking=new THREE.MeshStandardMaterial({map:atlas.map,vertexColors:true,roughness:.61,metalness:.15,
    emissiveMap:atlas.map,emissive:0xffffff,emissiveIntensity:.105,alphaTest:.43})
  const light=new THREE.MeshBasicMaterial({vertexColors:true})
  const crystal=new THREE.MeshStandardMaterial({color:0x82bdcc,opacity:.18,transparent:true,metalness:.6,
    roughness:.09,depthWrite:false,side:THREE.DoubleSide})
  return {hull,trim,glass,marking,light,crystal,stencil:atlas.stencil}
}
