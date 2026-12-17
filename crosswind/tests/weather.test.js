import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { roofField, buildWeather, sheltered } from '../client/weather.js'
import { rooms, spawns } from '../shared/storm.js'

test('urban rainfall is blocked by accessible roofs, clear at starts and scalable', () => {
  const sample = p => Math.floor((p.x + 40) * 3.2) + 256 * Math.floor((p.z + 40) * 3.2)
  const field = roofField().image.data
  for (const room of rooms) {
    assert.equal(sheltered(room), true)
    assert.ok(field[sample(room)] > 32)
  }
  for (const p of [...spawns.a, ...spawns.b]) {
    assert.equal(sheltered(p), false)
    assert.equal(field[sample(p)], 0)
  }
  const scene = new THREE.Scene()
  const weather = buildWeather(scene, 'medium')
  const [rain, splash] = scene.children
  assert.equal(rain.layers.isEnabled(1), true)
  assert.equal(rain.layers.isEnabled(0), false)
  const medium = rain.geometry.instanceCount
  weather.setQuality('low')
  assert.ok(rain.geometry.instanceCount < medium)
  weather.setQuality('high')
  assert.ok(rain.geometry.instanceCount > medium)
  weather.update(19.72, .7)
  assert.equal(splash.material.uniforms.flash.value, .7)
})
