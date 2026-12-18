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

test('a wrist discharge lights the nearby cloth on that player only, centred on either firing hand', t => {
  const spawn = team => {
    const actor = createAvatar(team, 5)
    t.after(actor.dispose)
    const body = actor.group.getObjectByName('Athlete')
    const field = body.material
    const pose = (age,leftHanded=false,wrist=true) => {
      const reach = { lift:.23, lateral:.38, forward:.22 }
      const cue = { reach, pinch:true, pitch:-.23, roll:-.42, yaw:.57 }
      const motion = { webcam:true, leftHanded, [leftHanded?'left':'right']:cue, firing:true }
      actor.update({ gun:'vector', wrist, alive:true, motion, fireAge:age },1/60)
      return body.worldToLocal(actor.muzzle.getWorldPosition(new T.Vector3()))
    }
    pose(1)
    const shader = { ...T.ShaderLib.standard, uniforms:{} }
    body.material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader,/contactLight/, 'missing wrist bounce')
    const energy = shader.uniforms.contactLight.value
    return {pose,field,body,energy}
  }
  const a = spawn('a'), b = spawn('b')
  assert.equal(a.field,b.field)
  assert.equal(a.body.material.map,b.body.material.map)
  assert.equal(a.body.material.customProgramCacheKey(),b.body.material.customProgramCacheKey())
  for (const left of [false,true]) {
    const tip = a.pose(.023,left)
    assert.ok(a.energy.w>.45 && a.energy.w<=1)
    assert.equal(b.energy.w,0)
    assert.ok(tip.distanceTo(new T.Vector3().copy(a.energy)) < .0001)
    const peak = a.energy.w
    a.pose(.093,left)
    assert.ok(a.energy.w<peak && a.energy.w>0)
    a.pose(.195,left)
    assert.equal(a.energy.w,0)
  }
  b.pose(.03)
  assert.ok(b.energy.w<-.42)
  b.pose(.03,false,false)
  assert.equal(b.body.material,b.field)
})

test('missing or stale tracking cancels every local hand flash immediately, including unexpired server recoil',t=>{
  const lens=new T.PerspectiveCamera(68,16/9,.01,5)
  const rig=createViewModel(lens), actor=createAvatar('a',1)
  t.after(rig.dispose)
  t.after(actor.dispose)
  for(const leftHanded of [true,false])for(const webcam of [true,false]){
    const side=leftHanded?'left':'right'
    const motion={webcam:true,leftHanded,firing:true,[side]:{x:.7,y:.4,pinch:true,reach:{lateral:.1,lift:.17}}}
    const update=age=>{
      const state={gun:'pulse',wrist:true,alive:true,fireAge:age,motion}
      rig.update(state,1/60)
      actor.update(state,1/60)
    }
    update(.01)
    assert.ok(rig.group.getObjectByName('Finger contact').visible)
    assert.ok(rig.group.getObjectByName('pulseFlash').visible)
    assert.ok(rig.group.getObjectByName('Emitter spill').intensity>0)
    assert.ok(actor.muzzle.visible)
    motion[side]=null
    motion.firing=false
    motion.webcam=webcam
    update(.026)
    assert.equal(rig.group.getObjectByName('Finger contact').visible,false)
    assert.equal(rig.group.getObjectByName('pulseFlash').visible,false)
    assert.equal(rig.group.getObjectByName('Emitter spill').intensity,0)
    assert.equal(actor.muzzle.visible,false)
  }
})
