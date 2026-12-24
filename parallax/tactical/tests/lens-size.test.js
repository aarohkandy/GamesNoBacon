import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createLens } from '../client/lens.js'

test('a street size seen before is taken up again without a new buffer', () => {
  const renderer = { getDrawingBufferSize: v => v.set(1690, 954), setRenderTarget() {}, render() {}, clear() {}, clearDepth() {} }
  const lens = createLens(/** @type {any} */ (renderer)), drawn = []
  let size = { width: 1437, height: 812 }
  lens.use({ begin: () => size, resolve: input => (drawn.push(input), input), dispose() {} })
  const camera = new THREE.PerspectiveCamera(), big = size, small = { width: 1221, height: 690 }
  for (size of [big, small, big, small]) lens.render(new THREE.Scene(), camera)
  assert.equal(drawn[2], drawn[0])
  assert.equal(drawn[3], drawn[1])
  assert.deepEqual([drawn[3].width, drawn[3].height], [1221, 690])
})
