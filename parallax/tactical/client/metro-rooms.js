import { droplets,taxiGlass } from './seattle/taxi-glass.js'
import * as T from 'three'

// Painted interior light cards are projected onto virtual rooms by the window
// shader. Back walls, desks and blinds have independent height and depth cues.
export function interior(index, c, rand, rect, circle) {
  const wall=['#ab754c','#405363','#925843','#785b46','#496374','#876652','#3b5362','#6a726d'][index]
  const lit=['#ffdc9f','#81d9e2','#ffc389','#e7b26e','#b9f4ed','#ffc493','#c5dde9','#ffda9e'][index]
  const dark='#121b25'
  const fade=(x,y,r,color)=>{
    const grad=c.createRadialGradient(x,y,1,x,y,r)
    grad.addColorStop(0,color)
    grad.addColorStop(1,'rgba(0,0,0,0)')
    rect(x-r,y-r,2*r,2*r,grad)
  }
  const graded=c.createLinearGradient(0,0,0,512)
  graded.addColorStop(0,'#101d2d')
  graded.addColorStop(.22,wall)
  graded.addColorStop(.76,'#323a41')
  graded.addColorStop(1,'#16212e')
  rect(0,0,512,512,graded)
  for(let k=0;k<7;k++){
    rect(76*k,0,8,512,'rgba(0,0,13,.25)')
    rect(76*k+9,5,2,505,'rgba(216,228,227,.10)')
  }
  const plant=(x,y,k)=>{
    c.save()
    c.translate(x,y)
    c.scale(k,k)
    rect(-24,-37,48,37,'#1b2631')
    for(let j=0;j<19;j++){
      const dx=(rand()-.5)*118,dy=-44-rand()*89
      c.beginPath()
      c.moveTo(0,-30)
      c.quadraticCurveTo(0,dy,dx,dy+10)
      c.quadraticCurveTo(dx*.09,dy+19,0,-30)
      c.fillStyle=['#253c37','#4c5844','#1d3433','#465045'][j%4]
      c.fill()
    }
    c.restore()
  }
  if(index===0||index===3){
    // Low bottle displays around a central brass-framed window.
    for(let row=0;row<4;row++){
      const y=131+row*66
      rect(14,y,486,61,'#192535')
      rect(17,y+2,479,2,lit)
      rect(17,y+57,479,5,'#6d5b42')
      for(let k=0;k<24;k++){
        const x=19+k*20,h=10+rand()*29
        const shade=['#754d2d','#955334','#39434b','#225250','#c4965c'][Math.floor(rand()*5)]
        rect(x,y+55-h,12,h,shade)
        rect(x+3,y+48-h,6,9,shade)
        rect(x+5,y+47-h,3,h*.52,'rgba(255,240,164,.45)')
        rect(x+1,y+45,10,5,lit)
      }
      for(const k of [13,171,333,495])rect(k,y,6,62,dark)
    }
    if(index===3){
      rect(12,47,309,325,'#223644')
      for(let i=0;i<20;i++)rect(22+i*15,54,5,316,'#78573c')
      plant(143,395,1.67)
    }
  }else if(index===1){
    for(let i=0;i<3;i++){
      const x=14+166*i
      rect(x,118,152,151,dark)
      for(let row=0;row<15;row++)rect(x+13,128+row*9,52+rand()*75,row%4===0?5:2,row%4?lit:'#d47a4d')
    }
    for(let i=0;i<2;i++){
      rect(44+i*265,294,97,52,'#182834')
      rect(50+i*265,300,85,37,'#3f7787')
      rect(89+i*265,345,7,23,dark)
    }
    plant(213,386,1.1)
  }else if(index===2){
    rect(17,84,478,258,'#2a3543')
    for(let j=0;j<37;j++)rect(19+13*j,87,4,253,'#67483a')
    circle(280,192,92,'#ce7f46')
    for(let j=0;j<8;j++)rect(177,194+11*j,202,3+j*.5,'#293441')
    for(const x of [96,374]){
      rect(x,56,3,121,dark)
      circle(x+1,181,26,'#da7d43')
      circle(x+1,184,20,lit)
      fade(x,186,69,'rgba(255,154,71,.4)')
    }
  }else{
    rect(20,87,463,267,'#253442')
    for(let i=0;i<4;i++){
      const x=24+i*115
      rect(x,91,104,258,wall)
      for(let p=0;p<13;p++){
        rect(x+3,94+13*p,98,3+rand()*4,'rgba(8,23,32,.36)')
        rect(x+3,96+13*p,95,1,'rgba(220,225,222,.32)')
      }
    }
    if(index!==6)for(let j=0;j<(index===7?2:4);j++){
      const x=(index===7?103:21)+j*125,y=310+rand()*21
      rect(x,y-46,84,57,dark)
      rect(x+3,y-43,79,48,index===5?'#58605a':'#376176')
      rect(x+39,y+11,6,20,dark)
      rect(x+25,y+28,35,5,dark)
      if(index!==7){
        rect(x-4,y+9,59,85,'#151f26')
        circle(x+25,y+8,25,'#151f26')
      }
    }
    if(index===5||index===6) plant(index===5?98:369,398,1.96)
    if(index===6)for(const k of [83,260]){
      rect(k,109,153,149,'#262f3a')
      rect(k+9,118,135,131,'#415059')
      for(let v=0;v<20;v++)rect(k+17+rand()*110,153+rand()*52,rand()*24,rand()*35,'rgba(201,195,170,.16)')
    }
  }
  rect(0,366,512,27,'#202c36')
  rect(0,369,512,4,lit)
  rect(0,394,512,118,'#111c23')
  for(let i=0;i<32;i++)rect(16*i+3,398,7,105,index<4?'#42362f':'#202931')
  if(index!==2&&index!==3&&index!==6)plant(462,375,.9)
  for(let i=0;i<3;i++){
    const x=86+i*172
    rect(x-65,54,125,6,lit)
    fade(x,53,134,index%2?'rgba(217,238,249,.28)':'rgba(248,181,121,.41)')
  }
  // Varied interior exposure keeps the upper decks from reading as screens.
  if(index>3)rect(0,0,512,512,'rgba(8,16,25,.16)')
  if(index===7){
    for(let x=0;x<512;x+=28)rect(x,21,7,463,'rgba(15,26,31,.67)')
  }
  const shade=c.createLinearGradient(0,0,512,0)
  shade.addColorStop(0,'rgba(2,7,13,.76)')
  shade.addColorStop(.25,'rgba(2,7,13,.04)')
  shade.addColorStop(.82,'rgba(2,7,13,.04)')
  shade.addColorStop(1,'rgba(2,7,13,.69)')
  rect(0,0,512,512,shade)
}

