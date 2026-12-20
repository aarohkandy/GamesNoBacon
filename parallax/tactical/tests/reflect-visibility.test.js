import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { reflectionPass } from '../client/deck-reflection.js'
import { createEffects } from '../client/effects.js'
import { RULES } from '../shared/rules.js'

// No WebGL context. The fake driver only records which objects the pass offers
// to the renderer and catches allocations on views where no deck is visible.
function fixture() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(72, 16 / 9, .055, 1100)
  const floor = new T.Mesh(new T.PlaneGeometry(74, 74))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  camera.position.set(0, 1.55, 0)
  const uniforms = {
    deckBlend: { value: 0 }, deckMirror: { value: null }, deckProject: { value: new T.Matrix4() }
  }
  const calls = []
  const driver = {
    sizes: 0, target: null, xr: { enabled: false }, shadowMap: {}, autoClear: true,
    extensions: { has: () => true }, state: { buffers: { depth: { setMask() {} } } },
    getDrawingBufferSize(size) { this.sizes++; return size.set(1440, 810) },
    getRenderTarget() { return this.target },
    setRenderTarget(target) { this.target = target },
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    render(world) {
      const visible = new Set()
      world.traverseVisible(obj => visible.add(obj))
      calls.push(visible)
    }
  }
  const step = reflectionPass(scene, floor, uniforms)
  return { scene, camera, floor, uniforms, driver, calls, step, frame: time => step(time, camera, driver, 'medium') }
}

test('the last half metre of deck falls outside an outward view, before allocating a target', () => {
  const { scene, camera, driver, uniforms, calls, frame } = fixture()
  const rig = new T.Group()
  scene.add(rig)
  rig.add(camera)
  rig.position.z = -36.5
  frame(1)
  assert.equal(driver.sizes, 0)
  assert.equal(uniforms.deckMirror.value, null)
  camera.rotation.x = -.17
  frame(2)
  assert.equal(calls.length, 0)
  camera.rotation.x = -1.28
  frame(2.01)
  assert.equal(calls.length, 1, 'looking down reveals the narrow strip underfoot')
})

test('an out-and-back turn inside the rate limit disables and immediately refreshes the projection', () => {
  const { camera, calls, frame, uniforms } = fixture()
  frame(1)
  const texture = uniforms.deckMirror.value
  const old = uniforms.deckProject.value.clone()
  frame(1.001)
  assert.equal(calls.length, 1)
  camera.rotation.x = 1.4
  frame(1.002)
  assert.equal(uniforms.deckBlend.value, 0)
  camera.rotation.set(-.32, 1.2, .02, 'YXZ')
  frame(1.003)
  assert.equal(calls.length, 2)
  assert.equal(uniforms.deckBlend.value, 1)
  assert.equal(uniforms.deckMirror.value, texture)
  assert.ok(!old.equals(uniforms.deckProject.value))
})

test('a hidden or masked floor never reflects, even while the previous frame is cached', () => {
  const { camera, floor, frame, uniforms, calls } = fixture()
  frame(1)
  floor.visible = false
  frame(1.001)
  assert.equal(uniforms.deckBlend.value, 0)
  floor.visible = true
  camera.layers.set(2)
  frame(2)
  assert.equal(calls.length, 1)
  camera.layers.set(0)
  frame(2.001)
  assert.equal(calls.length, 2)
})

function match(t) {
  const original = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 65 })
  }, { get: (ctx, id) => ctx[id] ?? (() => {}) }) }) }
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  const setup = fixture()
  const effects = createEffects(setup.scene)
  t.after(() => effects.dispose())
  const me = { id: 1, x: 0, y: 0, z: 29, team: 'a', alive: true }
  const ally = { ...me, id: 2, x: 1.6, hp: RULES.maxHealth, name: 'Sable' }
  const game = { players: [me, ally], device: { x: 0, z: 26, site: 'A', remaining: 22 }, time: 1, round: 1 }
  const activate = () => {
    effects.shot({ ...me, y: 1.6, tx: .1, ty: 0, tz: 26 }, true)
    effects.update(game, me, .033)
    effects.update(game, me, .033)
    const batch = setup.scene.getObjectByName('Tag trails and impacts')
    const label = setup.scene.getObjectByName('Teammate label')
    const sensor = setup.scene.getObjectByName('Weather uplink')
    assert.ok(label.visible && sensor.visible && batch.visible && batch.geometry.instanceCount > 0)
    return { batch, label, sensor }
  }
  return { ...setup, game, me, effects, activate }
}

test('first-frame teammate labels and tag particles stay out of a cached reflection list', t => {
  const { calls, frame, activate } = match(t)
  frame(1)
  const { batch, label, sensor } = activate()
  frame(1.1)
  assert.ok(!calls[1].has(label) && !calls[1].has(batch))
  assert.ok(calls[1].has(sensor), 'the physical uplink remains part of the reflected world')
  assert.ok(label.visible && batch.visible)
})

test('a same-numbered new match inherits no uplink, tags, decals or names', t => {
  const { effects, me, game, activate } = match(t)
  const { label, batch, sensor } = activate()
  effects.reset()
  effects.reset()
  assert.ok(!label.visible && !batch.visible && !sensor.visible)
  assert.equal(batch.geometry.instanceCount, 0)
  effects.update({ ...game, device: null, players: [me] }, me, .016)
  assert.ok(!label.visible && !batch.visible && !sensor.visible)
  assert.equal(activate().label, label, 'pool can be reused after returning from the title')
})

test('a new teammate is reflected immediately without a second shadow under the deck', () => {
  const { scene, calls, step, frame } = fixture()
  frame(1)
  const body = new T.Group(), shadow = new T.Mesh()
  shadow.userData.skipDeckReflection = true
  body.add(shadow)
  scene.add(body)
  step.refreshOmissions()
  frame(1.05)
  assert.ok(calls[1].has(body))
  assert.ok(!calls[1].has(shadow))
  assert.ok(shadow.visible)
})
