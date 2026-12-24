// Who stands in the picture, on every line of every scene and ending: nobody who is only a voice, nobody who is
// somewhere else, and nobody the line needs left out. It asks the same functions film.js asks (shots.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodes } from '../src/story/index.js';
import { VOICES, MARA } from '../src/story/where.js';
import { stageAt, planShots, speakerId, isPerson, beatList, footing } from '../src/film/shots.js';
import * as T from 'three';
import { direct } from '../src/film/acting/direct.js';
import { apart, GAP } from '../src/film/apart.js';
import { stageFor, castId } from '../src/story/stage.js';

// (an art that depends on the save is a paper on a desk: it names nobody)
const artOf = (node, line) => [node.lines[line]?.[2], node.art].find(art => typeof art === 'string' && art) ?? '';
/** Every picture of the story: {node, line, key, set, cast}, for the line as it opens and each shot it cuts to. */
function pictures() {
  const all = [];
  for (const node of nodes) for (let line = 0; line < node.lines.length; line++) {
    for (const choosing of node.choices.length && line === node.lines.length - 1 ? [false, true] : [false]) {
      const {set, cast} = stageAt(node, line, artOf(node, line));
      const shots = planShots(node, line, {set, cast, choosing});
      const key = node.id + ':' + line + (choosing ? ' choice' : '');
      for (const [i, shot] of (shots.length ? shots : [{set, cast}]).entries()) all.push({node, line, key:key + ' shot ' + i, set:shot.set, cast:shot.cast});
    }
  }
  return all;
}
const all = pictures();
const byId = new Map(nodes.map(n => [n.id, n]));
const none = (list, what) => assert.deepEqual(list.slice(0, 30), [], list.length + ' ' + what);

test('a voice on a radio, a telephone, a jack or a loudspeaker is never in the listener’s room', () => {
  const bad = [];
  for (const {node, key, set, cast} of all) for (const who of cast) {
    const away = VOICES[node.id]?.[who];
    // their own place: that set, and nobody beside them
    if (away && !(away.set === set && cast.length === 1)) bad.push(`${key}: ${who} (by ${away.by}) stands in ${set} with ${cast.join(' ')}`);
  }
  none(bad, 'voices in the room');
});

test('Mara is not in a place she is not in', () => {
  const bad = all.filter(({node, set, cast}) => MARA[node.id] && cast.includes('mara') && set !== MARA[node.id]).map(p => p.key + ' on ' + p.set);
  none(bad, 'pictures of Mara somewhere else');
});

test('whoever the script puts on a wire is written down as away, unless it is Mara at her own end', () => {
  const bad = [];
  for (const node of nodes) for (const beat of beatList(node)) {
    if (!/^(radio|phone|jack-\w+|loudspeaker)$/.test(beat.on)) continue;
    for (const {who} of beat.people) {
      const id = speakerId(who);
      // (in 'call' Sil is beside her, her finger on the dial)
      if (id !== 'mara' && isPerson(id) && !VOICES[node.id]?.[id] && node.id + ':' + id !== 'call:sil') bad.push(`${node.id}: ${id} on ${beat.on}`);
    }
  }
  none(bad, 'people on a wire that where.js does not know');
});

test('every away entry is a person the scene really has', () => {
  const bad = [];
  for (const [id, voices] of Object.entries(VOICES)) {
    const node = nodes.find(n => n.id === id);
    if (!node) { bad.push('no scene ' + id); continue; }
    const has = new Set([...node.lines.map(l => speakerId(l[0])), ...beatList(node).flatMap(b => b.people.map(p => speakerId(p.who)))]);
    for (const who of Object.keys(voices)) if (!has.has(who)) bad.push(id + ': no ' + who);
  }
  none(bad, 'stale entries');
});

