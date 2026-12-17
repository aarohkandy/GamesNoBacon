import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createBoat } from '../src/harbor/boat.js'

test('Quince frames the route, has finite geometry and scales down on low', () => {
  let fullDetail = 0
  for (const quality of ['high', 'low']) {
    const boat = createBoat({ quality })
    const meshes = []
    let calls = 0, triangles = 0, bytes = 0
    boat.group.traverse(part => {
      if (part.isSprite) calls++
      if (!part.isMesh) return
      meshes.push(part)
      calls++
      const g = part.geometry
      triangles += (g.index?.count ?? g.attributes.position.count) / 3
      for (const attribute of Object.values(g.attributes)) {
        assert.ok(attribute.array.every(Number.isFinite), part.name)
        bytes += attribute.array.byteLength
      }
    })
    assert.ok(calls < 100, 'boat should be batched by material')
    assert.ok(bytes < 9 * 1024 * 1024, 'geometry storage exceeds nine MiB')
    if (quality === 'high') fullDetail = triangles
    else assert.ok(triangles < fullDetail)
    boat.group.updateMatrixWorld()
    const camera = new T.PerspectiveCamera(57, 16 / 9, 0.1, 100)
    camera.position.set(0, 3.6, 0)
    camera.rotation.x = -4 * Math.PI / 180
    camera.updateMatrixWorld()
    const ray = new T.Raycaster()
    function visibleAt(x, y) {
      ray.setFromCamera(new T.Vector2(x, y), camera)
      return ray.intersectObjects(meshes, false)[0]?.object
    }
    for (const x of [-0.6, 0, 0.6]) {
      assert.equal(visibleAt(x, 0), undefined, 'central navigation line must stay clear')
      assert.ok(visibleAt(x, -0.87), 'helm should frame the bottom edge')
    }
    for (const side of ['Port', 'Starboard']) {
      const lamp = boat.group.getObjectByName('Quince / ' + side)
      const ndc = new T.Box3().setFromObject(lamp).getCenter(new T.Vector3()).project(camera)
      assert.ok(Math.abs(ndc.x) < 0.75 && Math.abs(ndc.y) < 0.67)
      assert.equal(visibleAt(ndc.x, ndc.y), lamp, side + ' lamp occluded')
    }
    // Probe the scale just to the right of the pin. The artwork must sit
    // above its metal backplate but behind its pointer and transparent lens.
    for (const label of ['KNOTS', 'OIL', 'RPM × 100', 'B.W.']) {
      const scale = boat.group.getObjectByName('Quince / ' + label + ' face')
      const ndc = new T.Box3().setFromObject(scale).getCenter(new T.Vector3())
      ndc.x += 0.06
      ndc.project(camera)
      ray.setFromCamera(new T.Vector2(ndc.x, ndc.y), camera)
      const front = ray.intersectObjects(meshes, false).find(hit => !hit.object.material.transparent)
      assert.equal(front?.object.name, scale.name, label + ' markings hidden behind housing')
    }
    // The two engine-room windows must be visible between their louvres.
    for (const x of [-0.39, 0.39]) {
      const ndc = new T.Vector3(x, 1.619, -6.368).project(camera)
      assert.equal(visibleAt(ndc.x, ndc.y)?.material.name, 'Tungsten')
    }
    boat.dispose()
  }
})

test('Quince starts the lamps, moves its helm and gauges, and disposes shared resources once', () => {
  const { group, update, dispose } = createBoat({ quality: 'low' })
  new T.Scene().add(group)
  group.position.set(4, 0.1, -500)
  const port = group.getObjectByName('Quince / Port').material
  const wheel = group.getObjectByName('Quince / helm')
  const needle = group.getObjectByName('Quince / KNOTS needle')
  const throttle = group.getObjectByName('Quince / throttle')
  const startNeedle = needle.rotation.z, startThrottle = throttle.rotation.x
  assert.equal(port.emissiveIntensity, 0)
  update(5, 4.5, -1)
  assert.ok(port.emissiveIntensity > 0)
  assert.ok(wheel.rotation.z > 0)
  assert.ok(needle.rotation.z < startNeedle)
  assert.ok(throttle.rotation.x < startThrottle)
  update(6, 4.5, 1)
  assert.ok(wheel.rotation.z < 0)
  assert.deepEqual(group.position.toArray(), [4, 0.1, -500])
  const shared = group.getObjectByName('Quince / Wet teak').material.bumpMap
  let textureDisposals = 0, materialDisposals = 0, geometryDisposals = 0
  shared.addEventListener('dispose', () => textureDisposals++)
  port.addEventListener('dispose', () => materialDisposals++)
  needle.geometry.addEventListener('dispose', () => geometryDisposals++)
  dispose()
  dispose()
  assert.equal(group.parent, null)
  assert.equal(group.children.length, 0)
  assert.deepEqual([textureDisposals, materialDisposals, geometryDisposals], [1, 1, 1])
})
