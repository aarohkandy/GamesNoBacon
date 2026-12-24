import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { setImmediate as flush, setTimeout as delay } from 'node:timers/promises';
import { Soundscape } from '../src/audio.js';
import { createSpace } from '../src/space/space.js';
import { nodes } from '../src/story/index.js';

const moods = ['title', 'rain', 'warm', 'machine', 'tension', 'storm', 'hush', 'oda', 'dawn', 'grief'];
const effects = ['horn', 'door', 'radio', 'phone', 'lantern', 'splash', 'bell', 'rotate', 'buoy', 'thunder', 'brass'];
const voyage = ['diesel', 'wind', 'wake'];

test('the local score, ambience and foley collections contain complete AAC files', async () => {
  for (const [directory, names] of Object.entries({ score: moods, field: ['rain', 'tide', 'pump'], foley: effects, voyage })) {
    for (const name of names) {
      const path = new URL('../assets/audio/' + directory + '/' + name + '.m4a', import.meta.url);
      const bytes = await readFile(path);
      assert.equal(bytes.toString('ascii', 4, 8), 'ftyp', path.href);
      assert.ok(bytes.length > 16000 && bytes.includes('mdat') && bytes.includes('mp4a'), path.href);
    }
  }
});

test('audio stays inert before a gesture, and gracefully handles missing Web Audio', async () => {
  const sound = new Soundscape();
  sound.scene('hush');
  sound.setPaused(true);
  sound.setVolume(.4);
  sound.cue('select');
  sound.voyage(.65);
  sound.voyage(null);
  assert.throws(() => sound.voyage(NaN), TypeError);
  assert.equal(await sound.start(), false);
  assert.throws(() => sound.scene('invalid'), RangeError);
  assert.throws(() => sound.cue('invalid'), RangeError);
  assert.throws(() => sound.setVolume(NaN), TypeError);
});

// A deterministic audio clock lets us skip minutes of playback without waiting.
function param() {
  return {
    events: [],
    value: 0,
    setValueAtTime(value, time) { this.events.push({ kind: 'set', time, value }); this.value = value; },
    linearRampToValueAtTime(value, time) { this.events.push({ kind: 'linear', time, value }); this.value = value; },
    exponentialRampToValueAtTime(value, time) { this.events.push({ kind: 'exponential', time, value }); this.value = value; },
    cancelAndHoldAtTime(time) { this.events.push({ kind: 'cancel', time }); },
    cancelScheduledValues(time) { this.events.push({ kind: 'cancel', time }); },
    setTargetAtTime(value, time, timeConstant) { this.events.push({ kind: 'target', time, value, timeConstant }); },
  };
}

class NodeStub extends EventTarget {
  destinations = [];
  gain = param();
  delayTime = param();
  frequency = param();
  pan = param();
  playbackRate = param();
  Q = param();
  connect(node) { this.destinations.push(node); this.destination = node; return node; }
  disconnect() { this.disconnected = true; }
  start(at, offset) { this.offset = offset; }
  stop(at) { this.stopped = at; }
}

