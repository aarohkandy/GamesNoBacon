import { createTrail } from './trail.js'
import { mountCabin } from '../ride-cabin.js'
import * as T from 'three'
import { rainLine } from '../rainline.js'
import { flightPose } from '../kestrel.js'
import { deployRecorders } from './recorders.js'
const tau=Math.PI*2
const route = (points) => new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)))

// The route stays below the marine layer and above the waterfront. Look slightly
// ahead in the bank. A hand can swivel the view independently of the pilot.
const plane = route([
  [4,22,43],[-21,24,11],[-42,19,-30],[-61,13,-81],[-58,8,-126],
  [-23,9,-162],[22,13,-157],[50,20,-113],[38,35,-75],[6,32,-46],
  [-30,30,-37],[-59,20,-27],[-74,14,7]
])
const breeze=route([
  [0,2.8,48],[0,3.3,32],[.4,4.1,14],[-2,9,3],[-12,15,3],
  [-24,23,4],[-40,31,-14],[-27,32,-39],[0,26,-44],
  [26,33,-35],[36,32,-7],[26,30,24],[7,21,38],[1,12,25]
])
const rail=rainLine()
const deckPass = route([
  [-94,46,-100],[-75,47,-60],[-40,34,-18],[-18,27,18],
  [14,29,48],[48,26,60],[74,31,70],[101,54,50]
])

export function viewFor(id, fraction) {
  const t = Math.min(1,Math.max(0,fraction))
  if(id==='quad'){
    const position=breeze.getPointAt(t)
    const target=breeze.getPointAt(Math.min(1,t+.055))
    target.lerp(new T.Vector3(0,7,-8),T.MathUtils.smoothstep(t,.09,.34))
    const delta=position.clone().sub(target)
    return {position,yaw:Math.atan2(delta.x,delta.z),
      pitch:-Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),bank:.045*Math.sin(t*tau*2)}
  }
  if(id==='ridge'){
    const f = (89 - 84*t)/rail.getLength()
    const position=rail.getPointAt(f)
    position.y+=1.72
    const tangent=rail.getTangentAt(f)
    const yaw=Math.atan2(tangent.x,tangent.z) + .3*Math.sin(t*tau-.81)
    return {position,yaw,pitch:.03,bank:.008*Math.sin(t*12)}
  }
  if(id==='cape'){
    // From the Kestrel's lower observation port, tracking the deck, then
    // turning out over the planet. A separate lower arc clears the finials.
    const position=deckPass.getPointAt(t)
    const target=new T.Vector3(0,2,5)
    const path=flightPose(t*20)
    target.x+=path.x*.03
    const yaw=Math.atan2(position.x-target.x,position.z-target.z)
    const pitch=-Math.atan2(position.y-target.y,Math.max(26,Math.hypot(position.x,position.z)))
    return {position,yaw,pitch,bank:-.075*Math.sin(Math.PI*t)}
  }
  const position=plane.getPointAt(t)
  const tangent=plane.getTangentAt(t)
  const yaw=Math.atan2(-tangent.x,-tangent.z)
  const bank=Math.sin(plane.getTangentAt(Math.min(1,t+.032)).angleTo(tangent))*.48
  return {position,yaw,pitch:-.17-.28*Math.max(0,Math.sin((t-.48)*tau)),
    bank:Math.sign(tangent.z*plane.getTangentAt(Math.min(1,t+.02)).x-tangent.x*plane.getTangentAt(Math.min(1,t+.02)).z)*bank }
}

export function createRide(session) {
  let recorders,cabin,trail
  const id=session.game.map
  function view({camera,scene}) {
    recorders??=deployRecorders(scene,session)
    recorders.update(camera)
    trail??=createTrail(scene)
    trail.update(session.game,session.player)
    if(!session.riding){cabin?.hide();return false}
    const {rideTime,duration,pilotYaw,pilotPitch}=session.flight
    const {position,yaw,pitch,bank}=viewFor(id,rideTime/duration)
    camera.position.copy(position)
    camera.rotation.set(T.MathUtils.clamp(pitch+pilotPitch,-1.48,1.48),yaw+pilotYaw,bank,'YXZ')
    if(id!=='quad')cabin??=mountCabin(scene,id)
    cabin?.update(camera,session.game.time,pilotYaw,pilotPitch)
    return true
  }
  return { view, close(){cabin?.dispose();recorders?.dispose();trail?.dispose()} }
}
