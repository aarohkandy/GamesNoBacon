import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera } from 'three'
import { jets, fountain } from '../client/quad/fountain.js'

test('the eight perimeter streams meet inside the central plume',()=>{
  assert.equal(jets.length,9)
  for(const j of jets){
    const r=Math.hypot(j.x,j.z)
    if(r===0){assert.equal(j.height,6.26);continue}
    assert.ok(Math.abs(Math.hypot(j.x+j.dx,j.z+j.dz)-.82)<.0001)
    assert.ok(j.x*j.dx+j.z*j.dz<0)
  }
})

test('one static instance buffer for all nine jets, with camera load shedding',()=>{
  for(const low of [false,true]){
    const root=new Group(), camera=new PerspectiveCamera()
    const update=fountain(root,low)
    assert.equal(root.children.length,1)
    const spray=root.children[0], geo=spray.geometry
    camera.position.set(-2,1.55,-26)
    update(1,camera,false)
    const n=geo.instanceCount
    assert.ok(n>4000)
    for(const id of ['launch','drift']){
      const data=geo.getAttribute(id)
      assert.equal(data.count,n)
      assert.ok(data.array.every(Number.isFinite))
    }
    update(2,camera,true)
    assert.ok(geo.instanceCount<n/2)
    camera.position.x=120
    update(3,camera,false)
    assert.equal(spray.visible,false)
    camera.position.x=0
    update(4,camera,false)
    assert.equal(geo.instanceCount,n)
    assert.equal(spray.visible,true)
    assert.equal(geo.getAttribute('launch').version,0)
    assert.equal(spray.material.uniforms.clock.value,4)
  }
})
