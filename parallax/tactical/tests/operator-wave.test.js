import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

function preview(t, wrist, id = 2) {
  const actor = createAvatar('a',id)
  t.after(actor.dispose)
  const body = actor.group.getObjectByName('Athlete')
  const at = name => actor.group.getObjectByName(name).getWorldPosition(new T.Vector3())
  function sample(wave, extra = {}) {
    actor.update({id, time: 2, wrist, alive: true, gun: 'vector', wave, ...extra},1/60)
    actor.group.updateMatrixWorld(true)
    return { palm: at('Glove.L'), firing: at('Glove.R'), head: at('Helmet'), muzzle: actor.muzzle.getWorldPosition(new T.Vector3()) }
  }
  return { body, sample }
}

test('the support palm opens and sweeps beside the face while the active grip retains its aim', t => {
  for (const wrist of [false,true]) {
    const { body, sample } = preview(t,wrist)
    const twin = preview(t,wrist)
    const start = sample(0)
    let min=Infinity,max=-Infinity
    for (let i=0; i<=96; i++) {
      const remaining = 1.6 - i/60
      const pose = sample(remaining)
      const idle = twin.sample(0)
      assert.ok(pose.firing.distanceTo(idle.firing) < 1e-6)
      assert.ok(pose.muzzle.distanceTo(idle.muzzle) < 1e-6)
      if (remaining>.43 && remaining<1.18) {
        assert.ok(pose.palm.y > pose.head.y-.05)
        assert.ok(pose.palm.x < pose.head.x-.16)
        assert.ok(body.morphTargetInfluences[0]>.98)
        min=Math.min(min,pose.palm.x)
        max=Math.max(max,pose.palm.x)
      }
    }
    assert.ok(max-min>.06)
    assert.ok(sample(0).palm.distanceTo(start.palm)<1e-5)
    assert.equal(body.morphTargetInfluences[0],0)
  }
})

test('all wave vertices are confined to the support glove and each player keeps a separate pose', t => {
  const a = preview(t,false), b = preview(t,false)
  b.sample(0)
  a.sample(.7)
  assert.equal(a.body.geometry,b.body.geometry)
  assert.notEqual(a.body.morphTargetInfluences,b.body.morphTargetInfluences)
  const delta = a.body.geometry.morphAttributes.position[0]
  const {skinIndex} = a.body.geometry.attributes
  let moved=0
  for(let i=0; i<delta.count; i++){
    const v = new T.Vector3().fromBufferAttribute(delta,i)
    if(!v.length()) continue
    assert.equal(a.body.skeleton.bones[skinIndex.getX(i)].name,'Glove.L')
    assert.ok(v.length()<.185)
    moved++
  }
  assert.ok(moved>120 && moved<230)
})

test('gameplay actions, airborne poses and malformed countdowns always take priority', t => {
  const { body,sample } = preview(t,true)
  for (const extra of [{aim:true},{reload:.1},{interact:.01},{fireAge:.06},{trigger:true},{fire:true},
    {waiting:true},{alive:false},{grounded:false},{wave:1.9},{wave:NaN},{wave:-1}]) {
    sample(.82)
    assert.equal(body.morphTargetInfluences[0],1)
    sample(.82,extra)
    assert.equal(body.morphTargetInfluences[0],0,JSON.stringify(extra))
  }
})
