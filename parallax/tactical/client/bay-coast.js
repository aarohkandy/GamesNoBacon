import { slips, tugPose } from './bay-marina.js'
import { floats,floatWidth,floatDepth,swimPath } from './bay-west/floats.js'
import { floors } from '../shared/bay-explore.js'
import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { seeded } from './bay-surfaces.js'
import { sunset } from './bay-light.js'

// Reuse a tileable noise field at unrelated scales for vapour and ripples.
// Its lower mip levels band-limit the short chop seen at grazing angles.
function weather(low) {
  const size=low?128:256, rand=seeded(52865)
  const field=new Uint8Array(size*size*4)
  for(let i=0;i<field.length;i++)field[i]=rand()*256
  const t=new T.DataTexture(field,size,size,T.RGBAFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipMapLinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}

// World-projected penumbras at water level. Multiple scales leave a
// distinct contact line under the hull and a wider patch of cool bounce.
function shelter(low){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?256:512
  const c=canvas.getContext('2d')
  c.fillStyle='black'
  c.fillRect(0,0,canvas.width,canvas.height)
  c.scale(canvas.width/248,canvas.width/248)
  c.translate(148,174)
  function shade(x,z,w,d,boat=false,pontoon=false){
    for(const [margin,opacity] of [[4.91,.12],[2.67,.17],[1.46,.22],[.81,.28],[.38,.41],[.12,.63],[0,.82]]){
      c.fillStyle='rgba(255,'+(boat?'189':pontoon?'157':'48')+',26,'+opacity+')'
      if(boat){
        c.beginPath()
        c.ellipse(x,z,w*.53+margin,d*.55+margin,0,0,Math.PI*2)
        c.fill()
      }else c.fillRect(x-w*.5-margin,z-d*.5-margin,w+margin*2,d+margin*2)
    }
  }
  shade(0,-3,104,98)
  for(const {l,r,t,b} of floors)shade((l+r)/2,(t+b)/2,r-l,b-t)
  for(const [x,z] of floats)shade(x,z,floatWidth,floatDepth,false,true)
  for(const [x,z,len,width] of slips)shade(x,z,width*2,len,true)
  for(const s of [-1,1])shade(26*s,-110,8.15,15.35,true)
  const texture=new T.CanvasTexture(canvas)
  texture.minFilter=T.LinearFilter
  texture.generateMipmaps=false
  return texture
}

// Rotate an equirectangular sky about the local Y axis. Its brightest
// pixel lies at 59.57% longitude and 10 degrees of elevation. Keep the
// peaked phase of the sun centred on the matched directional light.
const atmosphere=/* glsl */`
  uniform vec3 sun;
  uniform sampler2D skyMap;
  uniform float ready;
  vec3 skyLight(vec3 v) {
    float longitude = atan(v.x,-v.z) - atan(sun.x,-sun.z);
    float height = asin(clamp(v.y,0.,1.));
    vec2 uv = vec2(.59570 - longitude*.15915494,.5+height*.31830989);
    vec3 scan = texture2D(skyMap,vec2(fract(uv.x),uv.y)).rgb;
    float alignment = max(0.,dot(v,sun));
    vec3 haze = vec3(1.,.807,.65) + vec3(.91,.452,.12)*pow(alignment,12.);
    vec3 sunset = mix(haze, vec3(.12,.28,.54), 1.-exp(-6.*height));
    vec3 rgb = mix(sunset,scan*vec3(.401,.368,.337),ready);
    rgb += vec3(.829,.263,.045)*pow(alignment,14.);
    return mix(haze,rgb,smoothstep(.0,.085,height));
  }
`

const dome=/* glsl */`
  varying vec3 ray;
  void main(){
    vec3 v=normalize(ray);
    vec3 rgb=skyLight(v);
    float disc = smoothstep(.99994,.999971,dot(v,sun));
    gl_FragColor=vec4(rgb+vec3(30.,21.,9.)*disc,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const ocean=/* glsl */`
  varying vec3 p;
  uniform float time;
  uniform sampler2D field;
  uniform sampler2D quay;
  uniform sampler2D tideline;
  uniform vec4 tender;
  uniform vec4 swimmer;
  uniform sampler2D deckMirror;
  uniform float deckBlend;
  uniform mat4 deckProject;
  void main(){
    float d=length(cameraPosition-p);
    vec2 drift=vec2(.0037,.0022)*time;
    vec2 u=p.xz*vec2(.016,.034);
    vec2 large=texture2D(field,u*.15+drift*.39).rg-.5;
    vec2 chop=texture2D(field,u+drift*.76+large*.002).gb-.5;
    vec2 fine=texture2D(field,u.yx*1.34-drift*1.36).ar-.5;
    vec2 ripple=(large*.19+chop*.112+fine*.077)*vec2(1.05,1.32);
    ripple.y+=.017*sin(p.x*1.47+p.z*2.7+time*1.36);
    vec3 n=normalize(vec3(ripple.x,1.,ripple.y));
    vec3 view=normalize(cameraPosition-p), refl=reflect(-view,n);
    float facing=clamp(dot(n,view),0.,1.);
    float fresnel=.07+.86*pow(1.-facing,5.);
    float spread=clamp(.067+d*.0032,0.,.63);
    vec3 sea=mix(vec3(.009,.057,.068),vec3(.026,.093,.091),facing);
    vec2 mapUv=(p.xz*vec2(1.,-1.)+vec2(148.,74.))/248.;
    vec2 harbour=texture2D(quay,mapUv+ripple*.008).rg;
    float contact=harbour.r;
    float sunlit=max(0.,dot(sun,refl));
    vec3 gold=vec3(1.,.56,.25);
    vec3 sky=mix(vec3(.086,.22,.25),skyLight(refl)*.58,smoothstep(-.04,.32,refl.y));
    sky+=gold*(pow(sunlit,12.)*.63+pow(sunlit,88.)*.97);
    sky+=gold*pow(sunlit,mix(940.,530.,spread))*8.;
    // The distant suspension bridge is narrow enough for an analytic
    // projected reflection. Break it up using the same chop as the sun.
    vec2 bank=vec2(-.177,.984);
    float z=dot(vec2(-9.,-205.)-p.xz,bank)/min(-.01,dot(refl.xz,bank));
    vec2 hit=p.xy+refl.xy*z;
    float tower=min(abs(hit.x+126.),abs(hit.x-91.4));
    float arch = 1.-smoothstep(1.4,2.6,abs(hit.y-16.));
    float post = 1.-smoothstep(2.2,4.,tower);
    float shadow=max(arch,post)*step(hit.y,46.)*step(0.,hit.y)*step(abs(hit.x),223.);
    vec3 rgb=mix(sea,mix(sky,vec3(.173,.081,.056),shadow*.49),fresnel);
    // The same waterline projection samples the ferry, moored launches,
    // people and stanchions. Surface turbulence spreads the reflected
    // highlights. At the edges fall back to the analytic sky and bridge.
    if(deckBlend>.0) {
      vec4 clip=deckProject*vec4(p,1.);
      if(clip.w>.02){
        vec2 st=clip.xy/clip.w*.5+.5;
        float edge=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
        vec2 smear=(ripple+large*.034)*vec2(.172,.52);
        float level=.76+1.81*min(1.,d/67.);
        vec3 reflected=textureLod(deckMirror,clamp(st+smear,.002,.998),level).rgb;
        float grade=mix(.24,.88,clamp(fresnel*1.18,0.,1.));
        vec3 cool=mix(sea,reflected*vec3(.73,.82,.79),grade);
        float sunPath=pow(sunlit,473.);
        rgb=mix(rgb,cool,smoothstep(.002,.108,edge)*deckBlend*.77*(1.-sunPath));
      }
    }
    // Contact at the piles, dark reflections of hulls, a short bow wave
    // and a diverging foam trail that recedes as the tender turns away.
    vec2 rel=p.xz-tender.xy;
    float aft=-dot(rel,tender.zw);
    float across=abs(dot(rel,vec2(tender.w,-tender.z)));
    float hull=length(vec2(aft*.343,across));
    float keel=1.-smoothstep(2.7,5.71,hull);
    float darken=max(contact,keel);
    rgb=mix(rgb,vec3(.015,.039,.043)+rgb*.169,darken*.87);
    float froth=clamp(large.y*.73+chop.x*.89+fine.y*.5+.48,0.,1.);
    float path=clamp(aft+8.7,0.,52.);
    float breadth=1.42*sqrt(path)+.126*path;
    float width=1.27+.077*path;
    float breakers=1.-smoothstep(.02,width,abs(across-breadth+froth-.37));
    float propeller=1.-smoothstep(.32,3.4+path*.083,across);
    float tail=1.-smoothstep(17.,46.,path);
    float power=.33+.67*abs(tender.z);
    float wash=tail*max(propeller*smoothstep(8.1,11.4,aft),breakers*smoothstep(-9.2,-7.2,aft));
    float eddy=smoothstep(.34,.69,harbour.y)*smoothstep(.45,.91,froth)*.47;
    rgb=mix(rgb,vec3(.72,.76,.654),max(eddy,wash*power*froth));
    // A curved bow wave follows the swimming sea lion. Keep it local
    // to this basin and let the bubbles disappear as the animal dives.
    vec2 dr=p.xz-swimmer.xy;
    if(d<84.&&dot(dr,dr)<16.){
      vec2 course=vec2(sin(swimmer.w),cos(swimmer.w));
      float slip=-dot(dr,course);
      float radius=abs(dot(dr,vec2(course.y,-course.x)));
      float range=length(vec2(slip*.41,radius));
      float pressure=smoothstep(-1.622,-1.365,swimmer.z);
      float bow=1.-smoothstep(.021,.133,abs(radius-.296-.174*slip+.18*(froth-.5)));
      float taper=smoothstep(-1.12,-.45,slip)*(1.-smoothstep(.95,3.62,slip));
      float bubbles=1.-smoothstep(.072,.36,abs(radius-.162));
      float lift=max(taper*bow,taper*bubbles*.48);
      float contact=1.-smoothstep(.05,.43,range);
      rgb*=1.-contact*pressure*.65;
      rgb=mix(rgb,vec3(.68,.74,.68),lift*pressure*pow(froth,1.43)*.82);
    }
    vec2 shoreUv=vec2(.5+p.x/804.,(-p.z-82.)/362.);
    float beach=texture2D(tideline,shoreUv+ripple*.006).r;
    float whitecap=smoothstep(.14,.58,beach)*smoothstep(.28,.84,froth);
    rgb=mix(rgb,vec3(.63,.641,.562),.8*whitecap);
    float air=1.-exp(-.0000082*d*d);
    gl_FragColor=vec4(mix(rgb,vec3(.85,.69,.54),air),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function bayCoast(scene,low,tideline) {
  const ready={value:0}
  const hdr=new HDRLoader().load('/bay/evening_road_01_puresky_2k.hdr',()=>{ ready.value=1 })
  hdr.wrapS=T.RepeatWrapping
  const uniforms={ deckMirror:{value:null}, deckBlend:{value:0}, deckProject:{value:new T.Matrix4()},
    swimmer:{value:new T.Vector4()},tideline:{value:tideline},quay:{value:shelter(low)},tender:{value:new T.Vector4()}, skyMap:{value:hdr},ready, sun:{value:new T.Vector3(...sunset).normalize()}, time:{value:0}, field:{value:weather(low)} }
  const sky=new T.Mesh(new T.SphereGeometry(817,40,18),new T.ShaderMaterial({
    uniforms, side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:atmosphere+dome
  }))
  sky.name='Pacific / headwind'
  sky.renderOrder=10
  const water=new T.Mesh(new T.PlaneGeometry(1300,1300),new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:atmosphere+ocean
  }))
  water.name='Pacific / ebb tide'
  water.rotation.x=-Math.PI/2
  water.position.y=-1.1
  scene.add(sky,water)
  return (time,camera) => {
    sky.position.copy(camera.position)
    uniforms.time.value=time
    swimPath(time,uniforms.swimmer.value)
    tugPose(time,uniforms.tender.value)
  }
}
