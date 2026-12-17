import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { flightPose } from '../client/kestrel.js'
test('a self-contained local rescue carrier banks continuously beyond the deck',()=>{
  const file=readFileSync(new URL('../../public/models/kestrel.glb',import.meta.url))
  assert.equal(file.toString('utf-8',0,4),'glTF')
  const doc=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
  assert(doc.meshes.length>0)
  assert(doc.images.every(i=>!i.uri))
  let previous=flightPose(0)
  for(let i=1;i<2401;i++){
    const next=flightPose(i/30)
    assert(next.y>56)
    assert(Math.hypot(next.x,next.z)>60, 'Keep the relief flight clear of the command tower')
    assert(Math.hypot(previous.x-next.x,previous.y-next.y,previous.z-next.z)<.7)
    previous=next
  }
})

test('the flight crest clears the bridge and shows the upper hull from Arrivals',()=>{
  const pass=flightPose(5)
  assert(Math.abs(pass.x)<.01)
  const elevation=Math.atan2(pass.y-1.55,29-pass.z)
  assert(elevation>.68 && elevation<.92)
  assert(pass.bank>1 && pass.yaw>.78 && pass.yaw<1.38)
})
