// Every staged action has a business, and every line of every scene can be acted without a fault.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { nodes } from '../src/story/index.js';
import { stageFor, castId } from '../src/story/stage.js';
import { ruleFor } from '../src/film/acting/words.js';
import { direct } from '../src/film/acting/direct.js';

/** A stand-in body: joints where a 1.7 m person has them, and a note of what the hands were asked to do. */
function body(id, x) {
  const root = new T.Group();
  root.position.set(x, 0, 0);
  const height = {Pelvis:.95, Spine:1.05, Spine1:1.2, Spine2:1.35, Head:1.58, UpperArm:1.42, Clavicle:1.44, Forearm:1.12, Hand:.85, Finger11:.82};
  const hands = new Map();
  const person = {
    bones:{},
    joint(name, out) {
      const side = /^L /.test(name) ? 1 : /^R /.test(name) ? -1 : 0, part = name.replace(/^[LR] /, '');
      return out.set(root.position.x + Math.cos(root.rotation.y) * side * .2, root.position.y + (height[part] ?? 1), root.position.z - Math.sin(root.rotation.y) * side * .2);
    },
    reach(side, target) { if (target) hands.set(side, target); else hands.delete(side); },
    hold() {}, look() {}, update() {}, walkTo() {}, stop() {},
  };
  return {root, name:id, person, hands, staged:null, play() {}, head:v => person.joint('Head', v)};
}

const anchors = {table:[0, .78, .5], door:[0, 0, -.4], step:[0, .18, .3], bag:[.5, .56, .4], radio:[1, 1.1, 0], window:[0, 1.5, 1], board:[0, 1.2, -1]};
const set = {name:'test', floor:0, data:{anchors}, anchor:name => ({p:new T.Vector3(...anchors[name]), yaw:0})};
const who = node => [...new Set(stageFor(node).flatMap(b => b.people.map(p => castId(p.who))))];

test('every action word in the staging has a business', () => {
  const missing = new Set();
  for (const node of nodes) for (const beat of stageFor(node)) for (const p of beat.people) {
    for (const part of (p.do ?? '').split(/ then /).filter(Boolean)) if (!ruleFor(part)) missing.add(part);
  }
  assert.deepEqual([...missing], []);
});

test('every line of every scene can be acted, with hands at finite places', () => {
  for (const node of nodes) {
    const ids = who(node);
    if (!ids.length) continue;
    const actors = Object.fromEntries(ids.map((id, i) => [id, body(id, i * .9 - .5)]));
    for (let line = 0; line <= node.lines.length; line++) {
      const choosing = line === node.lines.length;
      try {
        direct(actors, node, Math.min(line, node.lines.length - 1), {choosing, set});
        // long enough for a 'then' to take its turn
        for (let i = 0; i < 40; i++) for (const a of Object.values(actors)) { a.staged?.look?.(a); a.staged?.after(.05); }
      } catch (error) {
        assert.fail(`${node.id} line ${line}: ${error.stack}`);
      }
      for (const a of Object.values(actors)) {
        assert.ok(a.root.position.toArray().every(Number.isFinite), `${node.id} line ${line}: ${a.name} stands nowhere`);
        for (const [side, t] of a.hands) {
          const bad = [t.position, t.along, t.palm].some(v => !v.toArray().every(Number.isFinite));
          assert.ok(!bad, `${node.id} line ${line}: ${a.name} ${side} hand`);
        }
      }
    }
  }
});

test('a person who is not there holds nothing', () => {
  const node = nodes.find(n => n.id === 'returns'), ids = who(node);
  const actors = Object.fromEntries(ids.map((id, i) => [id, body(id, i)]));
  direct(actors, node, 0, {set});
  for (const a of Object.values(actors)) a.root.visible = false;
  direct(actors, node, 1, {set});
  for (const a of Object.values(actors)) {
    assert.equal(a.hands.size, 0);
    assert.ok(a.root.children.every(o => !o.visible), `${a.name} left a prop showing`);
  }
});
