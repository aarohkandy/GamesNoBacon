// Every note of the script's staging, on every scene and ending, gets a camera that has its subject in the
// frame: run through the real framing code with stand-in rooms and people.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { backsOnly, frameShot, findThing, inFrame, solidFrom } from '../src/film/framing.js';
import { castFor, isPerson, peopleIn, planShots, setFor, speakerId } from '../src/film/shots.js';
import { endings } from '../src/film/endings.js';
import { about } from '../src/film/moves.js';
import { nodes } from '../src/story/index.js';

function person(name, x, z, yaw) {
  const root = new T.Group();
  root.position.set(x, 0, z);
  root.rotation.y = yaw;
  root.name = name;
  return {
    name, root,
    head:target => target.set(root.position.x, 1.6, root.position.z),
    hand:target => target.set(root.position.x + Math.sin(root.rotation.y) * .3, 1.05, root.position.z + Math.cos(root.rotation.y) * .3),
  };
}

/** A room 12 m by 12 m with a wall round it; people stand as film.js would put them, facing one another. */
function room(name, cast, things = [], walls = null) {
  const group = new T.Group();
  const wall = (x, z, w, d) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, 3.5, d), new T.MeshStandardMaterial());
    mesh.position.set(x, 1.75, z);
    group.add(mesh);
  };
  wall(0, -6, 12, .2); wall(0, 6, 12, .2); wall(-6, 0, .2, 12); wall(6, 0, .2, 12);
  for (const box of walls ?? []) wall(...box);
  const actors = {};
  const spots = [[-.7, 0], [.7, 0], [0, -1], [-1.6, -.6]];
  cast.forEach((who, i) => {
    const [x, z] = spots[i % 4];
    actors[who] = person(who, x, z, cast.length > 1 ? Math.atan2(-x, -z) : 0);
  });
  // a thing stands on a shelf the camera can get round, its front towards the middle
  const anchors = {middle:{p:[0, 0, 0], yaw:0}};
  things.forEach((id, i) => { const x = Math.sin(i * 2.4) * 2.2, z = Math.cos(i * 2.4) * 2.2; anchors[id] = {p:[x, 1.1, z], yaw:Math.atan2(-x, -z)}; });
  const set = {name, data:{group, anchors, practicals:[]}, actors, props:null,
    anchor:id => { const a = anchors[id] ?? anchors.middle; return {p:new T.Vector3(...a.p), yaw:a.yaw}; }};
  set.solid = solidFrom(group, new T.Vector3(), 0);
  return set;
}

const KINDS = ['cu', 'tight', 'choose', 'profile', 'medium', 'two', 'ots', 'wide', 'long', 'insert', 'low', 'pov', 'crane', 'dawn', 'underwater'];
const framed = (shot, point) => { const s = inFrame(shot, point); return s.z > .2 && Math.abs(s.x) < .92 && Math.abs(s.y) < .92; };

function check(set, shot, where) {
  assert.ok(KINDS.includes(shot.kind), where + ' kind ' + shot.kind);
  assert.ok([...shot.pos.toArray(), ...shot.target.toArray()].every(Number.isFinite), where + ' not a place');
  assert.ok(shot.fov >= 9 && shot.fov <= 100, where + ' lens ' + shot.fov);
  assert.ok(shot.pos.distanceTo(shot.subject) > .2, where + ' inside the subject');
  if (shot.kind === 'crane') return assert.ok(shot.move.to.p[1] > shot.move.from.p[1], where + ' a crane goes up');
  const seen = ['two', 'wide', 'long'].includes(shot.kind) ? shot.points : [shot.subject];
  for (const point of seen) assert.ok(framed(shot, point), where + ' ' + shot.kind + ' subject out of frame ' + JSON.stringify(inFrame(shot, point)));
  if (!['pov', 'underwater'].includes(shot.kind)) {
    for (const point of shot.points) assert.equal(set.solid.ray(point, shot.pos, .3), Infinity, where + ' ' + shot.kind + ' wall in the way');
    assert.ok(!set.solid.near(shot.pos, .1), where + ' lens in a wall');
  }
  if (shot.kind !== 'pov') assert.ok(!shot.hide.includes(shot.on), where + ' hid its own subject'); // her own eyes hide her
}

