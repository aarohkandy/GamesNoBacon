import { taxiAtlas,taxiFinishes } from './seattle/taxi-finish.js'
import * as T from 'three'
import { streetFinishes } from './seattle-print.js'
import { brushedSheet } from './case-lid.js'
import { interior, setGlassShader } from './metro-rooms.js'

const names = [
  ['03','PIKE  PLACE','#ffae60','#152431'],
  ['01','SOUND  COFFEE','#ffd58d','#281920'],
  ['VS','BELLTOWN  INN','#ff6e75','#321724'],
  ['LW','PIER  FISH  CO.','#62eeff','#102c3d'],
  ['16','CEDAR  STREET','#b3ffd1','#162f36'],
  ['23','NORTHBOUND','#b9ecff','#1a2938'],
  ['MX','SEATTLE TAXI','#ffd438','#302318'],
  ['07','NIGHT  MARKET','#ff9e73','#371b25'],
  ['A','FOUNDRY','#ffbf60','#642516'],
  ['B','CONCOURSE','#90fdff','#123e60'],
  ['N°','SEATTLE  ART','#e998ff','#231529'],
  ['9','ELLIOTT  BAY','#feca89','#2a2422'],
  ['TR','M O N O R A I L','#f0f5ff','#1b3141'],
  ['04','EAST  ARCADE','#79f5e7','#113239'],
  ['KT','AUTO    SERVICE','#ff5044','#391c26'],
]
const spots = [
  ['','','#cf4436','#ffac58','#ffe3a0'],
  ['ORBIT','LIFE', '#1365b8','#0d1e41','#94f6ff'],
  ['PIER','57', '#ab346d','#251548','#ffe6aa'],
  ['MIZU','H₂O', '#1ae2d3','#045b78','#f0fefd'],
  ['A','01', '#ce5914','#571d14','#ffe09e'],
  ['B','02', '#125682','#09344a','#8bffff'],
  ['SEATTLE','HOTEL', '#e6516e','#2b182c','#ffe8b8'],
  ['','','#213843','#152430','#dbdace'],
]
export function metroMaterials(low) {
  let seed = 770133
  const rand = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const canvas = document.createElement('canvas')
  const scale = low ? .5 : 1
  canvas.width = canvas.height = 2048*scale
  const c = canvas.getContext('2d')
  c.scale(scale,scale)
  const loc = {}
  const rect=(x,y,w,h,color)=>{
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  const circle=(x,y,r,color,thick=0)=>{
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    if(thick){c.lineWidth=thick;c.strokeStyle=color;c.stroke()}
    else {c.fillStyle=color;c.fill()}
  }
  const text=(s,x,y,size,color,width,weight=800)=>{
    c.font=weight+' '+size+'px "Arial", sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(s,x,y,width)
  }
  function tile(key,x,y,w,h,paint){
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    paint()
    c.restore()
    const l=(x+2)/2048,r=(x+w-2)/2048,top=1-(y+2)/2048,bottom=1-(y+h-2)/2048
    loc[key]=[l,bottom,r,bottom,r,top,l,top]
  }
  names.forEach(([number,label,pigment,back],i)=>tile('s'+i,(i%4)*512,Math.floor(i/4)*128,512,128,()=>{
    rect(0,0,512,128,back)
    if([0,5,8,9,12].includes(i)){
      // Only the transit authority uses numbered stops and backlit enamel.
      rect(15,17,92,94,pigment)
      text(number,61,69,65,back,78,900)
      text(label,308,68,54,pigment,347,750)
    }else if(i===6){
      for(const x of [12,424])for(let k=0;k<9;k++){
        if(k%2===0)rect(x+k%3*26,27+Math.floor(k/3)*26,26,26,pigment)
      }
      text('SEATTLE TAXI',256,68,55,pigment,292,900)
    }else if(i===14){
      c.save();c.transform(1,0,-.28,1,18,0)
      for(const x of [28,52,76])rect(x,29,14,70,pigment)
      text(label,291,68,52,pigment,352,900)
      c.restore()
    }else{
      c.font='52px Georgia, serif'
      c.fillStyle=pigment;c.textAlign='center';c.textBaseline='middle'
      c.fillText(label,256,68,403)
    }
    for(let k=0;k<46;k++){
      const x=(k*193+i*37)%512
      rect(x,0,2+k%3,12+(x*17)%74,'rgba(5,14,23,.13)')
    }
    for(let j=0;j<512;j+=4)rect(j,0,.65,128,'rgba(0,0,0,.18)')
  }))
  // Two independently addressable half-panels let opposing entrances reverse
  // their order without mirroring the destination lettering.
  for(const [i,id] of ['A','B'].entries()){
    tile('route'+id,1536+256*i,384,256,128,()=>{
      const ink=i?'#8cf7ff':'#ffc373',wall=i?'#0c3449':'#4b2318'
      rect(0,0,256,128,wall)
      rect(10,17,86,92,ink)
      text(id,53,68,79,wall,76,900)
      text(i?'CONCOURSE':'FOUNDRY',174,67,28,ink,140,800)
    })
  }
  spots.forEach(([title,side,top,bottom,ink],i)=>tile('a'+i,i*256,512,256,512,()=>{
    const grad=c.createLinearGradient(0,0,155,512)
    grad.addColorStop(0,top);grad.addColorStop(1,bottom)
    rect(0,0,256,512,grad)
    if(i===0){
      // A railway travel print. Match the silhouette of the elevated line
      // outside the exchange and carry its warm reflections into the street.
      circle(153,154,79,ink)
      for(const [x,y,w] of [[0,90,99],[95,102,30],[177,162,79],[135,168,55],[0,211,126]]){
        rect(x,y,w,3,'rgba(255,222,156,.63)')
      }
      const hills=['#c05a50','#983d4c','#592c4a','#2d2039']
      hills.forEach((tint,j)=>{
        for(let x=0;x<256;x++){
          const y=211+56*j+Math.sin(.017*x+3*j)*45+Math.sin(.068*x+j)*6+Math.sin(.35*x)*2
          rect(x,Math.round(y),1,512-y,tint)
        }
      })
      c.save();c.translate(0,284);c.rotate(-.21)
      const rail='#201929'
      for(const x of [24,196]){
        rect(x,5,12,192,rail)
        rect(x-13,6,38,9,rail)
      }
      rect(-18,0,295,9,rail)
      for(let x=-18;x<187;x+=69){
        rect(x,-21,67,20,rail)
        for(let j=0;j<6;j++)rect(x+5+10*j,-17,7,8,ink)
      }
      c.restore()
      text('SEATTLE',128,447,39,'#edbb87',203,800)
      for(let j=0;j<512;j+=4)rect(0,j,256,.65,'rgba(18,9,18,.25)')
      return
    }
    if(i===7){
      // A sheltered station timetable with a paper notice taped to the glass.
      text('Departures',128,46,32,ink,198,700)
      const stops=['North Quay','Night Market','Foundry','Concourse']
      for(let row=0;row<8;row++){
        const y=88+row*38
        rect(14,y-17,228,1,'#566168')
        text(stops[row%4],90,y,18,ink,131,500)
        text('20:'+String(4+row*7).padStart(2,'0'),196,y,18,'#eeb973',55)
      }
      c.save();c.translate(125,421);c.rotate(-.072)
      rect(-88,-47,176,94,'#ccc6aa')
      text('Lost keys?',0,-13,24,'#522f24',138)
      text('Ask at the counter',0,17,15,'#313437',133,500)
      for(const x of [-79,48])rect(x,-54,33,16,'rgba(180,165,122,.75)')
      c.restore()
      return
    }
    if(i===4||i===5){
      for(let y=0;y<512;y+=12)rect(0,y,256,1,'rgba(20,25,32,.25)')
      rect(7,10,242,3,ink);rect(7,499,242,3,ink)
      for(let k=0;k<9;k++)rect(18+26*k,405,13,60,ink)
      text('R E L A Y',128,55,28,ink,217)
      text(title,128,237,285,ink,218,900)
      text(side+'   /   DISTRICT',128,365,21,ink,205,700)
      return
    }
    c.save();c.translate(132,257);c.rotate(-.23)
    for(let j=0;j<18;j++)circle(0,0,74+j*12,j%3===1?'rgba(255,255,255,.06)':'rgba(255,255,255,.20)',j%4===0?7:2)
    if(i%3===0){
      rect(-49,-110,98,220,ink)
      rect(-44,-113,88,4,'#e4e4ec')
      rect(-45,-105,90,211,top)
      rect(-43,-108,8,215,'rgba(255,248,211,.46)')
      rect(22,-108,18,215,'rgba(29,10,20,.24)')
      for(let n=0;n<3;n++)text(title,0,-60+n*44,31,ink,80,900)
      text('500',0,82,15,ink,65,650)
    }else{
      circle(0,0,94,bottom)
      for(let n=0;n<19;n++){
        const off=n*8-72
        const width=Math.sqrt(92*92-off*off)
        rect(-width,off,2*width,3+3*(n/19),ink)
      }
      circle(-12,-9,67,bottom)
      circle(0,0,94,ink,3)
      text(side,0,0,78,ink,155)
    }
    c.restore()
    text(title,128,86,63,ink,224,900)
    for(let j=0;j<512;j+=4)rect(0,j,256,.75,'rgba(19,9,26,.22)')
  }))
  for(let i=0;i<8;i++)tile('w'+i,(i%4)*512,1024+Math.floor(i/4)*512,512,512,()=>{
    interior(i,c,rand,rect,circle)
  })
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = low?2:8
  const [finish,relief]=rainFinish(low?128:256,rand)
  const standard=(roughness,metalness,bumpScale)=>new T.MeshStandardMaterial({
    vertexColors:true,map:finish,roughness,metalness,roughnessMap:relief,bumpMap:low?null:relief,bumpScale,
  })
  const luminous=(map,brightness)=>{
    const m=new T.MeshBasicMaterial({map,vertexColors:true})
    m.color.setScalar(brightness)
    return m
  }
  const glass=luminous(atlas,1)
  glass.userData.reflectFixtures = true
  const clock={value:0}
  const fares=taxiAtlas(low,loc)
  const skyline=setGlassShader(glass,rand,fares,clock)
  const displays=luminous(atlas,.72)
  displays.onBeforeCompile=shader=>{
    shader.uniforms.metroTime=clock
    shader.fragmentShader='uniform float metroTime;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float scan = fract(vMapUv.y*4.-metroTime*.31+floor(vMapUv.x*8.)*.137);
      diffuseColor.rgb *= .94+.26*smoothstep(.90,.999,scan);
      diffuseColor.rgb += vec3(.035,.058,.066)*pow(scan,32.);
    `)
  }
  const flare=new Uint8Array(4*64*64)
  for(let i=0;i<4096;i++){
    const r=Math.hypot((i%64-31.5)/32,(Math.floor(i/64)-31.5)/32)
    flare.set([255,255,255,Math.round(255*Math.max(0,1-r)**2.5)],i*4)
  }
  const glow=new T.DataTexture(flare,64,64)
  glow.needsUpdate=true;glow.magFilter=T.LinearFilter
  const haze=new T.MeshBasicMaterial({vertexColors:true,map:glow,transparent:true,opacity:.21,
    depthWrite:false,blending:T.AdditiveBlending})
  const [sheet,grain]=brushedSheet(low?128:256,rand)
  const grille=standard(.43,.39,.003)
  grille.map=sheet
  grille.roughnessMap=grain
  if(!low)grille.bumpMap=grain
  return {loc,clock,materials:{
    ...streetFinishes(low,loc),
    ...taxiFinishes(skyline,fares,finish,relief,low),
    shell:standard(.71,.09,.012), steel:standard(.55,.25,.006),trim:standard(.31,.44,.002),
    concrete:standard(.74,.08,.022),grille,
    glass,haze,screen:displays,sign:luminous(atlas,.72),led:luminous(null,1.06),
  }}
}


// The two small tiling maps are shared across the whole district. Keep surface
// height in R and roughness in G so polished rain streaks don't become ridges.
function rainFinish(n,rand) {
  const color=new Uint8ClampedArray(4*n*n),packing=new Uint8ClampedArray(4*n*n)
  function field(cols,rows) {
    const values=Float32Array.from({length:cols*rows},()=>rand()-.5)
    const smooth=t=>t*t*(3-2*t)
    return (x,y)=>{
      const u=x*cols/n,v=y*rows/n
      const l=Math.floor(u),r=(l+1)%cols,b=Math.floor(v)*cols,t=(b+cols)%values.length
      const fx=smooth(u-l),fy=smooth(v-Math.floor(v))
      return (values[b+l]*(1-fx)+values[b+r]*fx)*(1-fy)+(values[t+l]*(1-fx)+values[t+r]*fx)*fy
    }
  }
  const broad=field(6,5),limescale=field(18,16),fine=field(63,45),drips=field(77,5)
  const half=n/2,quarter=n/4
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const xx=x%half,yy=y%quarter,k=4*(y*n+x)
    const seam=xx===0||yy===0,lip=xx===1||yy===1
    const rivet=(xx===4||xx===half-4)&&(yy===4||yy===quarter-4)
    const grime=broad(x,y),grit=fine(x,y),salt=limescale(x,y),streak=drips(x,y)
    const runoff=Math.max(0,streak-.12)*Math.max(0,1-yy/quarter+salt)
    const grain=rand()-.5,water=.96*grime+.64*salt+.26*grit-.97*runoff
    const rust=Math.max(0,grit+salt+runoff-.31)*52+runoff*26
    const worn=seam||rivet?112:233+grain*17+grit*14+water*32+(lip?18:0)
    color[k]=worn-rust*.28;color[k+1]=worn-rust*.73;color[k+2]=worn-rust;color[k+3]=255
    packing[k]=seam||rivet?62:173+(lip?41:0)+grain*17+grit*15+salt*8
    packing[k+1]=seam?238:184+water*193+grain*15+rust*.48
    packing[k+3]=255
  }
  return [color,packing].map(bytes=>{
    const tex=new T.DataTexture(new Uint8Array(bytes.buffer),n,n)
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.generateMipmaps=true
    tex.magFilter=T.LinearFilter
    tex.minFilter=T.LinearMipmapLinearFilter
    tex.needsUpdate=true
    return tex
  })
}

// A separate narrow atlas keeps the powered entrance independent of the
// shop material lifetime when the graphics setting changes during a round.
export function relayLivery(low) {
  const canvas=document.createElement('canvas')
  canvas.width=low?512:1024
  canvas.height=canvas.width/2
  const c=canvas.getContext('2d')
  c.scale(canvas.width/1024,canvas.width/1024)
  const ink='#091623',ice='#7affed',gold='#ffc15c',paper='#efffff'
  const rect=(x,y,w,h,color)=>{ c.fillStyle=color;c.fillRect(x,y,w,h) }
  const label=(s,x,y,size,w,color)=>{
    c.fillStyle=color;c.font='bold '+size+'px Arial, sans-serif'
    c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,w)
  }
  const cells={}
  function tile(name,x,y,w,h,paint){
    const l=(x+2)/1024,r=(x+w-2)/1024,t=1-(y+2)/512,b=1-(y+h-2)/512
    cells[name]=[l,b,r,b,r,t,l,t]
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    rect(0,0,w,h,ink)
    paint()
    c.restore()
  }
  for(const side of [0,1]){
    tile('way'+side,side*512,0,512,112,()=>{
      rect(0,3,512,3,ice);rect(0,105,512,3,ice)
      rect(13,13,86,86,ice)
      label('09',56,59,62,76,ink)
      label(side?'ARCADE':'RELAY ALLEY',305,49,63,370,paper)
      label(side?'WEST   /   NIGHT MARKET':'EAST   /   CAPACITOR',305,88,17,372,ice)
    })
    tile('lock'+side,side*512,112,512,144,()=>{
      rect(0,2,512,5,gold);rect(0,137,512,5,gold)
      for(let i=0;i<9;i++)for(const x of [9,478])rect(x,13+i*14,23,8,gold)
      label('POWER LOCK',256,48,49,389,gold)
      label(side?'FOLLOW THE LINE TO THE RELAY':'CHARGE RELAY IN EAST ALLEY',256,104,24,407,paper)
    })
  }
  // A triptych of the exchange skyline at dawn, with the orbital ring
  // interrupted by a signal waveform as it runs the length of the passage.
  tile('mural',0,256,1024,256,()=>{
    const wall=c.createLinearGradient(0,0,1024,126)
    wall.addColorStop(0,'#172a49');wall.addColorStop(.52,'#38346d');wall.addColorStop(1,'#163248')
    rect(0,0,1024,256,wall)
    for(let i=0;i<19;i++){
      const y=(i-9)*9.1,r=Math.sqrt(92*92-y*y)
      rect(501-r,114+y,r*2,8.9-i*.28,i<6?'#ffdc7b':i<12?'#ff9563':'#fb5f84')
    }
    for(let i=0;i<6;i++){
      c.beginPath()
      for(let x=-1;x<=1024;x+=4){
        const y=159+11*i+Math.sin(x*.013+i*.22)*32+Math.sin(x*.029-i*.67)*8
        if(x<0)c.moveTo(x,y)
        else c.lineTo(x,y)
      }
      c.strokeStyle=i%2?'#387bb4':'#36dcc9';c.lineWidth=i%2?9:3;c.stroke()
    }
    for(let i=0;i<57;i++){
      const x=i*18,h=24+((i*97)%49)*(1+Math.sin(i*.33))
      rect(x,256-h,17,h,'#0b1e37')
      for(let j=0;j<(h-12)/9;j++)rect(x+3,264-h+j*9,3+((i+j)%4)*2,2,j%3?ice:'#437a9a')
    }
    label('R A I N     /     0 9',152,49,39,254,paper)
    label('E X C H A N G E',876,50,31,223,paper)
    for(let x=0;x<1024;x+=4)rect(x,0,1,256,'rgba(3,15,29,.24)')
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  map.name='Rain District / Relay graphics'
  return {cells,map}
}
