// The rules for actions in the picture: few, different, waiting for the player, able to go wrong, and never
// over a face or out of the wrong eyes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { nodes } from '../src/story/index.js';
import { MOMENTS } from '../src/film/moments.js';
import { KINDS } from '../src/film/things.js';
import { mountAct, NUDGE, GIVE_UP, CATCH, SWELL } from '../src/film/hold.js';
import { createActs, handPlace, ARM } from '../src/film/acts.js';

const byId = new Map(nodes.map(n => [n.id, n]));
const rings = id => byId.get(id).lines.flatMap((_, i) => (MOMENTS[id + ':' + i] ?? []).filter(m => !m.auto).map(m => ({...m, key:id + ':' + i})));

/** Every way through the story, carrying how many rings this chapter has had and what the last one was. */
function walk(visit) {
  const seen = new Set();
  const go = (id, chapter, count, last, path) => {
    const node = byId.get(id), state = id + '|' + count + '|' + last;
    if (node.chapter !== chapter) count = 0;
    if (seen.has(state)) return;
    seen.add(state);
    for (const ring of rings(id)) {
      count++;
      visit(node, ring, count, last, path);
      last = ring.kind;
    }
    // a view of its own (tuner, harbour, vault, valves...) is a different thing to do: the row ends there
    if (node.interaction) last = '';
    for (const choice of node.choices) go(choice.to, node.chapter, count, last, [...path, id]);
  };
  go('returns', 1, 0, '', []);
}

test('at most three rings a chapter on any path', () => {
  const worst = [];
  walk((node, ring, count, last, path) => { if (count > 3) worst.push(`${ring.key}: ${count}, over ${path.slice(-4).join(' ')}`); });
  assert.deepEqual(worst, []);
});

test('never two of the same kind in a row', () => {
  const worst = new Set();
  walk((node, ring, count, last) => { if (ring.kind === last) worst.add(`${ring.key}: ${ring.kind} again`); });
  assert.deepEqual([...worst], []);
});

test('no ring only looks, and every one is answered in the picture', () => {
  const WORLD = ['shutter', 'peel', 'bell', 'release', 'walk', 'line', 'plug', 'together'];
  for (const [key, list] of Object.entries(MOMENTS)) for (const m of list) {
    if (m.auto) continue;
    assert.notEqual(m.kind, 'look', key);
    assert.ok(WORLD.includes(m.world) || KINDS.includes(m.prop), key + ': nothing moves for ' + m.verb);
  }
});

test('the first action is the lantern, and there are three that can go wrong or be felt', () => {
  assert.equal(rings('returns')[0].kind, 'hold');
  assert.equal(rings('wick')[0].kind, 'catch');
  assert.equal(rings('recording')[0].kind, 'heavy');
  assert.equal(rings('cables')[0].kind, 'haul');
});

test('nothing is ever over a face: the prompt stands at the bottom centre and nothing moves it', () => {
  const css = readFileSync(new URL('../src/film.css', import.meta.url), 'utf8');
  const rule = css.match(/#screen \.act \{[^}]*\}/)[0];
  for (const part of ['left:50%', 'translate:-50% 0', 'bottom:max(', 'top:auto']) assert.ok(rule.includes(part), part);
  assert.doesNotMatch(readFileSync(new URL('../src/film/hold.js', import.meta.url), 'utf8'), /style\.(translate|left|top|transform)/);
});

test('out of her own eyes she is not in the set, and her arm leaves the frame', () => {
  const camera = new T.PerspectiveCamera(), acts = createActs({camera, canvas:{}, lens:{set() {}}, motion:() => false});
  const person = () => ({root:{visible:true}, head:out => out.set(0, 1.6, 0), hand:out => out});
  for (const want of Object.values(MOMENTS).flat()) {
    if (want.prop || want.world === 'together') continue; // things need a built set
    const actors = {mara:person(), sil:person()};
    const set = {name:'quay', data:{anchors:{}}, anchor:() => ({p:new T.Vector3()}), actors, scene:new T.Scene()};
    const made = acts.start(set, want);
    acts.update(set, 1 / 60, 0);
    assert.equal(actors.mara.root.visible, false, want.verb);
    made.end();
    assert.equal(actors.mara.root.visible, true, want.verb + ': given back');
  }
  for (let fov = 28; fov <= 60; fov += 4) for (let y = -1; y <= .9; y += .1) for (const far of [.4, .62, 1, 1.7, 6]) {
    const at = handPlace(y, far, fov), tan = Math.tan(fov * Math.PI / 360);
    // from the hand straight down to the lower edge, against how far down the arm reaches (hand.js: 60 degrees)
    assert.ok((at.y + 1) * tan * at.depth < .86 * ARM * at.size, `fov ${fov} y ${y.toFixed(1)} far ${far}`);
  }
});

// A page with nothing on it but what mountAct touches, and a clock that only moves when told to.
function rig(t, want, options = {}) {
  let now = 0, frames = [];
  const window = new EventTarget();
  const part = () => ({textContent:'', hidden:false});
  const parts = {'.verb':part(), small:part()};
  const classes = new Set();
  const root = {dataset:{}, style:{setProperty() {}}, isConnected:true, remove() {}, addEventListener() {},
    classList:{add:c => classes.add(c), remove:c => classes.delete(c), toggle:(c, on) => on ? classes.add(c) : classes.delete(c)},
    querySelector:name => parts[name], contains:() => true};
  const before = {window:globalThis.window, document:globalThis.document, raf:globalThis.requestAnimationFrame, caf:globalThis.cancelAnimationFrame};
  globalThis.window = window;
  globalThis.document = {createElement:() => root};
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  globalThis.cancelAnimationFrame = () => { frames = []; };
  t.mock.method(performance, 'now', () => now);
  t.after(() => Object.assign(globalThis,
    {window:before.window, document:before.document, requestAnimationFrame:before.raf, cancelAnimationFrame:before.caf}));
  const events = [], log = {done:null, p:0};
  mountAct({append() {}}, {...want, ...options, onEvent:name => events.push(name),
    onProgress:p => { log.p = p; }, onDone:result => { log.done = result; }});
  const fire = (type, props) => {
    const event = new Event(type, {cancelable:true});
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, {value});
    window.dispatchEvent(event);
  };
  const wait = seconds => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      now += 50;
      const due = frames; frames = [];
      due.forEach(fn => fn(now));
    }
  };
  return {events, log, wait, root, down:() => fire('keydown', {key:' '}), up:() => fire('keyup', {key:' '}),
    until(beat) { for (let i = 0; i < 400 && root.dataset.beat !== beat; i++) wait(.05); assert.equal(root.dataset.beat, beat); }};
}

