import * as T from 'three'
import { guideway } from './rainline-track.js'
import { streetscape } from './metro-kit.js'

const white = 0xffffff, ink = 0x152431, steel = 0x526575, gunmetal = 0x364f61
const aluminum = 0x99acb4, ceramic = 0xb0bcc0
const sky = 0x60eeff, amber = 0xffaf52, red = 0xff5747

export function rainLine() {
  // The upper concourse is on one long curve. Cambered rails, girders and
  // ribbons of glass are built from parallel offsets on the same spline.
  return new T.CatmullRomCurve3([
    new T.Vector3(-52,8.7,-4),new T.Vector3(-29,8.35,-5),
    new T.Vector3(-12,8.24,-1),new T.Vector3(7,8.24,1),
    new T.Vector3(22,8.51,4),new T.Vector3(42,9.3,2),new T.Vector3(54,10,-3),
  ])
}

export function buildTransit(scene,materials,loc,low) {
  const kit=streetscape(low),world=kit.frame()
  const route=rainLine()
  const n=low?38:72
  const at=(t,offset,y)=>{
    const point=route.getPointAt(Math.max(0,t)),a=route.getTangentAt(Math.max(0,t))
    // The subgrade continues through the whole terminal, beyond the stop.
    if(t<0)point.addScaledVector(a,t*route.getLength())
    return [point.x-a.z*offset,point.y+y,point.z+a.x*offset]
  }
  const rails=[[-2.4,-1.1,-1.95,-.43,steel,'steel'],[-2.39,-.43,-2.42,-.15,ink,'steel'],
    [-2.359,-.41,-2.36,-.34,sky,'led'],[-2.42,-.15,2.42,-.15,steel,'shell'],
    [2.42,-.15,2.39,-.43,ink,'steel'],[2.39,-.43,1.95,-1.1,steel,'steel'],
    [1.95,-1.1,-2.4,-1.1,gunmetal,'shell']]
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n
    for(const [u,y,v,z,col,kind] of rails)world.quad(kind,col,at(a,v,z),at(b,v,z),at(b,u,y),at(a,u,y))
    for(const side of [-1,1]){
      const v=2.426*side
      for(const k of [0,.71]){
        const y=k-.12
        const q=[at(a,v,y),at(b,v,y),at(b,v,y+.08),at(a,v,y+.08)]
        if(side<0)q.reverse()
        world.quad('steel',aluminum,...q)
      }
      const light=[at(a,v,-.38),at(b,v,-.38),at(b,v,-.327),at(a,v,-.327)]
      if(side<0)light.reverse()
      world.quad('led',i%8===1?amber:sky,...light)
      const [x,y,z]=at(a,v,0)
      world.box(x,y+.26,z,.075,1.02,.08,steel,'trim')
    }
  }
  guideway(world,kit,route,at,n,low)
  const gate=kit.frame(-61.59,-3.53,1,0)
  gate.box(0,8.6,0,5.5,.55,.45,ink)
  gate.box(0,8.91,.24,5.32,.13,.19,steel)
  for(const side of [-1,1]){
    gate.box(side*1.59,8.96,.54,.54,1.13,1.36,gunmetal)
    gate.box(side*1.59,9.32,1.23,.42,.31,.32,red,'led')
    gate.box(side*1.59,9.32,1.43,.38,.16,.09,amber,'led')
    gate.box(side*2.55,10.13,0,.076,3.51,.11,steel)
    gate.face(side*2.55,10.11,.067,.035,3.5,white,'led')
  }
  gate.box(0,10.97,0,4.41,.96,.19,ink)
  gate.face(0,10.99,.108,4.19,.82,white,'sign',loc.s11)
  const platform=kit.frame(-46.91,-4,1,0)
  platform.box(0,12.21,0,5.83,.97,.37,ink)
  platform.face(0,12.23,.192,5.47,.84,white,'sign',loc.s12)
  platform.face(0,11.756,.191,5.74,.038,amber,'led')
  const station=kit.finish('Rain District / elevated line',materials)
  scene.add(station)
  const cars=[]
  for(let j=0;j<3;j++){
    const shell=streetscape(low)
    const base=shell.frame()
    base.box(0,1.31,0,8.84,2.35,2.63,gunmetal)
    base.box(0,.33,0,8.95,.54,2.78,ink)
    base.box(0,2.46,0,8.71,.25,2.58,ceramic,'trim')
    for(const s of [-1,1]){
      const f=shell.frame(0,1.32*s,0,s)
      f.box(0,.72,.02,8.8,.39,.14,ceramic)
      f.face(0,.59,.1,8.69,.063,sky,'led')
      f.face(0,2.27,.037,8.73,.069,amber,'led')
      for(let k=0;k<7;k++) {
        const x=(k-3)*1.224
        f.face(x,1.57,.025,1.111,1.13,0xffded4,'glass',loc['w'+(4+(j+k)%4)])
        if(k===1||k===5)f.box(x,1.41,.055,.079,1.85,.076,steel,'trim')
      }
      const cab=shell.frame(s*4.429,0,s,0)
      cab.face(0,1.59,.02,2.42,1.29,ink)
      cab.face(0,1.76,.046,2.1,.44,white,'sign',loc.s12)
      for(const i of [-1,1])cab.face(i*.92,.77,.03,.42,.159,s<0?sky:red,'led')
    }
    const car=shell.finish('Rainline / carriage '+j,materials)
    scene.add(car)
    cars.push(car)
  }
  return time=>{
    const distance=(time*6+30)%163
    for(const [i,car] of cars.entries()){
      const k=1-(distance-i*9.35)/route.getLength()
      car.visible=k>.015&&k<.985
      if(!car.visible)continue
      car.position.copy(route.getPointAt(k))
      const direction=route.getTangentAt(k)
      car.rotation.y=-Math.atan2(direction.z,direction.x)
    }
  }
}
