import * as T from 'three'
import { streetscape } from '../metro-kit.js'
import { hull, landing } from './rowing-shell.js'
import { crew } from './oars.js'

const tau=Math.PI*2
const schools=[
  {top:0x42245f,trim:0xffc654,blade:0x502174,shell:0xf9d548,pace:4.82},
  {top:0xe4ddd1,trim:0x173f61,blade:0xf9e9c2,shell:0x1c4967,pace:4.68}
]

// Turbulence follows the hull and the two lines of eddies left by the
// blades. The wake rides just above the lake but stays out of its mirror.
function kelvin(group){
  const phase={value:0},distance={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{phase,distanceRun:distance},transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=vec2(position.x,-position.y-9.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float phase,distanceRun;
      float hash(vec2 v){return fract(sin(dot(v,vec2(72.48,47.9)))*5724.1);}
      float foam(vec2 v){
        vec2 a=floor(v),b=fract(v);
        b=b*b*(3.-2.*b);
        return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),
                   mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
      }
      void main(){
        float x=abs(p.x),t=distanceRun;
        vec2 q=vec2(p.x,p.y+t);
        float noise=foam(vec2(q.x,q.y*.54)*9.)+.63*foam(q*26.);
        float front=8.43-p.y;
        float wave=front*.139-x+.132*noise;
        float ridge=sin(23.*wave+.48*noise);
        float wake=exp(-abs(wave)*5.)*(.68+.32*ridge);
        wake+=.21*exp(-abs(wave-.27)*4.)*smoothstep(-.2,.5,ridge);
        float path=.16+.18*smoothstep(.1,3.4,front);
        float bow=exp(-abs(x-path)*13.)*smoothstep(-13.,-6.,p.y);
        float stern=.58*exp(-x*1.65)*(1.-smoothstep(-8.,-6.,p.y));
        float rings=distance(vec2(x,mod(q.y,2.8)),vec2(3.04,1.4));
        float eddy=exp(-abs(rings-.39-.119*noise)*12.)*.34;
        float spray=smoothstep(1.06,1.64,noise+.43*sin(6.283*phase))*exp(-abs(x-3.1)*6.);
        float intensity=bow+stern+wake+eddy+spray;
        float fade=smoothstep(-26.,-6.,p.y)*(1.-smoothstep(6.,8.52,p.y));
        float a=intensity*fade*(.16+.51*smoothstep(.62,1.34,noise));
        gl_FragColor=vec4(.78,.91,1.,min(.83,a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(11,36),mat)
  mesh.position.set(0,.018,-9)
  mesh.rotation.x=-Math.PI*.5
  mesh.userData.skipDeckReflection=true
  mesh.name='UW / shell wake'
  group.add(mesh)
  return (t,d)=>{phase.value=t;distance.value=d}
}

export function racingEight(low,palette=schools[0]) {
  const kit=streetscape(low)
  hull(kit.frame(),palette.shell,low,palette.trim)
  const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.16,side:T.DoubleSide})
  const boat=kit.finish('UW / rowing eight',{enamel})
  const row=crew(boat,palette,low)
  const wake=kelvin(boat)
  const update=(stroke,metres)=>{
    row(stroke)
    wake(stroke,metres)
  }
  update(0,0)
  return {boat,update}
}

// Two parallel lanes clear the very end of the lookout. Turns happen far
// offshore. A first trip down the pier catches the near crew approaching.
export function regatta(group,low){
  const field=schools.map((palette,i)=>{
    const shell=racingEight(low,palette)
    group.add(shell.boat)
    return {...shell,pace:palette.pace,i}
  })
  let previous=0,local=0
  return (time,camera,reduced)=>{
    const dt=Math.max(0,Math.min(.2,time-previous))
    previous=time
    const watching=camera.position.z< -81
    if(watching)local+=dt
    for(const {boat,update,pace,i} of field){
      const phase=local*(i?.523:.512)+i*.142
      const travelled=local*pace-.136*Math.sin(phase*tau)
      const turn=travelled/136-.513-i*.038
      const x=Math.sin(turn)*136
      const z=-146.9-i*8.72-26*(1-Math.cos(turn))
      const y=landing+.012*Math.sin(phase*tau+.82)
      boat.position.set(x,y,z)
      boat.rotation.y=Math.atan2(136*Math.cos(turn),-26*Math.sin(turn))
      boat.visible=watching&&Math.hypot(camera.position.x-x,camera.position.z-z)<(reduced?67:105)
      if(boat.visible)update(phase,travelled)
    }
  }
}
