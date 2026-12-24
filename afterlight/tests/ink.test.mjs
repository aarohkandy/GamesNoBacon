import test from 'node:test';
import assert from 'node:assert/strict';
import { Soundscape } from '../src/audio.js';

class AudioNodeStub {
  gain = {
    events: [],
    setValueAtTime(value, time) { this.events.push({ value, time }); },
    linearRampToValueAtTime(value, time) { this.events.push({ value, time }); },
    cancelAndHoldAtTime() {},
    cancelScheduledValues() {},
  };
  delayTime = {};
  frequency = {};
  playbackRate = { value: 1 };
  connect(node) { return this.destination = node; }
  disconnect() { this.disconnected = true; }
  start(at, offset, duration) {
    this.offset = offset;
    this.duration = duration;
    this.end = at + duration / this.playbackRate.value;
  }
}

async function setup(t) {
  // Keep recordings in flight. A procedural stroke must be playable immediately.
  const requests = t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const original = globalThis.AudioContext;
  let ctx;
  globalThis.AudioContext = class {
    constructor() { ctx = this; }
    currentTime = 0;
    state = 'running';
    sources = [];
    gains = [];
    buffers = [];
    createGain() { const node = new AudioNodeStub(); this.gains.push(node); return node; }
    createDelay() { return new AudioNodeStub(); }
    createBiquadFilter() { return new AudioNodeStub(); }
    createBufferSource() { const node = new AudioNodeStub(); this.sources.push(node); return node; }
    createBuffer(channels, length, rate) {
      const pcm = new Float32Array(length);
      const buffer = { numberOfChannels: channels, duration: length / rate, getChannelData: () => pcm };
      this.buffers.push(buffer);
      return buffer;
    }
    async resume() { this.state = 'running'; }
  };
  t.after(() => {
    if (original) globalThis.AudioContext = original;
    else delete globalThis.AudioContext;
  });
  const sound = new Soundscape();
  sound.cue('ink');
  assert.equal(await sound.start(), true);
  return { sound, ctx, requests: requests.mock };
}

test('ink reuses a short mono texture with varied strokes and a quiet, duckable envelope', async t => {
  const { sound, ctx, requests } = await setup(t);
  const before = requests.callCount();
  let seed = 0x51a7;
  t.mock.method(Math, 'random', () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  });
  sound.cue('ink');
  const [first] = ctx.sources;
  assert.equal(first.buffer.numberOfChannels, 1);
  assert.ok(first.buffer.duration < .5 && first.offset + first.duration <= first.buffer.duration);
  assert.ok(first.end > .02 && first.end < .125, 'the stroke must fit the 130 ms cadence');
  const pcm = first.buffer.getChannelData(0);
  assert.ok(new Set(pcm.slice(0, 64)).size > 8, 'the nib texture should be irregular');
  assert.ok(pcm.every(sample => Number.isFinite(sample) && Math.abs(sample) <= 1));

  const envelope = first.destination;
  assert.equal(envelope.destination.destination, ctx.gains[1], 'the stroke must feed the effects bus and then the bed');
  const events = envelope.gain.events;
  assert.equal(events[0].value, 0);
  const peak = Math.max(...events.map(event => event.value));
  assert.ok(peak > 0 && peak < .2);
  assert.deepEqual(events.at(-1), { value: 0, time: first.end });
  first.onended();
  assert.ok(first.disconnected && envelope.disconnected);

  ctx.currentTime = .13;
  sound.cue('ink');
  const second = ctx.sources[1];
  assert.equal(ctx.buffers.length, 1);
  assert.equal(second.buffer, first.buffer);
  assert.notEqual(second.playbackRate.value, first.playbackRate.value);
  assert.equal(requests.callCount(), before);
  assert.ok(!requests.calls.some(call => call.arguments[0].pathname.endsWith('/ink.m4a')));
});

test('ink allows one burst at a time and observes suspended, paused and muted states', async t => {
  const { sound, ctx } = await setup(t);
  sound.cue('ink');
  const [first] = ctx.sources;
  sound.cue('ink');
  ctx.currentTime = first.end - .0001;
  sound.cue('ink');
  assert.equal(ctx.sources.length, 1, 'repeated pen moves should not overlap');
  ctx.currentTime = first.end + .0001;
  sound.cue('ink');
  assert.equal(ctx.sources.length, 2, 'audio clock permits the next stroke before onended arrives');

  ctx.currentTime += 1;
  ctx.state = 'suspended';
  sound.cue('ink');
  ctx.state = 'running';
  sound.setPaused(true);
  sound.cue('ink');
  sound.setPaused(false);
  sound.setVolume(0);
  sound.cue('ink');
  assert.equal(ctx.sources.length, 2);
  sound.setVolume(.5);
  sound.cue('ink');
  assert.equal(ctx.sources.length, 3, 'unmuting should immediately restore pen sounds');
});
