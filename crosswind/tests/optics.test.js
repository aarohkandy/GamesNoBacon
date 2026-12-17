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
