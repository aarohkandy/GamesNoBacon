import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const cream='#ffdfaa', gold='#ffc258', red='#b6331c', ink='#211817', pine='#19372f', navy='#131d2c', ice='#a0f5ff'
const serif='Georgia, Times, serif'

// One print sheet for the shops on King. Each bakery slip, record sleeve,
// playbill and address uses the same ink, with wear registered in local UV.
export function silk(loc,low,clock) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?1024:2048
  const g=canvas.getContext('2d'),rand=seeded(4731)
  g.scale(canvas.width/2048,canvas.width/2048)
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  function disc(x,y,r,c){
    g.fillStyle=c
    g.beginPath()
    g.arc(x,y,r,0,Math.PI*2)
    g.fill()
  }
  function text(str,x,y,size,w,c=cream,font='Arial, sans-serif'){
    g.fillStyle=c
    g.font='bold '+size+'px '+font
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText(str,x,y,w)
  }
  function panel(name,x,y,w,h,fill,draw) {
    const a=(x+2)/2048,b=1-(y+h-2)/2048,c=(x+w-2)/2048,d=1-(y+2)/2048
    loc[name]=[a,b,c,b,c,d,a,d]
    g.save()
    g.translate(x,y)
    g.beginPath();g.rect(0,0,w,h);g.clip()
    rect(0,0,w,h,fill)
    draw()
    for(let i=0;i<w*h/78;i++){
      g.globalAlpha=rand()*.21
      rect(w*rand(),h*rand(),rand()*6,rand()*(i%26===0?54:2),i%4?ink:cream)
    }
    g.restore()
  }
  function glow(str,x,y,size,w,c=cream,font='Arial, sans-serif'){
    g.save()
    g.shadowColor=c
    g.shadowBlur=22
    text(str,x,y,size,w,c,font)
    g.shadowBlur=6
    text(str,x,y,size,w,c,font)
    g.restore()
  }
  function banner(key,x,y,color,heading,sub,inkColor){
    panel(key,x,y,1024,192,color,()=>{
      for(const v of [7,182])rect(9,v,1006,3,inkColor)
      text(heading,512,80,100,942,inkColor,serif)
      text(sub,512,149,27,839,inkColor)
    })
  }
  banner('noodles',0,0,'#872818','こがね食堂','K O G A N E      /      N O O D L E S      A N D      T E A',cream)
  banner('vinyl',1024,0,pine,'WAX  &  CEDAR','R E C O R D S     ·     C O F F E E     ·     L I V E     S E T S',cream)
  banner('inn',0,192,'#322019','HOTEL HINOKI','S O U T H     M A I N     S T R E E T      /      1 9 1 2',gold)
  banner('laundry',1024,192,'#193047','Maynard Laundry','S E L F      S E R V I C E       /      O P E N      2 4      H R S',ice)
  banner('cinema',0,384,'#090e19','K U M O','T H E A T R E       /       J A P A N T O W N', '#ff9081')
  banner('station',1024,384,'#12374a','East Station','W E S T L A K E    ·    E L L I O T T    B A Y    ·    C E N T E R',cream)
  panel('arch',0,576,768,224,pine,()=>{
    for(const y of [5,21,199,215])rect(5,y,758,4,gold)
    for(const x of [5,21,743,759])rect(x,5,4,214,gold)
    for(const x of [59,709])disc(x,110,18,gold)
    text('西  雅  圖   華  埠',384,93,109,555,gold,serif)
    text('C H I N A T O W N',384,166,32,504,cream)
  })
  for(const [i,str] of ['S King St','Maynard Ave S','Kobe Terrace ↑','日本町   Japantown'].entries()){
    panel('block'+i,768+i%2*640,576+Math.floor(i/2)*112,640,112,pine,()=>{
      text(str,318,58,72,588,'#ffffdb')
      rect(2,3,635,3,cream);rect(2,106,635,3,cream)
    })
  }
  panel('menu',0,800,384,480,'#341a11',()=>{
    text('LATE MENU',192,52,52,340,gold,serif)
    rect(18,91,349,3,gold)
    for(const [i,[item,cost]] of [['Shoyu','13'],['Miso','14'],['Spicy sesame','15'],['Gyoza','7'],['Green tea','3']].entries()){
      text(item,141,137+i*60,30,246)
      text('$'+cost,308,137+i*60,28,70)
    }
    text('夜  食',192,432,45,301,gold,serif)
  })
  panel('playbill',384,800,384,480,'#53232e',()=>{
    disc(162,155,124,'#f27053')
    for(let j=0;j<9;j++)for(let x=0;x<384;x++){
      const y=175+j*19+41*Math.sin(x*.013+j*.5)+9*Math.sin(x*.003+j*1.24)+rand()*5
      rect(x,y,1,480-y,['#eb804e','#b35435','#852830','#632330','#3d2931','#2e2128','#221e27','#221c27','#171318'][j])
    }
    text('SOUND',191,327,80,331,cream,serif)
    text('AT  SEA',191,407,82,329,cream,serif)
    text('D O U B L E    F E A T U R E',191,460,16,322,gold)
  })
  panel('bulbs',768,800,640,212,'#130b12',()=>{
    glow('いらっしゃいませ',320,105,97,581,'#ff7a45',serif)
  })
  panel('onair',1408,800,640,212,'#070b19',()=>{
    glow('OPEN',320,108,152,575,'#fd8273')
    for(const y of [16,192])rect(23,y,594,5,ice)
  })
  panel('now',768,1012,1280,268,'#e8d8b5',()=>{
    text('SOUND AT SEA',640,85,105,1198,ink)
    text('7 PM    /    9 PM    /    MIDNIGHT',640,199,73,1168,red)
  })
  for(let i=0;i<12;i++){
    const colors=[ice,'#da802f',cream,red,'#bd8dad','#294a69','#679b86',gold,'#cc5036',navy,'#7862aa',pine]
    const base=colors[i],a=colors[(i+4)%12],b=colors[(i+3)%12]
    panel('record'+i,i%6*256,1280+Math.floor(i/6)*256,256,256,base,()=>{
      const title=['EMBER','WILLOW','PIER 57','TIDE','KOBE','NOV. 23','ISLAND','Bloom','Lens','MARA','CLOUD','III'][i]
      for(let j=0;j<6;j++){
        const v=26+j*37
        if(i%3===0)disc(126,127,123-j*19,j%2?base:a)
        else if(i%2===0)rect(v,70+Math.sin(j)*43,27,246,j%2?a:b)
        else disc(v,119+Math.sin(i+j)*78,43,j%2?a:b)
      }
      text(title,121,i%2?217:43,51,217,[cream,navy,'#fff2df'][i%3],serif)
    })
  }
  panel('drum',1536,1280,512,512,'#dadecd',()=>{
    for(const [r,c] of [[251,'#101b28'],[241,'#83949a'],[234,'#d6dacd'],[217,'#1c2d37'],[202,'#607887'],[188,'#202f41']])disc(256,256,r,c)
    for(let i=0;i<26;i++) {
      const a=rand()*Math.PI,r=rand()*121
      disc(256+r*Math.cos(a),268+r*Math.sin(a),29+rand()*32,['#b1c8cc','#5b8289','#283e4e','#b54e3c','#9c9068'][i%5])
    }
    g.lineWidth=17
    g.strokeStyle='#afbfc3'
    g.beginPath();g.arc(256,256,167,3.19,4.46);g.stroke()
    for(let i=0;i<270;i++){
      const a=rand()*Math.PI,r=rand()*149
      disc(256+r*Math.cos(a),268+r*Math.sin(a),1+rand()*4,'#e5f5ef')
    }
  })
  panel('mural',0,1792,1536,256,'#bd5738',()=>{
    disc(613,84,72,gold)
    for(let i=0;i<7;i++)for(let x=0;x<1536;x++){
      const y=131+i*14+22*Math.sin(.012*x+i*.57)+9*Math.sin(x*.03+i*.47)+4*Math.sin(x*.16+i*.95)
      rect(x,y,1,256-y,['#faad54','#ee8e3f','#503339','#42383b','#253548','#172637','#0c1524'][i])
    }
    for(let j=0;j<86;j++){
      const x=rand()*1536,y=122+97*rand()
      if(x>535&&x<762)continue
      const size=.45+1.45*rand()
      const color=j%2?'#13202b':'#202c31'
      g.beginPath();g.moveTo(x,y-89*size)
      for(let k=1;k<=7;k++){
        g.lineTo(x+k*2.5*size,y+(k*13-89)*size)
        g.lineTo(x+k*1.6*size,y+(k*12-89)*size)
      }
      g.lineTo(x-14*size,y)
      for(let k=7;k>=1;k--){
        g.lineTo(x-k*2.5*size,y+(k*13-89)*size)
        g.lineTo(x-k*1.5*size,y+(k*13-89)*size)
      }
      g.fillStyle=color;g.fill()
    }
  })
  panel('late',1536,1792,512,256,'#381921',()=>{
    text('MARA VALE',256,67,74,466,cream,serif)
    text('VIOLIN     /     LIVE',256,147,43,402,gold)
    text('11.17   ·   NIGHT MARKET',256,210,34,432,cream)
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  const material=new T.MeshBasicMaterial({map,vertexColors:true})
  material.onBeforeCompile=p=>{
    p.uniforms.washCycle=clock
    p.fragmentShader='uniform float washCycle;\n'+p.fragmentShader.replace('#include <map_fragment>',`
      vec2 roll=vMapUv-vec2(.875,.25);
      float d=length(roll);
      float spin=washCycle*2.77;
      float c=cos(spin),s=sin(spin);
      roll=mix(mat2(c,-s,s,c)*roll,roll,smoothstep(.082,.088,d));
      diffuseColor*=texture2D(map,vec2(.875,.25)+roll);
    `)
  }
  return material
}
