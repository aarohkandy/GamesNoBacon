import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, PerspectiveCamera } from 'three'
import { createEffects } from '../client/effects.js'
import { RULES } from '../shared/rules.js'

function fixture(t) {
  // Record the submitted text and inspect Three's texture version. No renderer
  // is needed, and a canvas repaint without an upload remains detectable.
  const original = globalThis.document
  globalThis.document = { createElement() {
    const text = []
    const ctx = {
      clearRect() { text.length = 0 },
      fillText(value) { text.push(value) },
      measureText: value => ({ width: value.length * 12 }),
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {}
    }
    return { text, getContext: () => ctx }
  } }
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  const scene = new Scene()
  const effects = createEffects(scene)
  t.after(() => effects.dispose())
  const me = { id: 1, team: 'a', alive: true, x: 0, y: 0, z: 29 }
  const first = { ...me, id: 2, x: -2, name: 'Juno', hp: RULES.maxHealth }
  const second = { ...me, id: 3, x: 2, name: 'Reef', hp: 78 }
  const update = (players = [me, first, second], camera) => {
    effects.update({ players, time: 1, round: 1 }, me, 1 / 60, camera)
    return scene.getObjectsByProperty('name', 'Teammate label')
  }
  return { me, first, second, effects, update }
}

test('health changes upload once, while movement and crouching reuse the same label texture', t => {
  const { first, update } = fixture(t)
  const [label] = update()
  const map = label.material.map
  const version = map.version
  assert.deepEqual(map.image.text, ['Juno', String(RULES.maxHealth)])
  first.x -= .1
  first.crouch = true
  update()
  assert.equal(label.position.x, first.x)
  assert.equal(label.position.y, 1.43)
  assert.equal(map.version, version)
  first.hp = 17
  update()
  assert.deepEqual(map.image.text, ['Juno', '17'])
  assert.equal(map.version, version + 1)
  update()
  assert.equal(map.version, version + 1)
})

test('a disappearing teammate does not displace or repaint another roster slot', t => {
  const { first, second, update } = fixture(t)
  const [a, b] = update()
  const version = b.material.map.version
  first.alive = false
  update()
  assert.ok(!a.visible && b.visible)
  assert.equal(b.position.x, second.x)
  first.alive = true
  first.hidden = true
  update()
  assert.ok(!a.visible && b.visible)
  first.hidden = false
  first.hp = 42
  update()
  assert.deepEqual(a.material.map.image.text, ['Juno', '42'])
  assert.equal(b.material.map.version, version)
  assert.deepEqual(b.material.map.image.text, ['Reef', '78'])
})

test('match resets and repeated bot replacements reuse bounded slots without stale identities', t => {
  const { me, first, effects, update } = fixture(t)
  const [a, b] = update()
  effects.reset()
  assert.ok(!a.visible && !b.visible)
  const map = a.material.map
  for (let i = 0; i < 12; i++) {
    const replacement = { ...first, name: 'Pilot' + i, id: 100 + i }
    const before = map.version
    assert.equal(update([me, replacement]).length, 2)
    assert.ok(a.visible && !b.visible)
    assert.deepEqual(map.image.text, [replacement.name, String(RULES.maxHealth)])
    assert.equal(map.version, before + 1)
  }
  update([me, { ...first, team: 'b' }])
  assert.ok(!a.visible && !b.visible)
})

test('crossing players keep readable callsigns without repainting or moving their bodies', t => {
  const { me, first, second, update } = fixture(t)
  const camera = new PerspectiveCamera(72, 16 / 9, .055, 1100)
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  Object.assign(first, { x: 0, z: 24 })
  Object.assign(second, { x: .1, z: 23 })
  const third = { ...second, id: 4, name: 'Saffron', z: 22 }
  const players = [me, first, second, third]
  const [a, b, c] = update(players, camera)
  const version = b.material.map.version
  const y = node => (node.position.y - camera.position.y) / (camera.position.z - node.position.z)
  assert.ok(y(b) >= y(a) + a.scale.y / 5 - 1e-6)
  assert.ok(y(c) >= y(b) + b.scale.y / 6 - 1e-6)
  assert.equal(second.y, 0)
  second.x = 2
  update(players, camera)
  assert.equal(b.position.y, 1.94)
  assert.equal(b.material.map.version, version)
})
