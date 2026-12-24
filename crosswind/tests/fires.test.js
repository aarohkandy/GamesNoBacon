import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildFires, syncFireLight } from '../client/fires.js'
import { turbulentField } from '../client/fires-field.js'
import { activateMap, mapId } from '../shared/arena.js'
import { fires } from '../shared/storm.js'

test('the advected fire field is repeatable, seamless and has independent flow channels', () => {
  const field = turbulentField(32)
  const other = turbulentField(32)
  const data = field.image.data
  assert.deepEqual(data, other.image.data)
  assert.equal(data.length, 32 ** 3 * 4)
  assert.equal(field.wrapR, THREE.RepeatWrapping)
  assert.equal(field.magFilter, THREE.LinearFilter)
  let difference = 0
  for (let i = 0; i < data.length; i += 4) difference += Math.abs(data[i] - data[i + 1])
  assert.ok(difference / (data.length / 4) > 25)
})

test('each wreck shares one field, has a bounded light, and renders cheaper reflections', () => {
  const camera = new THREE.PerspectiveCamera()
  const reflected = new THREE.PerspectiveCamera()
  reflected.name = 'Blackwater reflected view'
  let lastSteps = 0
  for (const quality of ['low', 'medium', 'high']) {
    const scene = new THREE.Scene()
    const tick = buildFires(scene, quality)
    const root = scene.getObjectByName('Blackwater / firelight')
    const allLayers = []
    root.traverse(node => { if (node instanceof THREE.Mesh) allLayers.push(node) })
    assert.equal(allLayers.length, fires.length * 4)
    assert.equal(new Set(allLayers.map(m => m.material.uniforms.uFlow.value)).size, 1)
    assert.equal(tick.lights.length, Math.min(3, fires.length))
    const flame = root.getObjectByName('Fire / hot vapour')
    const sparks = root.getObjectByName('Fire / cinders')
    assert.ok(!sparks.layers.test(reflected.layers))
    assert.ok(flame.layers.test(reflected.layers))
    const steps = flame.material.uniforms.uSteps
    const full = steps.value
    assert.ok(full > lastSteps)
    lastSteps = full
    flame.onBeforeRender(null, scene, reflected)
    assert.ok(steps.value < full && steps.value >= 5)
    flame.onBeforeRender(null, scene, camera)
    assert.equal(steps.value, full)
    const brightness = tick.lights.map(l => l.intensity)
    for (let sample = 0; sample < 100; ++sample) {
      const seconds = sample * .15
      tick(seconds, camera)
      for (const [index, light] of tick.lights.entries()) {
        assert.ok(light.intensity > 0 && light.intensity < 165)
        assert.ok(light.position.y > fires[index].y)
        assert.ok(Math.abs(light.position.x - fires[index].x) < .2)
        assert.equal(flame.material.uniforms.uTime.value, seconds)
      }
    }
    assert.notDeepEqual(brightness, tick.lights.map(l => l.intensity))
  }
})

test('first-person bounce follows the same light and cannot pass through an interior wall', () => {
  const previous = mapId
  activateMap('storm')
  try {
    const camera = new THREE.PerspectiveCamera()
    const ambient = new THREE.PointLight()
    const { lights } = buildFires(new THREE.Scene(), 'low')
    // North of the spawn barricade, with the burning car in sight.
    camera.position.set(0, 1.55, 21.5)
    camera.rotation.y = -.31
    camera.updateMatrixWorld()
    syncFireLight(ambient, camera, lights)
    assert.ok(ambient.intensity > 0)
    assert.ok(ambient.position.clone().applyMatrix4(camera.matrixWorld).distanceTo(lights[0].position) < 1e-8)
    camera.position.set(-10, 1.55, 19)
    camera.updateMatrixWorld()
    syncFireLight(ambient, camera, lights)
    assert.equal(ambient.intensity, 0)
  } finally {
    activateMap(previous)
  }
})

test('live quality switches adjust active shader work without rebuilding the scene', () => {
  const scene = new THREE.Scene()
  const tick = buildFires(scene, 'medium')
  const flame = scene.getObjectByName('Fire / hot vapour')
  const smoke = scene.getObjectByName('Fire / billowing smoke')
  const sparks = scene.getObjectByName('Fire / cinders')
  const settings = () => [
    flame.material.uniforms.uSteps.value, smoke.geometry.instanceCount,
    sparks.geometry.instanceCount, flame.material.uniforms.uFlow.value.image.width
  ]
  const middle = settings()
  tick.setQuality('low')
  assert.ok(settings().every((n, i) => n < middle[i]))
  tick.setQuality('high')
  assert.ok(settings().every((n, i) => n >= middle[i]))
  tick.setQuality('medium')
  assert.deepEqual(settings(), middle)
  assert.equal(scene.getObjectByName('Fire / billowing smoke'), smoke)
})

test('a night says which fires burn: alight, burnt out and smoking, or cold', async () => {
  const { night } = await import('../client/nights.js')
  const scene = new THREE.Scene()
  const tick = buildFires(scene, 'medium')
  const part = (i, name) => scene.getObjectByName('Hotspot ' + (i + 1)).getObjectByName('Fire / ' + name)
  try {
    night.row = { fires: [true, false, 'off'] }
    tick(1, null)
    assert.ok(part(0, 'hot vapour').visible && tick.lights[0].intensity > 0)
    assert.ok(!part(1, 'hot vapour').visible && !part(1, 'burning bed').visible && part(1, 'billowing smoke').visible)
    assert.ok(!part(2, 'billowing smoke').visible)
    assert.equal(tick.lights[1].intensity, 0)
    assert.equal(tick.lights[2].intensity, 0)
    night.row = {}
    tick(2, null)
    assert.ok([0, 1, 2].every(i => part(i, 'hot vapour').visible && tick.lights[i].intensity > 0))
  } finally {
    night.row = {}
  }
})
