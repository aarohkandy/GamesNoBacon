import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const resetSeconds = .55
const catchRadius = .44
const tau = Math.PI * 2

// The training pod faces +Z. Machine the bezel, stepped pressure seal and
// retaining dogs into a single draw, shared by both targets.
function housing() {
  const parts = []
  const graphite=0x182735, steel=0x627789, edge=0xc7d5d9, brass=0xec994c
  function add(g, color) {
    const tint = new T.Color(color)
    const data = new Float32Array(3*g.attributes.position.count)
    for(let i=0;i<data.length;i+=3)tint.toArray(data,i)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    parts.push(g)
  }
  function turn(profile,color) {
    const points=profile.map(([r,z])=>new T.Vector2(r,z))
    add(new T.LatheGeometry(points,48).rotateX(Math.PI/2),color)
  }
  turn([[0,-.115],[.25,-.115],[.32,-.071],[.337,-.04],[.337,.023],[.301,.056],[0,.056]],graphite)
  turn([[.336,-.041],[.351,-.026],[.351,-.009],[.337,-.008]],steel)
  turn([[.327,.026],[.307,.059],[.284,.066],[.271,.049]],edge)
  turn([[.24,.052],[.222,.078],[.205,.078],[.196,.049]],steel)
  turn([[.153,.055],[.135,.073],[.126,.074],[.117,.054]],brass)
  for(let n=0;n<8;n++){
    const a=(n+.5)*tau/8
    const strip=(r,z,w,h,d,c)=>add(new T.BoxGeometry(w,h,d).translate(0,r,z).rotateZ(a),c)
    strip(.33,.017,.104,.082,.13,graphite)
    strip(.338,.055,.084,.067,.064,n%2?steel:edge)
    strip(.339,.089,.049,.018,.005,graphite)
    strip(.341,.093,.032,.007,.004,brass)
    for(const sign of [-1,1]){
      add(new T.CylinderGeometry(.009,.009,.012,6).rotateX(Math.PI/2)
        .translate(sign*.033,.317,.089).rotateZ(a),graphite)
    }
  }
  return mergeGeometries(parts)
}

// The lens and the ground reflection are both local to the device. No global
// lights or full-screen effect pass is needed for the expanding impact shell.
function field(tint) {
  return new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color(tint)},clock:{value:0},impact:{value:1}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`
      varying vec2 point;
      void main(){
        point=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform vec3 tint;
      uniform float clock,impact;
      float band(float r,float radius,float width){
        return 1.-smoothstep(width,width+.006,abs(r-radius));
      }
      void main(){
        float r=length(point);
        float a=atan(point.y,point.x+.00001);
        float beat=.5+.5*sin(3.*clock);
        float idle=smoothstep(.46,1.,impact);
        float core=1.-smoothstep(.075,.097,r);
        float edge=band(r,.258,.009);
        float scale=smoothstep(.2,.52,cos(32.*a)) * band(r,.182,.011);
        float sweep=smoothstep(-.48,-.29,cos(4.*a+1.35*clock));
        float arcs=band(r,.394,.006)*sweep;
        float flare=1.-smoothstep(.02,.23,impact);
        float wave=.12+.67*(1.-pow(1.-impact,2.));
        float shell=band(r,wave,.006+.015*(1.-impact));
        float trail=exp(-24.*abs(r-wave));
        float sparks=pow(max(0.,cos(17.*a+2.*impact)),6.)*band(r,.82*wave,.034);
        float glow=.21*exp(-r*9.)+.085*exp(-abs(r-.258)*24.);
        vec3 light=tint*(glow*(.77+.17*beat)+idle*(.52*core+.67*edge+.36*scale+.4*arcs));
        light+=vec3(.93,.98,1.)*(core*.18+band(r,.114,.003)*.26)*idle;
        // Keep the metal rim and the player's aim visible through impact.
        light+=mix(tint,vec3(1.),.15)*(1.-impact)*(shell*.84+trail*.22+sparks*.58);
        light+=tint*band(r,.258,.025)*flare*.48;
        gl_FragColor=vec4(light,1.);
        #include <colorspace_fragment>
      }`
  })
}

