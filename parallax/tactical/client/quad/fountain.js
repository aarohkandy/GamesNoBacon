import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// The manifold has eight side jets and one taller, aerated centre jet.
// Each instance is a water droplet or drifting pocket of fine spray.
// Origin, launch height and flight phase are constant, so pressure and
// wind changes travel up the column without streaming buffers per frame.
export const jets=[]
for(const x of [-1,0,1])for(const z of [-1,0,1]){
  const r=Math.hypot(x,z)
  jets.push({x:x*2.71,z:z*2.71,dx:r?-x*(2.71-.82/r):0,dz:r?-z*(2.71-.82/r):0,
    height:r===0?6.26:r>1?2.48:1.79})
}

function mistGeometry(low){
  const rand=seeded(191225)
  const particles=low?4750:15480
  const emit=[],drift=[]
  const noise=()=>rand()+rand()+rand()-1.5
  for(let i=0;i<particles;i++){
    const jet=jets[i%2===0?4:Math.floor(rand()*9)]
    const center=jet===jets[4]
    const haze=rand()<.035
    const splash=!haze && rand()<.19
    const broken=rand()<.23
    const width=broken?.014+rand()*.017:.034+rand()*.024
    const spread=center?broken?1.89:.85:broken?.547:.112
    if(haze){
      const crown=center&&rand()<.66
      emit.push(jet.x+jet.dx+noise(),jet.z+jet.dz+noise(),crown?jet.height*(.52+rand()*.47):.31,rand())
      drift.push(.84+rand()*.74,noise()*.68,.36+rand()*.52,2)
    }else if(splash){
      emit.push(jet.x+jet.dx+noise()*.4,jet.z+jet.dz+noise()*.4,.049+rand()**3*.51,rand())
      drift.push(noise()*1.35,noise()*1.35,width*.85,1)
    }else{
      emit.push(jet.x,jet.z,jet.height*(1+noise()*(center?.122:broken?.078:.012)),rand())
      drift.push(jet.dx+noise()*spread,jet.dz+noise()*spread,center?width*1.08:width*.88,0)
    }
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.setAttribute('launch',new T.InstancedBufferAttribute(new Float32Array(emit),4))
  g.setAttribute('drift',new T.InstancedBufferAttribute(new Float32Array(drift),4))
  g.boundingSphere=new T.Sphere(new T.Vector3(0,3.1,0),6.45)
  g.instanceCount=particles
  return g
}

const vertexShader=`
  attribute vec4 launch,drift;
  uniform float clock;
  varying vec2 st;
  varying vec4 tone;
  void main(){
    bool foggy=drift.w>1.5;
    float height=launch.z;
    float life=foggy?2.72:sqrt(8.*height/9.81);
    float t=fract(clock/life+launch.w);
    float birth=clock-life*t;
    float puff=sin(birth*1.43+launch.x*.4)+.34*sin(birth*4.57);
    vec2 wind=vec2(.32+.29*puff,-.12+.093*puff);
    vec2 shift=drift.xy*t+wind*t*t*(.034*height*height);
    float rise=height*4.*t*(1.-t)*(1.+.047*puff);
    float alpha=.52;
    if(foggy){
      rise=height+.93*t-.94*t*t+sin(t*3.14)*.64*puff;
      shift=drift.xy*t+wind*t*(1.+.61*height);
      alpha=.027*sin(t*3.14159);
    }
    vec3 point=vec3(launch.x+shift.x,rise,launch.y+shift.y);
    vec4 mv=modelViewMatrix*vec4(point,1.);
    float dy=4.*height*(1.-2.*t);
    vec3 speed=mat3(modelViewMatrix)*vec3(drift.x,dy,drift.y)/life;
    vec2 axis=normalize(speed.xy+vec2(.00001));
    float footprint=max(.0,-mv.z)*.00083;
    float radius=max(footprint,drift.z*(foggy?.88+.52*t:.74+t*.48));
    float stretch=foggy?0.:min(.107,.0067*length(speed.xy));
    mv.xy+=axis*(radius+stretch)*position.x+vec2(-axis.y,axis.x)*position.y*radius;
    gl_Position=projectionMatrix*mv;
    st=position.xy;
    float glint=sin(launch.w*327.+rise*8.2+drift.x*4.1);
    vec3 tint=mix(vec3(.102,.178,.224), vec3(1.02,1.06,1.10),.50+.33*glint+.14*t);
    if(glint>.968)tint+=vec3(1.95,1.65,1.22);
    tone=vec4(foggy?vec3(.91,1.02,1.15):tint,alpha*min(1.,drift.z/radius));
  }
`
const fragmentShader=`
  varying vec2 st;
  varying vec4 tone;
  void main(){
    float weight=max(0.,1.-dot(st,st));
    gl_FragColor=vec4(tone.rgb,tone.a*weight*weight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function fountain(group,low) {
  const g=mistGeometry(low)
  const total=g.instanceCount
  const clock={value:0}
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthWrite:false,uniforms:{clock}})
  const water=new T.Mesh(g,mat)
  water.name='UW / fountain spray'
  water.position.set(0,.785,-33)
  group.add(water)
  return (time,camera,reduced)=>{
    const {x,z}=camera.position
    const distance=Math.hypot(x,z+33)
    water.visible=distance<97
    g.instanceCount=Math.floor(total*(reduced?.41:distance>46?.68:1))
    clock.value=time
  }
}
