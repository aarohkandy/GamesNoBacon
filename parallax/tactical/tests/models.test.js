import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createViewModel } from '../client/models.js'
import { ember } from '../client/flash.js'
import { idleHand } from '../client/light-events.js'

// The shipped arms without their pictures (node cannot decode them).
async function arms() {
  const file = readFileSync(new URL('../../public/models/arms_bare.glb', import.meta.url))
  const length = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + length).toString())
  delete json.images
  delete json.textures
  for (const m of json.materials) { delete m.normalTexture; delete m.pbrMetallicRoughness.baseColorTexture }
  const body = Buffer.from(JSON.stringify(json).padEnd(length))
  const glb = Buffer.concat([file.subarray(0, 12), Buffer.alloc(8), body, file.subarray(20 + length)])
  glb.writeUInt32LE(glb.length, 8)
  glb.writeUInt32LE(body.length, 12)
  glb.writeUInt32LE(0x4E4F534A, 16)
  globalThis.self ??= globalThis
  return (await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')).scene
}

async function rig() {
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, .01, 5)
  const view = createViewModel(camera, arms())
  await view.ready
  const light = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
  const run = (state = { light, alive: true }, frames = 90) => {
    for (let i = 0; i < frames; i++) view.update(state, 1 / 60)
    camera.updateMatrixWorld(true)
  }
  const at = name => view.group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  return { camera, view, light, run, at }
}

test('idle hands rest low on every screen and never cover the middle', async () => {
  const { camera, view, run, at } = await rig()
  for (const aspect of [4 / 3, 16 / 9, 21 / 9]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    run()
    for (const side of ['l', 'r']) for (const name of ['hand_', 'index_03_', 'thumb_03_']) {
      const p = at(name + side).project(camera)
      assert.ok(p.y < -.3, name + side + ' is too high: ' + p.y)
      assert.ok(Math.abs(p.x) > .08 && Math.abs(p.x) < 1)
      assert.equal(p.x < 0, side === 'l')
    }
  }
  view.dispose()
})

test('a fist gathers, ticks once at each level, and lights the ember; an open hand spreads', async () => {
  const { view, light, run, at } = await rig()
  const ticks = []
  view.onTick = (hand, level) => ticks.push(hand + level)
  const reach = () => at('middle_03_r').distanceTo(at('hand_r'))
  Object.assign(light.right, { present: true, open: 1 })
  run()
  const open = reach()
  Object.assign(light.right, { open: 0 })
  for (let charge = 0; charge < 2; charge += .1) { light.right.charge = charge; run(undefined, 6) }
  assert.ok(reach() < open * .75, 'the fingers did not close')
  assert.deepEqual(ticks, ['right1', 'right2'])
  assert.ok(ember.charge >= 1.5 && ember.at.z < -.3)
  assert.ok(view.group.getObjectByName('right ember').intensity > 0)
  view.group.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
  view.dispose()
})

test('camera landmarks pose each finger on its own', async () => {
  const { view, light, run, at } = await rig()
  const landmarks = Array.from({ length: 21 }, () => ({ x: .5, y: .8, z: 0 }))
  for (const [i, mcp] of [5, 9, 13, 17].entries()) {
    landmarks[mcp] = { x: .45 + i * .03, y: .65, z: 0 }
    landmarks[mcp + 3] = { x: .45 + i * .03, y: .48, z: 0 }
  }
  Object.assign(light.right, { present: true, open: 1, landmarks })
  run()
  const index = () => at('index_03_r').distanceTo(at('hand_r')), ring = () => at('ring_03_r').distanceTo(at('hand_r'))
  const before = [index(), ring()]
  landmarks[8] = { x: .46, y: .7, z: 0 }
  run()
  assert.ok(index() < before[0] * .8)
  assert.ok(Math.abs(ring() - before[1]) < .002)
  view.dispose()
})

test('in a match the right hand snaps up and open on fire', async () => {
  const { camera, view, run, at } = await rig()
  run({ alive: true, fireAge: 10 })
  const rest = at('hand_r').project(camera).y
  run({ alive: true, fireAge: .05 }, 8)
  assert.ok(at('hand_r').project(camera).y > rest + .15)
  run({ alive: false }, 1)
  assert.equal(view.group.visible, false)
  view.dispose()
  assert.equal(camera.children.length, 0)
})
