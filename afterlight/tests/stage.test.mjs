import test from 'node:test';
import assert from 'node:assert/strict';
import { stage } from '../src/finale/stage.js';
import { isWorld } from '../src/worlds.js';
import { nodes } from '../src/story/index.js';

test('each instrument operates the actual three authored decisions', () => {
  const decisions = {
    manifold:['draw','garden','wheel'],
    broadcast:['red','green','black'],
    searchlight:['baths','bridge','nine'],
  };
  const sets = nodes.filter(node => isWorld(node.interaction)).map(node => node.interaction);
  assert.deepEqual(sets.sort(), ['lantern','harbor','vault','authority',...Object.keys(decisions)].sort());
  const desk = nodes.find(node => node.interaction === 'authority');
  assert.deepEqual(desk.choices.map(c => c.id), ['sign','refuse']);
  for (const [kind,ids] of Object.entries(decisions)) {
    const node = nodes.find(n => n.interaction === kind);
    assert.equal(node.chapter,5);
    assert.deepEqual(node.choices.map(c => c.id),ids);
    assert.equal(Boolean(node.seconds),false);
  }
});

test('set reflections follow camera motion and both layers close exactly once', () => {
  const calls = [];
  const build = stage(
    () => ({update:() => calls.push('reflect'),dispose:() => calls.push('remove set')}),
    () => ({update:() => calls.push('camera'),key:e => calls.push(e.key),setPaused:v => calls.push(v),
      dispose:() => calls.push('remove controls')}),
  );
  const act = build({},{});
  act.update(.01,.01);
  act.key({key:'Enter'});
  act.setPaused(true);
  act.dispose();
  act.dispose();
  assert.deepEqual(calls,['camera','reflect','Enter',true,'remove controls','remove set']);
});

test('construction failure and disposal failure still release the set', () => {
  let released = 0;
  const set = () => ({dispose() { released++; }});
  const fail = () => { throw new Error('instrument failed'); };
  assert.throws(() => stage(set,fail)({},{}),/instrument failed/);
  assert.throws(() => stage(set,() => ({dispose:fail}))({},{}).dispose(),/instrument failed/);
  assert.equal(released,2);
});