test('whoever speaks in the room is in a picture of their line; a caller is cut to at the first one', () => {
  const bad = [];
  const seen = new Map();
  for (const p of all) {
    const key = p.node.id + ':' + p.line;
    seen.set(key, new Set([...seen.get(key) ?? [], ...p.cast]));
  }
  for (const node of nodes) node.lines.forEach(([name], line) => {
    const who = speakerId(name);
    if (!isPerson(who)) return;
    const away = VOICES[node.id]?.[who], there = seen.get(node.id + ':' + line);
    if (there.size === 0) return; // through her own eyes (the kitchen)
    if (away) {
      if (away.set && node.lines.findIndex(l => speakerId(l[0]) === who) === line && !there.has(who)) bad.push(`${node.id}:${line} no cut to ${who}`);
    } else if (!there.has(who)) bad.push(`${node.id}:${line} ${who} speaks and is not there (${[...there].join(' ')})`);
  });
  none(bad, 'people missing');
});

test('a call is never an empty picture', () => {
  none(all.filter(p => VOICES[p.node.id] && p.set !== 'kitchen' && !p.cast.length).map(p => p.key + ' ' + p.set), 'empty pictures');
});

test('the night court sits where its card says, in the signal tower', () => {
  const node = nodes.find(n => n.id === 'spire-injunction');
  for (let line = 0; line < node.lines.length; line++) assert.equal(stageAt(node, line, artOf(node, line)).set, 'tower');
});

// ---------------------------------------------------------------- what people carry
/** A stand-in body (as tests/acting.test.mjs) that also remembers what was put in each fist. */
function body(id, x) {
  const root = new T.Group();
  root.position.set(x, 0, 0);
  const height = {Pelvis:.95, Spine:1.05, Spine1:1.2, Spine2:1.35, Head:1.58, UpperArm:1.42, Clavicle:1.44, Forearm:1.12, Hand:.85, Finger11:.82};
  const hands = new Map(), fists = new Map();
  const person = {
    bones:{},
    joint(name, out) {
      const side = /^L /.test(name) ? 1 : /^R /.test(name) ? -1 : 0, part = name.replace(/^[LR] /, '');
      return out.set(root.position.x + Math.cos(root.rotation.y) * side * .2, root.position.y + (height[part] ?? 1), root.position.z - Math.sin(root.rotation.y) * side * .2);
    },
    reach(side, target) { if (target) hands.set(side, target); else hands.delete(side); },
    hold(object, side) { if (object) fists.set(side, object); else fists.delete(side); },
    look() {}, update() {}, walkTo() {}, stop() {},
  };
  return {root, name:id, person, hands, fists, staged:null, play() {}, head:v => person.joint('Head', v)};
}
const anchors = {table:[0, .78, .5], door:[0, 0, -.4], step:[0, .18, .3], bag:[.5, .56, .4], radio:[1, 1.1, 0], window:[0, 1.5, 1], board:[0, 1.2, -1]};
const room = {name:'test', floor:0, data:{anchors}, anchor:name => ({p:new T.Vector3(...anchors[name]), yaw:0})};
const staged = node => [...new Set(stageFor(node).flatMap(b => b.people.map(p => castId(p.who))))];
const carried = actor => actor.root.children.filter(o => o.visible && o.name.startsWith('held:'));
function act(actors, node, line) {
  direct(actors, node, Math.min(line, node.lines.length - 1), {choosing:line === node.lines.length, set:room});
  for (let i = 0; i < 40; i++) for (const a of Object.values(actors)) { a.staged?.look?.(a); a.staged?.after(.05); }
}
/** In a fist, between two hands or under one, worn, or standing on a table of this room. */
function supported(object, people) {
  object.updateWorldMatrix(true, false);
  const at = object.getWorldPosition(new T.Vector3()), tmp = new T.Vector3();
  // a stretched rope is held by an end, not by its middle
  if (object.name === 'held:cord') return people.some(a => [-.5, .5].some(end => [...a.hands.values()]
    .some(hand => hand.position.distanceTo(tmp.set(0, end, 0).applyMatrix4(object.matrixWorld)) < .4)));
  // a crate someone sits on stands on the floor under them
  if (object.name === 'held:box' && Math.abs(at.y - .08 * object.scale.y - room.floor) < .02) return true;
  return people.some(a => [...a.fists.values()].includes(object)
    || [...a.hands.values()].some(hand => hand.position.distanceTo(at) < .4)
    // hanging from a fist, or from a hand the clips have raised
    || [...a.fists.keys(), ...a.hands.keys()].some(side => a.person.joint(side === 'left' ? 'L Finger11' : 'R Finger11', tmp).distanceTo(at) < .05)
    // clipped to the belt or hung round the neck: it is worn, against its own wearer
    || (object.parent === a.root && /\|(clip|hang-key|unstrap|clutch|hide)/.test(a.staged?.key ?? '')
      && ['Pelvis', 'Spine2'].some(j => a.person.joint(j, tmp).distanceTo(at) < .35)))
    || Object.values(anchors).some(([x, y, z]) => Math.hypot(at.x - x, at.z - z) < .45 && at.y - y > -.05 && at.y - y < .45);
}