// A tiny surrounding radiance strip supplies distorted street reflections.
// The actual asphalt mirror is a separate world-space render in the deck pass.
function streetRadiance(rand,seattle){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const c=canvas.getContext('2d')
  const sky=c.createLinearGradient(0,0,0,256)
  sky.addColorStop(0,'#8794ae');sky.addColorStop(.48,'#869bb2')
  sky.addColorStop(1,'#28394a')
  c.fillStyle=sky;c.fillRect(0,0,1024,256)
  for(let pass=0;pass<2;pass++)for(let x=-2;x<1024;){
    const w=18+Math.floor(rand()*67),h=pass===1?113+rand()*33:28+rand()*82
    c.fillStyle=pass===1?'#243448':'#485567'
    c.fillRect(x,h,w,255-h)
    for(let y=h+4;y<245;y+=7)for(let u=x+2;u<x+w-3;u+=6){
      c.fillStyle=rand()<.14?'#b8a592':'#39506a'
      c.fillRect(u,y,4,3)
    }
    c.fillStyle=rand()<.4?'#d09a75':'#6686a5'
    c.fillRect(x+1,h+1,w-2,rand()*2.7)
    if(pass===1&&rand()<.7) {
      c.fillStyle=['#d79771','#f06345','#89d9da','#b7e1fa'][Math.floor(rand()*4)]
      c.fillRect(x+4,h+6,4+rand()*12,12+rand()*29)
    }
    x+=w+rand()*9
  }
  // Contact wires, awnings and an overhead rail give sloping glass a skyline.
  if(seattle)for(let i=0;i<11;i++){
    c.beginPath()
    c.moveTo(0,36+i*6.23)
    c.bezierCurveTo(257,17+i*4.47,654,119-i*6.63,1024,36+i*6.23)
    c.strokeStyle=i%4?'rgba(29,43,62,.59)':'rgba(25,34,47,.83)'
    c.lineWidth=i%4?.89:3.48
    c.stroke()
  }
  if(seattle)for(let i=0;i<8;i++){
    const x=12+i*127
    c.fillStyle='#46586b';c.fillRect(x,12+i*2,8,66)
    c.fillStyle='#f2bea1';c.fillRect(x+1,39+i*2,6,3)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=T.RepeatWrapping
  return tex
}

export function setGlassShader(glass,rand,cab=null,clock=null) {
  const hasCab=Boolean(cab&&clock)
  const street=streetRadiance(rand,hasCab)
  glass.customProgramCacheKey=()=>hasCab?'Pike glass':'Bay glass'
  glass.addEventListener('dispose',()=>street.dispose())
  glass.onBeforeCompile=shader=>{
    shader.uniforms.streetStrip={value:street}
    if(hasCab){
      shader.uniforms.cabCard={value:cab}
      shader.uniforms.glassTime=clock
    }
    shader.vertexShader='varying vec3 wallN; varying vec3 eyeDir;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wallN = normalize(mat3(modelMatrix)*normal);
      eyeDir = cameraPosition - (modelMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader=(hasCab?droplets:'')+'uniform sampler2D streetStrip; varying vec3 wallN; varying vec3 eyeDir;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 V = normalize(eyeDir);
      vec3 N = normalize(wallN);
      vec3 reflected = reflect(-V,N);
      float angle = clamp(dot(V,N),.0,1.);
      vec2 dir = -vec2(dot(V,vec3(N.z,0.,-N.x)),V.y) / max(.13,angle);
      vec2 tile = floor(abs(vMapUv)*4.);
      vec2 local = fract(abs(vMapUv)*4.);
      vec2 shifted = (local-.5)*.81+.5+dir*.27;
      vec3 rear = texture2D(map,(tile+clamp(shifted,.014,.986))*.25).rgb;
      ${hasCab?`
      if(vMapUv.x>1.) {
        vec2 atlas=vec2(.5,0.)+(tile-vec2(4.,0.)+clamp(shifted,.018,.982))*vec2(.25,.5);
        rear=texture2D(cabCard,atlas).rgb;
      }`:''}
      // Ray-box distance from the front aperture to either the back wall or
      // a side. The side falloff follows the room, independent of camera yaw.
      vec2 reach = (.5-sign(dir)*(local-.5)) / max(abs(dir),vec2(.001));
      float depth = min(1.,min(reach.x,reach.y)/.33);
      float wall = smoothstep(.77,1.,depth);
      vec3 wood = vec3(.023,.031,.047)*(.65+depth);
      vec3 room = mix(wood,rear,wall);
      float vertical = clamp(reflected.y*.64+.53,.02,.978);
      vec2 probe = vec2(.5+atan(reflected.z,reflected.x)*.159155,vertical);
      // Tiny deflection, scaled down for windows seen across a street. The
      // previous ripple moved a single reflected light over an entire pane.
      float ripple = .00038*min(1.,4./max(1.,length(eyeDir)));
      probe += ripple*(sin(9.*local.yx)+.19*vec2(sin(local.x*91.),sin(local.x*53.)));
      vec3 street = texture2D(streetStrip,probe).rgb;
      float awning = 1.-.53*smoothstep(.77,.999,local.y);
      float rim = .55+.45*smoothstep(.0,.04,min(local.y,1.-local.y));
      float reflectivity = .33+.54*pow(1.-angle,2.3);
      float exposure = mix(1.31,.96,step(1.,tile.y));
      vec3 glazing = mix(room*exposure,street,reflectivity)*awning*rim;
      if (vMapUv.x<0.) {
        ${hasCab?taxiGlass:`
          vec3 dash = vec3(.012,.025,.04)+room*.12;
          glazing = mix(dash,street,.62+.24*pow(1.-angle,2.))*rim;
        `}
      }
      diffuseColor.rgb *= glazing;
    `)
  }
  return street
}
