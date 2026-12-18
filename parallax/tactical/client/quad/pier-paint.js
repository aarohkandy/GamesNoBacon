import * as T from 'three'
import { lake } from '../../shared/quad-explore.js'
import { seeded } from '../bay-surfaces.js'
import { sun } from './light.js'

// One cap per corner, even where two railings meet. Open the middle
// sightline at the lookout without changing the collision boundaries.
function layout(){
  const corners=new Set()
  return lake.filter(b=>b.kind==='edge').map(b=>{
    const east=b.w>b.d
    const length=Math.max(b.w,b.d)-.12
    const count=b.z===-140?17:Math.max(1,Math.round(length/2.16))
    const point=t=>[b.x+(east?t:0),b.z-(east?0:t)]
    const posts=[]
    for(let i=0;i<=count;i++){
      const t=length*(i/count-.5)
      const [x,z]=point(t),id=Math.round(x*100)+','+Math.round(z*100)
      if(corners.has(id))continue
      posts.push({t,x,z})
      corners.add(id)
    }
    return {x:b.x,z:b.z,length,posts,start:point(-length/2),end:point(length/2)}
  })
}
export const pierSpans=layout()

// These piers sit beyond the campus shadow map. Project the low sun past
// each bollard and cable into one reusable sheet for the timber below it.
function contactSheet(low){
  const c=document.createElement('canvas')
  c.width=low?768:2048
  c.height=c.width/2
  const g=c.getContext('2d')
  g.fillStyle='white'
  g.fillRect(0,0,c.width,c.height)
  g.scale(c.width/120,c.height/68)
  g.translate(60,144)
  const dx=-sun[0]/sun[1],dz=-sun[2]/sun[1]
  function shadow(x,z,u,v,w,alpha){
    g.strokeStyle='rgba(0,0,0,'+alpha+')'
    g.lineWidth=w
    g.beginPath()
    g.moveTo(x,z);g.lineTo(u,v);g.stroke()
  }
  for(const b of pierSpans){
    const [x,z]=b.start,[u,v]=b.end
    for(const y of [.53,.96])shadow(x+dx*y,z+dz*y,u+dx*y,v+dz*y,.066,.25)
    for(const [w,a] of [[.27,.36],[.61,.18],[1.36,.14]])shadow(x,z,u,v,w,a)
    shadow(x+dx*.18,z+dz*.18,u+dx*.18,v+dz*.18,.22,.27)
    for(const {x:i,z:k} of b.posts){
      for(const [w,alpha] of [[.214,.41],[.365,.18]])shadow(i,k,i+dx*1.21,k+dz*1.21,w,alpha)
      for(const [r,alpha] of [[.33,.18],[.23,.28],[.155,.73]]){
        g.fillStyle='rgba(0,0,0,'+alpha+')'
        g.beginPath();g.arc(i,k,r,0,Math.PI*2);g.fill()
      }
    }
  }
  const map=new T.CanvasTexture(c)
  map.anisotropy=low?2:6
  return map
}

// Corrosion and circular machining marks share the same brass stamping.
// The red channel is the shallow engraving, green holds salts and scuffs.
function stamping(low){
  const c=document.createElement('canvas')
  c.width=c.height=low?256:512
  const g=c.getContext('2d'),rng=seeded(24902)
  g.scale(c.width/512,c.width/512)
  g.fillStyle='#000'
  g.fillRect(0,0,512,512)
  g.translate(256,256)
  const circle=(r,w,alpha)=>{
    g.strokeStyle='rgba(255,0,0,'+alpha+')'
    g.lineWidth=w
    g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke()
  }
  for(let i=0;i<77;i++)circle(rng()*255,.45+rng()*2,rng()*.21)
  for(const r of [127,197,232])circle(r,4,1)
  for(const r of [134,206,221])circle(r,2,.81)
  g.fillStyle='#ff0000'
  for(let i=0;i<60;i++){
    g.rotate(Math.PI/30)
    g.fillRect(-1,-218,2,i%5===0?13:6)
  }
  for(const {words,step} of [{words:'MONTLAKE CUT',step:.18},{words:'SEATTLE',step:-.18}]){
    g.save()
    g.font='bold 36px Georgia,serif'
    g.textAlign='center'
    g.rotate(-step*(words.length-1)*.5)
    for(const ch of words){g.fillText(ch,0,step>0?-149:176);g.rotate(step)}
    g.restore()
  }
  for(let j=0;j<4;j++){
    g.rotate(Math.PI/2)
    g.beginPath()
    g.moveTo(-25,-22);g.lineTo(0,-112);g.lineTo(0,0);g.fill()
    g.strokeStyle='#ff0000';g.lineWidth=3
    g.lineTo(25,-22);g.lineTo(0,-112);g.stroke()
  }
  g.globalCompositeOperation='lighter'
  for(let j=0;j<3300;j++){
    const size=rng()**3
    g.fillStyle=size>.65?'#00ff0006':'#00ff0041'
    g.beginPath();g.arc(rng()*512-256,rng()*512-256,.61+18*size,0,Math.PI*2);g.fill()
  }
  for(let i=0;i<(low?2800:7300);i++){
    g.rotate(.78+rng()*2)
    g.fillStyle=i%4?'#00ff00a5':'#00ff0053'
    g.fillRect(512*rng()-256,512*rng()-256,i%4?.17+rng()*2:16*rng(),.44+1.8*rng())
  }
  return new T.CanvasTexture(c)
}

