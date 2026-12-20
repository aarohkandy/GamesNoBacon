import { wakeGLSL, wakeUniforms } from './wake-field.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { reflectionPass } from '../deck-reflection.js'
import { sun } from './light.js'
import { seeded } from '../bay-surfaces.js'

// A periodic slope texture. Each wave completes an integer number of cycles so
// the normal and its derivatives agree at both edges, including in mipmaps.
function ripples() {
  const n=256,rand=seeded(12761)
  const pixels=new Uint8Array(n*n*4)
  const phase=Array.from({length:28},(_,j)=>{
    const k=3*Math.pow(22,j/28),a=rand()*Math.PI*2
    const x=Math.round(Math.cos(a)*k),z=Math.round(Math.sin(a)*k)
    const gain=19/(Math.hypot(x,z)*Math.pow(k/3,.135))
    return {x,z,gain,o:rand()*n}
  })
  const lut=Array.from({length:n},(_,j)=>Math.cos(j*Math.PI*2/n))
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    let u=0,v=0
    for(const a of phase){
      const strength=lut[(x*a.x+z*a.z+a.o+n*256)&255]*a.gain
      u+=a.x*strength
      v+=a.z*strength
    }
    const i=(x+n*z)*4
    pixels[i]=T.MathUtils.clamp(Math.round(128+u),0,255)
    pixels[i+1]=T.MathUtils.clamp(Math.round(128+v),0,255)
    pixels[i+3]=255
  }
  const tex=new T.DataTexture(pixels,n,n)
  tex.generateMipmaps=true
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}

