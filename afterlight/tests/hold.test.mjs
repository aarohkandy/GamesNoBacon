import test from 'node:test';
import assert from 'node:assert/strict';
import { bindHold } from '../src/film/hold.js';
import { nodes } from '../src/story/index.js';

// A window, one answer button, and a clock that only moves when told to.
function rig(t, hold, options = {}) {
  let now = 0, frames = [];
  const window = new EventTarget();
  const button = Object.assign(new EventTarget(), {
    isConnected:true, inert:false, style:{}, attributes:{},
    closest() { return this.inert ? this : null; },
    querySelector: () => ({textContent:' 2 '}),
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const before = {window:globalThis.window, raf:globalThis.requestAnimationFrame, caf:globalThis.cancelAnimationFrame};
  globalThis.window = window;
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  globalThis.cancelAnimationFrame = () => { frames = []; };
  t.mock.method(performance, 'now', () => now);
  t.after(() => Object.assign(globalThis,
    {window:before.window, requestAnimationFrame:before.raf, cancelAnimationFrame:before.caf}));
  const seen = [], log = {commits:0};
  const bound = bindHold(button, {hold}, {onCommit:() => log.commits++, onProgress:(p, down) => seen.push([p, down]), ...options});
  const fire = (target, type, props = {}) => {
    const event = new Event(type, {cancelable:true});
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, {value});
    target.dispatchEvent(event);
    return event;
  };
  const wait = seconds => {
    now += seconds * 1000;
    const due = frames; frames = [];
    due.forEach(fn => fn(now));
  };
  return {button, window, seen, log, bound, fire, wait,
    down:() => fire(button, 'pointerdown', {button:0}), up:() => fire(window, 'pointerup'),
    key:(type, key, props = {}) => fire(window, type, {key, code:key, repeat:false, ...props}),
    last:() => seen.at(-1)};
}
const keep = {mode:'keep', seconds:2}, lettingGo = {mode:'let', seconds:2}, taps = {mode:'taps', taps:4};

test('keep: early release commits nothing, a full hold commits exactly once', t => {
  const r = rig(t, keep);
  r.down(); r.wait(1);
  assert.deepEqual(r.last(), [.5, true]);
  r.up();
  assert.deepEqual(r.last(), [0, false]);
  r.wait(5);
  assert.equal(r.log.commits, 0);
  r.down(); r.wait(2);
  assert.equal(r.log.commits, 1);
  r.up(); r.down(); r.wait(9); r.up();
  r.fire(r.button, 'click', {detail:0});
  r.key('keydown', '2'); r.wait(9);
  assert.equal(r.log.commits, 1);
});

test('keep: a release after the time but before the next frame still counts', t => {
  const r = rig(t, keep);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  r.down(); now = 2100; r.up();
  assert.equal(r.log.commits, 1);
});

test('let: filling is not committing, the release is', t => {
  const r = rig(t, lettingGo);
  r.down(); r.wait(3); r.wait(3);
  assert.equal(r.log.commits, 0);
  assert.deepEqual(r.last(), [1, true]);
  r.up();
  assert.equal(r.log.commits, 1);
  r.up();
  assert.equal(r.log.commits, 1);
});

test('taps: any pace, key repeat does not count', t => {
  const r = rig(t, taps);
  r.key('keydown', '2');
  r.key('keydown', '2', {repeat:true});
  r.key('keyup', '2');
  r.wait(60);
  r.down(); r.up(); r.down(); r.up();
  assert.deepEqual(r.last(), [.75, false]);
  assert.equal(r.log.commits, 0);
  r.down();
  assert.equal(r.log.commits, 1);
});

test('number key anywhere, Space only on the focused button, both are claimed from main.js', t => {
  const r = rig(t, keep);
  assert.equal(r.key('keydown', ' ').defaultPrevented, false);
  assert.equal(r.key('keydown', '1').defaultPrevented, false);
  assert.equal(r.seen.length, 0);
  assert.equal(r.key('keydown', ' ', {target:r.button}).defaultPrevented, true);
  r.wait(1); r.key('keyup', ' ', {target:r.button});
  assert.equal(r.log.commits, 0);
  assert.equal(r.key('keydown', '2').defaultPrevented, true);
  r.wait(2);
  assert.equal(r.log.commits, 1);
});

test('a pointer click never reaches main.js; a screen reader click commits', t => {
  const r = rig(t, keep);
  const click = r.fire(r.button, 'click', {detail:1});
  assert.ok(click.defaultPrevented && click.cancelBubble);
  assert.equal(r.log.commits, 0);
  r.fire(r.button, 'click', {detail:0});
  assert.equal(r.log.commits, 1);
});

test('a panel, a blur or dispose drops the hold', t => {
  const r = rig(t, lettingGo);
  r.down(); r.wait(3);
  r.button.inert = true; r.wait(.1); r.up();
  assert.deepEqual(r.last(), [0, false]);
  r.button.inert = false;
  r.down(); r.wait(3);
  r.window.dispatchEvent(new Event('blur')); r.up();
  r.down(); r.wait(3);
  r.bound.dispose(); r.up(); r.down(); r.wait(9); r.up();
  assert.deepEqual(r.last(), [0, false]);
  assert.equal(r.log.commits, 0);
});

test('reduced motion: one press commits', t => {
  for (const press of [r => r.key('keydown', '2'), r => r.fire(r.button, 'click', {detail:1})]) {
    const r = rig(t, taps, {reducedMotion:true});
    press(r); press(r);
    assert.equal(r.log.commits, 1);
  }
});

test('the hands are on the right choices', () => {
  const held = Object.fromEntries(nodes.flatMap(n => n.choices.filter(c => c.hold)
    .map(c => [`${n.id}/${c.id}`, c.hold])));
  const gap = {mode:'keep', seconds:3.5}, line = {mode:'keep', seconds:2.2};
  assert.deepEqual(held, {
    'pump-breath/socks':lettingGo, 'pump-breath/blue':lettingGo,
    'ferry-gap/astern':gap, 'ferry-gap/convince':gap,
    'spire-needle/cut':keep, 'ferry-lift/guide':taps,
    // the tower's line is held on the caller who gets it (patch.js)
    'spire-jack/pilot':line, 'spire-jack/nurse':line, 'spire-calls/channel':line, 'spire-calls/market':line, 'spire-calls/stairs':line,
  });
});
