import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeline, listenToMix } from './record.mjs';

test('writes frame durations in seconds from Chrome timestamps, without retiming', () => {
  assert.equal(timeline([1200, 1200.035, 1200.0995]), [
    'ffconcat version 1.0', 'file 0.jpg', 'option framerate 1000', 'duration 0.035000',
    'file 1.jpg', 'option framerate 1000', 'duration 0.064500', 'file 2.jpg', 'option framerate 1000', '',
  ].join('\n'));
});

test('rejects missing, out-of-order and invalid timestamps', () => {
  for (const frames of [[], [1], [1, 1], [2, 1], [NaN, 2], [1, Infinity]]) {
    assert.throws(() => timeline(frames));
  }
});

test('records the final game mix without duplicating the sound graph', () => {
  const speakers = {}, stream = {}, calls = [];
  class AudioNode {
    context = { destination: speakers, createMediaStreamDestination: () => stream };
    connect(...args) { calls.push(args); return args[0]; }
  }
  const tab = {};
  const install = Function('AudioNode', 'window', '(' + listenToMix.toString() + ')()');
  install(AudioNode, tab);
  assert.throws(tab.beginGameMix, /No game mix/);
  const master = new AudioNode();
  const bus = new AudioNode();
  assert.equal(bus.connect(master), master);
  assert.equal(master.connect(speakers), speakers);
  assert.deepEqual(calls, [[master], [speakers], [stream, 0]]);
});