test('nothing a person carries is ever in the air: a hand on it, or a table under it', () => {
  const air = [];
  for (const node of nodes) {
    const ids = staged(node);
    if (!ids.length) continue;
    const actors = Object.fromEntries(ids.map((id, i) => [id, body(id, i * .9 - .5)])), people = Object.values(actors);
    for (let line = 0; line <= node.lines.length; line++) {
      act(actors, node, line);
      for (const a of people) for (const object of carried(a)) {
        if (!supported(object, people)) air.push(`${node.id}:${line} ${a.name} ${object.name.slice(5)}`);
      }
    }
  }
  assert.deepEqual(air, []);
});

test('number seven: her lantern goes from Mara into the old man’s two hands and stays with him', () => {
  const node = byId.get('returns'), actors = {mara:body('mara', 0), old_man:body('old_man', .9)}, {mara, old_man} = actors;
  const lantern = who => carried(who).some(o => o.name === 'held:lantern');
  act(actors, node, 0);
  assert.ok(lantern(mara) && !lantern(old_man), 'she offers it');
  assert.equal(old_man.hands.size, 0, 'his hands are down while he looks at it');
  for (const line of [1, 2, 3, 4]) {
    act(actors, node, line);
    assert.ok(lantern(old_man) && !lantern(mara), 'line ' + line + ': it is in his arms, and his own, so hiding her cannot take it');
    assert.equal(old_man.hands.size, 2, 'line ' + line + ': both hands');
  }
});

test('feet on the ground: a mark at head height puts a walk-on on the floor under it, not in the air', () => {
  const double = {position:{x:.1, y:0, z:0}}, far = {position:{x:3, y:0, z:0}};
  assert.deepEqual(footing('watchman', {x:0, y:1.6, z:0}, [double, far], 0), {y:0, doubles:[double]});
  assert.deepEqual(footing('watchman', {x:0, y:1.6, z:0}, [], .4), {y:.4, doubles:[]});
  assert.equal(footing('porter', {x:0, y:3.3, z:0}, [{position:{x:0, y:3, z:0}}], 0).y, 3.3, 'on a balcony, beside their own double');
  assert.equal(footing('old_man', {x:0, y:1.6, z:0}, [double], 0).y, 1.6, 'a lead stands where the set says');
});

// ---------------------------------------------------------------- nobody inside anybody
const at = (x, z, stays, touching = false) => ({x, z, yaw:0, stays, touching});
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('two chests are never nearer than 60 cm: one gives way on their own side', () => {
  const mara = at(0, 0, 5), teo = at(.1, 0, 0), ines = at(0, .05, -.1);
  apart([mara, teo, ines]);
  assert.deepEqual([mara.x, mara.z], [0, 0], 'she keeps her mark');
  for (const [a, b] of [[mara, teo], [mara, ines], [teo, ines]]) assert.ok(far(a, b) >= GAP - .01, far(a, b).toFixed(2));
  assert.ok(teo.x > 0 && Math.abs(teo.z) < .4, 'he stays on his side');
});

test('a touch the line plays is left as it is, and a wall or the water is not stood in', () => {
  const hug = [at(0, 0, 5, true), at(.3, 0, 0, true)];
  assert.equal(apart(hug).length, 0);
  const mara = at(0, 0, 5), teo = at(.2, 0, 0);
  apart([mara, teo], (p, x) => x < 0); // everything on his side is water
  assert.ok(teo.x < 0 && far(mara, teo) >= GAP - .01);
  const boxed = at(.2, 0, 0);
  assert.equal(apart([at(0, 0, 5), boxed], () => false).length, 0, 'no free floor: nobody is put in a wall');
});
