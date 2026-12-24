import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';

const plain = T.ShaderChunk.lights_fragment_begin;
await import('../src/film/lamp-loop.js');
const { lightLoop } = await import('../src/film/baked.js');

test('one loop for the lamps without shadows, and baked lamps still left out of it', () => {
  assert.notEqual(T.ShaderChunk.lights_fragment_begin, plain);
  assert.match(T.ShaderChunk.lights_fragment_begin, /int i = NUM_POINT_LIGHT_SHADOWS; i < NUM_POINT_LIGHTS/);
  for (const chunk of [plain, T.ShaderChunk.lights_fragment_begin]) {
    assert.match(lightLoop(chunk), /pointLight\.decay > 2\.0005 \) reflectedLight\.directDiffuse = bakeKeep/);
  }
  assert.throws(() => lightLoop('void main() {}'), /light loop/);
});