function reservoir(scene,group,geometry,noise,name,mode,x,y,z){
  const uniforms={time:{value:0},sun:{value:new T.Vector3(...sun).normalize()},
    slope:{value:noise},deckBlend:{value:0},deckProject:{value:new T.Matrix4()},deckMirror:{value:null}}
  if(mode===0)Object.assign(uniforms,wakeUniforms(scene))
  const surface=new T.Mesh(geometry,new T.ShaderMaterial({
    defines:{BASIN:mode},
    uniforms,
    vertexShader:`
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform float time,deckBlend;
      uniform sampler2D slope,deckMirror;
      uniform mat4 deckProject;
      uniform vec3 sun;
      varying vec3 p;
      ${mode===0?wakeGLSL:''}
      void main(){
        vec2 a=p.xz*vec2(.066,.148);
        vec2 b=mat2(.87,.494,-.494,.87)*a;
        float dist=distance(cameraPosition,p);
        vec2 gradient=(texture2D(slope,a+time*vec2(.014,.035)).rg-.5)*.176;
        gradient+=(texture2D(slope,b*2.19+time*vec2(-.012,.044)).rg-.5)*.127;
        gradient+=(texture2D(slope,b*5.82+time*vec2(.11,.061)).rg-.5)*.108;
        #if BASIN == 0
          // A long travelled swell tilts small wind-driven ripples. Dark
          // patches are wind lanes where capillary roughness has risen.
          float train=sin(dot(p.xz,vec2(.87,2.63))+time*4.76+3.*gradient.x);
          float swell=sin(dot(p.xz,vec2(.36,-1.62))-time*3.27+6.*gradient.y);
          float wind=texture2D(slope,p.xz*vec2(.008,.014)+vec2(.001,.004)*time).g;
          gradient*=vec2(1.19,.89)*(.68+.79*wind);
          gradient+=vec2(.014*train+.017*swell,.021*train-.016*swell);
          // Long ripples should stay within the image of the opposite
          // shore. Filter the wind train at the horizon before reflection.
          gradient*=1.-.72*smoothstep(17.,96.,dist);
          gradient+=wakeSlope(p.xz);
        #elif BASIN == 1
          vec2 pos=p.xz-vec2(0.,-33.);
          float radius=length(pos);
          vec2 radial=normalize(pos+.001);
          float ring=abs(radius-.82);
          float offset=gradient.x*7.+sin(pos.x*3.+time)*.57;
          float crest=sin(22.*ring-time*13.+offset);
          float surge=sin(11.*ring-time*8.+gradient.y*26.);
          gradient+=radial*sign(radius-.82)*(crest*.095+surge*.061)*exp(-.44*ring);
          float foam=texture2D(slope,pos*.302+vec2(time*.02,time*.07)+gradient*.24).x;
          float boil=smoothstep(.37,.79,foam+surge*.128+crest*.116+.26-ring*.365);
          boil+=max(0.,foam-.48)*(1.-smoothstep(1.2,2.79,radius));
        #elif BASIN == 2
          gradient*=.29;
          vec2 pos=vec2(abs(p.x-100.)-7.63,p.z+9.);
          vec2 splash=pos-vec2(.25,-.83);
          float radius=length(splash);
          float t=mod(time,3.7)-radius*.74;
          gradient+=normalize(splash+.001)*sin(29.*t)*.058*exp(-radius*1.1)*smoothstep(0.,.1,t)*(1.-smoothstep(.12,.71,t));
        #endif
        vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
        vec3 v=normalize(cameraPosition-p);
        vec3 r=reflect(-v,n);
        float spec=max(0.,dot(r,sun));
        float fresnel=.037+.93*pow(clamp(1.-dot(n,v),0.,1.),4.26);
        vec3 sky=mix(vec3(.355,.507,.62),vec3(.072,.159,.315),smoothstep(0.,.7,r.y));
        vec4 clip=deckProject*vec4(p,1.);
        vec2 uv=.5+.5*clip.xy/max(.001,clip.w);
        float edge=max(abs(uv.x-.5),abs(uv.y-.5));
        #if BASIN == 0
          vec2 distortion=vec2(.16,.31)*mix(1.,.32,smoothstep(11.,103.,dist));
          uv+=gradient*distortion*smoothstep(.6,4.,dist);
        #else
          uv+=gradient*vec2(.19,.48)*smoothstep(.45,5.,dist);
        #endif
        vec3 reflectance=texture2D(deckMirror,clamp(uv,.002,.998),.58).rgb;
        vec3 reflection=mix(sky,reflectance,deckBlend*(1.-smoothstep(.44,.5,edge)));
        vec3 base=mix(vec3(.012,.066,.073),vec3(.044,.136,.152),.5+gradient.x*3.);
        #if BASIN == 0
          // The water remains deep under the pier. Vary the transition
          // to sky colour with the viewing angle across the entire inlet.
          base=vec3(.040,.081,.098)*(.87+2.18*gradient.x+.3*wind);
          fresnel=.09+.885*pow(clamp(1.-dot(n,v),0.,1.),3.21);
        #endif
        #if BASIN == 1
          base+=vec3(.56,.61,.63)*boil;
          fresnel=.172+.828*fresnel;
        #elif BASIN == 2
          fresnel=.354+.646*fresnel;
          base=vec3(.021,.073,.044)*(.85+gradient.y*3.);
        #endif
        vec3 tint=mix(base,reflection*vec3(.8,.87,.92),fresnel);
        tint+=vec3(1.,.835,.658)*(pow(spec,310.)*.53+pow(spec,2650.)*14.);
        #if BASIN == 0
          // The disc and soft path stay visible at reduced reflection
          // resolution. Specular energy falls off with the wave slopes.
          float sheen=clamp(dot(normalize(r.xz+.00001),normalize(sun.xz)),0.,1.);
          tint*=vec3(.83,.78,.765)*(.91+wind*.15);
          tint+=vec3(.27,.124,.051)*pow(sheen,49.)*fresnel;
          tint+=vec3(1.,.78,.52)*pow(spec,1070.)*(.75+wind);
          tint*=1.-wakeShadow;
          tint=mix(tint,vec3(.84,.94,1.),wakeFroth);
        #endif
        tint=mix(tint,vec3(.36,.518,.61),smoothstep(91.,516.,dist)*.53);
        gl_FragColor=vec4(tint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  surface.name='UW / '+name
  surface.rotation.x=-Math.PI/2
  surface.position.set(x,y,z)
  surface.userData.skipDeckReflection=true
  if(mode===0)surface.material.addEventListener('dispose',()=>noise.dispose())
  group.add(surface)
  const reflect=reflectionPass(scene,surface,uniforms,y)
  return {uniforms,reflect}
}

// Only the local body of water can request a mirror pass. Both lily
// pools share one plane, one projector and one render target.
export function water(scene,group){
  const noise=ripples()
  const beds=[-7.63,7.63].map(x=>new T.PlaneGeometry(5.305,5.619).translate(x,0,0))
  const pools=mergeGeometries(beds)
  for(const bed of beds)bed.dispose()
  const surfaces=[
    reservoir(scene,group,new T.PlaneGeometry(990,510),noise,'waterline',0,0,-.49,-328),
    reservoir(scene,group,new T.PlaneGeometry(10.29,10.29),noise,'fountain',1,0,.771,-33),
    reservoir(scene,group,pools,noise,'lily pools',2,100,.698,-9)
  ]
  const update=(time,camera,renderer,quality)=>{
    const {x,z}=camera.position
    const near=Math.abs(x-100)<25&&Math.abs(z+9)<29 ? 2 :
      Math.abs(x)<26&&Math.abs(z+33)<20 ? 1 : z<-35 ? 0 : -1
    for(const [i,{uniforms,reflect}] of surfaces.entries()){
      uniforms.time.value=time
      if(i===near)reflect(time,camera,renderer,quality)
      else uniforms.deckBlend.value=0
    }
  }
  update.refreshOmissions=()=>{for(const {reflect} of surfaces)reflect.refreshOmissions()}
  return update
}
