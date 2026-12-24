// Your own hand in the story: every entry is on a line that exists, names something that can be built,
// every ending has one on its last line, and no path asks you to only watch for long
// (actions.test.mjs has the rest of the rules).
import test from 'node:test';
import * as T from 'three';
import { createActs } from '../src/film/acts.js';
import assert from 'node:assert/strict';
import { nodes } from '../src/story/index.js';
import { MOMENTS, LAST } from '../src/film/moments.js';
import { KINDS } from '../src/film/things.js';

const byId = new Map(nodes.map(n => [n.id, n]));
const KIND = ['look', 'hold', 'let', 'turn', 'knock', 'catch', 'haul', 'heavy'];

test('every moment is on a line of the story and can be done', () => {
  for (const [key, list] of Object.entries(MOMENTS)) {
    const [id, line] = key.split(':'), node = byId.get(id);
    assert.ok(node, key);
    assert.ok(Number(line) >= 0 && Number(line) < node.lines.length, key + ' is past the last line');
    for (const m of list) {
      assert.ok(KIND.includes(m.kind), key);
      assert.match(m.verb, /^[A-Z][a-z]+$/, key + ': one short word');
      assert.ok(m.verb.length <= 8, key + ': ' + m.verb);
      assert.ok(m.target || m.paper, key);
      if (m.prop) assert.ok(KINDS.includes(m.prop), key + ': nothing called ' + m.prop);
    }
  }
});

test('every ending has a last thing for your own hand, on its last line', () => {
  for (const node of nodes) {
    if (node.ending) assert.ok(MOMENTS[node.id + ':' + (node.lines.length - 1)]?.some(m => !m.auto), node.id);
  }
});

// How long the film gives a line (main.js scheduleAuto), taking the longest words any state gives it.
function seconds(line) {
  const text = line[1];
  let words = typeof text === 'string' ? text.split(/\s+/).length : 0;
  if (typeof text === 'function') {
    for (const vault of ['silk', 'slips', 'shelves', undefined]) {
      try { words = Math.max(words, String(text({flags:{vault}, bonds:{}})).split(/\s+/).length); } catch { /* not this state */ }
    }
    words ||= 16;
  }
  return Math.max(3.05, 1 + words * .365);
}

test('no path is longer than 90 seconds without a choice or an action', () => {
  const into = new Map(nodes.map(n => [n.id, []]));
  for (const n of nodes) for (const c of n.choices) into.get(c.to)?.push(n.id);
  const done = new Map(), worst = [];
  // the longest quiet that any way in can still be carrying when this scene ends
  function carry(id) {
    if (done.has(id)) return done.get(id);
    done.set(id, {quiet:0, path:[]});
    const node = byId.get(id);
    let best = {quiet:0, path:[]};
    for (const from of into.get(id)) {
      const before = carry(from);
      if (before.quiet >= best.quiet) best = before;
    }
    let {quiet, path} = best;
    const did = where => {
      if (quiet > 90) worst.push(`${quiet.toFixed(1)} s before ${where}, over ${path.join(' ')}`);
      quiet = 0;
      path = [];
    };
    node.lines.forEach((line, i) => {
      if (MOMENTS[id + ':' + i]?.some(m => !m.auto)) did(id + ':' + i);
      quiet += seconds(line);
      path = [...path, id + ':' + i];
    });
    if (node.choices.length > 1 || node.interaction) did(id + ' (its choice or screen)');
    else if (!node.choices.length && quiet > 90) did(id + ' (the end)');
    done.set(id, {quiet, path});
    return done.get(id);
  }
  for (const n of nodes) carry(n.id);
  assert.deepEqual([...new Set(worst)].slice(0, 20), [], `${worst.length} long stretches`);
});

