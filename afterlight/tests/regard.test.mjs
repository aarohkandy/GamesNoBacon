import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { regard, partnerOf } from '../src/film/acting/regard.js';
import { feelingFor, feelingIds, feelingLines, nightFeeling } from '../src/film/acting/feelings.js';
import { offerTarget, subjects, covers, clearOfFaces } from '../src/film/prompt.js';
import { createActs } from '../src/film/acts.js';
import { nodes } from '../src/story/index.js';
import { LINES } from '../src/night/lines.js';

/** The largest angle between the line to the other person's eyes and the line to where the eyes really go. */
const LIMIT = 6; // degrees, at talking distance
const actor = (x, z, yaw = 0) => {
  const root = {visible:true, position:new T.Vector3(x, 0, z), rotation:{y:yaw}};
  return {root, person:{lod:'hero'}, head:out => out.set(x, 1.62, z)};
};
const angle = (eyes, a, b) => a.clone().sub(eyes).angleTo(b.clone().sub(eyes)) * 180 / Math.PI;

test('two people in a scene look at each other within a stated angle', () => {
  const mara = actor(.6, 0, -1.9), teo = actor(-.6, -.2, 1.2), out = new T.Vector3();
  const node = {id:'x', lines:[['Teo', 'One start.'], ['Mara', 'Yes.']]}, actors = {mara, teo};
  for (const line of [0, 1, 2]) {
    assert.equal(partnerOf(actors, 'mara', node, line), teo);
    assert.equal(partnerOf(actors, 'teo', node, line), mara);
  }
  for (const [self, other] of [[mara, teo], [teo, mara]]) {
    const eyes = self.head(new T.Vector3()), theirs = other.head(new T.Vector3());
    for (const speaking of [true, false]) {
      for (let clock = 0; clock < 30; clock += .13) {
        const point = regard({partner:other, speaking, since:2.9, length:3, clock, seed:7}, out);
        assert.ok(angle(eyes, point, theirs) <= LIMIT, `eyes ${angle(eyes, point, theirs).toFixed(1)} degrees off`);
      }
    }
  }
});

test('the listener watches whoever speaks, and the speaker whoever spoke to them', () => {
  const actors = {mara:actor(0, 0), sil:actor(1, 0), teo:actor(4, 0)};
  const node = {id:'x', lines:[['Teo', 'Mar?'], ['Mara', 'Here.'], ['Sil', 'Go.']]};
  assert.equal(partnerOf(actors, 'sil', node, 0), actors.teo);
  assert.equal(partnerOf(actors, 'mara', node, 1), actors.teo);
  assert.equal(partnerOf(actors, 'teo', node, 2), actors.sil);
});

test('work keeps its eyes only for part of a line, and nobody stares into the floor when there is nothing', () => {
  const other = actor(1, 0), thing = new T.Vector3(0, 1, .5), out = new T.Vector3(), theirs = other.head(new T.Vector3());
  const near = p => p.distanceTo(theirs) < .12;
  for (const speaking of [true, false]) {
    let on = 0, all = 0;
    for (let since = 0; since < 4; since += .1, all++) if (near(regard({partner:other, thing, busy:true, speaking, since, length:4}, out))) on++;
    assert.ok(on / all > .4 && on / all < .9, `${speaking}: ${on / all}`);
  }
  assert.equal(regard({partner:null}, out), null);
});

test('no prompt target can be a head', () => {
  const PERSON = /(^|_)(mara|sil|teo|ines|voss|oda|mum|old_man|woman|girl|porter)(_|$)/;
  for (const node of nodes) for (let line = 0; line <= node.lines.length; line++) {
    for (const name of subjects(node, line)) assert.doesNotMatch(name, PERSON, node.id);
  }
  // a set without the thing asked for: the verbs make no offer, and never turn to somebody's head instead
  const camera = new T.PerspectiveCamera(), lens = {set() {}};
  const acts = createActs({camera, canvas:{}, lens, motion:() => false});
  let asked = 0;
  const set = {data:{anchors:{}}, actors:{mara:{root:{visible:true}, head:out => { asked++; return out; }}}, scene:new T.Scene()};
  assert.equal(acts.start(set, {kind:'look', verb:'Look', target:'lantern', offer:true}), null);
  assert.equal(asked, 0);
  assert.equal(offerTarget({set, node:nodes[0], line:0, camera, canvas:{}, faces:[]}), null);
});

test('no verb ever stands on a face', () => {
  const canvas = {offsetLeft:0, offsetTop:100, clientWidth:1440, clientHeight:600};
  let n = 1;
  const rand = () => (n = n * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) {
    const faces = Array.from({length:1 + i % 3}, () => ({x:rand() * 1440, y:100 + rand() * 600, r:20 + rand() * 110}));
    const point = clearOfFaces({x:faces[0].x, y:faces[0].y}, faces, canvas);
    for (const face of faces) assert.ok(!covers(point, face), `covered at ${i}`);
  }
});

test('every line of the story has a face for the one who says it and the one who hears it', () => {
  assert.equal(feelingIds.length, nodes.length);
  for (const node of nodes) {
    assert.equal(feelingLines(node.id), node.lines.length, node.id);
    for (let line = 0; line <= node.lines.length; line++) for (const speaking of [true, false]) {
      const [name, weight] = feelingFor(node, line, speaking);
      assert.ok(name && weight >= (name === 'warm' ? .15 : .3) && weight <= .9, `${node.id} ${line} ${name} ${weight}`);
      if (node.mood === 'grief' && name === 'warm') assert.ok(weight <= .3, `${node.id} ${line} smiles too much in grief`);
    }
  }
});

test('a night piece speaks: listeners find the speaker without a story node, and every line has its faces', () => {
  const actors = {mara:actor(0, 0), woman:actor(2, 0), sil:actor(.3, .3)};
  assert.equal(partnerOf(actors, 'mara', undefined, 0, {who:'woman'}), actors.woman);
  assert.equal(partnerOf(actors, 'woman', undefined, 0, {who:'woman', before:'mara'}), actors.mara);
  for (const [key, [speaker, text]] of Object.entries(LINES)) {
    assert.ok(nightFeeling(key), `night line ${key} has no feeling (faces/src/feelings.js NIGHT)`);
    assert.deepEqual(feelingFor(undefined, undefined, true, speaker + '|' + text), nightFeeling(key)[0]);
  }
});
