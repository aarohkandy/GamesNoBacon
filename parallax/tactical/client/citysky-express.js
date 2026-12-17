import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau=2*Math.PI
const dark=0x132435,body=0x738292,roof=0x9da8b0,glass=0x16314a,edge=0x3b4d5e
const cold=0x8af4ff,hot=0xff4a22,amber=0xffb667,ivory=0xffead1

// A commuter cabin and its rooftop fan nacelles. All parts are rigid, so each
// transit line shares two draws (lit hulls and their additive running lights).
function cabin(express) {
  const solid=[],glow=[]
  function paint(g,tint,light=false) {
    const color=new T.Color(tint)
    const pack=g.index?g.toNonIndexed():g
    const colors=new Float32Array(pack.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
    pack.setAttribute('color',new T.BufferAttribute(colors,3))
    pack.deleteAttribute('uv')
    ;(light?glow:solid).push(pack)
  }
  function box(x,y,z,w,h,d,tint,light=false) {
    paint(new T.BoxGeometry(w,h,d).translate(x,y,z),tint,light)
  }
  const len=express?6.7:3.7
  const half=len/2
  function skin(profile,tint) {
    // A varying elliptical section avoids cubic silhouettes in distant flight.
    const vertices=[]
    const ring=(j,i)=>{
      const [x,y,w,h]=profile[j]
      const angle=i/12*tau
      const curved=value=>Math.sign(value)*Math.pow(Math.abs(value),.7)
      return [x,y+curved(Math.cos(angle))*h,curved(Math.sin(angle))*w]
    }
    for(let j=0;j<profile.length-1;j++)for(let i=0;i<12;i++) {
      const a=ring(j,i),b=ring(j,i+1),c=ring(j+1,i+1),d=ring(j+1,i)
      vertices.push(...a,...b,...c,...a,...c,...d)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.computeVertexNormals()
    paint(g,tint)
  }
  skin([[-half-.21,.01,.03,.09],[-half,-.02,.78,.36],[-half+.85,-.11,.98,.39],
    [half-.51,-.105,.91,.34],[half+.44,-.03,.66,.2],[half+.55,-.02,.03,.03]],body)
  skin([[-half+.12,.15,.58,.09],[-half+.64,.25,.82,.43],
    [half-.82,.25,.81,.40],[half+.28,.12,.68,.045]],glass)
  box(.02,.66,0,len-1.47,.086,1.26,roof)
  box(-.19,-.435,0,len-.4,.18,1.14,dark)
  for(let i=-1;i<=1;i++)box(-half-.02,.02,i*.5,.19,.12,.3,hot,true)
  for(const sign of [-1,1]){
    // Guide lamps, wide window line, and backlit passenger bays.
    box(0,.10,sign*.92,len-.76,.07,.09,express?amber:cold,true)
    box(0,-.12,sign*.95,len-.42,.10,.09,edge)
    box(half+.39,-.025,sign*.56,.19,.13,.33,ivory,true)
    const windows=express?8:4
    const pitch=(len-1.6)/windows
    for(let j=0;j<windows;j++) {
      const x=-half+.81+(j+.5)*pitch
      box(x,.395,sign*.799,pitch*.82,.255,.04,express?(j%3===0?0x4e7a97:0xe3bb84):0x5189a9,true)
      box(x-.48*pitch,.406,sign*.803,.043,.46,.04,dark)
    }
    for(const dir of [-1,1]){
      const x=dir*(half-.61),z=sign*.996
      const turbine=new T.CylinderGeometry(.32,.38,.95,8)
      turbine.rotateZ(Math.PI/2).translate(x,-.21,z)
      paint(turbine,dark)
      for(const p of [-.32,.34]){
        const rim=new T.CylinderGeometry(.365,.365,.056,8)
        rim.rotateZ(Math.PI/2).translate(x+p,-.21,z)
        paint(rim,edge)
      }
      const motor=new T.CylinderGeometry(.28,.28,.055,8)
      motor.rotateZ(Math.PI/2).translate(x-.486,-.21,z)
      paint(motor,cold,true)
    }
  }
  return [mergeGeometries(solid),mergeGeometries(glow)]
}

function wakes(express) {
  const positions=[],colors=[]
  const start=express?-3.2:-1.78
  const length=express?6.2:4.4
  for(const side of [-1,1])for(const y of [-.24,.02]){
    const z=side*(y<0?1:.61)
    const width=y<0?.14:.055
    const glow=y<0?[.068,.47,.65]:[.81,.13,.048]
    // The second ribbon is horizontal, keeping the wake readable from below.
    for(const axis of [0,1]){
      for(const [t,h] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]) {
        const r=width*h*(1-.78*t)
        positions.push(start-t*length,y+r*axis,z+r*(1-axis))
        colors.push(...glow.map(c=>c*(1-t)))
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}

function line(scene,express,lanes) {
  const [hull,lights]=cabin(express)
  const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.58})
  const glow=new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const streak=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.56,
    blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,forceSinglePass:true})
  const count=lanes.reduce((n,l)=>n+l[5],0)
  const fleet=[
    new T.InstancedMesh(hull,solid,count),
    new T.InstancedMesh(lights,glow,count),
    new T.InstancedMesh(wakes(express),streak,count),
  ]
  for(let i=0;i<fleet.length;i++){
    const mesh=fleet[i]
    mesh.name='Rain District / '+(express?'airbus ':'taxi ')+['hulls','lamps','wakes'][i]
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    if(i)mesh.renderOrder=10
    scene.add(mesh)
  }
  // Interleave priorities once, preserving every flight corridor at low cost.
  const schedule=[]
  for(const parity of [0,1])for(const [axis,v,y,speed,offset,n] of lanes){
    for(let i=parity;i<n;i+=2)schedule.push({axis,v,y,speed,phase:offset+190*i/n,bob:i*1.9})
  }
  const sparse=lanes.reduce((sum,l)=>sum+Math.ceil(l[5]/2),0)
  const tmp=new T.Object3D()
  return (t,reduced)=>{
    const active=reduced?sparse:count
    fleet[2].visible=!reduced
    for(let k=0;k<active;k++){
      const {axis,v,y,speed,phase,bob}=schedule[k]
      const distance=(t*Math.abs(speed)+phase)%190
      const u=(distance-95)*Math.sign(speed)
      const scale=T.MathUtils.smoothstep(Math.min(distance,190-distance),0,18)
      tmp.position.set(axis?u:v,y+.42*Math.sin(.027*u+bob),axis?v:u)
      tmp.rotation.set(0,(axis?0:-Math.PI/2)+(speed>0?0:Math.PI),.018*Math.cos(.027*u+bob))
      tmp.scale.setScalar(Math.max(.001,scale))
      tmp.updateMatrix()
      for(const obj of fleet)if(obj.visible)obj.setMatrixAt(k,tmp.matrix)
    }
    for(const obj of fleet){
      obj.count=active
      if(obj.visible)obj.instanceMatrix.needsUpdate=true
    }
  }
}

export function buildCityExpress(scene,quality) {
  const low=quality==='low'
  // Each lane is in the space between the perimeter barrier and the first
  // tower. Paired opposite routes have distinct altitudes and approach rates.
  const taxis=line(scene,false,[
    [1,-42,20,-12.1,73,low?2:4],[1,43,16,15.5,40,low?2:4],
    [0,-43,18,13.7,37,low?2:3],[0,41,20,-11.4,14,low?2:3],
  ])
  const bus=line(scene,true,[
    [1,-45,27,7.4,105,2],[1,47,24,-7.7,13,2],
    [0,-47,29,-7.25,76,2],[0,46,26,8.5,61,2],
  ])
  const tick=(t,reduced=false)=>{taxis(t,reduced);bus(t,reduced)}
  tick(0)
  return tick
}