function assemble(root) {
  const body=housing()
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.57})
  const shield=new T.PlaneGeometry(1.74,1.74)
  const pad=new T.RingGeometry(.126,.145,40)
  return [0xff8a25,0x1be7ff].map((color,i)=>{
    const pod=new T.Group()
    pod.name='Training pod '+(i+1)
    const emitter=new T.Mesh(shield,field(color))
    emitter.position.z=.101
    const housing=new T.Mesh(body,material)
    pod.add(housing,emitter)
    const floor=new T.Mesh(pad,new T.MeshBasicMaterial({
      color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
    }))
    floor.rotation.x=-Math.PI/2
    root.add(pod,floor)
    return {pod,floor,uniforms:emitter.material.uniforms,age:resetSeconds}
  })
}

export function createRangeTargets(scene) {
  const root=new T.Group()
  root.name='Camera practice'
  root.visible=false
  scene.add(root)
  const off=[]
  const centers=[0,1].map(()=>({x:0,y:0,z:0,radius:catchRadius}))
  let pods, training=0, arc=0
  function update(time,dt,level=0) {
    if(!root.visible)return
    // Blend into pursuit only after the first few tags. The two rings
    // keep separate lanes as they bank, change height and drift closer.
    const step=Math.max(0,dt)
    training=T.MathUtils.damp(training,Math.max(0,Math.min(1,level)),2.1,step)
    arc+=step*(1.08+training*.84)
    for(let i=0;i<2;i++){
      const unit=pods[i], center=centers[i], side=i*2-1
      const {pod,floor,uniforms}=unit
      unit.age=Math.min(resetSeconds,unit.age+Math.max(0,dt))
      const t=unit.age/resetSeconds, recoil=Math.sin(Math.PI*t)*(1-t)*1.6
      const phase=time*1.84+i*2.2
      const turn=arc+i*2.48, swing=Math.sin(turn), tilt=Math.cos(turn)
      const width=.78+training*(.34+.491*swing)
      const rise=training*.4*Math.cos(1.31*turn)
      const approach=training*(.28*Math.sin(.87*turn)+.17)
      pod.position.set(side*width+.04*Math.sin(phase*.61),1.52+i*.31+rise+.055*Math.sin(phase)-.045*recoil,
        -3.8+.028*Math.cos(phase)-.32*recoil+approach)
      pod.rotation.set(.077*i-.013-.33*recoil+rise*.235,-side*.2+.045*Math.sin(phase*.49)-side*training*.07,
        side*(.23*recoil+training*.191*tilt),'YXZ')
      uniforms.clock.value=time+2*i
      uniforms.impact.value=t
      floor.position.set(pod.position.x,.014,pod.position.z)
      floor.scale.setScalar(1+.36*recoil)
      floor.material.opacity=.42+.08*Math.cos(phase)+.45*recoil
      center.x=root.position.x+pod.position.x
      center.y=root.position.y+pod.position.y
      center.z=root.position.z+pod.position.z
      center.radius=t===1?catchRadius:0
    }
  }
  function prepare() {
    pods??=assemble(root)
    return root
  }
  function show(origin) {
    prepare()
    training=arc=0
    for(const unit of pods)unit.age=resetSeconds
    // Authored ground-level spawn entries omit Y, while live actors carry it.
    root.position.set(origin.x,origin.y??0,origin.z)
    root.visible=true
    update(0,0)
  }
  function hit(index) {
    if(!root.visible||!Number.isInteger(index)||!centers[index]?.radius)return false
    const pod=pods[index]
    pod.age=pod.uniforms.impact.value=0
    centers[index].radius=0
    return true
  }
  return {prepare,show,hide:()=>{root.visible=false},update,targets:()=>root.visible?centers:off,hit}
}
