import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { activateMap, mapId, sites } from '../shared/arena.js'
import { createEffects } from '../client/effects.js'
import { RULES } from '../shared/game.js'

function fixture(run) {
  const saved = globalThis.document, previous = mapId
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({
    createRadialGradient: () => ({ addColorStop() {} })
  }, { get: (target, key) => target[key] ?? (() => {}) }) }) }
  activateMap('cape')
  const scene = new THREE.Scene()
  const effects = createEffects(scene)
  const view = { id: 9, team: 'b', x: sites[0].x, y: 0, z: sites[0].z + 6, crouch: false }
  const game = { phase: 'live', round: 1, device: null, events: [], time: 40, players: [], reason: '' }
  const update = (dt = 1 / 60) => effects.update(game, view, dt)
  try { run({ scene, set: scene.getObjectByName('Wire set'), game, update }) }
  finally {
    effects.dispose()
    globalThis.document = saved
    activateMap(previous)
  }
}

test('the wire comes down while it is planted, sends, and is taken away with the round', () => {
  fixture(({ set, game, update }) => {
    update()
    assert.equal(set.visible, false)
    const { x, z } = sites[0]
    game.events = [{ n: 1, type: 'planting', id: 1, team: 'a', site: 'A', x, z, left: 2 }]
    update()
    assert.equal(set.visible, true, 'seen being set down before it is in')
    assert.deepEqual([set.position.x, set.position.z], [x, z])
    // Hands off: a beat of silence and it is gone again.
    for (let i = 0; i < 100; i++) update()
    assert.equal(set.visible, false)
    game.device = { x, z, site: 'A', remaining: RULES.signal, total: RULES.signal }
    game.events = []
    let taps = 0
    for (let i = 0; i < 240; i++) if (update()) taps++
    assert.ok(set.visible && taps >= 4, taps + ' key strokes in four seconds')
    Object.assign(game, { device: null, phase: 'end', reason: 'Signal unlinked' })
    update()
    assert.equal(set.visible, true, 'the cut wire lies there until the next round')
    Object.assign(game, { phase: 'buy', round: 2 })
    update()
    assert.equal(set.visible, false)
  })
})
