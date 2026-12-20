import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { createAthlete } from '../client/avatars.js'
import { createTagger, equipment } from '../client/taggers.js'
import { hoodDimensions } from '../client/instrument-glass.js'
import { finishes, setWeatherFinish } from '../client/equipment-surfaces.js'

test('the loaded sleeve tapers in towards the neck and remains sewn at both wrists', t => {
  for (const team of ['a', 'b']) {
    const actor = createAthlete(team, createTagger)
    t.after(() => actor.dispose())
    const body = actor.group.getObjectByName('Athlete')
    const { position, skinIndex, normal } = body.geometry.attributes
    assert.ok(normal.array.every(Number.isFinite))
    for (const [end, sign] of [['L', -1], ['R', 1]]) {
      const sleeve = body.skeleton.getBoneByName('Sleeve.' + end).userData.paletteIndex
      const glove = body.skeleton.getBoneByName('Glove.' + end).userData.paletteIndex
      let crown = -Infinity, bicep = 0
      const knuckles = new Map()
      for (let i = 0; i < position.count; i++) {
        const joint = skinIndex.getX(i), y = position.getY(i)
        const x = sign * position.getX(i)
        if (joint === sleeve) {
          if (y > .03) crown = Math.max(crown, x)
          if (y < -.06 && y > -.13) bicep = Math.max(bicep, x)
        }
        if (joint === glove && position.getZ(i) < -.053 && Math.abs(x) < .01) {
          // The trigger finger reaches farther and curves up above its
          // centre. Measure the tallest row against that raised centre.
          const centre = end === 'R' && y > .0225 ? .0353 : .033
          const digit = Math.round((centre - y) / .021)
          knuckles.set(digit, Math.max(knuckles.get(digit) ?? 0, -position.getZ(i)))
        }
      }
      assert.ok(crown > .005 && crown < bicep - .03)
      assert.ok(bicep > .06 && bicep < .085)
      assert.deepEqual([...knuckles.keys()].sort(), [0, 1, 2, 3])
      const reach = knuckles.get(0) - knuckles.get(1)
      assert.ok(end === 'R' ? reach > .01 && reach < .014 : Math.abs(reach) < .001)
    }
    // The glove stays on the weapon mount through the two grip poses.
    for (const gun of ['vector', 'pulse']) {
      for (let step = 0; step < 15; step++) actor.update({ gun, aim: true, grounded: true }, 1/60)
      actor.group.updateMatrixWorld(true)
      for (const end of ['L', 'R']) {
        const forearm = body.skeleton.getBoneByName('Forearm.' + end)
        const wrist = forearm.localToWorld(new Vector3(0, -.291, 0))
        const palm = body.skeleton.getBoneByName('Glove.' + end).getWorldPosition(new Vector3())
        assert.ok(wrist.distanceTo(palm) < .064)
      }
    }
  }
})

test('compact field receivers have a recessed barrel, open hood and shared material maps', () => {
  for (const [id, spec] of Object.entries(equipment)) {
    const model = createTagger(id, true)
    model.scale.setScalar(1)
    model.updateMatrixWorld(true)
    const receiver = model.children.find(child => child.material === finishes.remote)
    const { uv, position } = receiver.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(uv.array.every(Number.isFinite))
    assert.equal(receiver.material.normalMap, finishes.alloy.normalMap)
    setWeatherFinish(model, true)
    assert.ok(receiver.material.normalMap && receiver.material.normalMap !== finishes.alloy.normalMap)
    const fromSide = (y, z) => new Raycaster(new Vector3(.12, y, z), new Vector3(-1, 0, 0))
      .intersectObject(model, true)[0].point.x
    const collar = fromSide(0, spec.nose + .027)
    assert.ok(collar > fromSide(0, spec.nose + .014) + .002)
    assert.ok(collar > fromSide(0, spec.nose + .043) + .004)
    const { radius, y, z, depth } = hoodDimensions(spec, id)
    assert.ok(Math.abs(fromSide(y, z) - radius) < .003)
    const through = new Raycaster(new Vector3(0, y, z-depth), new Vector3(0, 0, 1))
    assert.equal(through.intersectObject(model, true).length, 0)
  }
})