// A stub context with what audio.js and space.js touch. space.js asks for its files by string
// address; those requests are left pending so only the game's own sources are counted.
function stubAudio(t) {
  const fetched = [], made = {};
  class AudioStub {
    currentTime = 0;
    sampleRate = 8000;
    listener = { setPosition() {}, setOrientation() {} };
    createConvolver() { return new NodeStub(); }
    createBuffer(channels, length) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: c => data[c] };
    }
    state = 'suspended';
    sources = [];
    tones = [];
    gains = [];
    constructor() { made.ctx = this; }
    createGain() {
      const node = new NodeStub();
      this.gains.push(node);
      if (this.gains.length === 1) this.master = node;
      if (this.gains.length === 2) this.bed = node;
      return node;
    }
    createDelay() { return this.echo = new NodeStub(); }
    createBiquadFilter() { return new NodeStub(); }
    createStereoPanner() { return new NodeStub(); }
    createOscillator() {
      const node = new NodeStub();
      this.tones.push(node);
      return node;
    }
    createBufferSource() {
      const node = new NodeStub();
      this.sources.push(node);
      return node;
    }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async decodeAudioData(track) {
      // Simulate small offsets at the two AAC boundaries.
      const samples = new Float32Array(512);
      samples.fill(.03, 256);
      return { track, duration: 60, numberOfChannels: 1, getChannelData: () => samples };
    }
  }

  const original = globalThis.AudioContext;
  globalThis.AudioContext = AudioStub;
  t.after(() => {
    if (original) globalThis.AudioContext = original;
    else delete globalThis.AudioContext;
  });
  t.mock.method(globalThis, 'fetch', async url => {
    if (typeof url === 'string') return new Promise(() => {});
    assert.equal(url.protocol, 'file:');
    const name = url.pathname.split('/assets/audio/')[1];
    fetched.push(name);
    return { ok: true, arrayBuffer: async () => name };
  });
  const sounds = [];
  t.after(() => sounds.forEach(sound => sound.space?.dispose()));
  const create = () => { const sound = new Soundscape(); sounds.push(sound); return sound; };
  return { fetched, made, create };
}

