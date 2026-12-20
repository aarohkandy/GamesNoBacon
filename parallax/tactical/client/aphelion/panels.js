import * as T from 'three'

// Vector-painted displays and large etched wayfinding for the port habitat.
export function panels(low){
  const scale=low?.5:1
  const canvas=document.createElement('canvas')
  canvas.width=2048*scale;canvas.height=1024*scale
  const ctx=canvas.getContext('2d')
  ctx.scale(scale,scale)
  let seed=27164
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const ink='#10222c',black='#081a24',paper='#f6e9d6',aqua='#9fe3e7',ochre='#f1ab41',dove='#c5d3ce'
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  const label=(name,x,y,width,size,c,face='700')=>{
    ctx.fillStyle=c;ctx.textAlign='left';ctx.textBaseline='middle'
    ctx.font=face+' '+size+'px Arial';ctx.fillText(name,x,y,width)
  }
  const ring=(x,y,r,c,w=1,start=0,end=2*Math.PI)=>{
    ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=w
    ctx.arc(x,y,r,start,end);ctx.stroke()
  }
  const cells={}
  function paint(key,x,y,w,h,draw){
    ctx.save();ctx.translate(x,y)
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    draw()
    ctx.globalAlpha=.18
    for(let i=0;i<511;i++)rect(rand()*w,rand()*h,.5+rand()*6,rand()*2.1,rand()<.73?ink:paper)
    ctx.restore()
    const a=(x+2)/2048,b=1-(y+h-2)/1024,r=(x+w-2)/2048,t=1-(y+2)/1024
    cells[key]=[a,b,r,b,r,t,a,t]
  }
  function compass(x,y,r,tint){
    ring(x,y,r,tint,3)
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30
      ctx.save();ctx.translate(x,y);ctx.rotate(a)
      rect(-.6,r-9,1.34,i%5?5:11,tint)
      ctx.restore()
    }
    ring(x,y,r*.76,tint,2.3,.4,5.68)
    ring(x,y,r*.43,tint,1.8,1.8,5.38)
    rect(x-r*.52,y-1,r*1.03,2.1,tint);rect(x-1,y-r*.53,2.1,r*1.07,tint)
  }
  const wayfinding=[
    ['entry','PORT GALLERY','04   /   CUPOLA  •  CREW MESS',ink],
    ['star','CUPOLA','04A   /   FLIGHT OBSERVATION',ink],
    ['oxygen','OXYGEN','04B   /   SUIT RESERVE','#12474e'],
    ['bunks','QUARTERS','04C   /   NIGHT WATCH','#57342d'],
    ['mess','MESS','04D   /   GALLEY & WATER','#6a3519'],
    ['crew','APHELION','FLIGHT CREW    /    DECK   04','#173344'],
    ['exit','ARRIVALS','DOWN   /   BERTH 09',ink],
    ['forecast','UMBRA','TIDAL SURVEY   /   19.44',ink],
    ['port','P-04','04   /   PRESSURIZED','#6f2e16'],
    ['station','ATTITUDE','MANUAL STAR TRACKING','#1d3441'],
    ['night','NIGHT SHIFT','MESS   /   22.00 TO 05.00','#622c15'],
    ['suits','LOCKERS','04B   /   PRESSURE SUITS',ink]
  ]
  for(const [i,[key,title,subtitle,c]] of wayfinding.entries()){
    paint(key,(i%4)*512,Math.floor(i/4)*128,512,128,()=>{
      rect(0,0,512,128,c)
      rect(8,6,4,116,i%2?ochre:aqua)
      label(title,26,47,385,59,paper,'900')
      label(subtitle,27,99,374,22,i%2?ochre:aqua)
      if(i===0||i===1||i===6){
        ctx.save()
        ctx.translate(458,63);ctx.rotate(i===6?Math.PI:i===0?Math.PI*.5:0)
        rect(-6,-23,12,59,ochre)
        for(const s of [-1,1]){
          ctx.save();ctx.translate(0,-34);ctx.rotate(s*Math.PI/4)
          rect(-5,-1,11,44,ochre);ctx.restore()
        }
        ctx.restore()
      }else compass(454,64,35,ochre)
    })
  }
  for(let i=0;i<4;i++)paint('data'+i,512*i,384,512,320,()=>{
    rect(0,0,512,320,black)
    const lamp=i%2?ochre:aqua
    label(['TRAJECTORY','PUMP 03','RANGE  /  06','LUMEN B'][i],15,29,293,29,lamp)
    label(['11.910','0.013','00.486','15.220'][i],365,29,136,24,paper,'400')
    rect(13,52,484,2,'#386578')
    for(let j=0;j<24;j++)rect(15+j*20,62,1,201,'#173b4a')
    for(let j=0;j<11;j++)rect(14,62+j*20,481,1,'#173b4a')
    if(i===0||i===3){
      compass(147,157,94,lamp)
      const offset=i===0?43:27
      for(let j=0;j<26;j++) {
        const a=j/24
        const u=49+174*a,y=141+offset*Math.sin(a*3+1.46)
        rect(u,y,3,4,ochre)
        if(j===17)ring(u,y,9,paper,2.9)
      }
    }else{
      for(let j=0;j<31;j++){
        const v=151+24*Math.sin(j*.864)
        rect(24+j*7,v,5,49*j/30+rand()*27,j>26?ochre:lamp)
        rect(24+j*7,v-46,5,13+rand()*23,'#276273')
      }
      label(i===1?'O₂  96.5%':'AUX   14',37,231,172,32,paper)
    }
    for(let j=0;j<7;j++){
      rect(284,72+27*j,30,11,j===4?ochre:'#376374')
      label(String(Math.trunc(rand()*19034)),329,80+27*j,68,14,dove)
      rect(399,75+27*j,43+rand()*36,7,j===4?paper:lamp)
    }
    for(let j=0;j<11;j++)rect(18+43*j,277,37,24,j===i?lamp:'#255164')
  })
  paint('orbit',0,704,1024,320,()=>{
    rect(0,0,1024,320,'#101d28')
    for(let i=0;i<885;i++){
      const dot=rand()**5*2+.22
      rect(1024*rand(),320*rand(),dot,dot,rand()<.2?ochre:paper)
    }
    const light=ctx.createRadialGradient(147,318,82,150,318,349)
    light.addColorStop(0,'#0b1f2e');light.addColorStop(.75,'#115674')
    light.addColorStop(1,'#7dddda')
    ctx.fillStyle=light;ctx.beginPath();ctx.arc(132,360,328,0,Math.PI*2);ctx.fill()
    ring(132,360,333,dove,3);ring(132,360,361,aqua,1.3)
    ctx.save()
    ctx.translate(285,216);ctx.rotate(-.356);ctx.scale(1,.13)
    ring(0,0,450,ochre,10);ring(0,0,421,paper,3);ctx.restore()
    label('APHELION',511,88,472,92,paper,'900')
    label('L U M E N      O R B I T A L      F E R R Y',517,162,422,19,aqua)
    label('NIGHT 04   /   15.220 KM·S⁻¹',516,268,342,22,ochre)
    compass(923,253,39,dove)
  })
  paint('chart',1024,704,512,320,()=>{
    rect(0,0,512,320,'#bcc9c0')
    for(let j=0;j<17;j++)rect(6,8+j*19,503,1.16,'#849592')
    for(let i=0;i<26;i++)rect(8+i*20,4,.93,310,'#849592')
    compass(156,163,139,'#29516b')
    ring(116,161,93,'#ae6738',4)
    ring(215,147,103,'#467384',3)
    label('NAV CHART',315,37,162,26,ink)
    label('06  /  LUMEN',315,79,168,18,ink)
    for(let j=0;j<13;j++)rect(330,111+j*14,53+79*rand(),3.6,'#496672')
  })
  paint('postcard',1536,704,512,320,()=>{
    const fade=ctx.createLinearGradient(0,0,0,320)
    fade.addColorStop(0,'#543e53');fade.addColorStop(.65,'#fe9048');fade.addColorStop(1,'#bc4a26')
    rect(0,0,512,320,fade)
    ctx.fillStyle='#ffd598';ctx.beginPath();ctx.arc(350,124,77,0,Math.PI*2);ctx.fill()
    for(let k=0;k<3;k++)for(let i=0;i<512;i++){
      const z=158+38*k+25*Math.cos(i*.022+k)+16*Math.sin(i*.04)-rand()*5
      rect(i,z,1,320-z,['#a44c36','#673730','#322431'][k])
    }
    label('HOME',28,278,177,42,paper,'900')
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=low?2:8;map.name='Aphelion / port deck wayfinding and scopes'
  const paintwork=new T.MeshBasicMaterial({map,vertexColors:true})
  return {paintwork,cells}
}

export function label(f,key,u,y,v,w,h,brightness=1){
  f.panel(u,y,v,w,h,0xffffff,'paintwork',brightness,slots[key])
}

// The atlas cell coordinates are independent of render quality.
const slots={}
export function createPanels(low) {
  const {paintwork,cells}=panels(low)
  Object.assign(slots,cells)
  return paintwork
}

export function paperUV(key){return slots[key]}
