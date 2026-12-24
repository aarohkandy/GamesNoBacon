// Cape's two nights change things outside their own group (the tide, the ships, the sky): switching
// away must put every one back, and nothing may be built during a match.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildScenery } from '../client/scenery.js'
import { buildNights, night, setNight } from '../client/nights.js'

const moved = ['The strait', 'Solis / night boat', 'Solis / barque alongside', 'Solis / steamer shore lines', 'Solis / sea mist 0']

test('Thursday and Friday put the harbour back and add nothing', () => {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xffffff, 1, 96)
  const tick = buildScenery(scene, 'cape', 'medium')
  const update = buildNights(scene, 'cape')
  const run = key => {
    setNight(key)
    for (let time = 1; time < 90; time += 7) { tick(time); update(time, { phase: 'live', remaining: 90 - time }) }
    assert.equal(night.key, key)
  }
  const state = () => moved.map(name => {
    const o = scene.getObjectByName(name)
    assert.ok(o, name)
    return [name, o.visible, +o.position.x.toFixed(2), Math.round(o.position.y), +o.scale.x.toFixed(2)]
  })
  const count = () => { let n = 0; scene.traverse(() => n++); return n }
  run('quick')
  const before = state(), built = count()
  run('Thursday')
  assert.ok(scene.getObjectByName('The strait').position.y > -4, 'spring tide')
  assert.equal(scene.getObjectByName('Solis / night boat').position.x, -45.8, 'the boat is in')
  run('Friday')
  // Friday's hung boat and anchor stay clear of anyone's head.
  scene.updateMatrixWorld(true)
  const lowest = name => new THREE.Box3().setFromObject(scene.getObjectByName(name)).min.y
  assert.ok(lowest('Night / launch plating') > 21, 'hull ' + lowest('Night / launch plating'))
  assert.ok(Math.abs(lowest('Night / anchor and chain') - 10) < .3, 'anchor ' + lowest('Night / anchor and chain'))   // above the line to the crate of guns
  run('Thursday')
  run('quick')
  assert.deepEqual(state(), before)
  assert.equal(count(), built)
})
