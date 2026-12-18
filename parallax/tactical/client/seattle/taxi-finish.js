import * as T from 'three'
import { backrooms } from './backrooms.js'

// Project the upholstery behind the windshield. Deep tint keeps an empty
// driver's seat visible in silhouette as reflections move across the glass.
export function taxiAtlas(low,loc) {
  const canvas=document.createElement('canvas')
  canvas.height=low?512:1024
  canvas.width=canvas.height*2
  const c=canvas.getContext('2d'),scale=canvas.height/1024
  c.scale(scale,scale)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const ink='#171a1c',paper='#ffefd1',gold='#ffc538',coal='#0a141d',frost='#b4d8e8'
  function type(text,x,y,width,size,tint=ink){
    c.font='bold '+size+'px "Arial", sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=tint
    c.fillText(text,x,y,width)
  }
  function circle(x,y,r,color,weight=0){
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    if(weight){c.strokeStyle=color;c.lineWidth=weight;c.stroke()}
    else {c.fillStyle=color;c.fill()}
  }
  function edge(x,y,w,h,r,tint){
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    c.fillStyle=tint;c.fill()
  }
  function tile(key,x,y,w,h,tint,draw){
    const u=(x+2)/2048,v=1-(y+2)/1024,r=(x+w-2)/2048,b=1-(y+h-2)/1024
    loc[key]=[u,b,r,b,r,v,u,v]
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    rect(0,0,w,h,tint)
    draw()
    c.restore()
  }
  const seat=(x,y,s)=>{
    c.save()
    c.translate(x,y)
    c.scale(s,s)
    for(const dx of [-34,34])rect(dx-3,-94,6,146,'#7a8286')
    edge(-82,-136,164,113,36,coal)
    edge(-75,-132,146,98,32,'#203040')
    edge(-69,-126,137,91,29,'#111c26')
    edge(-121,0,242,254,61,'#35414a')
    edge(-117,4,234,253,58,'#111f28')
    for(let i=0;i<8;i++)rect(-64+i*18,24,8,201,'#243039')
    c.restore()
  }
  tile('windscreen',0,0,1024,384,coal,()=>{
    edge(83,42,858,254,41,'#5b7680')
    edge(278,62,465,188,24,'#8c9186')
    for(const x of [133,196,817,881])rect(x,18,21,251,coal)
    for(let i=0;i<14;i++)rect(279,82+i*12,451,2,'#526470')
    seat(350,243,.62);seat(652,243,.62)
    seat(207,245,1.145);seat(813,245,1.145)
    rect(0,312,1024,72,coal)
    circle(791,368,122,'#687787',14)
    circle(791,371,122,'#0e1018',19)
    edge(699,348,186,84,31,'#111822')
    rect(448,276,82,48,'#121822')
    rect(452,281,74,34,'#2a564a')
    type('17.40',485,299,55,22,'#acf7bf')
    rect(502,0,20,62,coal)
    edge(449,38,142,42,15,coal)
    edge(455,45,130,27,11,'#435969')
    rect(518,74,2,76,'#6c7575')
    edge(507,143,26,42,6,'#c1903e')
  })
  tile('sideGlass',0,384,1024,256,coal,()=>{
    edge(35,30,958,175,27,'#59737f')
    for(const dx of [110,354,582,798])rect(dx,0,28,233,coal)
    for(const dx of [113,373,625,876])seat(dx,178,.808)
    rect(0,226,1024,30,'#263b46')
  })
  tile('taxi',0,640,512,128,gold,()=>{
    type('T A X I',256,70,283,111)
    for(const dx of [6,422])for(let x=0;x<4;x++)for(let y=0;y<4;y++){
      if((x+y)%2===0)rect(dx+x*20,24+y*20,20,20,ink)
    }
  })
  tile('soundTaxi',512,640,512,128,'#202425',()=>{
    type('SOUND TAXI',255,54,451,81,gold)
    type('S E A T T L E   •   K I N G   C O U N T Y',255,105,440,19,paper)
  })
  tile('cabTag',0,768,256,128,'#ffe8b6',()=>{
    rect(3,4,250,27,'#173633')
    type('CITY OF SEATTLE',128,19,212,23,paper)
    type('017',128,70,136,73)
    type('T A X I C A B',128,111,152,16)
  })
  tile('access',256,768,128,128,'#156596',()=>{
    circle(59,78,30,paper,7)
    circle(60,65,27,'#156596')
    circle(46,22,11,paper)
    rect(43,33,10,43,paper)
    rect(49,43,29,9,paper)
    rect(49,66,41,9,paper)
    c.save();c.translate(81,70);c.rotate(-.36)
    rect(0,0,10,35,paper);rect(0,30,20,7,paper);c.restore()
  })
  tile('checks',384,768,320,128,gold,()=>{
    for(let x=0;x<20;x++)for(let y=0;y<2;y++)if((x+y)%2===0)rect(x*16,y*64,16,64,ink)
  })
  tile('welcome',704,768,320,128,paper,()=>{
    rect(5,5,310,118,'#952c1c')
    type('OPEN',160,48,272,69,paper)
    type('W A L K   I N S   W E L C O M E',160,98,282,19,paper)
  })
  tile('fleet',0,896,512,128,ink,()=>{
    type('017',94,69,146,108,gold)
    rect(180,18,3,92,'#866f4c')
    type('SOUND TAXI',347,51,272,52,paper)
    type('SEATTLE   •   SEA-TAC',347,94,265,21,frost)
  })
  tile('tailPlate',512,896,512,128,ink,()=>{
    for(let j=0;j<23;j++){
      rect(2+j*22,9,17,108,'#3e535e')
      for(let k=0;k<8;k++)rect(2+j*22,9+13*k,17,6,'#12181a')
    }
  })
  backrooms(c,loc)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.name='Seattle / market interiors and taxi livery'
  texture.anisotropy=low?1:4
  return texture
}

export function taxiFinishes(onGlass,atlas,finish,grain,low) {
  const fares=new T.MeshBasicMaterial({map:atlas,vertexColors:true})
  const coach=new T.MeshStandardMaterial({
    vertexColors:true,map:finish,roughness:.378,metalness:.28,roughnessMap:grain,
    bumpMap:low?null:grain,bumpScale:.002
  })
  coach.onBeforeCompile=p=>{
    p.uniforms.cabSky={value:onGlass}
    p.fragmentShader='uniform sampler2D cabSky;\n'+p.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 I = normalize(-vViewPosition)*mat3(viewMatrix);
      vec3 N = normal*mat3(viewMatrix);
      vec3 R = reflect(I,N);
      float f=1.-clamp(dot(-I,N),0.,1.);
      vec2 probe=vec2(.5+atan(R.z,R.x)*.159155,.38+.49*R.y);
      vec3 cabReflection=textureLod(cabSky,probe,2.03).rgb;
      vec3 coatP=cameraPosition-vViewPosition*mat3(viewMatrix);
      float height=coatP.y;
      float clean=smoothstep(.29,.84,height);
      outgoingLight*=.61+.39*clean;
      outgoingLight+=cabReflection*(.171+.385*pow(f,3.))*(.37+.63*clean);
      #include <opaque_fragment>
    `)
  }
  return {fares,coach}
}
