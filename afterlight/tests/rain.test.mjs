// No rain indoors, from any camera: the rule the shaders are generated from (film/sets/dry.js), tried on every
// hand-set camera place, a grid of places a computed camera can take, and drops all along every line of sight.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { DRY, dropShown, dryGLSL } from '../src/film/sets/dry.js';
import * as moves from '../src/film/moves.js';

const SETS = new URL('../src/film/sets/', import.meta.url);
const source = file => readFileSync(new URL(file, SETS), 'utf8');

// where people can be in a walled room: its walk ground and its furthest anchors, at sitting to standing height
const PEOPLE = {
  wheelhouse: {x: [-1.3, -.85, 0, 1.05, 1.25], z: [-1, -.55, .1, .45, 1.2, 1.45], y: [.8, 1.2, 1.75]},
  tower: {x: [-2.6, -1.3, 0, 1.3, 2.6], z: [-2.6, -1.3, 0, 1.3, 2.6], y: [.8, 1.2, 1.75]},
  memory: {x: [-2, -1, 0, 1, 2.05], z: [-3, -.4, 1, 2.5], y: [.8, 1.2, 1.75]},
};

// hand-set cameras: every `p` anywhere in moves.js
function placesIn(thing, out = [], seen = new Set()) {
  if (!thing || typeof thing !== 'object' || seen.has(thing)) return out;
  seen.add(thing);
  if (Array.isArray(thing.p) && thing.p.length === 3) out.push(thing.p);
  for (const value of Object.values(thing)) placesIn(value, out, seen);
  return out;
}
const handSet = placesIn({...moves});
// computed cameras stand somewhere round their people: a grid wider than the rooms, inside and out
const grid = [];
for (const x of [-7, -4, -2, -1, 0, 1, 2, 4, 7]) for (const y of [.5, 1.2, 1.7, 2.3, 4, 7]) for (const z of [-7, -4, -2, -1, 0, 1, 2, 4, 7]) grid.push([x, y, z]);

test('there are hand-set camera places to try', () => assert.ok(handSet.length > 40, `${handSet.length}`));

for (const [name, people] of Object.entries(PEOPLE)) {
  test(`${name}: no drop between any camera and a person indoors`, () => {
    const dry = DRY[name];
    assert.ok(dry.room, name + ' is a walled room');
    let tried = 0;
    for (const eye of [...grid, ...handSet]) for (const x of people.x) for (const y of people.y) for (const z of people.z) {
      const to = [x - eye[0], y - eye[1], z - eye[2]], far = Math.hypot(...to);
      // drops fade out nearer than 45 cm to the lens (createRain)
      for (let d = .45; d < far - .2; d += far / 14) {
        const at = eye.map((v, i) => v + to[i] * d / far);
        // the longest streak there is, covering this spot with its foot, its middle or its head
        for (const up of [0, .35, .8]) {
          tried++;
          if (dropShown(dry, [at[0], at[1] - up, at[2]], eye, .8)) assert.fail(`${name}: drop at ${at.map(v => v.toFixed(2))} (${up} up its streak) seen from ${eye}`);
        }
      }
    }
    assert.ok(tried > 1e5);
  });
}

test('rain still falls outside the windows', () => {
  assert.ok(dropShown(DRY.wheelhouse, [0, 1.4, -8], [0, 1.6, .5]), 'ahead of the wheelhouse, seen from in it');
  assert.ok(dropShown(DRY.wheelhouse, [5, 1.4, 0], [0, 1.6, .5]), 'to starboard');
  assert.ok(dropShown(DRY.wheelhouse, [4, 1.4, -4], [1, 1.7, -4]), 'beside it, seen from outside');
  assert.ok(dropShown(DRY.memory, [2.9, 2, -9], [0, 1.5, 1]), 'the street beyond the gate room');
  assert.ok(dropShown(DRY.tower, [0, 2, -9], [0, 2, 1]), 'beyond the tower glass');
});

test('nothing falls under a roof', () => {
  for (const [name, {boxes, room}] of Object.entries(DRY)) {
    if (room) continue;
    for (const b of boxes) {
      const mid = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2);
      assert.ok(!dropShown(DRY[name], mid, [0, 1.6, 0], .8), name);
      assert.ok(!dropShown(DRY[name], [mid[0], b[1] - .5, mid[2]], [0, 1.6, 0], .8), name + ': a streak reaching up into it');
    }
  }
});

test('every set with rain says where it may not fall, or is under the open sky', () => {
  const open = ['quay.js', 'lane.js', 'stairs.js', 'heights.js', 'bay.js'];
  for (const file of readdirSync(SETS).filter(f => f.endsWith('.js') && f !== 'lib.js')) {
    for (const [call] of source(file).matchAll(/create(?:Rain|Splashes)\(kit,.*$/gm)) {
      // the deck's splashes lie forward of its house
      if (open.includes(file) || file === 'deck.js' && call.startsWith('createSplashes')) continue;
      assert.match(call, /dry: DRY\.\w+/, `${file}: ${call}`);
    }
  }
  // the rooms with no weather in them at all
  for (const file of ['office.js', 'vault.js', 'baths.js', 'kitchen.js', 'sump.js']) assert.doesNotMatch(source(file), /createRain|createSplashes/, file);
  // nor rings on their standing water
  assert.match(source('sump.js'), /createWater\(kit, \{.*rain: 0/);
  assert.match(source('memory.js'), /createWater\(kit, \{.*rain: 0/);
  // and the shaders are made from the same boxes
  assert.match(source('lib.js'), /replace\('__DRY__', dryGLSL\(dry\)\)/);
  assert.match(dryGLSL(DRY.wheelhouse), /leave > 1\./);
});
