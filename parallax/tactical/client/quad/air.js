import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { sun } from './light.js'
import { cascades } from './cascades.js'

// Align the solar disc with the key light. The native horizon in the
// equirectangular scan sits at 4.22 degrees. Give it a few degrees of
// clearance above the foothills while keeping a fixed zenith.
export function campusSky(group,quality){
  const ready={value:0}
  const hdr=new HDRLoader().load('/quad/industrial_sunset_puresky_2k.hdr',()=>{ready.value=1})
  hdr.wrapS=T.RepeatWrapping
  const sky=new T.Mesh(new T.SphereGeometry(810,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{hdr:{value:hdr},light:{value:new T.Vector3(...sun).normalize()},ready},
    vertexShader:/* glsl */`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */`
      varying vec3 direction;
      uniform sampler2D hdr;
      uniform vec3 light;
      uniform float ready;
      void main(){
        vec3 v=normalize(direction);
        float pitch=asin(clamp(v.y,0.,1.));
        float longitude=atan(v.x,-v.z)-atan(light.x,-light.z);
        float altitude=asin(light.y);
        float k=(altitude-.07363)/max(.001,altitude);
        float samplePitch=pitch-k*min(pitch,altitude)*(1.-smoothstep(altitude,1.55,pitch));
        vec2 uv=vec2(fract(.601074-longitude*.15915494),.5+samplePitch*.31830989);
        vec3 col=texture2D(hdr,uv).rgb;
        float high=max(dot(v,light),0.);
        float near=pow(high,11.);
        vec3 haze=vec3(.54,.592,.705)+vec3(1.,.405,.119)*near;
        vec3 rgb=mix(haze,col*vec3(.379,.341,.328),ready);
        rgb=mix(haze,rgb,smoothstep(-.006,.086,pitch));
        rgb+=vec3(1.,.57,.275)*(near*.23+pow(high,160.)*.59);
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  sky.renderOrder=9
  group.add(sky)
  cascades(group,quality==='low')
  return (_t,camera)=>sky.position.copy(camera.position)
}
