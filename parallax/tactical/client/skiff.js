import * as T from 'three'
import { Hull } from './void-hull.js'

const ice=0x75e7ff, lamp=0xd1fbff, orange=0xc7461e, brass=0xbc8352, silver=0x8a9ca4
const bone=0xe0e3db, mist=0xafbec1, midnight=0x101e2b, slate=0x364654, glass=0x15435d
const sides=[-1,1]

// An autonomous flight-line inspector. Local +X is forward. Both engines,
// carrier fins, instruments and status lights share a single indexed mesh.
function airframe(group) {
  const h=new Hull()
  const fuselage=(a,b,width,height,c,scale=1)=>h.beam(a,b,width,height,c,0,scale,8)
  fuselage([-1.19,.04,0],[-.68,.018,0],.55,.39,slate,1.52)
  fuselage([-.68,.018,0],[.59,0,0],.85,.6,midnight,.98)
  fuselage([-.62,.072,0],[.53,.062,0],.865,.53,bone)
  fuselage([.57,.025,0],[1.31,-.034,0],.84,.54,mist,.67)
  fuselage([1.294,-.034,0],[1.54,-.048,0],.583,.375,midnight,.75)
  fuselage([1.52,-.048,0],[1.63,-.06,0],.455,.292,orange,.61)
  fuselage([.38,.24,0],[1.18,.097,0],.65,.269,glass,.58)
  fuselage([-.81,.24,0],[.44,.278,0],.59,.24,slate,.93)
  h.box(-.24,.4,0,.62,.09,.34,orange)
  h.box(-.22,.447,0,.4,.013,.067,lamp,2)
  for(let i=0;i<6;i++)h.box(-.7+i*.13,-.264,0,.088,.04,.54,slate)
  for(const [y,r,c,emit] of [[-.256,.46,slate,0],[-.319,.398,brass,0],[-.37,.36,midnight,0],[-.417,.26,ice,4]]){
    h.tube([.66,y,0],[.66,y-.063,0],r,c,.94,emit)
  }
  for(const s of sides) {
    const z=.716*s
    h.beam([.24,0,.28*s],[-.25,.035,z],1.21,.19,slate,0,.64)
    h.beam([.59,.072,.23*s],[-.11,.093,z],.47,.078,orange,0,.78)
    h.beam([-.81,.075,.21*s],[-.76,.088,z],.36,.19,silver)
    h.beam([-.62,-.04,z],[.16,-.018,z],.49,.45,midnight,0,1,12)
    h.beam([.15,-.018,z],[.51,-.036,z],.5,.46,bone,0,.7,12)
    h.tube([.501,-.036,z],[.547,-.036,z],.318,slate,.9)
    h.tube([.54,-.036,z],[.56,-.036,z],.216,glass)
    h.tube([.558,-.036,z],[.566,-.036,z],.1,lamp,1,3.4)
    for(const [x,l,r,c,power] of [
      [-1.574,.057,.28,lamp,4],[-1.535,.097,.371,slate,0],[-1.445,.085,.414,brass,0],
      [-1.371,.09,.44,ice,3],[-1.282,.11,.467,midnight,0],[-1.18,.43,.501,mist,0],
      [-.763,.112,.51,orange,0],[-.658,.151,.476,slate,0]
    ])h.beam([x,-.04,z],[x+l,-.04,z],r,r,c,power,1,16)
    h.beam([-.7,.144,z],[-1.21,.542,z+.182*s],.132,.36,slate,0,.6)
    h.beam([-.71,.154,z],[-1.15,.53,z+.183*s],.147,.181,orange,0,.55)
    h.box(-1.185,.528,z+.183*s,.167,.036,.084,orange,4.4)
    h.box(-.244,-.01,.946*s,.693,.268,.043,orange)
    h.box(-.249,-.01,.972*s,.611,.223,.018,slate)
    h.box(-.435,-.013,.987*s,.161,.183,.018,bone)
    h.box(-.434,-.013,.997*s,.082,.109,.009,midnight)
    h.box(-.22,.061,.987*s,.15,.037,.02,bone)
    h.beam([-.162,.051,.987*s],[-.246,-.098,.987*s],.021,.041,bone)
    for(let i=0;i<4;i++)h.box(-.089+i*.03,-.028,.987*s,.011,.112,.012,ice,2)
    for(let i=0;i<6;i++)h.box(-1.11+i*.052,-.048,.964*s,.028,.111,.017,midnight)
    for(let i=0;i<5;i++)h.box(.673+.091*i,-.016,(.383-.015*i)*s,.062,.1,.02,slate)
    h.beam([.66,-.133,.343*s],[1.19,-.133,.26*s],.035,.029,ice,3.1)
    h.beam([1.31,-.03,.276*s],[1.504,-.041,.216*s],.034,.052,ice,3.8)
    h.beam([-.94,.07,z],[-1.13,-.335,z-.104*s],.066,.079,midnight)
    h.beam([-.94,-.296,z-.095*s],[-1.16,-.312,z-.095*s],.091,.073,silver)
  }
  const shell=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,
    metalness:.37,roughness:.39,envMapIntensity:1.28})
  shell.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float emission; varying float vBurn;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurn = emission;')
    shader.fragmentShader='varying float vBurn;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBurn;')
  }
  h.build(group,shell,null,'Swift 07 / inspection skiff')
}

