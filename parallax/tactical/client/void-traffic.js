import { recoveryApproach } from './aphelion/approach.js'
import * as THREE from 'three'
import { Hull } from './void-hull.js'

const bone=0xc5c9c3, steel=0x627589, slate=0x344359, ink=0x0a182b
const copper=0xc15e27, cyan=0x7be7ff, red=0xff3324, white=0xc5f8ff
const engines = [-2.25,2.25]

function plumeGeometry() {
  const points=[],uv=[],indices=[]
  for(const offset of engines) {
    const k=points.length/3
    const segments=9
    for(let j=0;j<=segments;j++) {
      const a=j*Math.PI*2/segments
      for(let depth=0;depth<=1;depth++) {
        const r=.285+depth*.29
        points.push(offset+Math.cos(a)*r,.13+Math.sin(a)*r,3.92+depth*4.7)
        uv.push(j/segments,depth)
      }
      if(j!==segments){
        const p=k+j*2
        indices.push(p,p+1,p+2,p+1,p+2,p+3)
      }
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  return g
}

function plasma(uniforms){
  return new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending, forceSinglePass:true,
    vertexShader:/* glsl */`
      varying vec2 vUV;
      void main() {
        vUV=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */`
      varying vec2 vUV;
      uniform float uTime;
      void main() {
        float s = vUV.y;
        float ray = .77 + .23*cos(vUV.x*37.699 + s*17. + uTime*15.);
        float lobes = .9 + .1*cos(18.*s - uTime*6.);
        vec3 light = mix(vec3(.36,1.3,2.8),vec3(.039,.18,.67),smoothstep(.0,.46,s));
        gl_FragColor=vec4(light*lobes*ray, (1.-s)*(1.-s));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}

// A local EVA shuttle with swept fins, paired rotating cargo locks and a
// shielded observation bay. All facing axes are local -Z.
function launch(paint,lights,exhaust,jet) {
  const group=new THREE.Group(), h=new Hull()
  h.beam([0,0,-2.1],[0,0,-5.45],2.55,1.68,bone,0,.22,8)
  h.beam([0,0,-2.1],[0,0,2.81],2.56,1.69,steel,0,.87,8)
  h.beam([0,.09,-2.7],[0,.48,-.31],1.65,.98,ink,0,.84,8)
  h.beam([0,.41,-.44],[0,.41,2.32],1.35,1.15,bone,0,.87,8)
  h.box(0,.945,.16,1.15,.12,1.1,copper)
  h.box(0,.98,-.09,.54,.09,.13,white,4)
  h.box(0,-.55,.81,1.68,.77,3.98,ink)
  for(let s=0;s<4;s++) h.box(0,-.76,s*.87-.61,1.8,.53,.56,s===2?copper:slate)
  for(const x of engines) {
    const sign=Math.sign(x)
    h.beam([sign*.92,-.07,-1.02],[x*1.14,.09,.94],1.46,.36,slate,0,.73)
    h.beam([sign*.82,.03,.25],[x*1.16,.19,1.91],1.8,.55,steel,0,.88)
    h.beam([x,.13,-1.25],[x,.13,2.64],1.22,1.36,steel,0,1.14,8)
    h.tube([x,.13,-1.24],[x,.13,-1.86],1.14,bone,.6)
    h.tube([x,.13,-1.66],[x,.13,-1.91],.91,ink,.87)
    h.tube([x,.13,-1.86],[x,.13,-1.93],.43,cyan,1,2.7)
    h.box(x,.83,.12,.42,.19,2.42,copper)
    h.beam([x,.36,1.28],[x*1.32,1.65,3.63],1.04,.22,bone,0,.45)
    h.beam([x,.2,1.89],[x*1.7,.56,3.21],.88,.26,slate,0,.54)
    h.flare(x*1.7,.56,3.17,sign>0?red:cyan,-2.4)
    h.tube([x,.13,2.3],[x,.13,3.21],1.45,ink,.82)
    h.tube([x,.13,3.18],[x,.13,3.9],1.22,bone,.64)
    h.tube([x,.13,3.88],[x,.13,3.97],.73,white,1,6.6)
    for(let i=0;i<4;i++)h.tube([x,.13,2.3+i*.19],[x,.13,2.39+i*.19],1.52-i*.095,i===3?cyan:slate,1,i===3?4.9:0)
    h.flare(x,.13,4.11,cyan,3.82)
  }
  h.flare(0,-.05,-5.48,white,3.8)
  h.build(group,paint,lights,'Orbital tender / ceramic aeroframe')
  const plume=new THREE.Mesh(exhaust,jet)
  plume.name='Magnetoplasma exhaust'
  group.add(plume)
  return group
}

export function buildTraffic(scene,paint,lights,quality) {
  const exhaust=plumeGeometry(), jet=plasma(paint.uniforms)
  const prototype=launch(paint,lights,exhaust,jet)
  const courses = [
    {from:[-42,8.9,78],to:[-43,12.1,-130],duration:23,phase:.21,size:.74},
    {from:[162,27,-128],to:[-202,21,-150],duration:36,phase:.36,size:2.7},
    {from:[41,16.3,-143],to:[42,16.4,128],duration:32,phase:.32,size:.72},
    {from:[-183,39,93],to:[196,32,84],duration:46,phase:.53,size:1.8}
  ]
  const vessels = courses.slice(0,quality==='low'?2:4).map(({from,to,duration,phase,size},idx)=>{
    const craft=idx?prototype.clone():prototype
    craft.name='Aphelion tender '+(idx+1)
    const origin = new THREE.Vector3(...from), end=new THREE.Vector3(...to)
    const delta=end.clone().sub(origin)
    craft.scale.setScalar(size)
    craft.rotation.order='YXZ'
    craft.rotation.y=Math.atan2(-delta.x,-delta.z)
    craft.rotation.x=Math.atan2(delta.y,Math.hypot(delta.x,delta.z))
    scene.add(craft)
    return {craft,origin,delta,duration,phase}
  })
  // During the last metres of the observation walk a small launch emerges
  // from orbit. The longer lens and the eye both see the same physical hull.
  const approach=recoveryApproach(scene,prototype,paint,lights)
  let capsule
  function update(time,camera=null) {
    const p=camera?.position
    approach(time,camera)
    const nearby=p&&p.z<-95&&p.y<9
    if(nearby&&!capsule){
      capsule=prototype.clone()
      capsule.name='Aphelion / recovery capsule'
      scene.add(capsule)
    }
    if(capsule){
      capsule.visible=!!nearby
      if(nearby){
        const approach=THREE.MathUtils.smoothstep(-p.z,95,104)
        capsule.position.set(Math.sin(time*.228)*17.4,22.42+1.76*Math.sin(time*.311),-215.6-225*(1-approach))
        capsule.scale.setScalar(.89*approach)
        capsule.rotation.set(.093,2.23+.398*Math.sin(time*.213),.22*Math.sin(time*.421),'YXZ')
      }
    }
    for(const {craft,origin,delta,duration,phase} of vessels) {
      const f=(time/duration+phase)%1
      craft.position.copy(origin).addScaledVector(delta,f)
      craft.position.y+=.48*Math.sin(phase*9+time*.27)
      craft.rotation.z=.035*Math.sin(f*12+phase*5)
      // The long return path goes behind the outer hab ring.
      craft.visible=f>.025&&f<.95
    }
  }
  update(0)
  return update
}
