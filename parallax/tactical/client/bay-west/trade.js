import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const cream='#eed9ad', ink='#1a2422', blue='#214957', green='#1e4139', gilt='#cf9856', red='#923823'
const tau=2*Math.PI

export function tradeSheet(uv,low){
  const canvas=document.createElement('canvas'),rand=seeded(2759)
  canvas.width=canvas.height=low?1024:2048
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  function tile(id,x,y,w,h,draw){
    const a=(x+2)/2048,b=(2048-y-h+2)/2048,u=a+(w-4)/2048,v=b+(h-4)/2048
    uv[id]=[a,b,u,b,u,v,a,v]
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(1,1,w-2,h-2);c.clip()
    draw()
    for(let k=0;k<w*h*.018;k++){
      const shade=rand()<.63?'#41271327':'#f5f0ca28'
      rect(rand()*w,rand()*h,rand()*4+.42,rand()*2+.41,shade)
    }
    c.restore()
  }
  function rect(x,y,w,h,tint){c.fillStyle=tint;c.fillRect(x,y,w,h)}
  function dot(x,y,r,tint){
    c.fillStyle=tint;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
  }
  function line(x,y,u,v,tint,w=1){
    c.strokeStyle=tint;c.lineWidth=w
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function word(text,x,y,px,tint,w=447,font='Georgia'){
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle=tint;c.font='bold '+px+'px '+font;c.fillText(text,x,y,w)
  }
  function border(tint){
    rect(0,0,512,512,gilt);rect(7,7,498,498,tint)
    for(const x of [17,495])for(const y of [17,495]){
      dot(x,y,6,ink);dot(x-1,y-1,4,gilt)
    }
  }
  function fish(x,y,w){
    c.save();c.translate(x,y);c.scale(w/316,w/316)
    c.fillStyle=cream
    c.beginPath();c.moveTo(-135,1);c.lineTo(-169,-47)
    c.lineTo(-88,-18);c.quadraticCurveTo(84,-114,147,-1)
    c.quadraticCurveTo(36,76,-88,18);c.lineTo(-169,52);c.closePath();c.fill()
    for(let i=0;i<13;i++)line(-83+14*i,-16,-68+14*i,9,i%2?gilt:red,4.3)
    c.strokeStyle=red;c.lineWidth=6
    c.beginPath();c.arc(132,-7,49,2.47,3.92);c.stroke()
    dot(112,-11,6,red)
    c.restore()
  }
  for(let index=0;index<4;index++)tile('work'+index,index*512,0,512,512,()=>{
    const arched=index!==3
    if(arched){
      c.beginPath();c.moveTo(8,508);c.lineTo(8,144)
      c.bezierCurveTo(8,-26,504,-26,504,144)
      c.lineTo(504,508);c.closePath();c.clip()
    }
    const t=c.createLinearGradient(0,0,70,512)
    t.addColorStop(0,['#344754','#807965','#345461','#7d725f'][index])
    t.addColorStop(.61,['#6e8689','#dbba78','#9c906f','#ccab77'][index])
    t.addColorStop(1,['#22333a','#634c30','#2f4041','#5a503e'][index])
    rect(0,0,512,512,t)
    for(let j=0;j<32;j++){
      const h=rand()*113
      rect(j*16,392-h,17,h+129,'#1a212538')
    }
    for(let i=0;i<16;i++){
      const x=rand()*512,y=rand()*457
      line(x,y,x+3+rand()*5,y+12+rand()*167,'#b3c4c758',rand()*7+1)
    }
    for(let x=5;x<500;x+=84)for(let y=1;y<501;y+=102){
      rect(x,y,84,102,rand()<.53?'#c7d9ca18':'#021a2926')
      rect(x,y,87,4,'#0e1818')
      rect(x,y,5,102,ink)
      rect(x+6,y,2,102,'#cfae74b2')
      if(rand()<.18)rect(x,y,83,101,'#181c1959')
    }
    for(const x of [8,250,493])rect(x,2,13,506,'#303632')
    for(const y of [204,495])rect(0,y,512,12,'#2e3636')
    for(let i=0;i<5;i++){
      rect(0,466+i*9,512,9,'#151410'+(12+11*i))
    }
    if(arched){
      c.lineWidth=29;c.strokeStyle='#43291f'
      c.beginPath();c.moveTo(8,450);c.lineTo(8,144)
      c.bezierCurveTo(8,-26,504,-26,504,144);c.lineTo(504,450);c.stroke()
    }
  })
  tile('sardine',0,512,512,512,()=>{
    rect(0,0,512,512,red);dot(256,254,232,cream);dot(256,254,219,blue)
    fish(264,249,352)
    word('MIRA BAY',256,126,58,cream,331)
    word('S A R D I N E S',256,354,34,cream,332)
    word('SAN FRANCISCO',256,412,24,gilt,272,'Arial')
    rect(0,6,512,15,gilt);rect(0,491,512,14,gilt)
  })
  tile('pressure',512,512,512,512,()=>{
    dot(256,256,251,gilt);dot(256,256,238,ink);dot(256,256,226,cream)
    for(let k=0;k<=50;k++){
      const a=(.75+1.5*k/50)*Math.PI
      const p=r=>[256+r*Math.cos(a),256+r*Math.sin(a)]
      const [x,y]=p(209),[u,v]=p(k%5?196:183),[i,j]=p(148)
      line(x,y,u,v,k>41?red:ink,k%5?3:5)
      if(k%5===0)word(String(k*2),i,j,26,ink,55,'Arial')
    }
    word('MIRA BAY',256,307,24,red)
    word('P R E S S U R E',256,339,15,ink)
    line(256,256,341,121,red,7)
    dot(256,256,17,ink);dot(256,256,9,gilt)
  })
  tile('locker',1024,512,512,512,()=>{
    rect(0,0,512,512,ink)
    for(let j=0;j<4;j++){
      const x=128*j+4
      rect(x,9,121,494,j%2?green:'#2c463d')
      rect(x+4,14,5,482,'#567064')
      rect(x+112,12,6,488,'#182723')
      for(const y of [42,411])for(let n=0;n<5;n++){
        rect(x+18,y+n*10,86,6,ink);rect(x+18,y+n*10,86,2,'#516659')
      }
      rect(x+18,134,81,36,gilt)
      word('A '+(j+1),x+58,151,22,ink,74,'Arial')
      rect(x+84,228,19,41,ink);rect(x+91,237,6,21,cream)
    }
  })
  tile('slat',1536,512,512,512,()=>{
    rect(0,0,512,512,ink)
    for(let y=0;y<512;y+=14){
      rect(5,y,502,12,y%28===0?'#524839':'#514738')
      rect(7,y+1,498,2,'#907b5a')
      rect(7,y+10,498,3,'#362e1d')
    }
    rect(0,465,512,8,gilt)
    for(const x of [4,492])rect(x,0,16,512,ink)
  })
  const notes=[
    ['K  DOCK','California sea lions','Watch the floats rise as they haul out.','A raised snout catches the breeze.','Quiet visitors get the closest look.'],
    ['LOST  PROPERTY','One paper boat','Two brass buttons, a deck ticket','and a length of wet piano wire.','Claim them at the visitor desk.'],
    ['PACKING  LIST','S.S. Luna','Twelve tins for the night crew.','The same order every Saturday.','Leave them by the upper rail.'],
    ['TIDE  LOCK','Passing through','Approach the striped gates slowly.','The steel curtain lifts as the','chamber pressure settles.']
  ]
  notes.forEach(([head,title,...lines],i)=>tile('notice'+i,i*512,1024,512,512,()=>{
    border(i%2?blue:green)
    word(head,256,68,32,gilt,424,'Arial')
    rect(24,116,464,364,cream)
    word(title,256,182,46,red,416)
    rect(108,225,296,2,gilt)
    lines.forEach((s,j)=>word(s,256,277+j*52,24,ink,422))
  }))
  const signs=[
    ['MIRA  BAY','C A N N E R Y     •     1 9 0 8'],
    ['PACKING  HALL','W E S T   W H A R F'],
    ['DISPATCH','U P P E R   F L O O R'],
    ['TIDE  LOCK','A U T O M A T I C   G A T E S'],
    ['RETURN  PIER','B R E A K W A T E R   L I G H T'],
    ['SEA  LIONS','F L O A T I N G   D O C K S'],
    ['WEATHER','M A R I N E   S E R V I C E'],
    ['LAMP  WORKS','H A N D   B L O W N   G L A S S'],
    ['ICE  HOUSE','B L O C K    •    C R U S H E D'],
    ['FISH  AUCTION','D A I L Y    A T    S I X'],
    ['COAST  WATCH','S I G N A L   S T A T I O N'],
    ['TICKET  OFFICE','L O M B A R D   L I N E'],
    ['LINE  01','M I R A   B A Y'],
    ['LINE  02','M I R A   B A Y'],
    ['S. S.  LUNA','P I E R   4 3   •   1 9 2 6'],
    ['KEEP  CLEAR','M O V I N G   P A R T S']
  ]
  signs.forEach(([a,b],i)=>tile('quay'+i,(i%4)*512,1536+Math.floor(i/4)*128,512,128,()=>{
    rect(0,0,512,128,gilt)
    rect(6,6,500,116,[red,blue,green,ink][i%4])
    for(const x of [16,496])for(const y of [17,111])dot(x,y,4,gilt)
    word(a,256,51,57,cream,452)
    word(b,256,98,18,gilt,451,'Arial')
  }))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=low?2:5
  return new T.MeshStandardMaterial({map,vertexColors:true,alphaTest:.45,roughness:.72})
}
