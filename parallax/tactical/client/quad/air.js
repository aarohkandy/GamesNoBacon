import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { sun } from './light.js'
import { cascades } from './cascades.js'

export function campusSky(group,quality){
  const ready={value:0}
  const hdr=new HDRLoader().load('/quad/kloofendal_38d_partly_cloudy_puresky_2k.hdr',()=>{ready.value=1})
  hdr.wrapS=T.RepeatWrapping
  const sky=new T.Mesh(new T.SphereGeometry(810,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{hdr:{value:hdr},light:{value:new T.Vector3(...sun).normalize()},ready},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 direction;
      uniform sampler2D hdr;
      uniform vec3 light;
      uniform float ready;
      void main(){
        vec3 v=normalize(direction);
        float pitch=asin(max(0.,v.y));
        vec2 uv=vec2(.5+atan(v.z,v.x)*.159155,.5+pitch*.31831);
        vec3 col=texture2D(hdr,uv).rgb;
        float high=max(dot(v,light),0.);
        vec3 rgb=mix(vec3(.26,.48,.87),col*.43,ready);
        rgb=mix(vec3(.97,1.06,1.15),rgb,smoothstep(-.015,.163,pitch));
        rgb+=vec3(1.,.771,.52)*(pow(high,16.)*.51+pow(high,172.)*1.53+smoothstep(.99989,.99998,high)*26.);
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
