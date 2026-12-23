import test from 'node:test';
import assert from 'node:assert/strict';
import { nodes } from '../src/story/index.js';
import { people } from '../src/film/shots.js';
import { endings, framing, framings } from '../src/film/endings.js';
import { makeProp, kinds } from '../src/film/props.js';

const ends = nodes.filter(n => n.ending);
const sets = ['quay', 'deck', 'wheelhouse', 'memory', 'sump', 'office', 'vault', 'ward', 'heights', 'tower', 'market'];

test('81 rows, one for each ending node', () => {
  assert.equal(Object.keys(endings).length, 81);
  assert.deepEqual(Object.keys(endings).sort(), ends.map(n => n.id).sort());
});

test('every row is well formed', () => {
  for (const node of ends) {
    const e = endings[node.id], at = node.id;
    assert(sets.includes(e.set), at);
    assert(['night', 'first', 'day'].includes(e.light), at);
    assert(e.water >= 0 && e.water <= 1.2, at);
    assert(framings.includes(e.framing), at);
    assert(kinds.includes(e.prop.kind) && Number.isInteger(e.prop.color) && e.prop.count >= 1, at);
    assert(e.who.length >= 1 && e.who.length <= 3 && e.who.every(w => people.includes(w)), at);
    assert.equal(typeof e.teoAlive, 'boolean', at);
    if (!e.teoAlive) assert(!e.who.includes('teo'), at);
    assert.equal(e.framing === 'crane', ['dawn', 'warm'].includes(node.mood), `${at}: ${node.mood} / ${e.framing}`);
  }
});

test('no two endings share set, prop and framing', () => {
  const seen = new Map();
  for (const [id, e] of Object.entries(endings)) {
    const key = [e.set, e.prop.kind, e.framing].join(' ');
    assert(!seen.has(key), `${id} repeats ${seen.get(key)}: ${key}`);
    seen.set(key, id);
  }
});

test('every prop builds, stands on the floor and stays cheap', () => {
  for (const [id, { prop, framing: name }] of Object.entries(endings)) {
    const group = makeProp(prop.kind, prop.color, prop.count);
    let triangles = 0;
    for (const mesh of group.children) {
      const p = mesh.geometry.attributes.position;
      assert(p.array.every(Number.isFinite), id);
      triangles += p.count / 3;
    }
    assert(group.children.length >= 1 && group.children.length <= 6, id);
    assert(triangles > 0 && triangles < 90000, `${id}: ${triangles} triangles`);
    const low = Math.min(...group.children.map(m => (m.geometry.computeBoundingBox(), m.geometry.boundingBox.min.y)));
    assert(low > -.03, `${id} sinks to ${low}`);
    const f = framing(name, [1, 2, 3], group.userData.radius);
    assert([...f.from.p, ...f.from.at, ...f.to.p, ...f.to.at, f.fov, f.secs].every(Number.isFinite), id);
    if (name === 'crane') assert.equal(+(f.to.p[1] - f.from.p[1]).toFixed(6), 2, id);
    group.userData.dispose();
  }
});
