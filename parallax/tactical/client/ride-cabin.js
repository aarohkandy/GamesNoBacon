import * as T from 'three'
import { cabinFrame } from './cabin-frame.js'
import { instruments, windshield } from './cabin-instruments.js'

/** Hold the cabin to the vehicle, preserving independent passenger head motion. */
export function mountCabin(scene,id) {
  const rig=new T.Group()
  rig.name='Ride cabin / '+id
  rig.userData.skipDeckReflection=true
  rig.visible=false
  const {frame,panelY}=cabinFrame(id)
  const panel=windshield(id)
  rig.add(frame,panel)
  if(typeof document!=='undefined')rig.add(instruments(id,panelY))
  scene.add(rig)
  function update(camera,time,pilotYaw=0,pilotPitch=0) {
    rig.visible=true
    panel.material.uniforms.clock.value=time
    rig.scale.x=T.MathUtils.clamp(camera.aspect/1.71,.79,1.44)
    rig.position.copy(camera.position)
    rig.rotation.copy(camera.rotation)
    rig.rotation.y-=pilotYaw
    rig.rotation.x-=pilotPitch
  }
  function hide() {rig.visible=false}
  function dispose() {
    rig.removeFromParent()
    const resources=new Set()
    rig.traverse(node=>{
      if(!(node instanceof T.Mesh))return
      resources.add(node.geometry)
      resources.add(node.material)
      if(node.material.map)resources.add(node.material.map)
    })
    for(const resource of resources)resource.dispose()
    rig.clear()
  }
  return {update,hide,dispose}
}
