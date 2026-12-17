import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import { createWalker } from '../src/walk/move.js'
import { build } from '../src/walk/quays.js'

function setup(t, id='mooring') {
  const scene=new Scene(), camera=new PerspectiveCamera(63,16/9,.05,440)
  const layout=build(scene,{quality:'low',motion:false,camera,node:{id},state:{flags:{}}})
  const ownerDocument=Object.assign(new EventTarget(),{defaultView:new EventTarget(),hidden:false})
  const canvas=Object.assign(new EventTarget(),{ownerDocument,style:{},closest:()=>null})
  const walker=createWalker({camera,canvas,layout,motion:false,onUse:()=>{}})
  scene.updateMatrixWorld(true)
  t.after(()=>{
    walker.dispose()
    layout.dispose()
    assert.equal(scene.children.length,0)
    assert.equal(scene.fog,null)
  })
  return {layout,walker,camera,scene}
}

test('walking the waterfront with cast reaches each stop and preserves clear eyelines',t=>{
  const {layout,walker,scene,camera}=setup(t)
  const meshes=[]
  scene.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
  for (const stop of layout.stops) {
    assert.ok(walker.occupant(stop.person))
    assert.ok(walker.walkTo(stop),stop.label)
    for(let i=0;i<240;i++)walker.update(i/30,1/30)
    assert.ok(walker.distance<.31,stop.label)
    const [x,z]=stop.person
    const v=new Vector3(x,1.57,z).sub(camera.position)
    const sight=new Raycaster(camera.position,v.clone().normalize(),.05,v.length())
    assert.equal(sight.intersectObjects(meshes,false).length,0,stop.label)
  }
})

test('bell outcomes change in place, including a replay from the jammed gate',t=>{
  const {scene,layout}=setup(t,'stairs')
  const gate=scene.getObjectByName('Hill stairs / released')
  const jam=scene.getObjectByName('Hill stairs / stranded fish barrow')
  const pull=scene.getObjectByName('Bell / braided pull')
  const roof=scene.getObjectByName('Market / glazed roof').children[0].geometry
  const baseline=roof.attributes.position.array.slice()
  assert.deepEqual([gate.visible,jam.visible,pull.visible],[false,false,true])
  layout.setNode({id:'rush'})
  assert.deepEqual([gate.visible,jam.visible,pull.visible],[true,false,true])
  assert.ok(baseline.some((n,i)=>n-roof.attributes.position.array[i]>.72))
  layout.setNode({id:'line'})
  assert.deepEqual([gate.visible,jam.visible,pull.visible],[true,true,true])
  assert.ok(baseline.every((n,i)=>Math.abs(n-roof.attributes.position.array[i])<.00001))
  layout.setNode({id:'undertow'})
  assert.deepEqual([gate.visible,jam.visible,pull.visible],[false,false,false])
  layout.setNode({id:'stairs'})
  assert.deepEqual([gate.visible,jam.visible,pull.visible],[false,false,true])
  const uniforms=scene.getObjectByName('Low Bell / channel chop').material.uniforms
  layout.update(423,.016)
  assert.equal(uniforms.time.value,0)
})
