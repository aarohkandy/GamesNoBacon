import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Soundscape } from '../src/audio.js';
import { DialogueTrack } from '../src/dialogue.js';
import { dialogueId } from '../src/dialogue-id.js';

// A fake audio clock: every AudioParam records its scheduled events, and curveAt() reads the value they make
// at any instant. A jump shows up as a change between two samples 1 ms apart, however it was scheduled.
function curveAt(events, base, time) {
  const ordered = events.map((e, i) => ({ ...e, i })).sort((a, b) => a.time - b.time || a.i - b.i);
  let last = -1;
  for (let k = 0; k < ordered.length; k++) if (ordered[k].time <= time) last = k;
  if (last < 0) return base;
  const e = ordered[last], next = ordered[last + 1];
  if (e.kind === 'target') {
    const before = curveAt(ordered.slice(0, last), base, e.time);
    return e.value + (before - e.value) * Math.exp(-(time - e.time) / e.timeConstant);
  }
  if (next && next.kind === 'linear' && time < next.time) {
    return e.value + (next.value - e.value) * (time - e.time) / (next.time - e.time);
  }
  return e.value;
}

function param(clock) {
  return {
    events: [],
    base: 0,
    get value() { return curveAt(this.events, this.base, clock.currentTime); },
    // assigning .value is an instant jump, which the test must catch
    set value(value) { this.events.push({ kind: 'set', time: clock.currentTime, value }); },
    setValueAtTime(value, time) { this.events.push({ kind: 'set', time, value }); return this; },
    linearRampToValueAtTime(value, time) { this.events.push({ kind: 'linear', time, value }); return this; },
    exponentialRampToValueAtTime(value, time) { this.events.push({ kind: 'linear', time, value }); return this; },
    setTargetAtTime(value, time, timeConstant) { this.events.push({ kind: 'target', time, value, timeConstant }); return this; },
    cancelScheduledValues(time) { this.events = this.events.filter(e => e.time < time); return this; },
    cancelAndHoldAtTime(time) { this.events = this.events.filter(e => e.time < time); return this; },
  };
}

function node(clock) {
  const target = { connect: next => next, disconnect() {}, start() {}, stop() {} };
  return new Proxy(target, {
    get(t, key) {
      if (key in t || typeof key !== 'string' || key === 'then') return t[key];
      return (t[key] = param(clock));
    },
    set(t, key, value) { t[key] = value; return true; },
  });
}

function fakeContext() {
  const clock = { currentTime: 0, sampleRate: 8000, state: 'suspended' };
  clock.resume = async () => { clock.state = 'running'; };
  clock.suspend = async () => { clock.state = 'suspended'; };
  clock.decodeAudioData = async () => ({ duration: 60, numberOfChannels: 1, getChannelData: () => new Float32Array(8) });
  clock.createBuffer = (channels, length) => ({ numberOfChannels: channels, duration: length / 8000, getChannelData: () => new Float32Array(length) });
  clock.destination = node(clock);
  clock.listener = node(clock);
  // every create* call gives a fresh node with its own parameters; createGain also keeps the order it was made in
  clock.gains = [];
  return new Proxy(clock, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === 'string' && key.startsWith('create')) {
        return () => {
          const made = node(clock);
          if (key === 'createGain') clock.gains.push(made);
          return made;
        };
      }
      return undefined;
    },
  });
}

test('the bed ducks under speech in ramps no faster than 20 ms, including a return inside the hold', async t => {
  const ctx = fakeContext();
  const original = globalThis.AudioContext;
  globalThis.AudioContext = function AudioContext() { return ctx; };
  t.after(() => { if (original) globalThis.AudioContext = original; else delete globalThis.AudioContext; });
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const sound = new Soundscape();
  t.after(() => sound.space?.dispose());
  assert.equal(await sound.start(), true);
  // start() makes the master first, then the bed that speech ducks
  const bed = ctx.gains[1].gain;

  ctx.currentTime = 1;
  sound.setSpeaking(true);
  ctx.currentTime = 2;
  sound.setSpeaking(false);
  ctx.currentTime = 2.01;
  sound.setSpeaking(true);
  ctx.currentTime = 3;
  sound.setSpeaking(false);

  // sample every millisecond from 0 to 4 s, as the audio clock would render it
  let previous = null, largest = 0;
  for (let i = 0; i <= 4000; i++) {
    const at = i / 1000;
    const value = curveAt(bed.events, bed.base, at);
    if (previous !== null) largest = Math.max(largest, Math.abs(value - previous));
    previous = value;
  }
  assert.ok(largest < .02, 'the bed moved ' + largest.toFixed(4) + ' in one millisecond: a duck or release that jumps');
  // and the duck still happens: down under speech, back up after the hold
  assert.ok(Math.abs(curveAt(bed.events, bed.base, 2.1) - .36) < .01, 'speech should duck the bed to .36');
  assert.ok(curveAt(bed.events, bed.base, 3.9) > .99, 'the bed should be back at full level after speech');
});

test('every voice level change ramps for at least 20 ms', async t => {
  const ramps = [];
  const catalog = { [dialogueId('Mara', 'Here.')]: 3.8 };
  const clip = {
    paused: true, volume: 1,
    play() { this.paused = false; return new Promise(() => {}); },
    pause() { this.paused = true; },
    removeAttribute() {}, load() {},
  };
  const track = new DialogueTrack(catalog, {
    create: () => clip,
    wire: () => (value, seconds) => ramps.push(seconds),
    onActivity() {},
    onError() {},
  });
  t.after(() => track.stop());
  track.start('Mara', 'Here.');
  clip.onplaying();
  track.setPaused(true);
  await delay(70);
  track.setPaused(false);
  clip.onplaying();
  track.setVolume(.3);
  track.stop();
  assert.ok(ramps.length >= 5, 'each change should have been ramped');
  assert.deepEqual(ramps.filter(seconds => !(seconds >= .02)), [], 'a voice ramp shorter than 20 ms is heard as a click');
});
