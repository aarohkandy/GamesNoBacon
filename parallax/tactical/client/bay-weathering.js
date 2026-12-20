import { dockPaint } from './bay-west/docks.js'
import * as T from 'three'
import { harbor, vessel, railings } from '../shared/bay-explore.js'
import { seeded } from './bay-surfaces.js'

export function albedo(name,low){
  const map=new T.TextureLoader().load('/bay/'+name+'_diff_1k.jpg')
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:5
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Salt spray, shoe traffic, bollards and paint wear live in the same
// metre-aligned field across the segmented pontoons and lower saloon.
function landingWear(low){
  const canvas=document.createElement('canvas')
  const n=low?1024:2048, r=seeded(44729)
  canvas.width=canvas.height=n
  const c=canvas.getContext('2d')
  c.scale(n/104,n/104)
  c.translate(52,136)
  function rect(x,z,w,d,color){
    c.fillStyle=color
    c.fillRect(x,z,w,d)
  }
  function ring(x,z,size,color,d){
    c.strokeStyle=color
    c.lineWidth=d
    c.beginPath()
    c.arc(x,z,size,0,Math.PI*2)
    c.stroke()
  }
  function stencil(x,z,text,deg,color){
    c.save()
    c.translate(x,z)
    c.rotate(deg)
    c.font='900 1.75px Arial'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(text,0,0,8.9)
    c.restore()
  }
  const yellow='#db984997',white='#ebe3d49f'
  for(const x of [-43,0,42]){
    const name=x<0?'FISH HALL':x>0?'STORES':'FERRY'
    stencil(x,-56.7,name,0,white)
    for(let j=0;j<24;j++){
      rect(x-4.1+j*.344,-58.21,.19,.178,yellow)
      rect(x-4.1+j*.344,-55.3,.19,.178,yellow)
    }
    for(const s of [-1,1])for(let z=-53;z>-128;z-=2.65){
      if(!x&&z<-81)break
      rect(x+s*3.85,z-1.63,.088,1.54,yellow)
    }
  }
  for(const x of [-18,18]){
    stencil(x,-89.61,'BOARD',0,white)
    for(const s of [-1,1])rect(x+s*2.51,-102,.126,9.7,yellow)
    for(let k=0;k<11;k++){
      rect(x-2.61+k*.48,-91.6,.34,.22,white)
      rect(x-2.61+k*.48,-102.41,.34,.22,white)
    }
  }
  for(const x of [-29,30])stencil(x,-82.4,'GATE  43',Math.PI/2,white)
  for(const z of [-135,-129])for(let x=-51;x<51;x+=3.12)rect(x,z,1.83,.115,yellow)
  for(const b of [...harbor,...vessel,...railings]){
    if(b.y>.1||b.role==='lintel')continue
    const {x,z,w,d}=b
    if(b.role==='lighthouse'){
      for(let j=0;j<8;j++)ring(x,z,3.65+.14*j,'#21190f2d',.37)
      continue
    }
    for(const margin of [.56,.32,.19,.08,.04]){
      const opacity=margin>.3?'#17182016':'#18121824'
      rect(x-w/2-margin,z-d/2-margin,w+margin*2,d+margin*2,opacity)
    }
    if(b.role==='winch')ring(x,z,1.44,yellow,.18)
  }
  // The worn runner continues beneath the hanging lamps from bow to bar.
  rect(-12.73,-110.87,24.57,1.74,'#281714d4')
  rect(-12.65,-110.81,24.43,1.62,'#76261aeb')
  for(const z of [-110.72,-109.28])rect(-12.61,z,24.311,.075,'#d0a366d0')
  for(let x=-12.47;x<11.7;x+=.65){
    for(const s of [-1,1])rect(x,-110.07+s*.516,.156,.156,'#e5c88596')
    ring(x,-110,.24,'#be804f96',.05)
  }
  // Patches are aligned to the grain. Damp footprints and trolley marks
  // overlap at junctions, then wear cuts through the stencilled lettering.
  for(let i=0;i<5720;i++){
    const x=r()*104-52,z=r()*84-136
    rect(x,z,.27+r()*2.83,.04+r()*.137,r()>.5?'#f1d59f13':'#21151d1b')
  }
  for(let i=0;i<85;i++){
    const x=r()*103-51.5,z=r()*83-135.5
    ring(x,z,.19+r()*.18,'#1b19284d',.121)
  }
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<11644;i++)rect(r()*104-52,r()*84-136,.08+r()*.117,.044+r()*.116,'#0008')
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=low?2:6
  map.colorSpace=T.SRGBColorSpace
  return map
}

function saltStains(mat,coating,paint,west=null) {
  // The material owns the extra atlas so scene disposal also retires it
  // when a quality change replaces the whole district.
  const deck={dockStencil:{value:paint},westStencil:{value:west}}
  if(paint)Object.assign(mat,{uniforms:deck})
  mat.customProgramCacheKey=()=>('bay-salt-'+coating)
  mat.onBeforeCompile=shader=>{
    if(paint)Object.assign(shader.uniforms,deck)
    shader.vertexShader='varying vec4 bayPosition;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        bayPosition=vec4((modelMatrix*vec4(position,1.)).xyz,normal.y);
      `)
    const header='varying vec4 bayPosition;\n'+(paint?'uniform sampler2D dockStencil,westStencil;\n':'')
    const mark=`
       #include <map_fragment>
       if ((bayPosition.z<-51.99 || bayPosition.x<-52.) && abs(bayPosition.y)<.083 && bayPosition.w>.81) {
         vec2 p=vec2(bayPosition.x+52.,-bayPosition.z-32.)/104.;
         vec2 q=vec2(bayPosition.x+144.,56.-bayPosition.z)/vec2(96.,192.);
         vec4 layer=bayPosition.x<-52.?texture2D(westStencil,q):texture2D(dockStencil,p);
         float wear=clamp(diffuseColor.r*3.5+.43,.46,1.07);
         diffuseColor.rgb=mix(diffuseColor.rgb,layer.rgb*wear,layer.a);
       }
    `
    const weather=`
       vec3 grain=texture2D(map,vMapUv).rgb;
       float powder=dot(grain,vec3(.56,.34,.10));
       float tint=clamp(1.+1.27*(powder-.209),.52,1.19);
       float chip=smoothstep(.61,.84,grain.g/max(.02,grain.r));
       vec3 chalk=vec3(.47,.41,.33);
       vec3 base=mix(diffuseColor.rgb,chalk,chip*.41);
       diffuseColor.rgb=base*tint;
    `
    const metal=`
       float grit=texture2D(map,vMapUv).g;
       float patina=clamp(.821+1.64*grit,.48,1.217);
       diffuseColor.rgb*=patina;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.071,.043,.021),
         .29*(1.-smoothstep(.026,.067,grit)));
    `
    const fragment=paint?mark:coating==='enamel'?weather:metal
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <map_fragment>',fragment+`
       float salt=1.-smoothstep(.0,.79,abs(bayPosition.y));
       float side=1.-abs(bayPosition.w);
       diffuseColor.rgb*=1.-.19*salt*side;
    `)
  }
}

export function weathering(materials,low){
  const paint=landingWear(low),west=dockPaint(low,railings)
  saltStains(materials.concrete,'concrete',paint,west)
  saltStains(materials.wood,'wood',paint,west)
  materials.shell.map=albedo('peeling_painted_wall',low)
  saltStains(materials.shell,'enamel')
  for(const mat of [materials.steel,materials.trim]){
    mat.map=materials.concrete.map
    saltStains(mat,'metal')
  }
}
