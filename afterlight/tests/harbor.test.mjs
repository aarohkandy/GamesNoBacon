import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { createCity } from '../src/harbor/city.js'
import { createStorm } from '../src/harbor/storm.js'

// Exercise real Three geometry, culling and ray intersections without a GPU.
// Only the browser's image decoding and atlas drawing need test doubles.
function headlessScene(t) {
  const previous = globalThis.document
  const context = {
    scale() {}, save() {}, restore() {}, translate() {}, fillRect() {}, fillText() {},
    beginPath() {}, arc() {}, fill() {}, rotate() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  t.mock.method(T.TextureLoader.prototype, 'load', url => {
    assert.ok(existsSync(new URL(url)), 'Missing local material ' + url)
    return new T.Texture()
  })
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0x314d56, .0098)
  return scene
}

test('the harbor keeps the ferry lane clear and its occupied rooms stable on both presets', t => {
  const scene = headlessScene(t)
  const highRooms = new Set()
  let highTris = 0
  for (const quality of ['high', 'low']) {
    const city = createCity(scene, { quality })
    city.update(0, 8)
    scene.updateMatrixWorld()
    const solids = []
    const geometry = new Set()
    let calls = 0, triangles = 0, matched = 0
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return
      calls++
      triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3 * (mesh.count || 1)
      geometry.add(mesh.geometry)
      if (!mesh.material.transparent) solids.push(mesh)
      const { position, color } = mesh.geometry.attributes
      assert.ok(position.array.every(Number.isFinite), mesh.name)
      if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), mesh.name)
      if (!mesh.name.startsWith('Harbor / rooms:')) return
      for (let i = 0; i < position.count; i += 4) {
        const key = [position.getX(i), position.getY(i), position.getZ(i),
          color.getX(i), color.getY(i), color.getZ(i)].join('/')
        if (quality === 'high') highRooms.add(key)
        else if (highRooms.has(key)) matched++
        else assert.fail('Room changed between presets at ' + key)
      }
    })
    assert.ok(calls < 150)
    if (quality === 'high') highTris = triangles
    else {
      assert.ok(triangles < highTris)
      assert.ok(matched > 0)
    }
    // Sweep the width of the channel at the helm height through the bridge.
    for (const x of [-11, -5, 0, 5, 11]) {
      const ray = new T.Raycaster(new T.Vector3(x, 3.6, 8), new T.Vector3(0, 0, -1), .1, 300)
      const [hit] = ray.intersectObjects(solids, false)
      assert.ok(hit && hit.point.z < -210, 'Blocked before the market at x=' + x)
    }
    let releases = 0
    for (const geo of geometry) geo.addEventListener('dispose', () => releases++)
    city.dispose()
    city.dispose()
    assert.equal(releases, geometry.size)
    assert.equal(scene.children.length, 0)
  }
})

test('storm cues follow the visible cloud pulse and respect reduced motion', t => {
  const scene = headlessScene(t)
  const camera = new T.PerspectiveCamera()
  for (const motion of [true, false]) {
    const cues = []
    const sound = { cue: name => cues.push(name) }
    const storm = createStorm(scene, { camera, motion, sound, quality: 'high' })
    const { illumination } = scene.getObjectByName('Squall line').material.uniforms
    let peak = 0
    for (let frame = 0; frame < 15 * 60; frame++) {
      const previous = illumination.value
      storm.update(frame / 60, 8 - frame / 15, 0, 4)
      assert.ok(Math.abs(illumination.value - previous) < .02)
      peak = Math.max(peak, illumination.value)
    }
    assert.equal(peak > 0, motion)
    assert.deepEqual(cues, motion ? ['thunder'] : [])
    storm.update(300, -195, 0, 0)
    assert.ok(cues.length <= 1, 'Sleeping tabs must not replay old cues')
    assert.equal(!!scene.getObjectByName('Bow spray'), motion)
    storm.dispose()
    assert.equal(scene.children.length, 0)
  }
})
