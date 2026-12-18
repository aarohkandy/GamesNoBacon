import * as T from 'three'

/** Hold the cabin to the vehicle, preserving independent passenger head motion. */
export function mountCabin(scene,id) {
  const rig=new T.Group()
  rig.name='Ride cabin / '+id
  rig.userData.skipDeckReflection=true
  rig.visible=false
  scene.add(rig)
  function update(camera,_time,pilotYaw=0,pilotPitch=0) {
    rig.visible=true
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
