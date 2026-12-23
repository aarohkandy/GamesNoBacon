import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createTagger, createViewModel } from '../client/models.js'
import { GEAR } from '../shared/gear.js'
import { firstPerson } from './load-fp.js'

await firstPerson()

function playerView(aspect = 16 / 9) {
  const camera = new THREE.PerspectiveCamera(68, aspect, 0.01, 20)
  const view = createViewModel(camera)
  function pose(state, frames = 60) {
    for (let i = 0; i < frames; i++) view.update({ time: 0, ...state }, 1 / 60)
    camera.updateMatrixWorld(true)
  }
  return { camera, view, pose }
}

test('each sport tagger has an independent transform, cached mesh and compact athlete model', () => {
  const lengths = new Set()
  // The coach gun is newer than the sport taggers and never had one.
  const ids = Object.keys(GEAR).filter(id => id !== 'coach')
  for (const id of ids) {
    const a = createTagger(id, true), b = createTagger(id, true)
    const box = new THREE.Box3().setFromObject(a, true)
    lengths.add(box.getSize(new THREE.Vector3()).z.toFixed(2))
    assert.notEqual(a, b)
    assert.equal(a.children[0].geometry, b.children[0].geometry)
    let draws = 0, triangles = 0
    a.traverseVisible(object => {
      if (!object.isMesh) return
      assert.equal(object.castShadow, !object.material.isMeshBasicMaterial)
      assert.equal(object.receiveShadow, object.castShadow)
      draws++
      triangles += object.geometry.index.count / 3
      assert.ok(object.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.ok(draws <= 2)
    assert.ok(triangles < 800)
  }
  assert.equal(lengths.size, ids.length)
  assert.throws(() => createTagger('invalid'), /Unknown tagger/)
})

test('airborne inertia, landing recovery and lateral weight shifts settle without losing focus', () => {
  const { view, pose } = playerView()
  const carry = view.group.getObjectByName('Carry')
  const rest = { gun: 'vector', grounded: true, yaw: 0 }
  pose(rest)
  const home = carry.position.clone()
  pose({ ...rest, grounded: false, vy: 4 }, 8)
  assert.ok(carry.position.y < home.y - 0.009)
  pose({ ...rest, grounded: false, vy: -4 }, 12)
  assert.ok(carry.position.y > home.y + 0.007)
  pose(rest, 3)
  assert.ok(carry.position.y < home.y - 0.009)
  pose(rest)
  assert.ok(carry.position.distanceTo(home) < 0.001)
  pose({ ...rest, vx: -4 })
  const left = carry.position.x
  pose({ ...rest, vx: 4 })
  assert.ok(carry.position.x > left + 0.015)
  pose({ ...rest, vx: 4, aim: true })
  assert.ok(Math.abs(carry.position.x) < 0.001)
  view.dispose()
})

test('visual feedback advances between network snapshots and restarts for a new event', () => {
  const { view, pose } = playerView()
  const state = { gun: 'pulse', fireAge: 0, lastShot: 3 }
  const carry = view.group.getObjectByName('Carry')
  pose({ ...state, fireAge: 2 })
  const home = carry.position.z
  pose(state, 1)
  const start = carry.position.z
  pose(state, 1)
  assert.ok(carry.position.z > start + 0.01)
  pose({ ...state, fireAge: 0.18 }, 1)
  assert.ok(Math.abs(carry.position.z - home) < 0.003)
  pose({ ...state, lastShot: 4 }, 2)
  assert.ok(carry.position.z > home + 0.01)
  view.dispose()
})
