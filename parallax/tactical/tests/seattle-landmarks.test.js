import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { spawns } from '../shared/ridge.js'
import { rainLine } from '../client/rainline.js'
import { buildCitySky } from '../client/citysky.js'
import { needle } from '../client/seattle-center.js'
import { tide, pier } from '../client/elliott-water.js'

function world(quality) {
  const scene=new T.Scene()
  const update=buildCitySky(scene,quality)
  const eye=new T.PerspectiveCamera(72,16/9,.055,1100)
  const tick=time=>{
    update(time,eye)
    scene.updateMatrixWorld(true)
  }
  const item=name=>scene.getObjectByName('Seattle / '+name)
  tick(0)
  return {scene,tick,item,eye}
}

test('monorail sightseers follow the same elevated arc as the train',()=>{
  const path=rainLine()
  assert.ok(path.getLength()>100)
  assert.ok(path.getPointAt(0).x<-37)
  assert.ok(path.getPointAt(1).x>37)
  let prev=-Infinity
  for(const p of path.getSpacedPoints(100)) {
    assert.ok(p.y>=8 && p.y<11)
    assert.ok(p.x>prev)
    prev=p.x
  }
})

for(const quality of ['low','medium']) {
  test(quality+' leaves the Needle crown clear of foreground skyline on the south quay',()=>{
    const {item,eye,scene}=world(quality)
    const target=new T.Vector3(needle.x,needle.y+154,needle.z)
    const buildings=scene.children.filter(o=>o.name.includes('skyline sector'))
    const landmark=item('Space Needle')
    const ray=new T.Raycaster()
    for(const {x,z} of spawns.a) {
      eye.position.set(x,1.55,z)
      eye.updateMatrixWorld()
      const point=target.clone().project(eye)
      assert.ok(point.x<-.21&&point.x>-.63&&point.y<.94&&point.y>.57)
      ray.setFromCamera(new T.Vector2(point.x,point.y),eye)
      assert.ok(ray.intersectObject(landmark).length>0)
      assert.equal(ray.intersectObjects(buildings).length,0)
    }
  })
}

test('pier cabins hang level while the wheel and the ferry advance independently',()=>{
  const {scene,tick,item}=world('medium')
  const water=item('Elliott Bay'),ship=item('Bainbridge sailing')
  assert.equal(water.position.y,tide)
  assert.equal(water.material.uniforms.ferry.value,ship.position)
  const start=ship.position.clone()
  const cabins=scene.getObjectByName('Pier 57 / gondolas / steel')
  const signals=scene.getObjectByName('Pier 57 / gondolas / lit')
  assert.ok(pier.y-pier.radius-1.24>1.3,'basket clears the boarding dock')
  const lamp=signals.instanceColor.array.slice()
  const ring=scene.getObjectByName('Seattle / Great Wheel')
  const local=new T.Matrix4(),initial=cabins.instanceMatrix.array.slice()
  assert.equal(cabins.count,42)
  tick(28)
  assert.ok(start.distanceTo(ship.position)>110)
  assert.notDeepEqual(cabins.instanceMatrix.array,initial)
  for(let i=0;i<42;i++){
    const signal=signals.instanceColor.array
    assert.equal(lamp[i*3]!==signal[i*3],i===16,'only cabin 17 pulses')
    cabins.getMatrixAt(i,local)
    const p=new T.Vector3().setFromMatrixPosition(local)
    assert.ok(Math.abs(p.length()-pier.radius)<1e-4)
    assert.ok(Math.abs(p.y-Math.cos(i*2*Math.PI/42-ring.rotation.z)*pier.radius)<1e-4)
    assert.equal(local.elements[5],1)
    assert.equal(local.elements[4],0)
  }
})
