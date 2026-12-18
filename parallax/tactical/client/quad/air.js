import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { sun } from './light.js'
import { seeded } from '../bay-surfaces.js'

// Split distant folds into ridges so each catches a different part of the sky.
function cascades(group){
  const rand=seeded(731)
  const pos=[],colors=[],idx=[]
  for(let i=0; i<=170; i++){
    const t=i*.03702, phase=t-1.85
    const peak=Math.exp(-Math.pow(phase*4.85,2))
    const high=15+129*peak+10*Math.sin(5*t)+6*Math.cos(21*t)+rand()*5
    const rough=3+rand()*12
    for(let k=0;k<=12;k++){
      const frac=k/12
      const range=291+86*frac+rough*(1-frac)+6*Math.sin(t*92+k*.24)
      const y=-8+high*Math.pow(frac,1.6)+6*Math.sin(14*t+3*frac)
      const n=pos.length/3
      pos.push(range*Math.sin(t),y,range*Math.cos(t))
      const snow=y>75+(rand()-.5)*23+Math.sin(t*84)*13
      const color=new T.Color(snow?0xf8faff:y>52?0x788897:0x324349)
      color.multiplyScalar(.62+.55*rough/15)
      colors.push(...color.toArray())
      if(i&&k)idx.push(n-14,n-13,n,n-14,n,n-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(idx)
  group.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})))
}

export function campusSky(group){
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
  cascades(group)
  return (_t,camera)=>sky.position.copy(camera.position)
}
