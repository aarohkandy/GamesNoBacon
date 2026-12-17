import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createAvatar } from '../client/models.js'
import { roadEdge, streetHeight } from '../client/rainstreet-height.js'

test('each Blackwater boot plants on its own side of a kerb with its contact shadow', () => {
  for (const [x,z,yaw] of [[roadEdge,17,0],[roadEdge-.02,17,Math.PI],[-roadEdge,12,0],[8,25,0]]) {
    const actor = createAvatar('b')
    const { group } = actor
    group.position.set(x,streetHeight(x,z),z)
    group.rotation.y = yaw
    actor.update({ mapId:'storm', yaw, x, y:0, z, alive:true, grounded:true },1/30)
    group.updateMatrixWorld(true)
    const contact = group.getObjectByName('Foot contact')
    const { position, color } = contact.geometry.attributes
    const floors = new Set()
    for (const [i,name] of ['Shoe.L','Shoe.R'].entries()) {
      const sole = group.getObjectByName(name).localToWorld(new Vector3(0,-.088,-.055))
      const floor = streetHeight(sole.x,sole.z)
      floors.add(floor)
      const index = position.count / 3 * (i+1)
      const shadow = contact.localToWorld(new Vector3().fromBufferAttribute(position,index))
      assert.ok(Math.abs(sole.y-floor-.005) < .001, name + ' sole at ' + (sole.y-floor))
      assert.ok(Math.abs(shadow.y-floor-.013) < .001, name + ' shadow at ' + (shadow.y-floor))
      assert.ok(color.getW(index) > .8)
    }
    assert.equal(floors.size,2)
    actor.dispose()
  }
})

test('the two sole shadows follow each shoe independently through a turn and a sprint in one mesh', () => {
  const athlete = createAvatar('a')
  const group = athlete.group
  const feet = ['Shoe.L', 'Shoe.R'].map(name => group.getObjectByName(name))
  const shadow = group.getObjectByName('Foot contact')
  const { position, color } = shadow.geometry.attributes
  const stride = position.count / 3
  assert.ok(Number.isInteger(stride) && stride > 8)
  assert.equal(group.children.filter(x => x.name === 'Foot contact').length, 1)
  const alpha = []
  for (let i=0; i<48; i++) {
    const yaw = Math.min(1, i/8) * Math.PI / 2
    group.rotation.y = yaw
    athlete.update({ id:4, gun:'vector', grounded:true, yaw, mapId:'ridge', time:i/60, speed:i>20?5.8:0 },1/60)
    group.updateMatrixWorld(true)
    for (const [index, foot] of feet.entries()) {
      const anchor = stride * (1 + index)
      const sole = foot.localToWorld(new Vector3(0,-.088,-.055))
      const center = shadow.localToWorld(new Vector3().fromBufferAttribute(position,anchor))
      assert.ok(Math.hypot(sole.x-center.x, sole.z-center.z) < .002)
      assert.ok(center.y >= .013 && center.y < .03)
      alpha.push(color.getW(anchor))
    }
  }
  assert.ok(Math.max(...alpha) > .64 && Math.min(...alpha) < .25)
  athlete.update({ id:4, gun:'vector', grounded:false, yaw:1.5, mapId:'ridge', time:1 },1/60)
  assert.equal(shadow.visible,false)
  athlete.dispose?.()
})
