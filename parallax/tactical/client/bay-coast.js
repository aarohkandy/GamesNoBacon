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
    vec3 sea=mix(vec3(.012,.071,.083),vec3(.046,.15,.151),facing);
    float sunlit=max(0.,dot(sun,refl));
    vec3 gold=vec3(1.,.56,.25);
    vec3 sky=mix(vec3(.086,.22,.25),skyLight(refl)*.58,smoothstep(-.04,.32,refl.y));
    sky+=gold*(pow(sunlit,12.)*.63+pow(sunlit,88.)*.97);
    sky+=gold*pow(sunlit,mix(940.,530.,spread))*8.;
    // The distant suspension bridge is narrow enough for an analytic
    // projected reflection. Break it up using the same chop as the sun.
    float z=(-205.-p.z)/min(-.01,refl.z);
    vec2 hit=p.xy+refl.xy*z;
    float tower=min(abs(hit.x+126.),abs(hit.x-91.4));
    float arch = 1.-smoothstep(1.4,2.6,abs(hit.y-16.));
    float post = 1.-smoothstep(2.2,4.,tower);
    float shadow=max(arch,post)*step(hit.y,46.)*step(0.,hit.y)*step(abs(hit.x),223.);
    vec3 rgb=mix(sea,mix(sky,vec3(.173,.081,.056),shadow*.49),fresnel);
    float air=1.-exp(-.0000082*d*d);
    gl_FragColor=vec4(mix(rgb,vec3(.85,.69,.54),air),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function bayCoast(scene,low) {
  const ready={value:0}
  const hdr=new HDRLoader().load('/bay/evening_road_01_puresky_2k.hdr',()=>{ ready.value=1 })
  hdr.wrapS=T.RepeatWrapping
  const uniforms={ skyMap:{value:hdr},ready, sun:{value:new T.Vector3(...sunset).normalize()}, time:{value:0}, field:{value:weather(low)} }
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
  }
}
