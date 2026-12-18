import * as T from 'three'
import { olympics } from './olympics.js'

export const tide = -3.26
export const pier = { x:-99, z:39, y:25.6, yaw:1.13, radius:24.85 }

// Long glints track the real ferry course and the wheel. Reconstruct a ray
// reflected at sea level and sample the projected lights in their own plane.
const fragmentShader=/* glsl */`
  varying vec3 sea;
  uniform float time;
  uniform sampler2D field;
  uniform vec3 ferry;
  uniform vec4 wheel;
  uniform float flash;
  vec2 noise(vec2 p) {
    return texture2D(field,(p+.5)/256.).rg-.5;
  }
  void main() {
    vec3 v=normalize(sea-cameraPosition);
    vec2 p=sea.xz, drift=time*vec2(.53,.74);
    vec2 wind=noise(p*vec2(.24,.44)-drift*.71)+noise(p*.127+drift*.163);
    vec2 wash=noise(p*vec2(1.4,.36)-drift+wind)+noise(p*vec2(3.2,1.51)+drift);
    vec2 ripple=noise(p*vec2(6.2,2.05)-drift.yx+wash);
    vec2 n=(wind*.54+wash+ripple)*vec2(.096,.024);
    float facing=smoothstep(.45,1.,-v.x);
    float peak=pow(max(dot(normalize(v.xz),normalize(vec2(-1.,-.17))),0.),24.);
    float fresnel=.27+.73*pow(1.-clamp(abs(v.y+n.x),0.,1.),4.);
    vec3 haze=vec3(.15,.206,.283)+facing*vec3(.083,.021,.008);
    vec3 color=mix(vec3(.008,.038,.054),haze*.72,fresnel);
    float chop=clamp(1.+wash.x+wind.y*.48,.36,1.75);
    color*=chop;
    float sun=peak*pow(1.-clamp(abs(v.y+n.x-.034),0.,1.),42.);
    color+=vec3(1.43,.64,.27)*sun*chop;
    vec3 dir=reflect(v,normalize(vec3(n.x,1.,n.y)));
    vec2 q=sea.xz-ferry.xz;
    float d=dot(q,vec2(.147,.989));
    float lateral=abs(dot(q,vec2(.989,-.147)));
    float wake=smoothstep(4.,32.,-d)*(1.-smoothstep(46.,172.,-d));
    float crest=abs(lateral-6.-abs(d)*.23+wash.y*2.);
    color+=vec3(.43,.55,.62)*wake*(1.-smoothstep(.2,2.8,crest))*chop;
    float ship=(1.-smoothstep(19.,43.,abs(d+2.*wash.x)))*step(.0,q.x)*fresnel;
    color*=1.-.47*ship*(1.-smoothstep(5.,29.,lateral));
    color+=vec3(.41,.27,.125)*ship*(.5+wind.x)*smoothstep(.06,.21,dir.y);
    if(dir.x<-.01 && sea.x>wheel.x) {
      vec2 hit=sea.zy+dir.zy*(wheel.x-sea.x)/dir.x;
      float gap=abs(length((hit-wheel.zy)*vec2(1.04,1.))-wheel.w);
      float shine=1.-smoothstep(.6,6.,gap);
      color+=vec3(.49,.56,.83)*shine*shine*chop;
    }
    color=mix(color,vec3(.049,.088,.118),smoothstep(158.,369.,length(p))*.8);
    gl_FragColor=vec4(color+flash*vec3(.042,.066,.087),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function saltWater(scene,low,uniforms,location) {
  olympics(scene,low,uniforms)
  const water=new T.Mesh(new T.PlaneGeometry(1010,1010),new T.ShaderMaterial({
    uniforms:{...uniforms,ferry:{value:location},wheel:{value:new T.Vector4(pier.x,pier.y,pier.z,pier.radius)}},
    vertexShader:`varying vec3 sea;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        sea=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader
  }))
  water.rotation.x=-Math.PI/2
  water.position.y=tide
  water.name='Seattle / Elliott Bay'
  water.userData.skipDeckReflection=true
  scene.add(water)
}
