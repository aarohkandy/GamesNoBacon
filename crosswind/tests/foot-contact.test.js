import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createAvatar } from '../client/models.js'
import './load-humans.js'

test('the two sole shadows follow each shoe independently through a turn and a sprint in one mesh', () => {
  const athlete = createAvatar('a')
  const group = athlete.group
  // The body is built at the first real state, when the player id is known.
  athlete.update({ id:4, gun:'vector', time:0 },1/60)
  const feet = ['Bip01 L Foot', 'Bip01 R Foot'].map(name => {
    let found
    group.traverse(node => { if (!found && node.userData.name === name) found = node })
    return found
  })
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
      const ankle = foot.getWorldPosition(new Vector3())
      const center = shadow.localToWorld(new Vector3().fromBufferAttribute(position,anchor))
      // The blob sits under the sole, just ahead of the ankle.
      assert.ok(Math.abs(Math.hypot(ankle.x-center.x, ankle.z-center.z) - .055) < .005)
      assert.ok(center.y >= .013 && center.y < .03)
      alpha.push(color.getW(anchor))
    }
  }
  assert.ok(Math.max(...alpha) > .64 && Math.min(...alpha) < .25)
  athlete.update({ id:4, gun:'vector', grounded:false, yaw:1.5, mapId:'ridge', time:1 },1/60)
  assert.equal(shadow.visible,false)
  athlete.dispose?.()
})
