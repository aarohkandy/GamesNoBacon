import test from 'node:test';
import assert from 'node:assert/strict';
import { beatAfter, pressure, knockAnswers } from '../src/film/beats.js';
import { nodes } from '../src/story/index.js';

test('every silence sits after a real line, and every ending holds four seconds', () => {
  const found = nodes.flatMap(n => n.lines.map((_, i) => beatAfter(n.id, i) && n.id).filter(Boolean));
  const endings = nodes.filter(n => n.ending);
  // eight scripted silences and the three the staging notes ask for: a key past the end of its scene would go missing here
  assert.equal(found.length, 11 + endings.length);
  for (const n of endings) assert.deepEqual(beatAfter(n.id, n.lines.length - 1), {seconds:4});
  assert.deepEqual(beatAfter('returns', 2), {seconds:3, knocks:3, flame:.2});
  assert.equal(beatAfter('returns', 1), null);
  assert.deepEqual(beatAfter('wick', 7), {seconds:3});
  assert.equal(beatAfter('nowhere', 0), null);
});

test('pressure builds, and the heart stays under three beats a second', () => {
  assert.deepEqual(pressure(0), {push:0, flame:1, heartbeatHz:0});
  assert.equal(pressure(.49).heartbeatHz, 0);
  assert.ok(pressure(.95).heartbeatHz > pressure(.5).heartbeatHz);
  assert.ok(pressure(1).heartbeatHz < 3);
  assert.ok(pressure(.95).flame < pressure(.5).flame && pressure(.95).push > pressure(.5).push);
  assert.deepEqual(pressure(7), pressure(1));
  assert.deepEqual(pressure(NaN), pressure(0));
});

test('Teo knocks back only if he lives and trusts you', () => {
  const state = teo => ({bonds:{teo}});
  assert.equal(knockAnswers(state(1), {teoAlive:true}), true);
  assert.equal(knockAnswers(state(0), {teoAlive:true}), false);
  assert.equal(knockAnswers(state(2), {teoAlive:false}), false);
  assert.equal(knockAnswers(state(2), undefined), false);
});
