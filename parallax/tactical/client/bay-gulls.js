import * as T from 'three'
import { streetscape } from './metro-kit.js'

// Each circuit is over water, above a clear channel or high over the
// roofs. Staggered periods let pairs separate and meet again on a turn.
const paths=[
  // centre x,z, altitude, radii, ground speed, initial phase, vertical excursion
  [-14,-149,3.78,23,9.3,7.3,.2,1.12],
  [-72,-31,14.23,13.8,23.1,-8.3,2.01,1.79],
  [-36,-72,15.29,34.1,13.8,8.6,2.61,2.05],
  [2,-84.7,7.48,19.6,5.3,-6.2,.4,1.23],
  [-75,-105,10.32,18.9,28.6,9.2,.6,1.26],
  [-4,-5,28.17,20.3,44.6,9.4,1.1,3.36],
  [-16,-149.9,4.86,22.1,10.3,7.01,-.127,1.08],
  [-74,-34,15.62,14.2,22.7,-8.67,2.39,1.96],
  [-33,-69,14.257,33.24,14.4,8.46,2.2,2.41],
  [2.9,-84.1,8.719,17.9,6.2,-6.77,.721,1.062],
  [-19,-36,24.7,31.9,22.6,-8.7,3.14,2.59],
  [14,-151,6.44,26.85,12.4,-9.79,-1.76,2.312]
]
const sides=[-1,1],tau=Math.PI*2
const chalk=0xf4f0dd,smoke=0xaab0af,mantle=0x58616c,ink=0x242630
const bill=0xe9aa45

// Body coordinates are in metres. The breast, nape and lower jaw are a
// sequence of elliptical sections, with flat colour breaks at the mantle.
function body(f,low) {
  const sections=[
    [-.222,.031,.024,.021],[-.131,.006,.074,.052],[-.038,.003,.093,.079],
    [.062,0,.096,.088],[.145,.013,.071,.061],[.189,.044,.054,.054],
    [.247,.052,.052,.048],[.271,.051,.027,.029],
    [.302,.05,.018,.014],[.338,.043,.011,.012],[.35,.034,.002,.002]
  ]
  const n=low?6:8
  function point(i,k){
    const [z,y,w,h]=sections[i]
    return f.p(w*Math.cos(k*tau/n),y+h*Math.sin(k*tau/n),z)
  }
  for(let j=1;j<sections.length;j++)for(let k=0;k<n;k++){
    let tone=chalk
    if(j<4&&k<n/2)tone=mantle
    if(j>7)tone=j===9&&k>=n/2?0xbe452b:bill
    f.quad('plume',tone,point(j-1,k),point(j-1,k+1),point(j,k+1),point(j,k),zero)
  }
  for(const s of sides){
    const eye=(y,z)=>f.p(s*.053,y,z)
    f.quad('plume',ink,eye(.06,.232),eye(.059,.248),eye(.074,.248),eye(.073,.232),zero)
    const leg=(x,y,z)=>f.p(s*x,y,z)
    f.quad('plume',0xc98f80,leg(.031,-.047,-.061),leg(.046,-.047,-.061),
      leg(.066,-.034,-.207),leg(.052,-.032,-.203),zero)
  }
  for(let k=0;k<7;k++){
    const tip=(j,v)=>f.p((j-3.5)*(.017+.015*v),.029-v*.031,-.164-v*(.134-.004*Math.abs(j-3.5)))
    f.quad('plume',k%2===0?chalk:0xded9c8,tip(k,0),tip(k+1,0),tip(k+1,1),tip(k,1),zero)
  }
}

const zero=[0,0,0,0,0,0,0,0]

