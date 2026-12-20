import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildWeather } from '../client/scenery-sky.js'
import { buildAnchorage } from '../client/scenery-boats.js'
import { moorings, swellAt } from '../client/scenery-moorings.js'
import { buildCoast, seaLevel } from '../client/scenery-coast.js'

test('sky and sea share one clock and a periodic two-axis ripple field', () => {
  const scene = new THREE.Scene()
  const tick = buildWeather(scene, 'medium', seaLevel)
  const sky = scene.getObjectByName('High pressure').material.uniforms
  const waters = scene.children.filter(o => o.name === 'The strait')
  assert.equal(waters.length, 1)
  const sea = waters[0].material.uniforms
  assert.equal(sea.time, sky.time)
  assert.equal(sea.weather, sky.weather)
  tick(1.25)
  assert.equal(sea.time.value, 1.25)
  const { data, width, height } = sea.weather.value.image
  assert.equal(data.length, width * height * 4)
  for (const channel of [1, 2]) {
    assert.ok(data.some((v, i) => i % 4 === channel && v < 100))
    assert.ok(data.some((v, i) => i % 4 === channel && v > 155))
  }
})

test('each Solis boat and its reflection share a mooring and ride the swell', () => {
  const scene = new THREE.Scene()
  const weather = buildWeather(scene, 'medium', seaLevel)
  const tick = buildAnchorage(scene, seaLevel, 'medium')
  const sea = scene.getObjectByName('The strait')
  const boats = scene.children.filter(o => o.name.startsWith('Solis / sloop'))
  const reflected = sea.material.uniforms.moorings.value
  assert.equal(boats.length, 5)
  assert.equal(reflected.length, boats.length)
  for (const t of [0, 2.5, 300.1]) {
    weather(t)
    tick(t)
    for (const [i, boat] of boats.entries()) {
      const { x, z, length, yaw } = moorings[i]
      assert.equal(boat.position.x, x)
      assert.equal(boat.position.z, z)
      assert.equal(boat.position.y, seaLevel + swellAt(x, z, t))
      assert.ok(Math.abs(boat.position.y - seaLevel) < .2)
      assert.ok(Math.abs(boat.rotation.y - yaw) < .04)
      assert.equal(reflected[i].x, x)
      assert.equal(reflected[i].y, z)
      assert.ok(Math.abs(Math.hypot(reflected[i].z, reflected[i].w) - length) < 1e-6)
      const box = new THREE.Box3().setFromObject(boat, true)
      assert.ok(box.min.y < seaLevel && box.max.y > seaLevel + length)
      assert.ok(boat.geometry.index.count / 3 < 2400)
    }
  }
  assert.ok(sea.geometry.index.count / 3 <= 18000)
  assert.ok(scene.children.every(o => !o.isCamera && !o.isLight))
})

test('Cape beacon has a weathered daymark and low quality keeps the harbour lightweight', () => {
  const scene = new THREE.Scene()
  buildWeather(scene, 'low', seaLevel)
  const tick = buildCoast(scene, () => .51, 'low')
  tick(13)
  const tower = scene.getObjectByName('Solis / painted daymark')
  const map = tower.material.map.image
  assert.ok(map.width <= 512 && map.height <= 512)
  const channel = (u, v, c) => map.data[(Math.floor(v * map.height) * map.width + Math.floor(u * map.width)) * 4 + c]
  for (const u of [.12, .34, .66, .83]) {
    assert.ok(channel(u, .48, 0) > channel(u, .48, 1) * 1.8, 'red identification band')
    assert.ok(channel(u, .23, 1) > 145 && channel(u, .78, 1) > 145, 'limewashed shaft')
  }
  assert.equal(tower.material.bumpMap, null)
  const water = scene.getObjectByName('The strait')
  assert.ok(water.geometry.index.count / 3 <= 5000)
  assert.equal(water.material.uniforms.shoreline.value.image.width, 256)
  for (const mesh of scene.children.filter(o => o.name.startsWith('Solis / sloop'))) {
    assert.ok(mesh.geometry.index.count / 3 < 1450)
    for (const attribute of Object.values(mesh.geometry.attributes)) assert.ok(attribute.array.every(Number.isFinite))
  }
})
