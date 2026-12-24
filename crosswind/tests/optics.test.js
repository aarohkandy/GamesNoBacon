import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { createOptics } from '../client/optics.js'

test('same-size quality changes rebuild MSAA storage exactly once', () => {
  let target, frees = 0
  const renderer = {
    domElement:{ width:1440, height:810 },
    setRenderTarget(next) { target ??= next },
    clear() {},
    render() {}
  }
  const optics = createOptics(renderer)
  optics.resize('medium')
  optics.draw(new Scene(), new PerspectiveCamera(), 0, 0)
  assert.equal(target.samples,2)
  target.addEventListener('dispose', () => { frees++ })
  optics.resize('medium')
  assert.equal(frees,0)
  optics.resize('low')
  assert.equal(target.samples,0)
  assert.equal(frees,1)
  optics.resize('high')
  assert.equal(target.samples,4)
  assert.equal(frees,2)
  renderer.domElement.width = 1280
  optics.resize('medium')
  assert.equal(frees,3)
})

test('every smaller street size is made and drawn while loading, and a change in play makes nothing', () => {
  const made = new Set(), drawn = new Set()
  let target
  const renderer = {
    domElement:{ width:1000, height:600 },
    initRenderTarget(rt) { made.add(rt) },
    setRenderTarget(next) { target = next },
    clear() {},
    render() { if (target?.depthTexture) drawn.add(target.width) }
  }
  const optics = createOptics(renderer), scene = new Scene(), camera = new PerspectiveCamera()
  optics.resize('medium', .85)
  assert.equal(made.size, 15) // five pictures for each of .85, .72 and .62
  optics.warm(scene, camera)
  assert.deepEqual([...drawn].sort(), [620, 720, 850])
  assert.equal(globalThis.__rung, .85)
  // The graphics card is short: each smaller picture is quicker.
  for (let i = 0; i < 600; i++) optics.pace(80 - (1 - globalThis.__rung) * 120), optics.draw(scene, camera, i, 0)
  assert.equal(globalThis.__rung, .62)
  assert.equal(made.size, 15)
  assert.equal(drawn.size, 3)
  made.clear()
  optics.resize('high')
  assert.equal(made.size, 10) // high keeps the full picture and one step
})
