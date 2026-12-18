import * as T from 'three'
import { Hull } from './void-hull.js'
import { hullFinish } from './orbital-materials.js'

const ice=0x50c6fc, lamp=0x9deaff, orange=0xc85029, brass=0xb88d61, silver=0x94a6ab
const bone=0xc9c6b8, mist=0x9cacaf, midnight=0x172431, slate=0x4d6272, glass=0x15435d
const sides=[-1,1]

// Keep the original extrusions and dimensions. Split the texture seam and
// end caps so reflections roll around the engines but stop at machined edges.
class PlatedHull extends Hull {
  normals=[]
  uv=[]
  beam(a,b,width,height,color,glow=0,taper=1,count=4) {
    const blank=new Hull()
    blank.beam(a,b,width,height,color,glow,taper,count)
    const points=Array.from({length:count*2},(_,i)=>new T.Vector3().fromArray(blank.position,3*i))
    const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a))
    const length=axis.length()
    axis.normalize()
    const faces=points.slice(0,count).map((p,i)=>{
      const edge=new T.Vector3().subVectors(points[(i+1)%count],p)
      return edge.cross(new T.Vector3().subVectors(points[i+count],p)).normalize()
    })
    const offset=a[0]*.84+a[2]*.34+.17
    const add=(point,normal,u,v)=>{
      this.vertex(point.x,point.y,point.z,color,glow)
      this.normals.push(normal.x,normal.y,normal.z)
      this.uv.push(u,v)
    }
    const perimeter=count===4?2*(width+height):Math.PI*(width+height)*.5
    for(let i=0;i<count;i++){
      const j=(i+1)%count,k=this.emission.length
      for(const t of [i,j]){
        const normal=faces[i].clone()
        if(count>4){
          const next=faces[t===i?(i+count-1)%count:j]
          normal.lerp(next,count===8?.26:.5).normalize()
        }
        const v=.078+perimeter*(t===i?i:i+1)/count
        add(points[t],normal,offset,v)
        add(points[t+count],normal,offset+length*.84,v)
      }
      this.index.push(k,k+2,k+3,k,k+3,k+1)
    }
    const across=new T.Vector3().subVectors(points[1],points[0]).normalize()
    const up=new T.Vector3().crossVectors(axis,across)
    for(const side of sides){
      const normal=axis.clone().multiplyScalar(side),k=this.emission.length
      for(let i=0;i<count;i++){
        const point=points[side>0?count+i:count-1-i]
        add(point,normal,point.dot(across)+.13,point.dot(up)+.21)
      }
      this.cap(k,count)
    }
  }
}

