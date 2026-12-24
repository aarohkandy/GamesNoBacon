import * as THREE from 'three'

/** Keep a fixed-size pool so a pulse never recompiles the scene's lighting programs. */
export function reactiveLight(scene) {
  const lights=[0,1,2].map(()=>{
    const lamp=new THREE.PointLight(0xffa151,0,6,2)
    scene.add(lamp)
    return {lamp,age:1,power:0}
  })
  const emit=(x,y,z,color,power)=>{
    const entry=lights.reduce((a,b)=>b.age>a.age?b:a)
    entry.lamp.position.set(x,y,z)
    entry.lamp.color.setHex(color)
    entry.age=0
    entry.power=power
  }
  return {
    tag(e) {
      const color=e.team==='a'?0xff8634:0xe8ecff
      emit(e.x,e.y,e.z,color,12)
      emit(e.tx,e.ty,e.tz,color,22)
    },
    update(_time,dt){
      for(const slot of lights){
        slot.age+=dt
        slot.lamp.intensity=slot.age>.24?0:slot.power*Math.exp(-slot.age*22)
      }
    }
  }
}
