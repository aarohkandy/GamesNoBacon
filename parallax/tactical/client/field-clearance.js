import { MathUtils,Vector3 } from 'three'
import { cameraTravel } from '../shared/physics.js'

const {damp,smoothstep}=MathUtils

// The equipment is rendered through a second lens. Probe the same world
// solids that constrain the player, including low cover and raised floors.
export function fieldClearance(carry){
  const offset=new Vector3()
  let pressure=0
  function sweep(camera,x,y,z,radius){
    offset.set(x,y,z).applyQuaternion(carry.quaternion).add(carry.position)
      .applyQuaternion(camera.quaternion)
    return cameraTravel(camera.position,offset,radius)
  }
  function reset(){
    pressure=0
    carry.scale.setScalar(1)
  }
  function fit(camera,nose,support,ready,dt){
    if(!camera){
      reset()
      return 1
    }
    // Probe the untucked pose first so clearing the surface with the
    // barrel does not trigger a repeated lift and drop.
    const room=sweep(camera,0,0,nose-.12,.086)
    const contact=1-smoothstep(room,.34,.99)
    pressure=damp(pressure,contact,contact>pressure?17:11,dt)
    const lift=pressure*ready
    if(lift>.0001){
      carry.rotation.x+=.71*lift
      carry.rotation.y-=.31*lift
      carry.rotation.z-=.24*lift
      carry.position.x+=.028*lift
      carry.position.y-=.036*lift
      carry.position.z+=.054*lift
    }
    // Resolve the new position immediately. Uniform compression about the
    // lens holds every projected point steady, including the optic and flash.
    const scale=Math.max(.04,Math.min(
      sweep(camera,0,0,nose,.075),
      sweep(camera,0,-.085,nose*.48,.111),
      sweep(camera,.018,-.215+support.y,.049,.118),
      sweep(camera,-.176+support.x,-.172+support.y,nose*.15+support.z,.112),
      sweep(camera,-.34+support.x,-.28+support.y,.215+support.z,.108),
    ))
    carry.scale.setScalar(scale)
    carry.position.multiplyScalar(scale)
    return scale
  }
  return {fit,reset}
}