// One additive draw for both tapered jets, a soft sweeping shaft and its pool.
// The shaft starts at the banked gimbal and ends on the horizontal deck.
function optics(group) {
  const positions=[],uv=[],modes=[],indices=[]
  function ribbon(a,b,u,v,mode){
    const k=modes.length
    for(const [p,r,t] of [[a,u,0],[b,v,1]])for(const s of sides){
      positions.push(p[0]+s*r[0],p[1]+s*r[1],p[2]+s*r[2])
      uv.push(t,s)
      modes.push(mode)
    }
    indices.push(k,k+1,k+2,k+1,k+2,k+3)
  }
  for(const s of sides) {
    const a=[-1.575,-.04,.716*s],b=[-2.88,-.04,.716*s]
    ribbon(a,b,[0,.246,0],[0,.087,0],0)
    ribbon(a,b,[0,0,.246],[0,0,.087],0)
  }
  ribbon([0,0,0],[0,0,0],[.128,0,0],[.552,0,0],1)
  ribbon([0,0,-.49],[0,0,.49],[.79,0,0],[.79,0,0],2)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('mode',new T.Float32BufferAttribute(modes,1))
  geo.setIndex(indices)
  const clock={value:0}
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,forceSinglePass:true,
    blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock},
    vertexShader:`
      attribute float mode;
      uniform float clock;
      varying vec2 v;
      varying float channel, strength;
      void main(){
        v=uv;
        channel=mode;
        vec4 p=modelMatrix*vec4(position,1.);
        strength=1.;
        if(mode>.5){
          vec3 origin=(modelMatrix*vec4(.66,-.477,0.,1.)).xyz;
          vec3 end=vec3(origin.x+.46*sin(clock*3.1),.024,origin.z-.21);
          p.xyz=position+(mode>1.5?end:mix(origin,end,uv.x));
          strength=1.-smoothstep(3.2,4.7,abs(origin.x));
        }
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform float clock;
      varying vec2 v;
      varying float channel, strength;
      void main(){
        float edge=1.-smoothstep(.0,1.,abs(v.y));
        float a;
        vec3 color=vec3(.142,.62,1.62);
        if(channel<.5){
          float core=(1.-v.x)*(1.-v.x);
          color=mix(vec3(.045,.33,1.6),vec3(.91,2.1,3.4),core*edge);
          a=core*edge*(.88+.08*sin(34.*v.x-clock*21.));
        }else if(channel<1.5) a=edge*(.036+.12*pow(1.-v.x,8.));
        else a=.31*pow(max(0.,1.-length(vec2(v.x*2.-1.,v.y))),2.);
        gl_FragColor=vec4(color,a*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const glow=new T.Mesh(geo,mat)
  glow.name='Swift 07 / vectored thrust and inspection beam'
  glow.frustumCulled=false
  glow.userData.skipDeckReflection=true
  group.add(glow)
  return clock
}

// Relative seconds from closest approach. The skiff drops into the clear
// apron, slows to scan Transfer, then accelerates up and away over the roofs.
export function skiffPose(t,command=false) {
  const x=2.72*t+.13*t**3, vx=2.72+.39*t*t
  const high=Math.exp(-.0038*x*x), aft=Math.exp(-.012*x*x)
  const dydx=.07904*x*high, dzdx=.0468*x*aft
  // Command has a narrower apron between the blast wall and the crew.
  // Its compact inspector sweeps in from the other side of the station.
  const side=command?-1:1
  return {x:x*side, y:(command?2.76:2.82)+10.4*(1-high),z:side*((command?25.4:25.05)+1.95*(1-aft)),
    scale:command?.88:1,
    yaw:(command?Math.PI:0)-Math.atan(dzdx), pitch:Math.atan2(dydx,Math.hypot(1,dzdx)),
    roll:.216+.072*Math.cos(1.7*t),speed:vx*Math.hypot(1,dydx,dzdx)}
}

export function launchSkiff(scene){
  const group=new T.Group()
  group.name='Swift 07 / transfer patrol'
  group.visible=false
  airframe(group)
  const clock=optics(group)
  scene.add(group)
  const relative=new T.Vector3(), right=new T.Vector3()
  const pv=new T.Matrix4(), frustum=new T.Frustum(), extent=new T.Sphere()
  const sound={distance:0,pan:0,speed:0}
  let lastTime=0, elapsed, round
  return (time,game,camera)=>{
    const t=9-game?.remaining
    if(game?.phase!=='buy'||!camera||!(Math.abs(t)<5.95)){
      group.visible=false
      elapsed=undefined
      return null
    }
    // Smooth 30 Hz snapshots gracefully and freeze with the solo buy clock.
    const dt=time-lastTime
    elapsed=round!==game.round||elapsed===undefined||dt<=0||Math.abs(elapsed-t)>.35
      ?t:T.MathUtils.damp(elapsed,t,26,dt)
    lastTime=time
    round=game.round
    // During the buy phase every listener is fixed on one of two aprons.
    // Draw and spatialize only their local patrol.
    const p=skiffPose(elapsed,camera.position.z<0)
    clock.value=elapsed
    group.scale.setScalar(p.scale)
    group.position.set(p.x,p.y,p.z)
    group.rotation.set(p.roll,p.yaw,p.pitch,'YZX')
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    extent.center.copy(group.position)
    extent.radius=Math.abs(p.x)<5.5?4.1:3.1
    group.visible=frustum.setFromProjectionMatrix(pv).intersectsSphere(extent)
    relative.setFromMatrixPosition(camera.matrixWorld).negate().add(group.position)
    sound.distance=relative.length()
    sound.pan=relative.dot(right.setFromMatrixColumn(camera.matrixWorld,0))/Math.max(.001,sound.distance)
    sound.speed=p.speed
    return sound
  }
}