function wornMetal(low,texture){
  const metal=new T.MeshStandardMaterial({
    roughness:.39,metalness:.65,vertexColors:true,side:T.DoubleSide,envMapIntensity:1.38
  })
  const plate=stamping(low)
  plate.anisotropy=low?2:6
  plate.wrapS=plate.wrapT=T.RepeatWrapping
  metal.addEventListener('dispose',()=>plate.dispose())
  metal.onBeforeCompile=shader=>{
    shader.uniforms.imprint={value:plate}
    shader.uniforms.freckle={value:texture}
    shader.vertexShader='varying vec2 pierUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n pierUV=uv;')
    shader.fragmentShader='varying vec2 pierUV;uniform sampler2D imprint,freckle;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        bool isMedallion=pierUV.x>99.5;
        vec2 plateUV=isMedallion?pierUV-vec2(100.,0.):4.82*pierUV;
        vec2 mark=texture2D(imprint,plateUV).rg;
        float pits=texture2D(freckle,pierUV*2.361).r;
        float patina=smoothstep(.155,.71,mark.g*.61+.19*pits);
        float cut=isMedallion?mark.r:0.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.091,.077),patina*.69);
        diffuseColor.rgb*=.81+.86*pits-.75*cut;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=.292+.24*patina+.354*cut+pits*.13;
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(isMedallion){
          float h=texture2D(imprint,plateUV+vec2(.0029,.0)).r-cut;
          float d=texture2D(imprint,plateUV+vec2(.0,.0029)).r-cut;
          normal=normalize(normal+mat3(viewMatrix)*vec3(h,.0,-d)*.49);
        }
      `)
  }
  return metal
}

export function pierPaint(low,pine,concrete){
  const wharf=new T.MeshStandardMaterial({...pine,roughness:.52,vertexColors:true})
  const shadow=contactSheet(low)
  wharf.addEventListener('dispose',()=>shadow.dispose())
  wharf.onBeforeCompile=shader=>{
    shader.uniforms.pierShadow={value:shadow}
    shader.vertexShader='varying vec3 pierPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n pierPoint=position;')
    shader.fragmentShader='varying vec3 pierPoint;uniform sampler2D pierShadow;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float walked=texture2D(pierShadow,vec2(.5+pierPoint.x/120.,1.-(pierPoint.z+144.)/68.)).r;
        float deck=1.-smoothstep(.01,.05,abs(pierPoint.y));
        float wash=.27+.73*smoothstep(-.45,.33,pierPoint.y);
        vec3 grain=texture2D(map,pierPoint.xz*.074).rgb;
        float wet=1.-smoothstep(.045,.19,grain.r-.031*sin(1.8*pierPoint.x+grain.b*46.));
        diffuseColor.rgb*=wash*mix(1.,walked,deck)*(1.-wet*.17)*1.29;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.28,.57,.15))),.24);
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.15,wet*deck)*.87+.05;
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight*=mix(1.,.57+.43*walked,deck);
        #include <opaque_fragment>
      `)
  }
  return {wharf,bronze:wornMetal(low,concrete.map)}
}