// An autonomous flight-line inspector. Local +X is forward. Both engines,
// carrier fins, instruments and status lights share a single indexed mesh.
function airframe(group) {
  const h=new PlatedHull()
  const fuselage=(a,b,width,height,c,scale=1)=>h.beam(a,b,width,height,c,0,scale,8)
  fuselage([-1.19,.04,0],[-.68,.018,0],.55,.39,slate,1.52)
  fuselage([-.68,.018,0],[.59,0,0],.85,.6,midnight,.98)
  fuselage([-.62,.072,0],[.53,.062,0],.865,.53,bone)
  fuselage([.57,.025,0],[1.31,-.034,0],.84,.54,mist,.67)
  fuselage([1.294,-.034,0],[1.54,-.048,0],.583,.375,midnight,.75)
  fuselage([1.52,-.048,0],[1.63,-.06,0],.455,.292,orange,.61)
  fuselage([.38,.24,0],[1.18,.097,0],.65,.269,glass,.58)
  fuselage([-.81,.24,0],[.44,.278,0],.59,.24,slate,.93)
  h.box(-.24,.4,0,.62,.09,.34,slate)
  h.box(-.22,.447,0,.26,.013,.063,lamp,1.65)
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
    h.beam([.184,-.019,z],[.221,-.021,z],.507,.468,silver,0,.97,12)
    h.tube([.501,-.036,z],[.547,-.036,z],.318,slate,.9)
    h.tube([.54,-.036,z],[.56,-.036,z],.216,glass)
    h.tube([.558,-.036,z],[.566,-.036,z],.1,lamp,1,3.4)
    for(const [x,l,r,c,power] of [
      [-1.574,.057,.28,lamp,4],[-1.535,.097,.371,slate,0],[-1.445,.085,.414,brass,0],
      [-1.371,.039,.429,ice,1.45],[-1.334,.163,.467,midnight,0],[-1.18,.43,.501,mist,0],
      [-.763,.112,.51,orange,0],[-.658,.151,.476,slate,0]
    ])h.beam([x,-.04,z],[x+l,-.04,z],r,r,c,power,1,16)
    h.beam([-.7,.144,z],[-1.21,.542,z+.182*s],.132,.36,slate,0,.6)
    h.beam([-.71,.154,z],[-1.15,.53,z+.183*s],.147,.181,orange,0,.55)
    h.box(-1.185,.528,z+.183*s,.086,.031,.072,orange,3.3)
    // Hinged service hatch, two locking dogs and a recessed pull handle.
    h.box(-.251,-.011,.935*s,.59,.25,.052,midnight)
    h.box(-.251,-.011,.958*s,.548,.211,.032,mist)
    for(const x of [-.42,-.08]){
      h.box(x,.086,.972*s,.087,.032,.024,slate)
      h.box(x,-.096,.977*s,.054,.042,.018,brass)
    }
    h.box(-.253,-.017,.976*s,.162,.058,.009,midnight)
    h.box(-.253,-.017,.985*s,.123,.016,.012,silver)
    h.box(.083,-.02,.955*s,.037,.124,.02,orange)
    h.box(.083,.073,.955*s,.031,.023,.02,ice,2.3)
    // Exhaust louvres and the short fuel return between clamp rings.
    h.box(-.98,-.048,.96*s,.318,.144,.019,midnight)
    for(let i=0;i<6;i++)h.box(-1.102+i*.049,-.048,.971*s,.019,.131,.013,slate)
    h.tube([-1.292,-.17,.89*s],[-.712,-.17,.918*s],.034,brass)
    for(const x of [-1.25,-.797])h.box(x,-.17,(x< -1?.89:.914)*s,.046,.071,.069,slate)
    h.beam([.647,-.029,.383*s],[1.18,-.049,.307*s],.031,.116,midnight)
    for(let i=0;i<5;i++)h.box(.702+.091*i,-.04,(.396-.013*i)*s,.024,.091,.02,slate)
    h.beam([.66,-.133,.343*s],[1.19,-.133,.26*s],.035,.029,slate)
    h.beam([1.31,-.03,.276*s],[1.429,-.038,.237*s],.023,.033,ice,1.95)
    h.beam([-.94,.07,z],[-1.13,-.335,z-.104*s],.066,.079,midnight)
    h.beam([-.94,-.296,z-.095*s],[-1.16,-.312,z-.095*s],.091,.073,silver)
  }
  const finish=hullFinish(256)
  const shell=new T.MeshStandardMaterial({vertexColors:true,...finish,metalnessMap:finish.roughnessMap,
    normalScale:new T.Vector2(.4,.4),metalness:.64,roughness:.73,envMapIntensity:1.28})
  shell.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float emission; varying float vBurn;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurn = emission;')
    shader.fragmentShader='varying float vBurn;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBurn;')
  }
  h.build(group,shell,null,'Swift 07 / inspection skiff')
  const geometry=group.children[0].geometry
  geometry.setAttribute('normal',new T.Float32BufferAttribute(h.normals,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(h.uv,2))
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
    indices.push(k,k+1,k+2,k+1,k+3,k+2)
  }
  for(const s of sides) {
    const a=[-1.575,-.04,.716*s],b=[-2.72,-.04,.716*s]
    ribbon(a,b,[0,.175,0],[0,.065,0],0)
    ribbon(a,b,[0,0,.175],[0,0,.065],0)
  }
  ribbon([0,0,0],[0,0,0],[.123,0,0],[.47,0,0],1)
  ribbon([0,0,-.57],[0,0,.57],[.69,0,0],[.69,0,0],2)
  ribbon([0,-.17,0],[0,.17,0],[.26,0,0],[.26,0,0],3)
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
          vec3 origin=(modelMatrix*vec4(.66,-.481,0.,1.)).xyz;
          vec3 end=vec3(origin.x+.46*sin(clock*3.1),.024,origin.z-.21);
          if(mode>2.5){
            p.xyz=origin+position*mat3(viewMatrix);
          }else if(mode>1.5){
            p.xyz=end+position;
          }else{
            vec3 across=normalize(cross(cameraPosition-origin,end-origin));
            p.xyz=mix(origin,end,uv.x)+across*position.x;
          }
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
        vec3 color=vec3(.16,.78,1.62);
        if(channel<.5){
          float core=(1.-v.x)*(1.-v.x);
          color=mix(vec3(.047,.46,1.76),vec3(.68,1.82,2.87),core*edge);
          a=core*edge*(.86+.09*sin(32.*v.x-clock*21.));
        }else if(channel<1.5){
          float lens=pow(1.-v.x,7.);
          float dust=.94+.06*sin(v.x*62.+clock*1.6);
          a=edge*dust*(.096+.34*lens);
        }else{
          float radius=length(vec2(v.x*2.-1.,v.y));
          float falloff=max(0.,1.-radius);
          a=channel<2.5?.52*falloff*falloff:1.42*falloff*falloff*falloff;
        }
        gl_FragColor=vec4(color,a*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const glow=new T.Mesh(geo,mat)
  glow.name='Swift 07 / vectored thrust and inspection beam'
  glow.frustumCulled=false
  glow.renderOrder=4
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