// Encode the two articulated joints as signed vertex groups in UV.x.
// Shoulder and wrist share a spanwise edge. The primary feathers fan
// aft from the wrist and finish in displaced white tips.
function wing(f,s,low){
  const sections=[
    [.055,.041,.089,-.144],[.186,.061,.118,-.162],
    [.36,.059,.143,-.127],[.527,.043,.067,-.157],[.669,.016,-.027,-.199]
  ]
  const at=(j,k)=>{
    const [x,y,a,b]=sections[j]
    return f.p(s*x,y+.021*Math.sin(k*Math.PI),a*(1-k)+b*k)
  }
  for(let j=1;j<sections.length;j++){
    const region=(j>2?2:1)*s
    const mask=[region,0,region,0,region,0,region,0]
    for(let k=0;k<3;k++){
      const tone=k===0?smoke:k===1?mantle:j===4?ink:smoke
      f.quad('plume',tone,at(j-1,k/3),at(j,k/3),at(j,(k+1)/3),at(j-1,(k+1)/3),mask)
    }
    const n=low?2:4
    for(let i=0;i<n;i++){
      const feather=(t,q)=>{
        const a=at(j-1,1),b=at(j,1)
        return [a[0]+(b[0]-a[0])*t+s*.018*q,a[1]+(b[1]-a[1])*t-.008*q,
          a[2]+(b[2]-a[2])*t-.04*q]
      }
      f.quad('plume',j===4?ink:chalk,feather(i/n,0),feather((i+1)/n,0),
        feather((i+.76)/n,1),feather((i+.089)/n,1),mask)
    }
  }
  const mask=[s*2,0,s*2,0,s*2,0,s*2,0]
  for(let j=0;j<6;j++){
    const t=j/6
    const tip=(a,u)=>{
      const base=at(4,t+a/6)
      return [
        base[0]+s*u*(.146-.107*t-.009*a),
        base[1]-.031*u+.009*Math.sin(j*3.84),
        base[2]-u*(.109-.081*t-.009*a)
      ]
    }
    f.quad('plume',ink,tip(0,0),tip(0,.83),tip(.94,.831),tip(1,0),mask)
    f.quad('plume',j%2===0?chalk:ink,tip(0,.83),tip(.1,1),tip(.64,.983),tip(.94,.831),mask)
  }
}

function plumage(states){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.862,side:T.DoubleSide})
  material.customProgramCacheKey=()=>'bay-gulls-'+states.length
  material.onBeforeCompile=program=>{
    program.uniforms.hingeAngles={value:states}
    const declarations=`
      uniform vec2 hingeAngles[${states.length}];
      vec2 flap(vec2 p, float angle) {
        float c=cos(angle), s=sin(angle);
        return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
      }
    `
    program.vertexShader=declarations+program.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec2 joint=hingeAngles[gl_InstanceID]*sign(uv.x);
        float wrist=step(1.5,abs(uv.x))*joint.y;
        objectNormal.xy=flap(objectNormal.xy,joint.x+wrist);
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 elbow=vec2(.36*sign(uv.x),.059);
        vec2 root=vec2(.055*sign(uv.x),.041);
        transformed.xy=elbow+flap(transformed.xy-elbow,wrist);
        transformed.xy=root+flap(transformed.xy-root,joint.x);
      `)
  }
  return material
}

export function westernGulls(scene,low){
  const kit=streetscape(low),f=kit.frame()
  body(f,low)
  for(const s of sides)wing(f,s,low)
  const count=low?6:paths.length
  const states=Array.from({length:count},()=>new T.Vector2())
  const material=plumage(states)
  const source=/** @type {T.Mesh} */ (kit.finish('Gull',{plume:material}).children[0])
  const flock=new T.InstancedMesh(source.geometry,material,count)
  flock.name='San Francisco / western gulls'
  flock.frustumCulled=false
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(flock)
  const v=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const mat=new T.Matrix4(),turn=new T.Matrix4()
  function update(seconds){
    for(let i=0;i<count;i++){
      const [x,z,y,rx,rz,speed,bias,excursion]=paths[i]
      const omega=speed/Math.sqrt(rx*rz)
      const a=omega*seconds+bias,dx=rx*Math.cos(a),dz=rz*Math.sin(a)
      const phase=a*2+bias
      // Align the breast with the tangent. Horizontal acceleration in
      // the bird's own frame determines how far it rolls into the turn.
      v.set(-rx*Math.sin(a)*omega,2*omega*excursion*Math.cos(phase),rz*Math.cos(a)*omega).normalize()
      right.set(v.z,0,-v.x).normalize()
      up.crossVectors(v,right)
      const bank=Math.atan2((dx*right.x+dz*right.z)*omega*omega,9.81)
      const beat=seconds*(16.91+i*.197)+i*1.914
      const lift=T.MathUtils.smoothstep(Math.sin(seconds*(.938+.021*i)+bias*6.54),.07,.842)
      const sweep=.727*lift*Math.sin(beat)
      const fold=-.23+lift*(.436*Math.cos(beat-.61)-.136)
      states[i].set(.153+sweep,fold)
      mat.makeBasis(right,up,v).multiply(turn.makeRotationZ(bank))
      mat.setPosition(x+dx,y+excursion*Math.sin(phase)-sweep*.039,z+dz)
      flock.setMatrixAt(i,mat)
    }
    flock.instanceMatrix.needsUpdate=true
  }
  update(0)
  return update
}
