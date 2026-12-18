import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createAvatar, createViewModel } from '../client/models.js'

test('the brief lens spark remains projected at the actual closing finger with either hand', t => {
  const lens = new T.PerspectiveCamera(68,16/9,.01,5)
  const rig = createViewModel(lens)
  t.after(rig.dispose)
  const spark = rig.group.getObjectByName('Finger contact')
  assert.ok(spark?.isSprite)
  const tip = rig.group.getObjectByName('Tag emitter')
  for(const aspect of [16/9,4/3,.62]) for(const leftHanded of [false,true]) {
    lens.aspect = aspect
    lens.updateProjectionMatrix()
    const finger = { x:leftHanded?.29:.76, y:.35, roll:.9, pitch:.59 }
    const motion = { webcam:true, leftHanded, [leftHanded?'left':'right']:finger }
    const pose = age => {
      rig.update({ gun:'pulse', motion, fireAge:age },1/60)
      lens.updateMatrixWorld(true)
    }
    for(let i=0;i<27;i++)pose(5)
    assert.equal(spark.visible,false)
    finger.pinch = true
    motion.firing = true
    let opacity = Infinity
    for(let i=0;i<7;i++) {
      pose(i/60)
      assert.ok(spark.visible && spark.material.opacity<opacity)
      opacity = spark.material.opacity
      const project = mesh => mesh.getWorldPosition(new T.Vector3()).project(lens)
      const a = project(spark), b = project(tip)
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6)
    }
    for(let i=0;i<5;i++) pose(.18)
    assert.equal(spark.visible,false)
    motion.webcam = false
    pose(.01)
    assert.equal(spark.visible,false)
  }
})

test('the follow splash starts on the correct wrist and expires without changing the field flash', t => {
  const avatar = createAvatar('b')
  t.after(avatar.dispose)
  const pose = (wrist,fireAge) => avatar.update({gun:'vector',alive:true,wrist,fireAge},1/60)
  pose(false,.03)
  const receiver = avatar.muzzle
  assert.equal(receiver.children.length,2)
  pose(true,.022)
  const effect = avatar.muzzle
  assert.ok(effect.children[0]?.isSprite)
  assert.ok(effect.children[0].position.length()<.001)
  assert.ok(effect.children[0].material.depthTest)
  const lit = effect.children[0].material.opacity
  pose(true,.092)
  assert.ok(effect.visible && effect.children[0].material.opacity<lit)
  pose(true,.28)
  assert.equal(effect.visible,false)
  pose(false,.01)
  assert.equal(avatar.muzzle,receiver)
  assert.ok(receiver.visible)
})
