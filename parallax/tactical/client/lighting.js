import * as THREE from 'three'

/** A small HDR light stage gives brushed alloys, rain and clearcoat different reflections.
 * Baked once. The detailed close-range reflection comes from the floor's planar camera. */
export function imageLight(renderer, city) {
  const stage = new THREE.Scene()
  stage.background = new THREE.Color(city ? 0x263348 : 0x172943)
  const panel = (x,y,z,w,h,color,power) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}))
    mesh.position.set(x,y,z)
    mesh.lookAt(0,0,0)
    stage.add(mesh)
  }
  panel(0,9,-3,21,14,city?0xaec5ed:0xb1d6ff,1.4)
  panel(-7,4,-9,5,2,0xffe0b4,5.5)
  panel(4,2,7,14,.9,0xffbc83,2.45)
  panel(-9,1,0,3,10,city?0xff5033:0xff962e,1.8)
  panel(9,2,0,6,7,city?0x31f7ff:0x73c8ff,1.12)
  panel(-4,-7,1,19,19,0x5a667b,.28)
  for(let i=-2;i<=2;i++)panel(i*1.9,3,8,.38,4.5,0xd5f3fe,2.3)
  const generator=new THREE.PMREMGenerator(renderer)
  const target=generator.fromScene(stage,.045,.05,32,{size:128})
  stage.children.forEach(m=>{
    if(m instanceof THREE.Mesh){m.geometry.dispose();m.material.dispose()}
  })
  generator.dispose()
  return target.texture
}

/** Keep a fixed-size pool so a pulse never recompiles the scene's lighting programs. */
export function reactiveLight(scene,city) {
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
  const accent=new THREE.PointLight(city?0xff683d:0xff902e,26,8,2)
  accent.position.set(city?-7.1:3.42,3.05,city?19:23.8)
  scene.add(accent)
  return {
    tag(e) {
      const color=e.team==='a'?0xff8634:0x56edff
      emit(e.x,e.y,e.z,color,12)
      emit(e.tx,e.ty,e.tz,color,22)
    },
    update(time,dt){
      for(const slot of lights){
        slot.age+=dt
        slot.lamp.intensity=slot.age>.24?0:slot.power*Math.exp(-slot.age*22)
      }
      accent.intensity=(city?19:25)*(1+.08*Math.sin(time*4.5)+.03*Math.cos(time*25))
    }
  }
}
