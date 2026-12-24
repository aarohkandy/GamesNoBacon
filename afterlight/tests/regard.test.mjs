import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { regard, partnerOf, halfTurn } from '../src/film/acting/regard.js';
import { feelingFor, feelingIds, feelingLines, nightFeeling } from '../src/film/acting/feelings.js';
import { nodes } from '../src/story/index.js';
import { LINES } from '../src/night/lines.js';
import { createActs } from '../src/film/acts.js';
import { MOMENTS } from '../src/film/moments.js';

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

test('no prompt target can be a head', () => {
  const person = /^(mara|sil|teo|ines|oda|venn|nessa|watchman|head|face|eyes?)$/i;
  const wants = Object.values(MOMENTS).flat();
  for (const want of wants) for (const name of [want.target, want.anchor]) if (typeof name === 'string') assert.doesNotMatch(name, person, want.verb);
  // a set that has none of the things, and somebody standing off to the side of the picture
  const head = new T.Vector3(1.1, 1.6, -2), ahead = new T.Vector3(0, 0, -1);
  const offer = (want, anchors = {}) => {
    const camera = new T.PerspectiveCamera(50, 16 / 9), acts = createActs({camera, lens:{set() {}}, motion:() => false});
    camera.position.set(0, 1.6, 0);
    camera.updateMatrixWorld();
    const mara = {root:{visible:true}, head:out => out.copy(head), hand:out => out.copy(head)};
    const mark = {visible:false, material:{opacity:0}, position:new T.Vector3(), scale:new T.Vector3()};
    const set = {name:'quay', data:{anchors}, anchor:name => anchors[name], actors:{mara}, scene:new T.Scene(), glint:mark};
    const act = acts.start(set, {...want, auto:false});
    act.progress(1, false); // a hand all the way on it: the eyes go to the thing only as far as this has got
    for (let i = 0; i < 30; i++) acts.update(set, 1 / 30, i / 30);
    return {turned:camera.getWorldDirection(new T.Vector3()).angleTo(ahead), mark:mark.position};
  };
  let tried = 0;
  for (const want of [{kind:'look', verb:'Look', target:'lantern'}, {kind:'look', verb:'Look', target:'nothing here'}, ...wants]) {
    // these need a built set; 'engine' is a place beside Sil's helm, never a person
    if (want.prop || want.world === 'together' || want.world === 'walk' || want.target === 'engine' || want.target?.isVector3) continue;
    const got = offer(want);
    assert.ok(got.turned < .01, `${want.verb} ${want.target}: the camera turned to somebody`);
    assert.ok(got.mark.distanceTo(head) > .5, `${want.verb} ${want.target}: the mark is on somebody's head`);
    tried++;
  }
  assert.ok(tried > 5, `${tried} prompts tried`);
  // and the test does see a turn: the same look with a real thing where the head is
  assert.ok(offer({kind:'look', verb:'Look', target:'there'}, {there:{p:head}}).turned > .3);
});

test('a helmsman with the listener behind turns half round; nobody else is turned', () => {
  const at = () => {
    const sil = actor(0, 0, 0), mara = actor(0, -1.8, 0);
    sil.staged = {business:{stand:{yaw:0}}};
    return {sil, mara};
  };
  const node = {id:'x', lines:[['Sil', 'I put it there.'], ['Mara', 'I know.']]};
  let actors = at();
  halfTurn(actors, node, 1, () => true);
  assert.ok(Math.abs(Math.abs(actors.sil.root.rotation.y) - (Math.PI - 1.3)) < .01, `${actors.sil.root.rotation.y}`);
  assert.equal(actors.sil.staged.business.stand.yaw, actors.sil.root.rotation.y);
  actors = at();
  halfTurn(actors, node, 1, () => false);
  assert.equal(actors.sil.root.rotation.y, 0);
});
