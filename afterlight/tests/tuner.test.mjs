import test from 'node:test';
import assert from 'node:assert/strict';
import { Receiver, mountTuner } from '../src/tuner.js';

test('manual tuning improves precision, clamps the band and resets an interrupted lock', () => {
  const radio = new Receiver(18);
  const firstStep = radio.step;
  radio.tune(-10);
  assert.equal(radio.frequency, 6000);
  radio.tune(7000);
  assert.equal(radio.frequency, 6600);
  for (let turns = 0; turns < 20 && !radio.tuned; turns++) {
    radio.tune(radio.frequency - radio.step);
    radio.tick(.07);
  }
  assert.ok(radio.tuned);
  assert.ok(radio.step < firstStep);
  assert.ok(radio.strength > .98);
  radio.tick(.5);
  radio.tune(6427);
  assert.equal(radio.held, 0);
  radio.tune(6420);
  assert.equal(radio.tick(.84), null);
  assert.equal(radio.tick(.02), 'signal');
  assert.equal(radio.tick(99), 'signal');
});

test('assisted scan, missed deadline and untimed mode give deterministic outcomes', () => {
  const miss = new Receiver(1);
  miss.assisted = true;
  assert.equal(miss.tick(10), 'miss');
  const locked = new Receiver(2);
  locked.assisted = true;
  assert.equal(locked.tick(10), 'signal');
  const forever = new Receiver(0);
  assert.equal(forever.tick(99999), null);
  forever.assisted = true;
  assert.equal(forever.tick(1), null);
  assert.equal(forever.frequency, 6420);
  assert.equal(forever.tick(1), 'signal');
});

// Use native EventTarget to exercise the actual signal-based listener removal.
function wheelhouse(t, seconds) {
  let now = 0;
  let nextId = 0;
  const frames = new Map();
  const choices = [];
  const sounds = [];
  const elements = new Map();
  class Part extends EventTarget {
    classList = { add() {}, toggle() {} };
    style = { setProperty() {} };
    removed = false;
    setAttribute(key, value) { this[key] = value; }
    removeAttribute(key) { delete this[key]; }
    remove() { this.removed = true; }
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Part());
      return elements.get(selector);
    }
    getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 }; }
    setPointerCapture() {}
    focus() {}
  }
  const root = new Part();
  const win = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const globals = {
    window: win,
    document: { createElement: () => root },
    performance: { now: () => now },
    requestAnimationFrame(fn) { frames.set(++nextId, fn); return nextId; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  const tuner = mountTuner({ append() {} }, {
    seconds, sound: { cue: name => sounds.push(name) }, onChoice: choice => choices.push(choice),
  });
  function advance(milliseconds, paint = true) {
    now += milliseconds;
    if (!paint) return;
    const active = [...frames.values()];
    frames.clear();
    active.forEach(fn => fn(now));
  }
  function fire(selector, name, props = {}) {
    const node = selector === 'window' ? win : root.querySelector('.at-' + selector);
    node.dispatchEvent(Object.assign(new Event(name), props));
  }
  return { root, tuner, advance, fire, choices, sounds, frames };
}

test('the paused countdown and assisted scan do not advance, and resuming resolves once', t => {
  const { tuner, advance, fire, choices, sounds, frames, root } = wheelhouse(t, 18);
  advance(13000);
  assert.ok(sounds.includes('warning'));
  fire('auto', 'click');
  advance(500);
  tuner.setPaused(true);
  advance(60000);
  fire('leave', 'click');
  assert.deepEqual(choices, []);
  assert.equal(frames.size, 0);
  tuner.setPaused(false);
  advance(1500);
  assert.deepEqual(choices, ['signal']);
  assert.ok(root.removed);
  assert.equal(frames.size, 0);
  fire('leave', 'click');
  tuner.destroy();
  assert.deepEqual(choices, ['signal']);
});

test('manual timeout and keyboard cleanup', t => {
  const { tuner, advance, fire, choices, root } = wheelhouse(t, 18);
  const dial = root.querySelector('.at-dial');
  fire('window', 'keydown', { key: 'ArrowRight' });
  assert.equal(dial['aria-valuenow'], '6145');
  advance(18000);
  assert.deepEqual(choices, ['miss']);
  fire('window', 'keydown', { key: 'ArrowLeft' });
  assert.equal(dial['aria-valuenow'], '6145');
  tuner.destroy();
});

test('holding an arrow catches the carrier instead of skipping through it', t => {
  const { advance, fire, choices } = wheelhouse(t, 18);
  for (let i = 0; i < 55; i++) {
    fire('window', 'keydown', { key: 'ArrowRight', repeat: i > 0 });
    advance(33);
  }
  assert.deepEqual(choices, ['signal']);
});

test('pointer input can tune the marked carrier without a keyboard', t => {
  const { advance, fire, choices } = wheelhouse(t, 0);
  const pointer = { clientX: 172, clientY: 46, button: 0, pointerId: 1 };
  fire('dial', 'pointerdown', pointer);
  fire('dial', 'pointerup', pointer);
  advance(1000);
  assert.deepEqual(choices, ['signal']);
});

test('leaving the set cancels future frames', t => {
  const { advance, fire, choices, frames } = wheelhouse(t, 18);
  fire('leave', 'click');
  advance(19000);
  assert.deepEqual(choices, ['leave']);
  assert.equal(frames.size, 0);
});

test('pausing on the exact deadline defers the result until the host can accept it', t => {
  const { tuner, advance, choices, root } = wheelhouse(t, 18);
  advance(18000, false);
  tuner.setPaused(true);
  assert.deepEqual(choices, []);
  assert.equal(root.removed, false);
  advance(60000);
  tuner.setPaused(false);
  advance(16);
  assert.deepEqual(choices, ['miss']);
  assert.equal(root.removed, true);
});
