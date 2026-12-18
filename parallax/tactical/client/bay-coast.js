import * as T from 'three'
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

const dome=/* glsl */`
  varying vec3 ray;
  uniform vec3 sun;
  uniform float time;
  uniform sampler2D field;
  float billow(vec2 p) {
    mat2 rot = mat2(.79,.61,-.61,.79);
    float sum=0., weight=.54;
    for(int i=0;i<5;i++) {
      sum+=weight*texture2D(field,p).x;
      p=rot*p*2.16+.132;
      weight*=.49;
    }
    return sum;
  }
  void main(){
    vec3 v=normalize(ray);
    float slope=max(.001,v.y),alignment=max(0.,dot(v,sun));
    vec3 amber=vec3(1.48,.8,.39),mist=vec3(.96,.74,.61);
    vec3 horizon=mix(mist,amber,pow(alignment,3.9));
    vec3 high=mix(vec3(.102,.265,.45),vec3(.021,.097,.22),slope);
    vec3 rgb=mix(horizon,high,1.-exp(-slope*5.48));
    float glow=pow(alignment,11.)+pow(alignment,113.)*.78;
    rgb+=glow*vec3(1.,.52,.175);
    vec2 p=v.xz/max(.054,slope)*vec2(.014,.027)+vec2(time*.00032,0.);
    float structure=billow(p+vec2(.251,0.));
    float clouds=billow(p*.84+structure*.043);
    float density=smoothstep(.43,.657,clouds+.126*(structure-.5));
    vec3 front=mix(vec3(.45,.423,.461),vec3(.47,.255,.19),alignment);
    vec3 edge=mix(vec3(.99,.87,.74),vec3(2.2,1.29,.61),pow(alignment,4.));
    float steel=smoothstep(.52,.74,clouds);
    vec3 stratus=mix(edge,front,steel)+vec3(1.,.51,.27)*glow;
    rgb=mix(rgb,stratus,density*smoothstep(.025,.123,slope)*.76);
    rgb+=vec3(5.8,3.06,1.22)*pow(alignment,854.);
    rgb+=vec3(31.,21.,9.)*smoothstep(.99991,.99995,alignment);
    gl_FragColor=vec4(mix(horizon,rgb,smoothstep(.0,.031,slope)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const ocean=/* glsl */`
  varying vec3 p;
  uniform float time;
  uniform vec3 sun;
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
    vec3 sky=mix(vec3(.28,.32,.37),vec3(.105,.24,.33),smoothstep(-.18,.27,refl.y));
    sky+=gold*(pow(sunlit,12.)*.63+pow(sunlit,88.)*.97);
    sky+=gold*pow(sunlit,mix(940.,530.,spread))*8.;
    vec3 rgb=mix(sea,sky,fresnel);
    float air=1.-exp(-.0000082*d*d);
    gl_FragColor=vec4(mix(rgb,vec3(.85,.69,.54),air),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function bayCoast(scene,low) {
  const uniforms={ sun:{value:new T.Vector3(...sunset).normalize()}, time:{value:0}, field:{value:weather(low)} }
  const sky=new T.Mesh(new T.SphereGeometry(817,40,18),new T.ShaderMaterial({
    uniforms, side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:dome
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
    fragmentShader:ocean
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
