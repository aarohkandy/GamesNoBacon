import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { createEffects } from '../client/effects.js'
import { createGame } from '../shared/game.js'

test('teammate labels separate along a shared sightline and return to head height as players split', t => {
  const original = globalThis.document
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: 16 * text.length }),
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  const scene = new Scene(), camera = new PerspectiveCamera(65, 16 / 9, .05, 400)
  const effects = createEffects(scene)
  t.after(() => effects.dispose())
  const game = createGame({ map: 'cape' })
  const [viewer, ...squad] = game.players.filter(p => p.team === 'a')
  Object.assign(viewer, { x: 0, z: 31 })
  camera.position.set(0, 1.55, viewer.z)
  camera.updateMatrixWorld()
  for (const [i, p] of squad.entries()) Object.assign(p, { x: 0, z: 28 - i })
  effects.update(game, viewer, 1 / 60, camera)
  const labels = scene.getObjectsByProperty('name', 'Teammate label')
  assert.equal(labels.length, 4)
  const versions = labels.map(s => s.material.map.version)
  const heights = labels.map(s => (s.position.y - camera.position.y) /
    (viewer.z - s.position.z)).sort((a, b) => a - b)
  for (let i = 1; i < heights.length; i++) assert.ok(heights[i] - heights[i - 1] > .04)
  for (const [i, p] of squad.entries()) p.x = (i - 1.5) * 1.6
  effects.update(game, viewer, 1 / 60, camera)
  assert.ok(labels.every(s => s.position.y === 1.94 && s.visible))
  assert.deepEqual(labels.map(s => s.material.map.version), versions)
})