test('every note on every scene and ending gets a shot with its subject in the picture', () => {
  let notes = 0, scenes = 0, ends = 0;
  const bare = new Set();
  for (const node of nodes) {
    const row = endings[node.id];
    if (row) ends++; else scenes++;
    const planned = new Set();
    for (let line = 0; line <= node.lines.length; line++) {
      const choosing = line === node.lines.length;
      if (choosing && (node.ending || node.choices.length < 2)) continue;
      const art = typeof (node.lines[line]?.[2] ?? node.art) === 'string' ? node.lines[line]?.[2] ?? node.art : '';
      const set = row ? row.set : setFor(node, art);
      const cast = peopleIn(node, set, row ? row.who.slice(0, 3) : castFor(set, art, node.lines.map(l => l[0])));
      const speaker = choosing ? '' : speakerId(node.lines[line][0]);
      for (const note of planShots(node, line, {set, cast, choosing})) {
        planned.add(note.i);
        const where = `${node.id}:${line} "${node.stage[note.i]}"`;
        if (isPerson(note.on) && note.kind !== 'pov') assert.ok(note.cast.includes(note.on), where + ' nobody to look at');
        const things = note.on && !isPerson(note.on) ? [note.on] : [];
        // once with the thing standing in the room, once in a set that has not got it
        for (const anchored of [true, false]) {
          const stand = room(note.set, note.cast, anchored ? things : []);
          const shot = frameShot(stand, {...note, speaker, scene:node.id});
          check(stand, shot, where + (anchored ? '' : ' (no anchor)'));
          if (isPerson(note.on) && note.cast.includes(note.on) && !['pov', 'wide', 'long', 'crane', 'dawn'].includes(shot.kind)) {
            assert.ok(framed(shot, stand.actors[note.on].head(new T.Vector3())), where + ' ' + shot.kind + ' misses ' + note.on);
          }
          if (anchored && things.length && shot.kind === 'insert' && note.on !== 'hands' && !findThing(stand, note.on, note.people)?.holder) {
            assert.ok(framed(shot, stand.anchor(note.on).p), where + ' insert misses ' + note.on);
          }
        }
        notes++;
      }
    }
    // no note is lost on the way
    node.stage.forEach((text, i) => {
      const when = text.split(' | ')[0];
      if (!planned.has(i) && !(when === 'choice' && node.choices.length < 2)) bare.add(node.id + ' ' + text.slice(0, 40));
    });
  }
  console.log(`${scenes} scenes and ${ends} endings, ${notes} notes shot`);
  assert.equal(scenes + ends, nodes.length);
  assert.deepEqual([...bare], []);
});

test('a wall across the first choice of camera moves the camera', () => {
  const open = room('office', ['mara', 'ines']);
  const free = frameShot(open, {kind:'cu', on:'mara', cast:['mara', 'ines'], scene:'x'});
  const a = open.actors.mara.head(new T.Vector3()), between = a.clone().lerp(free.pos, .5);
  const walled = room('office', ['mara', 'ines'], [], [[between.x, between.z, .5, .5]]);
  const moved = frameShot(walled, {kind:'cu', on:'mara', cast:['mara', 'ines'], scene:'x'});
  assert.ok(moved.pos.distanceTo(free.pos) > .2);
  assert.equal(walled.solid.ray(a, moved.pos, .3), Infinity);
  assert.ok(framed(moved, a));
});

test('one side of the line between two people, and the face never straight down the lens', () => {
  const set = room('office', ['mara', 'ines']);
  const side = who => Math.sign(frameShot(set, {kind:'cu', on:who, cast:['mara', 'ines'], scene:'x'}).pos.z);
  assert.equal(side('mara'), side('ines'));
  for (const kind of ['cu', 'ots', 'medium']) {
    const shot = frameShot(set, {kind, on:'mara', cast:['mara', 'ines'], scene:'x'});
    const facing = new T.Vector3(Math.sin(set.actors.mara.root.rotation.y), 0, Math.cos(set.actors.mara.root.rotation.y));
    assert.ok(facing.dot(shot.front) < .995, kind);
    assert.ok(inFrame(shot, set.actors.mara.head(new T.Vector3())).y > .15, kind + ' eyes below the upper third');
  }
});

test('a set’s own view of a thing is taken when nothing is in the way', () => {
  const set = room('market', ['mara'], ['roofpost']);
  set.data.anchors.roofpost.view = [-.5, .2, 1.1];
  const shot = frameShot(set, {kind:'insert', on:'roofpost', cast:['mara'], scene:'x'});
  const want = set.anchor('roofpost').p.add(new T.Vector3(-.5, .2, 1.1));
  assert.ok(shot.pos.distanceTo(want) < .01, shot.pos.toArray().join());
});

