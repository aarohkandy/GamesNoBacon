import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createViewModel } from '../client/models.js'
import { createEffects } from '../client/effects.js'

function fixture(t, aspect = 16 / 9) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(72, aspect, .055, 1100)
  const hands = new THREE.PerspectiveCamera(68, aspect, .01, 5)
  const rig = createViewModel(hands)
  const document = globalThis.document
  globalThis.document = { createElement: () => ({
    getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} })
  }) }
  t.after(() => {
    if (document === undefined) delete globalThis.document
    else globalThis.document = document
  })
  const effects = createEffects(scene)
  t.after(() => { effects.dispose(); rig.dispose() })
  const me = { id: 4, team: 'a', alive: true, x: 0, y: 0, z: 29 }
  const shot = { ...me, gun: 'vector', y: 1.55, tx: 0, ty: 1.55, tz: 8 }
  const game = { players: [me], time: 0, round: 1 }
  const geometry = scene.getObjectByName('Tag trails and impacts').geometry
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  const point = name => new THREE.Vector3().fromBufferAttribute(geometry.getAttribute(name), 0)
  const update = dt => effects.update(game, me, dt, camera, rig.tip)
  return { camera, hands, rig, effects, me, shot, point, update, geometry }
}

test('tag trail starts on the articulated fingertip across zoom, aspect and input modes', t => {
  const { camera, hands, rig, effects, shot, point, update } = fixture(t)
  const right = { x: .62, y: .4, pinch: true, roll: -.23, yaw: .15, pitch: -.31 }
  for (const aspect of [16 / 9, 4 / 3, 21 / 9]) for (const webcam of [false, true]) {
    for (const fov of [72, 58, 33]) {
      camera.aspect = hands.aspect = aspect
      camera.fov = fov
      camera.updateProjectionMatrix()
      hands.updateProjectionMatrix()
      camera.rotation.set(.03, -.1, .02, 'YXZ')
      camera.updateMatrixWorld()
      const gun = fov === 33 ? 'prism' : 'vector'
      effects.reset()
      effects.shot({ ...shot, gun }, true)
      const state = { gun, aim: fov !== 72, motion: { webcam, right } }
      for (let i = 0; i < 45; i++) rig.update(state, 1 / 60)
      rig.update({ ...state, fireAge: .016 }, 1 / 60)
      hands.updateMatrixWorld(true)
      update(.016)
      const fingertip = rig.group.getObjectByName('Tag emitter').getWorldPosition(new THREE.Vector3()).project(hands)
      const origin = point('originWidth').project(camera)
      const error = Math.hypot(aspect * (origin.x - fingertip.x), origin.y - fingertip.y) * 405
      assert.ok(error < .1, 'emitter offset ' + error + 'px at FOV ' + fov)
      update(.034)
      update(.016)
      const target = new THREE.Vector3(shot.tx, shot.ty, shot.tz)
      assert.ok(point('endKind').distanceTo(target) < 1e-5)
    }
  }
})

test('another player’s shot stays in the world when the local glove moves', t => {
  const { effects, shot, point, rig, update } = fixture(t)
  effects.shot({ ...shot, id: 9, x: -2 }, false)
  update(.016)
  const before = point('originWidth')
  rig.update({ motion: { webcam: true, right: { x: .33, y: .6 } } }, .05)
  update(.016)
  assert.ok(before.x < -1.5)
  assert.deepEqual(point('originWidth'), before)
})

test('a visible remote shot starts at the posed muzzle and stays put as the shooter moves', t => {
  const { camera, rig, effects, me, shot, point } = fixture(t)
  const game = { players:[me], time:0, round:1 }
  const source = new THREE.Group()
  source.position.set(-1.5,1.24,18.43)
  const first = source.position.clone()
  const fire = () => effects.update(game, me, .016, camera, rig.tip, id => id === 9 ? source : null)
  effects.shot({ ...shot, id:9, x:-1.52, z:17, tz:29 }, false)
  fire()
  assert.ok(point('originWidth').distanceTo(first) < 1e-5)
  source.position.x -= .11
  fire()
  assert.ok(point('originWidth').distanceTo(first) < 1e-5)
})
