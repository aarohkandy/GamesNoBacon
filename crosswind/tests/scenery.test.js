import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildScenery } from '../client/scenery.js'

test('scenery anchors fit the real arena and animate without a browser or remote assets', () => {
  const scene = new THREE.Scene()
  const tick = buildScenery(scene, 'low')
  tick(0)
  const vane = scene.getObjectByName('Cup anemometer')
  const initial = vane.rotation.y
  tick(19.5)
  assert.notEqual(vane.rotation.y, initial)
  const sky = scene.getObjectByName('High pressure')
  const sea = scene.getObjectByName('The strait')
  assert.equal(sky.material.uniforms.time.value, 19.5)
  assert.equal(sky.material.uniforms.weather.value, sea.material.uniforms.weather.value)
  scene.traverse(mesh => {
    if (!mesh.geometry) return
    mesh.geometry.computeBoundingSphere()
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius), mesh.name)
    assert.ok(mesh.geometry.boundingSphere.radius > 0, mesh.name)
  })
})
