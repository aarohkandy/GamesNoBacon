import { seeded } from './bay-surfaces.js'

const ivory='#ffedc5', ink='#2f372c', gilt='#c69c5c', blue='#1f4554', red='#8c3425'

export function archive({c,tile,rect,frame,disc,print,point,word}) {
  const rand=seeded(3711)
  function line(x,y,u,v,color,width=1){
    c.strokeStyle=color
    c.lineWidth=width
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  tile('chart',0,1024,512,384,()=>{
    rect(0,0,512,384,'#e4d3ad')
    c.beginPath()
    c.moveTo(12,88)
    c.lineTo(202,83)
    c.lineTo(214,71)
    c.lineTo(298,82)
    c.lineTo(349,110)
    c.lineTo(396,251)
    c.lineTo(493,302)
    c.lineTo(499,370)
    c.lineTo(13,370)
    c.closePath()
    c.fillStyle='#86a29a';c.fill()
    c.strokeStyle=ink;c.lineWidth=3;c.stroke()
    for(let i=0;i<8;i++) {
      const x=45+37*i
      const z=i<2?83:84-(i===4?9:1)
      const d=45+rand()*83
      rect(x,z,21,d,'#d9c89f')
      frame(x,z,21,d,ink,1.5)
      for(let k=0;k<d;k+=6)rect(x,z+k,21,.5,ink)
      print('0'+(i+1),x+9,z+d+14,14,17,ink)
    }
    for(let x=13;x<499;x+=28)line(x,13,x,368,'#303c315c')
    for(let y=13;y<368;y+=28)line(13,y,499,y,'#303c315c')
    for(let k=0;k<140;k++){
      const x=20+rand()*366,y=201+rand()*162
      print(String((rand()*56+7)|0),x,y,8,19,'#374031')
    }
    for(let i=0;i<4;i++){
      const y=243+i*25
      c.beginPath()
      c.moveTo(20,y);c.quadraticCurveTo(228,y-91,418,y+65)
      c.strokeStyle='#304a388c';c.lineWidth=1.4;c.stroke()
    }
    frame(5,5,502,374,ink,3)
    frame(12,12,488,360,ink)
    word('SAN FRANCISCO BAY',168,37,27,275,ink)
    print('HARBOUR CHART   /   OCT 1926',168,59,14,238,ink)
    disc(420,152,59,ink,2)
    disc(420,152,47,ink,1.5)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      line(420,152,420+56*Math.sin(a),152-56*Math.cos(a),ink)
    }
    line(420,152,420,90,red,4)
    print('N',420,81,19,19,ink)
    rect(244,0,9,384,'#2628172b')
    rect(253,0,6,384,'#fff9d147')
    rect(0,191,512,4,'#4d3d2421')
  })
  for(let j=0;j<2;j++)tile(j?'gauge':'compass',512+j*256,1024,256,256,()=>{
    disc(128,128,126,ink)
    disc(128,128,119,gilt)
    disc(128,128,109,j?'#162021':ivory)
    const face=j?ivory:ink
    for(let k=0;k<60;k++){
      const a=k*Math.PI/30
      if(j&&k>19&&k<41)continue
      const pt=d=>[128+d*Math.sin(a),128-d*Math.cos(a)]
      const [x,y]=pt(103),[q,v]=pt(k%5?95:85)
      line(x,y,q,v,j&&k>10&&k<20?red:face,k%5?1.5:3)
      if(k%5===0){
        const [u,z]=pt(67)
        const number=j?String(((k+20)%60)*2):['N','E','S','W'][k/15]
        if(number)print(number,u,z,j?16:22,j?26:20,face)
      }
    }
    if(!j){
      for(let k=0;k<8;k++){
        const a=k*Math.PI/4
        line(128,128,128+47*Math.sin(a),128-47*Math.cos(a),ink,2.6)
      }
    }else{
      print('KNOTS',128,178,17,114,face)
      print('OAKLAND',128,198,10,102,gilt)
    }
    line(128,128,j?58:154,j?88:52,'#db3c1d',6)
    disc(128,128,11,gilt)
  })
  const signs=[
    ['LIGHT  STATION','FORT   POINT     •     1 8 5 5',red],
    ['BAY  ELECTRIC','E M B A R C A D E R O',ink],
    ['MARINE  STORES','ROPE     •     WIRE     •     TACKLE',blue],
    ['PIER  43   EAST','C A R G O    O N L Y','#78412a'],
    ['PACIFIC  BAIT','L I V E    •    F R O Z E N','#22433b'],
    ['CRAB   HOUSE','D U N G E N E S S',red],
    ['CUSTOMS','D E C L A R A T I O N S',ink],
    ['DRY  DOCK','SAN  FRANCISCO    •    N° 3',blue],
    ['BOARD   S.S. LUNA','F E R R Y     S E R V I C E',red]
  ]
  signs.forEach(([s,sub,tint],i)=>tile('plaque'+i,i%2*512,1408+Math.floor(i/2)*128,512,128,()=>{
    rect(0,0,512,128,tint)
    frame(8,8,496,112,gilt,2.5)
    for(const x of [19,493])for(const y of [18,110])point(x,y,ivory)
    word(s,256,51,61,455,ivory,i%2?'Arial':'Georgia')
    print(sub,256,98,19,366,gilt)
    rect(48,95,25,2,gilt);rect(439,95,25,2,gilt)
  }))
  tile('shipmark',512,1280,512,128,()=>{
    rect(0,0,512,128,blue)
    frame(5,5,502,118,gilt,4)
    word('S. S.   L U N A',256,53,65,435,ivory)
    print('S A N    F R A N C I S C O',256,100,18,285,gilt)
  })
  tile('placard',512,1920,512,128,()=>{
    rect(0,0,512,128,'#d9c492')
    frame(6,6,500,116,ink,4)
    print('FIRST   CLASS   SALOON',256,41,39,445,ink)
    word('Refreshments    •    Music',256,89,29,394,red)
  })
}

export function warehouseSign(b){
  if(b.kind==='arch')return null
  if(b.kind==='kiosk'&&b.z>0)return 1
  if(b.kind!=='wharf')return null
  if(b.x>40)return b.z<-16?7:2
  if(b.x>25)return 3
  if(b.x>12&&b.z>-37)return 6
  if(b.z<-40&&b.x<0)return 4
  if(b.x<-43)return 5
  if(b.z>0&&b.x>-17)return 4
  return null
}