test('a face is never shot with a headless body beside it', () => {
  const set = room('lane', ['mara', 'old_man']);
  set.actors.old_man.head = target => target.set(set.actors.old_man.root.position.x, 2.3, set.actors.old_man.root.position.z);
  const shot = frameShot(set, {kind:'cu', on:'mara', cast:['mara', 'old_man'], scene:'x'});
  const body = inFrame(shot, set.actors.old_man.root.position.clone().setY(1.85));
  const seen = body.z > 0 && body.z < shot.pos.distanceTo(shot.subject) * 1.15 && Math.abs(body.x) < .85 && Math.abs(body.y) < 1;
  assert.ok(!seen || shot.hide.includes('old_man'), JSON.stringify(body));
});

test('a picture of a thing on a spoken line is short, and the speaker or the listener comes after it', () => {
  let brief = 0;
  for (const node of nodes) {
    const row = endings[node.id];
    node.lines.forEach((spoken, line) => {
      const art = typeof (spoken[2] ?? node.art) === 'string' ? spoken[2] ?? node.art : '';
      const set = row ? row.set : setFor(node, art);
      const cast = peopleIn(node, set, row ? row.who.slice(0, 3) : castFor(set, art, node.lines.map(l => l[0])));
      const who = speakerId(spoken[0] ?? ''), plan = planShots(node, line, {set, cast});
      if (!isPerson(who) || about[node.id]?.[line]?.hold) return;
      plan.forEach((shot, k) => {
        const thing = shot.on !== 'memory' && !['two', 'wide', 'long', 'crane', 'dawn'].includes(shot.kind) && !isPerson(shot.on);
        const where = `${node.id}:${line} ${shot.kind} ${shot.on}`;
        assert.equal(Boolean(shot.brief), thing, where + ' a thing is held');
        if (!thing) return;
        brief++;
        const next = plan[k + 1];
        assert.ok(next && !next.brief, where + ' nothing after the thing');
        if (next.auto && next.on === who) assert.ok(next.cast.includes(who), where + ' the speaker is not there');
      });
    });
  }
  assert.ok(brief > 0);
});

test('a picture of only a back, or of a body without its head, fails; a face with a shoulder passes', () => {
  const set = room('office', ['sil', 'mara']); // they stand face to face
  const at = (who, from, to, fov = 17) => {
    const eye = set.actors[who].head(new T.Vector3()), yaw = set.actors[who].root.rotation.y;
    const pos = eye.clone().add(new T.Vector3(Math.sin(yaw) * from, 0, Math.cos(yaw) * from));
    return {pos, target:eye.clone().setY(eye.y + to), fov};
  };
  assert.equal(backsOnly(set, at('sil', -2.2, -.1), ['mara']), 'only a back');
  assert.equal(backsOnly(set, at('sil', 2.2, -.55), ['mara']), 'a body without its head');
  assert.equal(backsOnly(set, at('sil', 2.2, -.1), ['mara']), '');
  const past = frameShot(set, {kind:'ots', on:'sil', second:'mara', cast:['sil', 'mara'], scene:'x'});
  assert.equal(backsOnly(set, past, past.hide), '');
});

test('a spoken close picture is a profile with a lamp past the face, where there is a lamp to be had', () => {
  const set = room('office', ['sil', 'mara']);
  const eye = set.actors.sil.head(new T.Vector3()), yaw = set.actors.sil.root.rotation.y;
  const ahead = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), across = new T.Vector3(ahead.z, 0, -ahead.x);
  const ask = () => frameShot(set, {kind:'lamplit', on:'sil', second:'mara', cast:['sil', 'mara'], scene:'x'});
  set.data.practicals = [];
  assert.notEqual(ask().stage, 'lamp');
  const lamp = eye.clone().addScaledVector(across, 1).addScaledVector(ahead, .5).setY(eye.y - .2);
  set.data.practicals = [{p:lamp.toArray()}];
  const shot = ask(), to = shot.pos.clone().sub(eye).setY(0).normalize(), seen = inFrame(shot, lamp);
  assert.equal(shot.stage, 'lamp');
  assert.ok(Math.abs(to.dot(ahead)) < .5, 'the face is near profile');
  assert.ok(Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && seen.z > shot.pos.distanceTo(eye) - .2, 'the lamp stands past the face, in the picture');
});
