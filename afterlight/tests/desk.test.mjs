import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { createDesk } from '../src/authority/desk.js'

// Only image decoding and the 2D brush commands need a browser. Geometry,
// shadow placement, light levels, raycasts and disposal use real Three objects.
test('the signing desk keeps both work areas free and releases its materials', t => {
  const previous = globalThis.document
  const gradient = () => ({ addColorStop() {} })
  const brush = {
    createLinearGradient: gradient, createRadialGradient: gradient, translate() {}, scale() {},
    fillText() {}, fillRect() {}, strokeRect() {}, beginPath() {}, lineTo() {}, moveTo() {},
    save() {}, restore() {}, clip() {}, arc() {}, closePath() {}, rotate() {}, roundRect() {},
    rect() {}, stroke() {}, setLineDash() {}, bezierCurveTo() {}, quadraticCurveTo() {}, fill() {},
  }
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  t.mock.method(T.TextureLoader.prototype, 'load', url => {
    assert.ok(existsSync(new URL(url)), 'Missing local material ' + url)
    return new T.Texture()
  })
  for (const quality of ['high', 'low']) {
    const scene = new T.Scene()
    const desk = createDesk(scene, { quality, motion: quality === 'high' })
    desk.update(.74)
    scene.updateMatrixWorld()
    const solids = []
    const resources = new Set()
    scene.traverse(node => {
      if (!node.isMesh && !node.isPoints) return
      resources.add(node.geometry)
      resources.add(node.material)
      for (const key of ['map', 'bumpMap', 'roughnessMap']) {
        if (node.material[key]) resources.add(node.material[key])
      }
      assert.ok(node.geometry.attributes.position.array.every(Number.isFinite), node.name)
      if (node.isMesh && !node.material.transparent) solids.push(node)
    })
    const down = new T.Vector3(0, -1, 0)
    // These footprints must agree with the tag, key and pen in sign.js.
    for (const [left, right, back, front] of [[-2.6, 3.1, -1.23, 1.2], [-1.7, 3.3, 1.2, 1.8]]) {
      for (let i = 0; i <= 5; ++i) for (let j = 0; j <= 4; ++j) {
        const x = left + (right - left) * i / 5
        const z = back + (front - back) * j / 4
        const ray = new T.Raycaster(new T.Vector3(x, 4, z), down, 0, 6)
        const [hit] = ray.intersectObjects(solids, false)
        assert.ok(hit && Math.abs(hit.point.y) < .0005, 'Obstruction at ' + x + ', ' + z)
      }
    }
    const released = new Set()
    for (const r of resources) r.addEventListener('dispose', () => released.add(r))
    desk.dispose()
    desk.dispose()
    assert.equal(scene.children.length, 0)
    assert.equal(released.size, resources.size)
  }
})
