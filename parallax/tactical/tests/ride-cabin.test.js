import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { mountCabin } from '../client/ride-cabin.js'

for(const map of ['ridge','cape','bay'])test(map+' passenger can look around a clear, fixed windscreen',()=>{
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(72,1.77,.055,1100)
  const cabin=mountCabin(scene,map),rig=scene.children[0]
  const frame=rig.getObjectByName('Cabin / instrument binnacle and seals')
  const windshield=rig.getObjectByName('Cabin / windscreen')
  assert.equal(rig.visible,false)
  camera.position.set(-16,10,-5)
  camera.rotation.set(.23,1.38,.012,'YXZ')
  cabin.update(camera,9)
  camera.updateMatrixWorld()
  rig.updateMatrixWorld()
  assert.ok(rig.position.equals(camera.position))
  const ray=new T.Raycaster()
  for(const x of [-.72,0,.72])for(const y of [-.51,0,.51]) {
    ray.setFromCamera(new T.Vector2(x,y),camera)
    assert.equal(ray.intersectObject(frame).length,0)
    assert.equal(ray.intersectObject(windshield).length,1)
  }
  const old=rig.quaternion.clone()
  camera.rotation.x+=.26
  camera.rotation.y-=.55
  cabin.update(camera,10,-.55,.26)
  assert.ok(rig.quaternion.angleTo(old)<.000001)
  assert.equal(windshield.material.uniforms.clock.value,10)
  cabin.hide()
  assert.equal(rig.visible,false)
  const released=[]
  for(const mesh of [frame,windshield])for(const resource of [mesh.geometry,mesh.material]) {
    resource.addEventListener('dispose',()=>released.push(resource))
  }
  cabin.dispose()
  assert.equal(released.length,4)
  assert.equal(scene.children.length,0)
})
