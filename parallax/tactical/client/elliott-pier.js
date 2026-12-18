import { station } from './seattle-terminal.js'
import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { saltWater, tide, pier } from './elliott-water.js'

const tau = Math.PI * 2
const gunmetal = 0x243345, sand = 0xaca69b, enamel = 0xffeace, blue = 0x23576b
const strobe = new T.Color(0xa4dcff).multiplyScalar(2.16)
const warm = new T.Color(0xffb764).multiplyScalar(1.6)
const paint = new T.Color(0xc2cedb)

// The truss and the passenger cars have separate transforms. Cabins stay
// level as the spokes orbit their common axle.
function greatWheel(scene,low,materials,dock) {
  const r=pier.radius
  dock.box(0,1.02,0,36,.56,15.5,gunmetal)
  dock.box(0,.76,0,36.5,.36,15.8,enamel)
  for(const s of [-1,1]){
    dock.box(0,1.37,s*7.68,36,.183,.18,warm,'lit')
    for(let i=-4;i<=4;i++){
      dock.pipe(i*4, -2.1,s*6.6,.36,5.62,gunmetal)
      dock.pipe(i*4, 2,s*7.58,.055,1.42,enamel)
    }
    dock.box(0,2.63,s*7.6,36,.057,.091,gunmetal)
    for (const dir of [-1,1]) {
      const x=dir*10
      dock.beam(x,1,0,pier.y,s*3.51,.86,1.49,paint)
      dock.beam(x,1,0,pier.y,s*4.27,.16,.035,strobe,'lit')
    }
  }
  dock.box(0,pier.y,0,1.4,1.4,10,gunmetal)
  const kit=streetscape(low)
  const ring=kit.frame()
  const point=(i,radius)=>[Math.sin(tau*i/42)*radius,Math.cos(tau*i/42)*radius]
  const link=(a,b,t,w,col,key='steel')=>ring.beam(a[0],a[1],b[0],b[1],t,w,w,col,key)
  for(let i=0;i<42;i++){
    const a=point(i,r),b=point(i+1,r),c=point(i+.5,r-1.76)
    const hub=point(i,1.2)
    for(const s of [-1,1]){
      const depth=s*1.78
      link(a,b,depth,.28,paint)
      link(a,c,depth,.14,sand)
      link(b,c,depth,.14,sand)
      link(a,b,depth+s*.17,.137,i%7===0?warm:strobe,'lit')
      link(hub,point(i+1,1.2),depth,.54,paint)
      if(i%3===0) {
        link(hub,c,depth,.25,sand)
        link(hub,c,depth+s*.14,.08,strobe,'lit')
      }else if(!low)link(hub,c,depth,.061,paint)
    }
    ring.box(a[0],a[1],0,.18,.18,3.87,gunmetal)
  }
  const wheel=kit.finish('Seattle / Great Wheel',materials)
  const cabin=streetscape(low), f=cabin.frame()
  f.box(0,-.38,0,1.87,1.48,2.34,blue)
  f.box(0,-1.01,0,1.71,.45,2.47,enamel)
  f.box(0,.46,0,1.83,.3,2.32,paint)
  for (const s of [-1,1]){
    f.face(0,-.23,s*1.18,1.66,.66,warm,'lit')
    f.box(.91*s,-.205,0,.12,.74,2.18,0x587883)
    f.box(.91*s,-.235,0,.13,.12,2.19,warm,'lit')
  }
  const ka=cabin.finish('Pier 57 / gondolas',materials)
  const cars=ka.children.map(part=>{
    if(!(part instanceof T.Mesh))throw Error('Missing gondola mesh')
    const inst=new T.InstancedMesh(part.geometry,part.material,42)
    inst.name=part.name
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    inst.boundingSphere=new T.Sphere(new T.Vector3(),r+4)
    return inst
  })
  const signal=cars.find(mesh=>mesh.name.endsWith('/ lit'))
  const pulse=new T.Color()
  // Allocate the per-instance color buffer before the material compiles.
  for(let i=0;i<42;i++)signal.setColorAt(i,pulse)
  const root=new T.Group()
  root.add(wheel,...cars)
  root.position.set(pier.x,pier.y,pier.z)
  root.rotation.y=pier.yaw
  scene.add(root)
  const m=new T.Matrix4()
  return time=>{
    wheel.rotation.z=time*tau/221
    const beat=(.5+.5*Math.sin(time*2.1))**2
    pulse.setRGB(1.09-beat*.78,1+beat*1.28,1+beat*8.69)
    signal.setColorAt(16,pulse)
    signal.instanceColor.needsUpdate=true
    for(let i=0;i<42;i++){
      const a=i*tau/42-wheel.rotation.z
      m.makeTranslation(Math.sin(a)*r,Math.cos(a)*r,0)
      for(const mesh of cars)mesh.setMatrixAt(i,m)
    }
    for(const mesh of cars)mesh.instanceMatrix.needsUpdate=true
  }
}

