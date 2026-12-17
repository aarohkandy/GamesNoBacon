import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { GEAR } from '../shared/gear.js'
import { createFieldView } from '../client/field-view.js'
import { createAvatar } from '../client/models.js'

function sight(t) {
  const camera = new T.PerspectiveCamera(68, 16/9, .01, 5)
  const rig = createFieldView(camera)
  t.after(rig.dispose)
  function settle(state) {
    for (let i=0; i<60; i++) rig.update(state, 1/60)
    camera.updateMatrixWorld(true)
  }
  const carry = rig.group.getObjectByName('Field carry')
  const visible = () => {
    const list = []
    rig.group.traverseVisible(node => list.push(node))
    return list
  }
  return { camera, rig, carry, settle, visible }
}

test('every sight clears the aim point, with a projected muzzle fixed to the recoiling barrel', t => {
  const { camera, rig, settle, visible } = sight(t)
  const ray = new T.Raycaster()
  for (const aspect of [4/3, 16/9, 21/9]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (const gun of Object.keys(GEAR)) for (const aim of [false, true]) {
      settle({ gun, aim })
      ray.setFromCamera(new T.Vector2(), camera)
      const hits = ray.intersectObjects(visible().filter(node => node.isMesh), false)
      assert.ok(hits.every(({object}) => object.name === 'Sight glass' && object.material.opacity < .2),gun)
      if (aim) assert.ok(Math.abs(rig.tip.x - .5) < .0001)
      rig.update({ gun, aim, fireAge: .024 }, 1/60)
      camera.updateMatrixWorld(true)
      const flash = visible().find(n => n.name === 'pulseFlash')
      const p = flash.getWorldPosition(new T.Vector3()).project(camera)
      assert.ok(Math.hypot(2*rig.tip.x-1-p.x, 1-2*rig.tip.y-p.y)<1e-6)
      for (const hand of ['support','trigger']) assert.equal(visible().filter(n => n.name===hand).length,1)
    }
  }
})

test('gesture tracking, camera loss and slot swaps leave exactly one active carry pose', t => {
  const { carry, rig, settle, visible } = sight(t)
  const avatar = createAvatar('a',1)
  t.after(avatar.dispose)
  for (const motion of [null,{webcam:true},{webcam:false},{webcam:true},null]) {
    const webcam = motion != null
    const state = { gun: webcam ? 'pulse' : 'vector', motion }
    settle(state)
    assert.equal(carry.visible, !webcam)
    assert.equal(visible().some(n=>n.name==='Tag emitter'),webcam)
    assert.equal(visible().filter(n=>n.isPointLight).length,1)
    assert.ok(Number.isFinite(rig.tip.x+rig.tip.y))
    avatar.update({id:11,bot:false,alive:true,gun:state.gun,wrist:webcam},1/60)
    const mount = avatar.group.getObjectByName('Tagger mount')
    const active = mount.children.filter(n=>n.visible)
    assert.equal(active.length,1)
    assert.equal(active[0].name,webcam ? 'Wrist / pulse' : 'tagger/vector')
  }
})
