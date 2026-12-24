import test from 'node:test'
import assert from 'node:assert/strict'
import { ShaderChunk } from 'three'
import { loopLamps } from '../client/lamp-loop.js'

test("three's lamp code is found and turned into one loop", () => {
  // The import has already changed three's own chunk: the unshadowed lamps are no longer written out.
  const now = ShaderChunk.lights_fragment_begin
  assert.match(now, /for \( int i = NUM_POINT_LIGHT_SHADOWS; i < NUM_POINT_LIGHTS; i \+\+ \) \{/)
  assert.match(now, /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i \+\+ \) \{/)
  assert.equal(now.split('RE_Direct(').length, 6, 'one more than the four kinds three writes, and sun')
  assert.equal(loopLamps('something else'), 'something else')
})