function soundFerry(scene,low,materials) {
  const kit=streetscape(low), f=kit.frame()
  const green=0x12604c, pearl=0xe0e4dc, glazing=0x2e3c4e
  f.box(0,.27,0,69,1.72,13.56,green)
  f.box(0,1.15,0,72,.5,14.45,pearl)
  f.box(0,2.97,0,55,3.19,12.96,pearl)
  f.box(0,5.86,0,48,2.63,12.41,pearl)
  f.box(0,7.26,0,50,.31,12.46,green)
  for(const s of [-1,1]){
    const side=kit.frame(0,6.51*s,0,s)
    side.box(0,4.46,0,58,.47,.44,green)
    for(let i=-10;i<=10;i++){
      side.face(i*2.48,2.86,.06,2.27,2.18,glazing)
      side.face(i*2.48,3.77,.073,2.06,.19,warm,'lit')
    }
    for(let i=-9;i<=9;i++){
      side.face(i*2.47,5.94,-.289,2.29,1.44,i%4?0xffe5b7:0xcaa77e,'lit')
      side.box(i*2.47,5.91,-.25,.071,1.66,.11,glazing)
    }
    for(let i=-4;i<=4;i++)side.box(i*3.4,7.92,-.89,2.7,.92,.96,0xe97333)
    f.box(s*18,8.44,0,7.8,2.34,7.8,pearl)
    f.box(s*18,9.29,0,8.57,1.25,8.5,glazing)
    f.box(s*18,10.03,0,9,.38,8.66,pearl)
    f.box(s*20,11.81,0,.21,3.62,.21,pearl)
    f.box(s*20,12.37,0,.13,.16,3.14,pearl)
    f.box(s*20,13.72,0,.36,.36,.36,s===1?strobe:0xff2d1f,'lit')
    f.box(s*4.5,8.63,0,4,2.64,4.4,green)
    f.box(s*4.5,10.06,0,4.12,.45,4.47,gunmetal)
  }
  const ship=kit.finish('Seattle / Bainbridge sailing',materials)
  scene.add(ship)
  ship.rotation.y=-Math.atan2(1,.148)
  const tick=time=>{
    const z=(time*4.15+348)%746-373
    ship.position.set(-164+.148*z,tide+.12*Math.sin(time*1.05),z)
    ship.rotation.x=.014*Math.sin(time*.68)
    ship.rotation.z=.008*Math.sin(time*.91)
  }
  return {position:ship.position,tick}
}

function terminals(scene,low,materials){
  const kit=streetscape(low), dock=kit.frame(pier.x,pier.z,Math.sin(pier.yaw),Math.cos(pier.yaw))
  const spin=greatWheel(scene,low,materials,dock)
  station(kit,low)
  scene.add(kit.finish('Seattle / terminal',materials))
  return spin
}

export function waterfront(scene,quality,uniforms) {
  const low=quality==='low'
  const materials={
    steel:new T.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.48,fog:false}),
    trim:new T.MeshStandardMaterial({vertexColors:true,metalness:.41,roughness:.32,fog:false}),
    lit:new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide})
  }
  const spin=terminals(scene,low,materials)
  const ferry=soundFerry(scene,low,materials)
  saltWater(scene,low,uniforms,ferry.position)
  return time=>{spin(time);ferry.tick(time)}
}
