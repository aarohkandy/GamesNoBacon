import assert from 'node:assert/strict';
import test from 'node:test';
import { setFor, shotFor } from '../src/film/shots.js';
import { canStand, slide } from '../src/film/walk.js';
import { nodes } from '../src/story/index.js';

test('every line of the opening is staged on a set, never a black card', () => {
  const opening = ['returns','notebook','postage','wick','recording','sealed','wake','home','uniform','call','answer','quiet','static','passage'];
  for (const node of nodes.filter(n => opening.includes(n.id))) {
    node.lines.forEach((line, i) => {
      const art = line[2] || node.art;
      const set = setFor(node.id, art);
      assert.ok(set, node.id + ' line ' + i);
      assert.ok(shotFor({set, art, speaker:line[0], line:i}).kind);
    });
  }
  assert.equal(setFor('recording', 'memory'), 'memory');
  assert.equal(setFor('archive', 'vault'), null);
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
