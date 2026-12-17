import * as THREE from 'three'

// Keep the key and reflections in world space as the separate arm lens
// rotates. The same baked field as the deck shades the skin and wrist gear.
export function gloveLighting(overlay, city, key) {
  const sky = new THREE.HemisphereLight(city ? 0xb4d8ff : 0xcbe3ff, city ? 0x967072 : 0x9a7156, 1.17)
  const direct = new THREE.DirectionalLight(key.color, city ? 1.65 : 2.35)
  overlay.add(sky, direct)
  overlay.environmentIntensity = city ? .51 : .58
  return camera => {
    const inverse = camera.matrixWorldInverse
    direct.position.copy(key.position).transformDirection(inverse)
    sky.position.set(0, 1, 0).transformDirection(inverse)
    overlay.environmentRotation.setFromRotationMatrix(inverse)
  }
}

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
export function reactiveLight(scene,city,overlay) {
  // Reproject the strongest nearby pulse into the independent glove lens.
  // Clamp its proximity so an impact at the eye can't blow out both hands.
  const bounce=new THREE.PointLight(0xffffff,0,3.5,2)
  overlay.add(bounce)
  const lights=[0,1,2].map(()=>{
    const lamp=new THREE.PointLight(0xffa151,0,6,2)
    scene.add(lamp)
    return {lamp,age:1,power:0,local:false}
  })
  const emit=(x,y,z,color,power,local=false)=>{
    const entry=lights.reduce((a,b)=>b.age>a.age?b:a)
    entry.lamp.position.set(x,y,z)
    entry.lamp.color.setHex(color)
    entry.age=0
    entry.power=power
    entry.local=local
  }
  const accent=new THREE.PointLight(city?0xff683d:0xff902e,26,8,2)
  accent.position.set(city?-7.1:3.42,3.05,city?19:23.8)
  scene.add(accent)
  return {
    tag(e,local=false) {
      const color=e.team==='a'?0xff8634:0x56edff
      emit(e.x,e.y,e.z,color,1.25,local)
      // Within arm’s reach the muzzle and impact light hit the same small area.
      const span = Math.hypot(e.tx-e.x,e.ty-e.y,e.tz-e.z)
      emit(e.tx,e.ty,e.tz,color,4.5+6.5*THREE.MathUtils.smoothstep(span,.65,2.8))
    },
    update(time,dt,camera){
      let peak=0
      bounce.intensity=0
      for(const slot of lights){
        slot.age+=dt
        const lamp=slot.lamp
        lamp.intensity=slot.age>.24?0:slot.power*Math.exp(-slot.age*22)
        if(slot.local||!lamp.intensity)continue
        const d2=lamp.position.distanceToSquared(camera.position)
        const energy=lamp.intensity/(1+d2)
        if(d2>bounce.distance**2||energy<=peak)continue
        peak=energy
        bounce.position.copy(lamp.position).applyMatrix4(camera.matrixWorldInverse)
        if(d2<.64)bounce.position.set(.18,.16,-.88)
        bounce.color.copy(lamp.color)
        bounce.intensity=Math.min(.95,lamp.intensity*.27)
      }
      accent.intensity=(city?19:25)*(1+.08*Math.sin(time*4.5)+.03*Math.cos(time*25))
    }
  }
}