// The loose arm was the game's biggest giveaway: a hand is drawn only where it touches something real (the
// gate wheel, the rope, another hand). Every moment is run and watched for a whole action's length.
test('no moment without a real anchor in its set shows an arm', () => {
  const camera = new T.PerspectiveCamera(), acts = createActs({camera, lens:{set() {}}, motion:() => true});
  const hand = () => ({root:Object.assign(new T.Group(), {visible:false}), pose() {}});
  const thing = () => { const holder = new T.Group(); return {holder, root:holder, handle:new T.Group(), at:[0, 0], grip:'grip', set() {}}; };
  for (const [key, list] of Object.entries(MOMENTS)) for (const want of list) {
    if (want.world === 'together' || want.world === 'line' || want.prop === 'clasp' || want.hands) continue; // `hands`: the next test
    const set = {name:'quay', data:{anchors:{radio:{p:new T.Vector3()}, microphone:{p:new T.Vector3()}}}, anchor:() => ({p:new T.Vector3(0, 1, -1)}), actors:{}, scene:new T.Scene(),
      hand:hand(), others:{sil:hand(), teo:hand(), ines:hand()}, things:{thing, swatch:new T.Group()}, flame:new T.PointLight(),
      papers:Object.fromEntries(['order', 'tag', 'photo'].map(k => [k, new T.Mesh(new T.PlaneGeometry(.2, .3), new T.MeshStandardMaterial())]))};
    const made = acts.start(set, want);
    for (let i = 0; i < 80; i++) {
      made.progress(Math.min(1, i / 40), i >= 40, {down:true, flight:0, swell:0});
      if (i === 50) made.event('giveup');
      acts.update(set, .05, i * .05);
      for (const one of [set.hand, ...Object.values(set.others)]) assert.equal(one.root.visible && one.root.parent !== null, false, key + ' shows an arm');
      assert.equal(set.hand.root.visible, false, key + ' shows an arm');
    }
    made.end();
  }
});

// The one other arm: a moment marked `hands` asks for your own hand, and it is only ever on the thing itself.
test('a `hands` moment puts your hand on the thing, and takes it away after', () => {
  const marked = [...Object.values(MOMENTS).flat(), ...Object.values(LAST).map(l => l.want)].filter(m => m.hands);
  assert.equal(marked.length, 3, 'the key Voss hands over, the wheel, the microphone: no more arms than those');
  for (const want of marked) {
    const camera = new T.PerspectiveCamera(), acts = createActs({camera, lens:{set() {}}, motion:() => false});
    const posed = [], hand = {root:Object.assign(new T.Group(), {visible:false}), pose:(c, at) => posed.push(at.clone())};
    const holder = new T.Group(), handle = new T.Group();
    holder.add(handle);
    handle.position.set(.03, .05, 0);
    const scene = new T.Scene(), set = {name:'quay', data:{anchors:{}}, anchor:() => ({p:new T.Vector3(0, 1, -1)}), actors:{}, scene, hand,
      things:{thing:() => ({holder, root:holder, handle, at:[0, 0], grip:'grip', set() {}}), swatch:new T.Group()}, flame:new T.PointLight()};
    scene.add(hand.root);
    const made = acts.start(set, want);
    acts.update(set, .05, 0);
    assert.equal(hand.root.visible, true, want.verb);
    assert.ok(posed.at(-1).distanceTo(handle.getWorldPosition(new T.Vector3())) < .001, want.verb + ': the hand is off the thing');
    made.end();
    assert.equal(hand.root.visible, false, want.verb + ': the arm stayed');
  }
});

test('the last thing before a route’s ending: words already in the story, and something that can be done', () => {
  const said = new Set(nodes.flatMap(n => n.lines.map(l => l[0] + '|' + (typeof l[1] === 'function' ? '' : l[1]))));
  assert.deepEqual(Object.keys(LAST), ['pump', 'spire', 'ferry']);
  for (const [route, {line, want}] of Object.entries(LAST)) {
    for (const light of ['played', 'sealed']) assert.ok(said.has(line({flags:{light}, bonds:{}}).join('|')), `${route} ${light}: a line nobody recorded`);
    assert.ok(want.stay && (want.prop === 'clasp' || want.hands), route + ': your own hand, and nobody else does it');
    assert.ok(KINDS.includes(want.prop) || want.prop === 'clasp', route);
  }
});
