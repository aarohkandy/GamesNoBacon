import assert from 'node:assert/strict';
import test from 'node:test';
import { castFor, daylight, setFor, shotFor, tide } from '../src/film/shots.js';
import { canStand, slide } from '../src/film/walk.js';
import { nodes } from '../src/story/index.js';

const sets = ['quay','deck','wheelhouse','memory','sump','office','vault','ward','heights','tower','market','bay'];
// An art that depends on the save (a found document) is tried with each thing it can be.
const artsOf = (node, line) => {
  const art = line[2] || node.art;
  if (typeof art !== 'function') return [art];
  const out = [];
  for (const id of ['seam','listen','compare','fold','lantern','ferry','pump','spire','oda','ines','ledger','key']) {
    try { out.push(art({flags:{archive:id, document:id}, bonds:{teo:1, sil:1, ines:1}})); } catch { /* not a state this one knows */ }
  }
  return out.length ? out : [node.art];
};

test('every scene, every line and every ending has a room, a cast and a setup, never a black card', () => {
  const count = {};
  const bump = (set, ending) => { count[set] ??= [0, 0]; count[set][0]++; if (ending) count[set][1]++; };
  for (const node of nodes) {
    bump(setFor(node, node.art), node.ending);
    const speakers = node.lines.map(l => l[0]);
    node.lines.forEach((line, i) => {
      for (const art of [...artsOf(node, line), ...(node.epilogue ? [node.epilogue] : [])]) {
        const set = setFor(node, art);
        assert.ok(sets.includes(set), node.id + ' ' + i + ' ' + art + ' ' + set);
        const cast = castFor(set, art, speakers);
        assert.ok(cast.length >= 1 && cast.length <= 3, node.id + ' ' + cast);
        for (const choosing of [false, true]) {
          const shot = shotFor({set, art, speaker:line[0], line:i, cast, choosing});
          assert.ok(shot.kind, node.id);
          if (shot.kind !== 'insert') assert.ok(cast.includes(shot.on), node.id + ' ' + i + ' looks at ' + shot.on);
        }
      }
    });
  }
  console.log('scenes [endings] per set', Object.entries(count).map(([k, [n, e]]) => `${k} ${n}[${e}]`).join(', '));
  console.log('on the quay:', nodes.filter(n => setFor(n, n.art) === 'quay').map(n => n.id + ' (' + n.place + ')').join(', '));
  assert.equal(setFor({id:'recording', place:'Low Bell · nine years ago'}, 'mara'), 'memory');
  assert.equal(setFor({id:'x', place:'Signal tower'}, 'teo-phone'), 'sump');
  assert.equal(setFor({id:'x', place:'Works · service landing'}, 'mara-phone'), 'sump');
});

test('the light and the water follow the clock', () => {
  assert.deepEqual(['01:06', '04:29', '04:30', '06:30', '06:31', 'later'].map(daylight), ['night','night','first','first','day','day']);
  assert.deepEqual(['01:00', '01:35', '02:00', '09:00'].map(t => Math.round(tide(t) * 10) / 10), [0, .3, .9, .9]);
});

test('the camera does not repeat a setup while one person keeps talking', () => {
  let prev = '';
  for (let line = 0; line < 6; line++) {
    const shot = shotFor({set:'deck', art:'sil', speaker:'Sil', line, prev});
    assert.notEqual(shot.key, prev);
    prev = shot.key;
  }
});

test('walking stays on the quay and slides along what it meets', () => {
  const walk = {polygon:[[-2,-2],[2,-2],[2,2],[-2,2]], blocks:[{x:0, z:0, r:.5}]};
  assert.equal(canStand(walk, -1.5, 0), true);
  assert.equal(canStand(walk, 2.5, 0), false);
  assert.equal(canStand(walk, .6, 0), false);
  assert.deepEqual(slide(walk, 1.9, 0, .5, .5), [1.9, .5]);
});
