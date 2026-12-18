import * as T from 'three'
import { cameraTravel, eyeHeight } from '../../shared/physics.js'

// Explore only. The character owns the ray, so zooming, changing shoulders
// and rounding a wall cannot change where a shot lands.
export function createFollow() {
  const offset=new T.Vector3(), start=new T.Vector3(), aim=new T.Vector3()
  let length=1, out=false, focus=14
  return (camera,person,dt,range,left=false)=>{
    if(!person || person.aim){
      length=1
      focus=14
      return out=false
    }
    start.set(person.x,person.y+eyeHeight(person),person.z)
    offset.set(left?-.87:.87,.64,3.08).applyQuaternion(camera.quaternion)
    const limit=cameraTravel(start,offset)
    // Contract instantly to avoid clipping. Ease out when the wall clears.
    length=Math.min(limit,T.MathUtils.damp(length,1,7,dt))
    if(length<(out?.29:.39))return out=false
    // Keep the reticle on the player's line of sight at the depth of the
    // nearest recorder in the aiming cone, independent of shoulder parallax.
    focus=T.MathUtils.damp(focus,range || 14,18,dt)
    aim.set(0,0,-focus).applyQuaternion(camera.quaternion).add(start)
    camera.position.copy(start).addScaledVector(offset,length)
    camera.lookAt(aim)
    return out=true
  }
}
