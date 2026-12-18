import { castings } from './bay-powell/foundry.js'
import { archive } from './bay-archive.js'
import * as T from 'three'
import { seeded } from './bay-surfaces.js'

const paper='#f4e4bf', ink='#222c31', gilt='#bf9347', fire='#c14827', teal='#21615b'
const marine='#273f4a',white='#fff2cc',red='#842f20'

// Town-specific lettering, window vinyl, ticket stubs and old shipping
// documents. Alpha-tested cuts allow the signs to cast crisp silhouettes.
export function printShop(uv,low){
  const rand=seeded(789055),canvas=document.createElement('canvas')
  canvas.width=low?512:1024
  canvas.height=canvas.width*3
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  function tile(key,x,y,w,h,paint){
    c.save()
    c.translate(x,y)
    c.beginPath()
    c.rect(0,0,w,h)
    c.clip()
    paint()
    // Break up printed ink and unbleached stock. source-atop preserves
    // cutouts where an emblem or lettering meets the shop glass.
    c.globalCompositeOperation='source-atop'
    for(let k=0;k<w*h/27;k++)rect(rand()*w,rand()*h,rand()*3,.8,rand()>.63?'#fff8d65c':'#290a113d')
    c.restore()
    const l=(x+1)/1024,r=(x+w-1)/1024,b=1-(y+h-1)/3072,t=1-(y+1)/3072
    uv[key]=[l,b,r,b,r,t,l,t]
  }
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function frame(x,y,w,h,color,d=2){
    c.strokeStyle=color
    c.lineWidth=d
    c.strokeRect(x,y,w,h)
  }
  function disc(x,y,r,color,d=0){
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    if(d){c.strokeStyle=color;c.lineWidth=d;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function word(text,x,y,size,w,color,font='Georgia',align='center'){
    c.font='bold '+size+'px '+font
    c.textAlign=align==='left'?'left':'center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(text,x,y,w)
  }
  const print=(s,x,y,t,w,color)=>word(s,x,y,t,w,color,'Arial')
  const point=(x,y,color)=>{disc(x,y,3,color);rect(x-2,y-.5,4,1,'#22161d')}
  tile('port',0,0,1024,256,()=>{
    // Painted enamel over a steel fan. The lower corners are chamfered.
    const arc=(start,r,color)=>{
      c.beginPath()
      c.moveTo(4,226); c.lineTo(4,101+start); c.lineTo(313,101+start)
      c.quadraticCurveTo(512,9+start,711,101+start)
      c.lineTo(1020,101+start); c.lineTo(1020,226)
      c.lineTo(997,249-start); c.lineTo(27,249-start); c.closePath()
      if(r){c.strokeStyle=color;c.lineWidth=r;c.stroke()}
      else{c.fillStyle=color;c.fill()}
    }
    arc(0,0,marine)
    arc(5,5,gilt)
    for(let k=-11;k<=11;k++){
      const a=k*Math.PI/44
      c.save();c.translate(512,109);c.rotate(a)
      rect(-1,-47,2,46,gilt)
      c.restore()
    }
    disc(512,106,36,marine)
    disc(512,106,32,paper,2.5)
    print('43',512,107,35,49,white)
    for(const x of [240,784])for(let j=0;j<3;j++)rect(x-205,117+j*5,410,1.7,gilt)
    print('P O R T    O F    S A N   F R A N C I S C O',512,190,67,947,gilt)
    print('P O R T    O F    S A N   F R A N C I S C O',511,187,67,947,white)
    for(const x of [16,1008])for(const y of [119,219])point(x,y,paper)
  })
  tile('lp',0,256,256,256,()=>{
    disc(128,128,125,'#141516')
    for(let i=46;i<123;i+=4)disc(128,128,i,i%3?'#3c413e':'#655c53',2)
    disc(128,128,42,fire)
    disc(128,128,37,white,2)
    disc(128,128,6,ink)
    print('BLACKBIRD',128,110,12,54,white)
    print('33 RPM',128,146,8,42,white)
    print('STEREO',128,153,5,42,white)
  })
  tile('gig',256,256,256,256,()=>{
    rect(0,0,256,256,paper)
    rect(8,8,240,206,fire)
    for(let i=0;i<8;i++){
      c.save()
      c.translate(128+(i-4)*5,132)
      c.rotate(.5)
      disc(0,-(i-4)*6,60-i*2,ink,5)
      c.restore()
    }
    disc(128,133,16,gilt)
    print('MIDNIGHT JAZZ',128,33,32,219,paper)
    print('LIVE AT THE LUNA',128,63,17,215,paper)
    print('FRI  /  NOV 08    9PM',128,233,17,207,ink)
  })
  tile('timetable',512,256,256,256,()=>{
    rect(0,0,256,256,paper)
    rect(0,0,256,47,marine)
    print('DEPARTURES',128,25,25,220,white)
    const names=['Sausalito','Oakland','Angel Island','Alameda','Tiburon','Vallejo']
    names.forEach((s,i)=>{
      const y=73+28*i
      if(i%2)rect(0,y-13,256,27,'#e7ccaa')
      word(s,13,y,19,122,ink,'Georgia','left')
      print('1'+(i+1)+':'+['10','15','25','42','44','50'][i],171,y,17,43,ink)
      rect(207,y-10,34,20,i===4?red:teal)
      print('G'+(i%3+1),224,y+1,14,27,white)
    })
    frame(4,4,248,248,ink,3)
  })
  tile('roast',768,256,256,256,()=>{
    disc(128,128,123,teal)
    disc(128,128,116,paper,5)
    disc(128,128,105,gilt,2)
    word('COFFEE',128,69,40,155,paper)
    disc(177,137,24,paper,11)
    rect(78,109,99,46,paper)
    disc(127.5,151,49.5,paper)
    rect(67,179,122,25,teal)
    rect(58,181,140,6,paper)
    rect(84,118,86,4,gilt)
    print('24 HRS',128,205,19,110,paper)
  })
  tile('manifest',0,512,256,256,()=>{
    rect(0,0,256,256,'#d3ba90')
    frame(8,7,240,242,ink)
    word('BAY LINES',128,38,31,211,ink)
    print('BILL OF LADING',128,64,14,180,ink)
    print('NO.     10089     /     SF • CA',128,91,15,211,red)
    for(let j=0;j<6;j++)rect(16,78+j*27,224,1,ink)
    for(let j=0;j<22;j++)rect(22,113+j*4,rand()*112+65,1.4,'#51483c')
    word('S.S. Luna',127,217,21,204,ink)
    c.save()
    c.translate(140,151)
    c.rotate(-.27)
    rect(-102,-32,204,64,'#e6ceae')
    frame(-100,-30,200,60,red,4)
    print('OCT  03   1926',0,3,31,188,red)
    c.restore()
  })
  tile('plate1926',256,512,256,256,()=>{
    rect(0,0,256,256,'#bc914d')
    frame(8,8,240,240,ink,2)
    for(const x of [19,237])for(const y of [19,237])point(x,y,white)
    word('S.S. LUNA',128,52,31,193,ink)
    print('SAN  FRANCISCO',128,78,14,201,ink)
    rect(37,93,182,1,ink)
    rect(72,140,110,8,ink)
    rect(83,126,84,13,ink)
    rect(116,105,12,19,ink)
    for(let j=0;j<8;j++)rect(85+j*10,129,7,6,gilt)
    for(let y=149;y<163;y++)rect(54+(y-149),y,148-2*(y-149),1,ink)
    word('SHIP’S  BELL',128,185,25,191,ink)
    print('1904   •   1926',128,222,21,185,ink)
  })
  tile('menu',512,512,256,256,()=>{
    rect(0,0,256,256,'#182a29')
    frame(5,5,246,246,paper)
    word('TODAY',128,41,31,175,paper)
    rect(25,63,206,1,paper)
    const menu=['Sourdough','Olive boule','Espresso','Flat white','Earl Grey']
    menu.forEach((s,i)=>{
      const y=89+30*i
      word(s,26,y,19,137,paper,'Georgia','left')
      print(['6.50','7.00','3.50','4.25','3.00'][i],197,y,18,58,paper)
    })
    for(let i=0;i<900;i++)rect(rand()*256,rand()*256,rand()*5,.54,'#bdbbb945')
  })
  tile('log',768,512,256,256,()=>{
    rect(0,0,256,256,'#dbc7a3')
    for(let i=0;i<22;i++)rect(0,39+i*10,256,.7,'#8a8778')
    rect(26,0,1,256,'#cb7f73')
    word('VOYAGE   17',128,19,20,188,ink)
    for(let i=0;i<3;i++) {
      const x=37+i*65,y=[92,82,111][i]
      frame(x,y,64,205-y,ink)
      for(let k=0;k<6;k++)rect(x,137-k*7,64,.8,ink)
      rect(x-2,y,68,4,ink)
      for(let p=0;p<3;p++)frame(x+8+p*17,y+16,12,19,ink,1.7)
      frame(x+15,150,32,46,ink)
    }
  })
  ;[
    ['ticket','TICKETS','BAY   LINES',marine],['baggage','BAGGAGE','RECEIVING',teal],
    ['house','OPEN','7 AM  TO  8 PM',red],['rooms','ROOMS','VACANCY',teal],
    ['burst','FRESH','DAILY   •   LOCAL',red],['pier','BERTH  43','FERRY    SLIP',ink],
    ['fragile','FRAGILE','HANDLE  WITH  CARE',red],['volts','DANGER','HIGH  VOLTAGE',ink]
  ].forEach(([key,main,detail,color],i)=>tile(key,(i%4)*256,768+Math.floor(i/4)*128,256,128,()=>{
    rect(0,0,256,128,color)
    frame(6,6,244,116,paper,3)
    print(main,128,49,44,216,white)
    print(detail,128,94,20,212,paper)
  }))
  archive({c,tile,rect,frame,disc,print,point,word})
  castings({c,tile,rect,frame,disc,print})
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  return new T.MeshStandardMaterial({
    map,vertexColors:true,alphaTest:.39,roughness:.72,emissiveMap:map,
    emissive:new T.Color(.122,.094,.067)
  })
}