test('an action waits: after twelve seconds the people react, after twenty five somebody else does it', t => {
  for (const kind of ['hold', 'turn', 'haul', 'heavy', 'knock']) {
    const r = rig(t, {kind, verb:'Do'});
    r.wait(NUDGE - 1);
    assert.deepEqual(r.events, [], kind);
    r.wait(2);
    assert.deepEqual(r.events, ['nudge'], kind);
    r.wait(GIVE_UP - NUDGE - 2);
    assert.equal(r.log.done, null, kind + ' finished by itself');
    r.wait(4);
    assert.deepEqual(r.events, ['nudge', 'giveup'], kind);
    assert.equal(r.log.done.by, 'story', kind);
  }
});

test('catch: in time it is yours, too early it is in the water and comes again', t => {
  const good = rig(t, {kind:'catch', verb:'Catch'});
  good.wait(CATCH.fly);
  good.down();
  assert.deepEqual(good.log.done, {by:'hand', slips:0});
  const early = rig(t, {kind:'catch', verb:'Catch'});
  early.wait(.3); early.down(); early.up();
  early.wait(CATCH.fly + CATCH.late + CATCH.again);
  assert.equal(early.log.done, null);
  assert.ok(early.events.includes('miss') && early.events.includes('throw'));
  early.until('go'); early.down();
  assert.deepEqual(early.log.done, {by:'hand', slips:1});
});

test('haul: with the wave it comes in, against it it burns, and after three it is taken from you', t => {
  const good = rig(t, {kind:'haul', verb:'Haul'});
  for (let i = 0; i < 4 && !good.log.done; i++) {
    good.until('wait'); good.until('go'); good.down(); good.wait(SWELL.period / 2 - .1); good.up();
  }
  assert.deepEqual(good.log.done, {by:'hand', slips:0});
  const bad = rig(t, {kind:'haul', verb:'Haul'});
  for (let i = 0; i < 3; i++) { bad.until('go'); bad.until('wait'); bad.down(); bad.wait(SWELL.grace + .2); bad.up(); }
  assert.equal(bad.events.filter(e => e === 'slip').length, 3);
  bad.wait(4);
  assert.equal(bad.log.done.by, 'story');
});

test('heavy: let go and it turns back and slams; the gate wheel only stops', t => {
  const r = rig(t, {kind:'heavy', verb:'Turn'});
  r.down(); r.wait(.5);
  assert.ok(r.log.p === 0, 'a button held still does not turn a wheel');
  r.up();
  const arrow = rig(t, {kind:'heavy', verb:'Turn'});
  const press = type => { const e = new Event(type, {cancelable:true}); Object.defineProperty(e, 'key', {value:'ArrowRight'}); window.dispatchEvent(e); };
  press('keydown'); arrow.wait(1.5); press('keyup');
  const high = arrow.log.p;
  assert.ok(high > .4);
  arrow.wait(1);
  assert.ok(arrow.log.p < high - .15, 'it turns back');
  arrow.wait(3);
  assert.ok(arrow.events.includes('slam'));
  const gate = rig(t, {kind:'heavy', verb:'Turn', steady:.75});
  gate.down(); gate.wait(3); gate.up();
  const held = gate.log.p;
  gate.wait(5);
  assert.equal(gate.log.p, held);
  gate.down(); gate.wait(6);
  assert.ok(gate.events.includes('lost') && !gate.events.includes('slam'));
  assert.deepEqual(gate.log.done, {by:'hand', slips:0});
});

test('calm settings: a tap is enough, and the rhythm still counts', t => {
  const r = rig(t, {kind:'haul', verb:'Haul'}, {reducedMotion:true});
  for (let i = 0; i < 3; i++) { r.until('wait'); r.until('go'); r.down(); r.up(); }
  assert.deepEqual(r.log.done, {by:'hand', slips:0});
  const hold = rig(t, {kind:'hold', verb:'Open'}, {reducedMotion:true});
  hold.down();
  assert.equal(hold.log.done.by, 'hand');
});