test('music follows the newest cut, resumes a motif, and never restarts the field', async t => {
  const { fetched, made, create } = stubAudio(t);
  const sound = create();
  sound.setVolume(.32);
  const ready = sound.start();
  await sound.cue('lantern');
  assert.equal(await ready, true);
  await flush();
  let ctx = made.ctx;
  const toBed = source => source.destination.destination.destination === ctx.bed;
  assert.equal(ctx.master.gain.value, .32);
  assert.equal(ctx.bed.destination, ctx.master, 'the program bed should feed the master');
  assert.equal(ctx.bed.gain.value, 1);

  ctx.currentTime = 3;
  const duckStart = ctx.bed.gain.events.length;
  sound.setSpeaking(true);
  const duckEvents = ctx.bed.gain.events.slice(duckStart);
  assert.ok(duckEvents.some(event => event.kind === 'cancel' && event.time === 3));
  assert.ok(duckEvents.some(event => event.kind === 'linear' && event.value === .36 && Math.abs(event.time - 3.045) < 1e-9));
  const duckedEventCount = ctx.bed.gain.events.length;
  sound.setSpeaking(true);
  assert.equal(ctx.bed.gain.events.length, duckedEventCount, 'repeating a speaking state should not reschedule automation');

  ctx.currentTime = 4;
  const releaseStart = ctx.bed.gain.events.length;
  sound.setSpeaking(false);
  const releaseEvents = ctx.bed.gain.events.slice(releaseStart);
  assert.ok(releaseEvents.some(event => event.kind === 'target' && Math.abs(event.time - 4.15) < 1e-9), 'duck should hold for 150ms');
  assert.ok(releaseEvents.some(event => event.kind === 'target' && event.value === 1 && Math.abs(event.time - 4.15) < 1e-9 && Math.abs(event.timeConstant - .35 / 3) < 1e-9), 'release should settle over 350ms');
  const releasedEventCount = ctx.bed.gain.events.length;
  sound.setSpeaking(false);
  assert.equal(ctx.bed.gain.events.length, releasedEventCount, 'repeating a released state should not reschedule automation');

  ctx.currentTime = 4.02;
  sound.setSpeaking(true);
  const cancelRelease = ctx.bed.gain.events.slice(releasedEventCount);
  assert.ok(cancelRelease.some(event => event.kind === 'cancel' && event.time === 4.02), 'new speech should cancel a scheduled release');
  assert.ok(cancelRelease.some(event => event.kind === 'linear' && event.value === .36 && Math.abs(event.time - 4.065) < 1e-9));
  sound.setVolume(0);
  assert.equal(ctx.bed.gain.value, .36, 'muting should preserve the ducked program bed');
  sound.setVolume(.32);
  sound.setPaused(true);
  assert.equal(ctx.bed.gain.value, .36, 'pausing should preserve the ducked program bed');
  sound.setPaused(false);
  assert.equal(ctx.bed.gain.value, .36, 'resuming should preserve the ducked program bed');
  assert.equal(ctx.sources.filter(source => source.loop).length, 2, 'the score and the plant');
  assert.ok(ctx.sources.some(source => source.buffer.track === 'foley/lantern.m4a'));
  assert.equal(fetched.length, effects.length + 2);
  await sound.start();
  assert.equal(fetched.length, effects.length + 2);

  ctx.currentTime = 15;
  for (const mood of ['warm', 'title', 'warm']) sound.scene(mood);
  await flush();
  assert.equal(ctx.sources.at(-1).buffer.track, 'score/warm.m4a');
  assert.equal(ctx.sources.filter(s => s.buffer.track === 'score/warm.m4a').length, 1);
  ctx.currentTime = 25;
  sound.scene('title');
  await flush();
  assert.equal(ctx.sources.at(-1).offset, 16.1);
  for (const mood of moods) {
    sound.scene(mood);
    await flush();
    assert.equal(ctx.sources.at(-1).buffer.track, 'score/' + mood + '.m4a');
  }
  assert.ok(ctx.sources.filter(s => /^(?:score|field)\//.test(s.buffer.track)).every(toBed));
  assert.equal(ctx.sources.filter(s => s.buffer.track.startsWith('field/')).length, 1);
  for (const source of ctx.sources.filter(s => s.loop)) {
    const samples = source.buffer.getChannelData(0);
    assert.ok(Math.abs(samples[0] - samples.at(-1)) < .001, 'loop seam should not click');
  }

  sound.cue('hover');
  const count = ctx.tones.length;
  sound.cue('hover');
  assert.equal(ctx.tones.length, count);
  for (const cue of ['select', 'advance', 'reveal', 'warning', 'timeout', 'open', 'close', 'end']) {
    sound.cue(cue);
  }
  assert.ok(ctx.tones.length > count);
  for (const tone of ctx.tones) {
    const panner = tone.destination.destination;
    assert.ok(panner.destinations.includes(ctx.master), 'UI tones should feed the master directly');
    assert.ok(panner.destinations.includes(ctx.echo), 'UI tones should retain the quiet echo send');
    assert.ok(!panner.destinations.includes(ctx.bed), 'UI tones must stay above speech ducking');
  }

  const radioCount = () => ctx.sources.filter(source => source.buffer?.track === 'foley/radio.m4a').length;
  const voiceAutomation = ctx.bed.gain.events.length;
  const firstRadioCount = radioCount();
  await Promise.all(Array.from({ length: 5 }, () => sound.cue('radio')));
  assert.equal(radioCount(), firstRadioCount + 1, 'rapid replay must not pile up broadcast audio');
  const radio = ctx.sources.findLast(source => source.buffer?.track === 'foley/radio.m4a');
  const sourceCount = ctx.sources.length;
  await sound.cue('door');
  assert.equal(ctx.sources.length, sourceCount + 1, 'radio protection must not suppress unrelated foley');
  assert.equal(ctx.sources.at(-1).buffer.track, 'foley/door.m4a');
  assert.equal(ctx.bed.gain.events.length, voiceAutomation, 'radio replay protection must not alter voice ducking');
  ctx.currentTime += radio.buffer.duration - .001;
  await sound.cue('radio');
  assert.equal(radioCount(), firstRadioCount + 1, 'radio must remain protected through its decoded duration');
  ctx.currentTime += .001;
  await sound.cue('radio');
  assert.equal(radioCount(), firstRadioCount + 2, 'radio should replay after its natural conclusion');
  ctx.currentTime += radio.buffer.duration;

  for (const effect of effects) {
    await sound.cue(effect);
    assert.equal(ctx.sources.at(-1).buffer.track, 'foley/' + effect + '.m4a');
    assert.ok(toBed(ctx.sources.at(-1)), 'foley should feed the program bed');
  }
  const afterCues = ctx.sources.length;
  await sound.cue('rotate');
  await sound.cue('thunder');
  assert.equal(ctx.sources.length, afterCues, 'debounce noisy repeat inputs');

  // Loading a sequence then immediately backing out must leave no stale loop.
  sound.voyage(.5);
  sound.voyage(null);
  await flush();
  assert.equal(ctx.sources.length, afterCues);
  sound.voyage(0);
  await flush();
  const vessel = ctx.sources.slice(afterCues);
  assert.deepEqual(vessel.map(s => s.buffer.track), voyage.map(name => 'voyage/' + name + '.m4a'));
  assert.ok(vessel.every(s => s.loop && toBed(s)));
  const idle = vessel.map(s => s.destination.gain.value);
  assert.ok(idle[0] > 0 && idle[2] === 0, 'idle diesel with no prop wash');
  assert.equal(vessel[0].playbackRate.value, .72);
  for (let i = 0; i <= 120; i++) sound.voyage(i / 100);
  await flush();
  assert.equal(ctx.sources.length, afterCues + 3, 'continuous speed changes reuse the same three voices');
  assert.ok(vessel.every((s, i) => s.destination.gain.value > idle[i]));
  assert.ok(Math.abs(vessel[0].playbackRate.value - 1.42) < .001);
  sound.setPaused(true);
  assert.equal(ctx.master.gain.value, 0);
  await delay(205);
  assert.equal(ctx.state, 'suspended');
  sound.setVolume(2);
  sound.setPaused(false);
  assert.equal(ctx.state, 'running');
  assert.equal(ctx.master.gain.value, 1);
  sound.voyage(null);
  for (const source of vessel) {
    assert.equal(source.destination.gain.value, 0);
    assert.ok(source.stopped > ctx.currentTime && source.stopped < ctx.currentTime + 1);
    source.onended();
    assert.ok(source.disconnected && source.destination.disconnected);
  }
  sound.voyage(null);

  // Silences, knocks and the heart of a timed choice.
  const score = ctx.sources.findLast(s => s.buffer.track.startsWith('score/')).destination.gain;
  const level = score.value;
  sound.music(false);
  assert.equal(score.value, 0);
  sound.scene('hush');
  await flush();
  const hushed = ctx.sources.at(-1).destination.gain;
  assert.equal(hushed.value, 0, 'a cut during a silence stays silent');
  sound.music(true);
  assert.ok(level > 0 && hushed.value > 0);
  let tones = ctx.tones.length;
  sound.knock(3);
  const knocks = ctx.tones.slice(tones);
  assert.equal(knocks.length, 6);
  assert.deepEqual(knocks.filter((_, i) => !(i % 2)).map(t => Math.round((t.stopped - ctx.currentTime - .13) * 100) + 0), [0, 45, 90]);
  assert.ok(knocks.every(toBed));
  tones = ctx.tones.length;
  sound.heartbeat(0);
  sound.heartbeat(2);
  sound.heartbeat(2);
  assert.equal(ctx.tones.length, tones + 2, 'one double beat until the next is due');
  ctx.currentTime += .5;
  sound.heartbeat(2);
  assert.equal(ctx.tones.length, tones + 4);

  sound.setVolume(-1);
  const total = ctx.sources.length;
  await sound.cue('door');
  assert.equal(ctx.sources.length, total);
  assert.equal(ctx.master.gain.value, 0);

  // Restoring an in-progress voyage before an audio gesture is supported.
  const restored = create();
  restored.setSpeaking(true);
  restored.voyage(.5);
  await restored.start();
  await flush();
  ctx = made.ctx;
  assert.equal(ctx.bed.gain.value, .36, 'pre-start speech state should initialize the bed as ducked');
  const restoredDuckEvents = ctx.bed.gain.events.length;
  restored.setSpeaking(true);
  assert.equal(ctx.bed.gain.events.length, restoredDuckEvents, 'pre-start state should remain idempotent after start');
  const active = ctx.sources.filter(s => s.buffer.track.startsWith('voyage/'));
  assert.equal(active.length, 3);
  assert.ok(Math.abs(active[0].playbackRate.value - 1.07) < .001);
  restored.setPaused(true);
  restored.voyage(null);
  assert.ok(active.every(s => s.disconnected && s.destination.disconnected));
  restored.setPaused(false);
});

const line = who => [who, 'A line.'];
const node = (mood, extra = {}) => ({ id: mood, mood, lines: [line(''), line('Mara'), line(''), line('Teo'), line('')], ...extra });

test('Mum has her tune, hard endings go without music, and the theme waits for dawn', async t => {
  const { made, create } = stubAudio(t);
  const sound = create();
  await sound.start();
  await flush();
  const ctx = made.ctx;
  const playing = () => ctx.sources.findLast(s => s.buffer?.track?.startsWith('score/'));
  const hear = async (moment, at) => {
    sound.story(moment, at);
    await flush();
    return [playing().buffer.track.slice(6, -4), playing().destination.gain.value > 0];
  };

  assert.deepEqual(await hear(node('tension'), 0), ['tension', true]);
  assert.deepEqual(await hear(node('hush', { lines: [line('Mum')] }), 0), ['oda', true]);
  assert.deepEqual(await hear(node('warm', { id: 'wick' }), 0), ['oda', true]);
  assert.deepEqual(await hear(node('grief'), 0), ['grief', false]);
  for (const mood of ['grief', 'rain', 'storm', 'tension']) {
    assert.deepEqual(await hear(node(mood, { ending: true }), 4), [mood, false], mood + ' ending');
  }
  sound.music(false);
  sound.music(true);
  assert.equal(playing().destination.gain.value, 0, 'the director cannot unmute a silent ending');

  for (const mood of ['warm', 'dawn']) {
    const end = node(mood, { ending: true });
    assert.deepEqual(await hear(end, 0), ['warm', false]);
    assert.deepEqual(await hear(end, 2), ['warm', false]);
    assert.deepEqual(await hear(end, 3), ['dawn', true]);
    assert.equal(playing().offset, 0, 'the theme starts at its first note');
    ctx.currentTime += 20;
  }
  assert.deepEqual(await hear(node('dawn'), 0), ['warm', true], 'the theme is kept for endings');

  sound.story(node('storm', { ending: true }), 4);
  sound.scene('title');
  await flush();
  assert.ok(playing().destination.gain.value > 0, 'the title has its music after a silent ending');

  // Every real story moment names a score that exists.
  for (const real of nodes) sound.story(real, 0);
  for (const id of ['recording', 'wick']) {
    assert.deepEqual(await hear(nodes.find(n => n.id === id), 0), ['oda', true], id + ' plays her tune');
  }
});

test('the sliders set ambience, music and effects, before or after audio starts', async t => {
  const { made, create } = stubAudio(t);
  const sound = create();
  sound.setLevel('music', .5);
  sound.place('office');
  await sound.start();
  await flush();
  const ctx = made.ctx;
  const bus = prefix => ctx.sources.find(s => s.buffer?.track?.startsWith(prefix)).destination.destination;
  assert.equal(bus('score/').gain.value, .5);
  sound.setLevel('music', 0);
  sound.setLevel('ambience', .2);
  sound.setLevel('effects', 7);
  assert.equal(bus('score/').gain.value, 0);
  assert.equal(bus('field/').gain.value, .2);
  await sound.cue('door');
  assert.equal(bus('foley/').gain.value, 1);
  assert.throws(() => sound.setLevel('voices', 1), RangeError);
  assert.throws(() => sound.setLevel('music', NaN), TypeError);
  // the walk
  const camera = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.6, 2, 1] } };
  sound.feet(camera, { x: 0, y: 0, z: 0 }, .016);
  sound.feet(camera, { x: 0, y: 0, z: 1 }, .016);
  sound.place('quay');
  sound.music(false);
  sound.music(true);
});

test('every place and body sound space.js asks for is in the game', async t => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async url => {
    asked.push(url);
    return new Promise(() => {});
  });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect: next => next });
  createSpace({ sampleRate: 8000, createGain: node, createBiquadFilter: node, createConvolver: node, destination: node() }).load();
  assert.equal(asked.length, 22);
  for (const url of asked) assert.ok((await stat(new URL(url))).size > 1000, url);
});
