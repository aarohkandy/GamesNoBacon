import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate as flush, setTimeout as delay } from 'node:timers/promises';
import { Soundscape } from '../src/audio.js';
import { DialogueTrack } from '../src/dialogue.js';
import { createSoundSession } from '../src/sound-session.js';

const moods = ['title', 'rain', 'warm', 'machine', 'tension', 'storm', 'hush', 'dawn', 'grief'];
const effects = ['horn', 'door', 'radio', 'phone', 'lantern', 'splash', 'bell', 'rotate', 'buoy', 'thunder', 'brass'];
const voyage = ['diesel', 'wind', 'wake'];

test('spoken lines, calls and music wait for an explicit volume in each game window', async t => {
  const start = t.mock.method(Soundscape.prototype,'start',async () => true);
  const speak = t.mock.method(DialogueTrack.prototype,'start',() => {});
  const session = createSoundSession(assert.fail);
  session.setVoices(false);
  session.setVoices(true);
  session.sound.scene('rain');
  session.sound.cue('select');
  session.sound.voyage(.3);
  session.speak('Sil','Here.');
  assert.equal(session.replay,null);
  assert.equal(start.mock.callCount(),0);
  assert.equal(speak.mock.callCount(),0);
  await session.setVolume(33);
  await session.setVolume(41);
  session.speak('Sil','There.');
  assert.equal(start.mock.callCount(),1);
  assert.equal(speak.mock.callCount(),1);
  session.setVoices(false);
  session.speak('Sil','Quiet.');
  await session.setVolume(0);
  session.setVoices(true);
  session.speak('Sil','Quiet.');
  assert.equal(session.replay,null);
  assert.equal(speak.mock.callCount(),1);
  const next = createSoundSession(assert.fail);
  next.speak('Sil','Quiet.');
  assert.equal(next.volume,0);
  assert.equal(speak.mock.callCount(),1);
});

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

test('audio stays inert before opt-in, and gracefully handles missing Web Audio', async () => {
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
  };
}

class NodeStub extends EventTarget {
  destinations = [];
  gain = param();
  delayTime = param();
  frequency = param();
  pan = param();
  playbackRate = param();
  connect(node) { this.destinations.push(node); this.destination = node; return node; }
  disconnect() { this.disconnected = true; }
  start(at, offset) { this.offset = offset; }
  stop(at) { this.stopped = at; }
}

test('music follows the newest cut, resumes a motif, and never restarts the field', async t => {
  let ctx;
  class AudioStub {
    currentTime = 0;
    state = 'suspended';
    sources = [];
    tones = [];
    gains = [];
    constructor() { ctx = this; }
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
  const fetched = [];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.protocol, 'file:');
    const name = url.pathname.split('/assets/audio/')[1];
    fetched.push(name);
    return { ok: true, arrayBuffer: async () => name };
  });
  const sound = new Soundscape();
  sound.setVolume(.32);
  const ready = sound.start();
  await sound.cue('lantern');
  assert.equal(await ready, true);
  await flush();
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
  assert.ok(releaseEvents.some(event => event.value === .36 && Math.abs(event.time - 4.15) < 1e-9), 'duck should hold for 150ms');
  assert.ok(releaseEvents.some(event => event.kind === 'linear' && event.value === 1 && Math.abs(event.time - 4.5) < 1e-9), 'release should take 350ms');
  const releasedEventCount = ctx.bed.gain.events.length;
  sound.setSpeaking(false);
  assert.equal(ctx.bed.gain.events.length, releasedEventCount, 'repeating a released state should not reschedule automation');

  ctx.currentTime = 4.02;
  sound.setSpeaking(true);
  const cancelRelease = ctx.bed.gain.events.slice(releasedEventCount);
  assert.ok(cancelRelease.some(event => event.kind === 'cancel' && event.time === 4.02), 'new speech should cancel a scheduled release');
  assert.ok(cancelRelease.some(event => event.kind === 'linear' && event.value === .36 && Math.abs(event.time - 4.065) < 1e-9));
  sound.setVolume(0);
  assert.equal(ctx.master.gain.value, 0);
  assert.equal(ctx.master.gain.events.at(-1).time, ctx.currentTime, 'mute must finish before a page can freeze');
  assert.equal(ctx.bed.gain.value, .36, 'muting should preserve the ducked program bed');
  sound.setVolume(.32);
  sound.setPaused(true);
  assert.equal(ctx.bed.gain.value, .36, 'pausing should preserve the ducked program bed');
  sound.setPaused(false);
  assert.equal(ctx.bed.gain.value, .36, 'resuming should preserve the ducked program bed');
  assert.equal(ctx.sources.filter(source => source.loop).length, 4);
  assert.ok(ctx.sources.some(source => source.buffer.track === 'foley/lantern.m4a'));
  assert.equal(fetched.length, effects.length + 4);
  await sound.start();
  assert.equal(fetched.length, effects.length + 4);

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
  assert.ok(ctx.sources.filter(s => /^(?:score|field)\//.test(s.buffer.track)).every(s => s.destination.destination === ctx.bed));
  assert.equal(ctx.sources.filter(s => s.buffer.track.startsWith('field/')).length, 3);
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
    assert.equal(ctx.sources.at(-1).destination.destination, ctx.bed, 'foley should feed the program bed');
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
  assert.ok(vessel.every(s => s.loop && s.destination.destination === ctx.bed));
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
  sound.setVolume(-1);
  const total = ctx.sources.length;
  await sound.cue('door');
  assert.equal(ctx.sources.length, total);
  assert.equal(ctx.master.gain.value, 0);

  // Restoring an in-progress voyage before an audio gesture is supported.
  const restored = new Soundscape();
  restored.setSpeaking(true);
  restored.voyage(.5);
  await restored.start();
  await flush();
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
