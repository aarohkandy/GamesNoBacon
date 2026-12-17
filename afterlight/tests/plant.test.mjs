import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import * as T from 'three'
import { createPlant } from '../src/finale/plant.js'

function build(quality, motion = true) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(57, 16 / 9, .05, 110)
  const previous = { fog: new T.Fog(0x123456, 2, 85), background: new T.Color(0x070911) }
  Object.assign(scene, previous)
  const loaded = []
  const textureLoader = {
    load(path) {
      assert.ok(existsSync(new URL(path)), 'Missing plant texture ' + path)
      const texture = new T.Texture()
      loaded.push(texture)
      return texture
    },
  }
  const plant = createPlant(scene, { quality, motion, camera, textureLoader })
  scene.updateMatrixWorld(true)
  return { scene, plant, previous, loaded }
}

function cost(scene) {
  let batches = 0
  let triangles = 0
  const solid = []
  scene.traverseVisible(o => {
    if (o.isSprite) batches++
    if (!o.isMesh) return
    batches += Array.isArray(o.material) ? o.geometry.groups.length : 1
    const instances = o.isInstancedMesh ? o.count : o.geometry.instanceCount || 1
    triangles += instances * (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
    if (!o.material.transparent) solid.push(o)
  })
  return { batches, triangles, solid }
}

test('the sump leaves each valve visible at close range, at full orbit and on portrait screens', () => {
  const results = []
  for (const quality of ['high', 'low']) {
    const { scene, plant } = build(quality)
    const { batches, triangles, solid } = cost(scene)
    results.push(triangles)
    assert.ok(batches <= 130, 'Engine hall draw count ' + batches)
    assert.ok(triangles < 320000, 'Engine hall triangle count ' + triangles)
    const eye = new T.Vector3()
    for (const [x, y, z] of [[0, 1.7, 3], [-2.2, 1.7, 3], [2.2, 1.7, 3], [0, 1.7, 6.5]]) {
      for (const valve of [-1.36, 0, 1.36]) {
        for (const h of [.21, 1.075, 2.06]) {
          eye.set(x, y, z)
          const ray = new T.Raycaster(eye, new T.Vector3(valve, h, 0).sub(eye).normalize(), .05, 1)
          ray.far = eye.distanceTo(new T.Vector3(valve, h, 0))
          assert.equal(ray.intersectObjects(solid, false).length, 0, 'Blocked valve at ' + [valve, h])
        }
      }
    }
    // The three return lines meet the three .13 m pipe outlets, behind the consoles.
    for (const x of [-1.36, 0, 1.36]) {
      const close = new T.Raycaster(new T.Vector3(x, 1.5, 1.5), new T.Vector3(0, -.4, -1.5).normalize(), 0, 1.69)
      assert.equal(close.intersectObjects(solid, false).length, 0)
      const port = new T.Raycaster(new T.Vector3(x, .45, 0), new T.Vector3(0, 0, -1), 0, 1)
      const [hit] = port.intersectObjects(solid, false)
      assert.ok(hit && Math.abs(hit.point.z + .75) < .001, 'Open pressure line at ' + x)
    }
    plant.dispose()
  }
  assert.ok(results[1] < results[0])
})

test('opposing cranks keep both pistons on their guides throughout the stroke', () => {
  const { scene, plant } = build('high')
  const find = name => scene.getObjectsByProperty('name', name)
  const wheels = find('Flywheel')
  const rods = find('Connecting rod')
  const pistons = find('Crosshead')
  for (const parts of [wheels, rods, pistons]) assert.equal(parts.length, 2)
  const heights = [new Set(), new Set()]
  const lengths = rods.map((rod, i) => rod.position.distanceTo(pistons[i].position))
  for (let frame = 0; frame < 50; frame++) {
    plant.update(frame * .25, .25)
    for (const i of [0, 1]) {
      const piston = pistons[i]
      assert.equal(piston.position.x, wheels[i].position.x)
      const upperPivot = new T.Vector3(0, lengths[i], 0).applyQuaternion(rods[i].quaternion).add(rods[i].position)
      assert.ok(upperPivot.distanceTo(piston.position) < .00001, 'Disconnected crank at frame ' + frame)
      const pin = new T.Vector3((i ? 3.73 : 3.07) * .28, 0, 0).applyQuaternion(wheels[i].quaternion)
      const joint = rods[i].position.clone().sub(wheels[i].position)
      joint.z = 0
      assert.ok(joint.distanceTo(pin) < .00001)
      heights[i].add(piston.position.y.toFixed(2))
    }
  }
  assert.ok(heights.every(h => h.size >= 28))
  assert.ok(wheels[0].rotation.z > 0 && wheels[1].rotation.z < 0)
  plant.dispose()
})

test('reduced motion freezes the machinery and teardown releases each owned resource once', () => {
  const { scene, plant, previous, loaded } = build('low', false)
  const wheel = scene.getObjectByName('Flywheel')
  const initial = wheel.rotation.z
  const resources = new Set(loaded)
  scene.traverse(obj => {
    if (obj.isMesh) resources.add(obj.geometry)
    if (obj.isLight || obj.isInstancedMesh) resources.add(obj)
    if (obj.material) {
      resources.add(obj.material)
      if (obj.material.map) resources.add(obj.material.map)
    }
  })
  const counts = new Map()
  for (const resource of resources) {
    resource.addEventListener('dispose', () => counts.set(resource, 1 + (counts.get(resource) || 0)))
  }
  plant.update(54, .01)
  assert.equal(wheel.rotation.z, initial)
  assert.equal(scene.getObjectByName('Relief steam').material.uniforms.clock.value, 0)
  plant.dispose()
  plant.dispose()
  assert.equal(counts.size, resources.size)
  assert.ok([...counts.values()].every(count => count === 1))
  assert.equal(scene.children.length, 0)
  assert.equal(scene.background, previous.background)
  assert.equal(scene.fog, previous.fog)
})
