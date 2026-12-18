import * as T from 'three'
import { scan, seeded } from './bay-surfaces.js'

const paper='#ffe3b1',old='#d5c39e', red='#ae392b', blue='#19394c',ink='#221817'
const serif='Georgia, Times, serif'

function printAtlas(low,loc) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?1024:2048
  const c=canvas.getContext('2d'), rand=seeded(731313)
  c.scale(canvas.width/2048,canvas.width/2048)
  const rect=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h)}
  function label(text,x,y,w,h,tint=paper,font='Arial, sans-serif') {
    c.font='bold '+h+'px '+font
    c.fillStyle=tint
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillText(text,x,y,w)
  }
  function tile(key,x,y,w,h,tint,draw){
    const u=(x+2)/2048,v=1-(y+2)/2048,r=(x+w-2)/2048,b=1-(y+h-2)/2048
    loc[key]=[u,b,r,b,r,v,u,v]
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    rect(0,0,w,h,tint)
    draw()
    // Struck ink, worn edges and rain channels. Irregular marks stay fixed
    // to each sheet even as its geometry falls to subpixel coverage.
    for(let i=0;i<w*h/122;i++){
      const x0=rand()*w,y0=rand()*h
      const worn=y0<11||y0>h-11||x0<11||x0>w-11
      c.globalAlpha=(worn?.61:.23)*rand()
      rect(x0,y0,1+rand()*5,1+rand()*(i%29===0?63:3),i%3?paper:ink)
    }
    c.restore()
  }
  function salmon(x,y,size,tint,bg) {
    c.save();c.translate(x,y);c.scale(size,size)
    c.fillStyle=tint
    c.beginPath()
    c.moveTo(-105,-2)
    c.bezierCurveTo(-71,-33,-13,-36,51,-12)
    c.lineTo(76,-6);c.lineTo(104,-27);c.lineTo(97,0)
    c.lineTo(104,23);c.lineTo(69,6)
    c.bezierCurveTo(20,22,-37,46,-101,7)
    c.lineTo(-73,6);c.lineTo(-86,3);c.closePath();c.fill()
    c.beginPath();c.moveTo(-9,-18);c.lineTo(3,-42);c.lineTo(27,-21);c.closePath();c.fill()
    rect(-77,-8,6,6,bg)
    c.beginPath();c.moveTo(-62,-17);c.quadraticCurveTo(-47,-4,-59,14)
    c.lineWidth=3;c.strokeStyle=bg;c.stroke()
    for(let i=0;i<10;i++)rect(-47+i*9,-18+(i%3)*2,2,i%2?6:4,bg)
    c.restore()
  }
  tile('salmon',0,0,1024,192,'#6c1f19',()=>{
    for(const y of [8,180])rect(4,y,1016,4,'#c68a59')
    salmon(130,108,1.07,paper,red)
    label('SOUND FISH CO.',607,87,729,103,paper,serif)
    label('W I L D    P A C I F I C    S A L M O N      •      S E A T T L E',610,153,707,24)
  })
  tile('flowers',1024,0,1024,192,'#1f3b31',()=>{
    for(const y of [8,176])rect(5,y,1012,4,'#ac8856')
    label('WESTLAKE FLOWERS',512,82,926,96,paper,serif)
    label('F R E S H     •     L O C A L     •     S I N C E    1 9 3 8',512,151,887,24,old)
  })
  for(const [i,name] of ['Pike St','1st Ave','Pike Pl','Pine St'].entries()) {
    tile('street'+i,i*512,192,512,144,'#116345',()=>{
      for(const y of [7,131])rect(5,y,502,4,paper)
      label(name,231,75,401,92,'#ebefe8')
      label(['100','1500','1500','100'][i],454,33,67,25)
    })
  }
  tile('ticket',0,336,512,208,'#eed8a6',()=>{
    rect(0,0,512,11,red);rect(0,196,512,12,red)
    label('WESTLAKE   /   ONE WAY',193,49,349,32,red)
    label('Seattle Center',190,110,343,47,ink,serif)
    label('GOOD ON DATE PRINTED    •    8 DEC',189,163,336,16,ink)
    for(let j=0;j<25;j++)rect(381,j*8,3,4,red)
    label('017',444,59,96,43,ink)
    for(let j=0;j<29;j++)rect(399+3*j,109,rand()*3,60,ink)
  })
  for(const [i,name] of ['WILD KING','DUNGENESS','TULIPS'].entries()) {
    tile('price'+i,512+i*512,336,512,208,'#181c1b',()=>{
      label(name,256,46,458,41,paper)
      label(['$19.95 / LB','$14.50 / LB','$10 / BUNCH'][i],256,140,441,76,'#fec462',serif)
    })
  }
  tile('stop',0,544,512,512,'#af241d',()=>{
    label('NO',256,101,364,109)
    label('PARKING',256,223,454,103)
    label('LOADING ONLY',256,320,436,48)
    rect(41,362,430,6,paper)
    label('6 AM    TO    10 AM',256,424,439,43)
  })
  tile('lost',0,1056,512,108,'#143747',()=>{
    label('LOST  PROPERTY',256,39,473,56,paper)
    label('W E S T L A K E     /     W I N D O W   2',256,84,448,17,old)
  })
  tile('plate',0,1164,512,148,'#e6dfce',()=>{
    label('WASHINGTON',256,22,378,26,red)
    label('BAY 017',256,88,406,89,blue)
    label('EVERGREEN STATE',256,135,299,14,blue)
    for(const x of [25,486])rect(x-9,67,18,16,ink)
  })
  tile('busk',512,544,512,768,'#dda355',()=>{
    rect(15,15,482,738,'#661c22')
    label('LAST',256,130,424,177,old,serif)
    label('WALTZ',256,285,453,181,old,serif)
    label('AT THE   •   MARKET',256,389,412,39)
    for(let i=0;i<5;i++){
      rect(52,452+i*20,407,3,old)
      rect(148+i*45,435-i*12,4,93,old)
      rect(126+i*45,512-i*12,25,16,old)
    }
    label('MARA VALE',256,636,431,75,paper)
    label('VIOLIN   /   SATURDAY   /   7PM',256,708,426,25,old)
  })
  tile('catch',1024,544,512,768,'#e6d8bb',()=>{
    label('FRESH',256,99,443,146,blue,serif)
    label('FROM THE SOUND',256,204,434,41,red)
    for(let i=0;i<3;i++)salmon(253,309+119*i,i===1?1.62:2,i===1?red:blue,paper)
    label('PIKE PLACE',256,690,434,73,blue,serif)
  })
  tile('press',1536,544,512,768,'#ccc0aa',()=>{
    label('Sound & City',256,58,470,72,ink,serif)
    rect(17,101,478,5,ink)
    label('EMPTY CAR REACHES PIER',256,149,469,49,ink)
    rect(20,188,472,234,blue)
    rect(32,253,455,131,old)
    for(let i=0;i<9;i++)rect(37+50*i,266,43,76,blue)
    for(let i=0;i<3;i++)for(let j=0;j<23;j++)rect(20+161*i,452+12*j,119+31*rand(),4,ink)
  })
  tile('gate',0,1312,1024,240,blue,()=>{
    rect(29,27,176,183,paper)
    label('1',116,122,115,162,blue)
    label('Westlake',550,96,593,119,paper)
    label('M O N O R A I L     /     E L L I O T T   B A Y',551,183,586,23)
    label('↑',922,123,126,173)
  })
  tile('closed',1024,1312,1024,240,'#6e1918',()=>{
    label('LAST TRAIN',512,98,920,139,paper,serif)
    label('P L A T F O R M    1     /     1 1 . 1 7    P M',512,189,900,28)
  })
  tile('flowersAd',0,1552,512,496,'#284638',()=>{
    label('PIKE',256,101,408,137,paper,serif)
    label('PETALS',256,233,439,116,paper,serif)
    label('CUT  THIS  MORNING',256,333,427,38)
    label('BOUQUETS   $10',256,423,429,54,'#f5b75c')
  })
  tile('label',512,1552,512,496,'#c69c68',()=>{
    label('ALASKA',256,84,440,88,blue)
    salmon(256,238,2,blue,paper)
    label('SOCKEYE',256,359,438,89,blue,serif)
    label('KEEP REFRIGERATED',256,436,397,28,red)
  })
  tile('market',1024,1552,1024,496,'#70211b',()=>{
    label('FARMERS',512,146,950,245,paper,serif)
    label('MARKET',512,373,952,219,paper,serif)
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  return map
}

export function streetFinishes(low,loc) {
  const print=printAtlas(low,loc)
  const wall=(name,relief,roughness)=>new T.MeshStandardMaterial({
    vertexColors:true,roughness,metalness:.016,
    ...(typeof Image==='undefined'?{}:scan(name,1,low,relief))
  })
  return {
    brick:wall('brick_wall_02',.91,.86),
    planks:wall('wood_planks',.57,.81),
    mortar:wall('concrete',.76,.9),
    poster:new T.MeshStandardMaterial({vertexColors:true,map:print,roughness:.63}),
    enamel:new T.MeshBasicMaterial({vertexColors:true,map:print})
  }
}
