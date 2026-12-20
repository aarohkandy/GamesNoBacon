import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

function setup(t,id=1) {
  const actor=createAvatar('a',id)
  t.after(actor.dispose)
  const head=actor.group.getObjectByName('Helmet')
  const eye=()=>new T.Euler().setFromQuaternion(head.getWorldQuaternion(new T.Quaternion()),'YXZ')
  function pose(cue,n=34,extra={}) {
    for(let i=0;i<n;i++)actor.update({gun:'pulse',alive:true,time:1.9,wrist:true,
      motion:{webcam:true,head:cue},...extra},1/60)
    actor.group.updateMatrixWorld(true)
    return {rotation:eye(),head:head.getWorldPosition(new T.Vector3()),tip:actor.muzzle.getWorldPosition(new T.Vector3())}
  }
  return {pose}
}
const neutral = {yaw:0,pitch:0,roll:0}

test('a local nod, turn and tilt move the helmet about the neck while the actual aim stays fixed', t=>{
  for(const id of [0,1,2]) {
    const {pose}=setup(t,id)
    const centre=pose(neutral)
    const turned=pose({yaw:-.31,pitch:.18,roll:-.21})
    assert.ok(turned.rotation.y<centre.rotation.y-.27)
    assert.ok(turned.rotation.x>centre.rotation.x+.15)
    assert.ok(turned.rotation.z<centre.rotation.z-.17)
    assert.ok(turned.head.x>centre.head.x+.007 && turned.head.distanceTo(centre.head)<.033)
    assert.ok(turned.tip.distanceTo(centre.tip)<1e-6)
    const shot=pose({yaw:-.31,pitch:.18,roll:-.21},1,{trigger:true,fireAge:.01})
    assert.ok(Math.abs(shot.rotation.y-turned.rotation.y)<.023)
  }
})

test('one lost observation holds orientation, then eases out. A missing or malformed cue never makes the head snap',t=>{
  const {pose}=setup(t)
  const normal=pose(null)
  const high=pose({yaw:.36,pitch:-.16,roll:.15})
  const missed=pose(null,3)
  assert.ok(missed.head.distanceTo(high.head)<.001 && Math.abs(missed.rotation.y-high.rotation.y)<.003)
  const changed=pose({yaw:-4,pitch:.12,roll:.22},1)
  assert.ok(Math.abs(changed.rotation.y-high.rotation.y)<.125)
  const recovery=pose({yaw:NaN,pitch:0,roll:0},55)
  assert.ok(Math.abs(normal.rotation.y-recovery.rotation.y)<.002)
  assert.ok(normal.head.distanceTo(recovery.head)<.001)
})

test('the measured head stays local and resets on a slot or loadout change', t=>{
  const a=setup(t), b=setup(t)
  a.pose({yaw:.36,pitch:.16,roll:.24})
  b.pose(undefined)
  for(const extra of [{id:2},{wrist:false},{motion:{webcam:false}}]) {
    const left=a.pose({yaw:.36,pitch:.14,roll:.23},1,extra.id?{...extra,motion:null}:extra)
    const right=b.pose(undefined,1,extra)
    assert.deepEqual(left,right)
  }
})
