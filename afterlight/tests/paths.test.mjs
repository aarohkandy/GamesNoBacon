import assert from 'node:assert/strict';
import test from 'node:test';
import { assertStaticDag, exploreStory } from './paths.mjs';

const choose = (id, to, extra) => ({ id, label: id, to, ...extra });
const node = (id, ...choices) => ({ id, choices });
const ending = id => ({ id, choices: [], ending: true });

test('archive choices and relationship changes remain independent at every shared scene', () => {
  const values = ['living', 'rent', 'receipt', 'empty'];
  const nodes = [
    node('returns', ...values.map(archive => choose(archive, 'bond', { set: { archive } }))),
    node('bond',
      choose('safe', 'shared', { bond: { sil: 1 } }),
      choose('risk', 'shared', { bond: { sil: -1 } })),
    node('shared', choose('cross', 'fork')),
    node('fork',
      choose('guided', 'safe', { label: 'Ask', when: s => s.bonds.sil > 0 }),
      choose('alone', 'risk', { label: 'Ask', when: s => s.bonds.sil < 0 }),
      choose('expired', 'risk', { timeout: true })),
    ending('safe'), ending('risk'),
  ];
  const stats = exploreStory(nodes);
  assert.equal(stats.visitedConfigurations, 1 + 4 + 8 + 8 + 4 + 8);
  assert.deepEqual([...stats.reachableNodes], nodes.map(n => n.id));
  assert.equal(stats.reachableChoices.size, 10);
  assert.ok(stats.reachableChoices.has('fork\0expired'));
  const expected = values.flatMap(value => [value+'/1', value+'/-1']);
  const combinations = states => states.map(s => s.flags.archive+'/'+s.bonds.sil);
  const shared = stats.statesByNode.get('shared');
  assert.deepEqual(combinations(shared), expected);
  assert.deepEqual(combinations(stats.statesByNode.get('fork')), expected);
  assert.equal(stats.statesByNode.get('risk').length, 8);
  for (const [i, state] of shared.entries()) {
    assert.strictEqual(state, stats.statesByNode.get('fork')[i], 'unchanged state was copied');
    assert.ok(Object.isFrozen(state) && Object.isFrozen(state.flags) && Object.isFrozen(state.bonds));
  }
  assert.strictEqual(shared[0].flags, shared[1].flags);
  assert.strictEqual(shared[0].bonds, shared[2].bonds);
});

test('equivalent updates in different property orders converge before predicates run', () => {
  let evaluations = 0;
  const stats = exploreStory([
    node('returns',
      choose('a', 'one', { set: { key: true, archive: 'receipt' }, bond: { teo: 1, sil: -1 } }),
      choose('b', 'two', { set: { archive: 'receipt', key: true }, bond: { sil: -1, teo: 1 } })),
    node('one', choose('use', 'shared')),
    node('two', choose('save', 'shared', { set: { key: true }, bond: { sil: 0 } })),
    node('shared', choose('end', 'dawn', { when: () => { evaluations++; return true; } })),
    ending('dawn'),
  ]);
  assert.equal(evaluations, 1);
  assert.equal(stats.visitedConfigurations, 5);
  assert.strictEqual(stats.statesByNode.get('one')[0], stats.statesByNode.get('two')[0]);
  assert.deepEqual(stats.pathsByEnding.get('dawn').map(step => step.choice), ['a', 'use', 'end']);
  assert.equal(stats.reachableChoices.size, 5);
  assert.equal(stats.statesByNode.get('returns')[0].flags.key, undefined);
});

test('witnesses stay shortest and use the state that enabled the final edge', () => {
  const nodes = [
    node('start', choose('detour', 'delay'), choose('first', 'fork'), choose('key', 'fork', { set: { key: true } })),
    node('delay', choose('wait', 'fork')),
    node('fork', choose('always', 'open'), choose('unlock', 'secret', { when: s => s.flags.key })),
    ending('open'), ending('secret'),
  ];
  const {pathsByEnding, statesByNode, byId} = exploreStory(nodes, 'start');
  assert.equal(statesByNode.get('fork').length, 2);
  assert.equal(statesByNode.get('open').length, 2);
  assert.strictEqual(byId.get('start'), nodes[0]);
  assert.deepEqual(pathsByEnding.get('open'), [
    {choice: 'first', from: 'start', to: 'fork'}, {choice: 'always', from: 'fork', to: 'open'},
  ]);
  assert.deepEqual(pathsByEnding.get('secret'), [
    {choice: 'key', from: 'start', to: 'fork'}, {choice: 'unlock', from: 'fork', to: 'secret'},
  ]);
  assert.deepEqual(exploreStory([ending('returns')]).pathsByEnding.get('returns'), []);
});

test('state keys do not combine absent, falsy or differently typed flags', () => {
  const cases = [{}, { a: 0 }, { a: false }, { a: '0' }, { a: null }, { a: '' }];
  const result = exploreStory([
    node('returns', ...cases.map((set, i) => choose('c'+i, 'e', { set }))),
    ending('e'),
  ]);
  assert.deepEqual(result.statesByNode.get('e').map(s => s.flags), cases);
});

test('growth guard counts unique configurations, with a hard stop during admission', () => {
  const nodes = [
    node('returns', choose('first', 'e'), choose('same', 'e'), choose('other', 'e', { set: { a: true } })),
    ending('e'),
  ];
  assert.equal(exploreStory(nodes, 'returns', 3).visitedConfigurations, 3);
  assert.throws(() => exploreStory(nodes, 'returns', 2), /exceeded 2 reachable configurations/);
  assert.throws(() => exploreStory([ending('returns'), ending('returns')]), /unique/);
  assert.throws(() => exploreStory([]), /missing start/);
  assert.throws(() => exploreStory([node('returns', choose('missing', 'nowhere'))]), /missing node/);
  assert.throws(() => assertStaticDag([node('returns', choose('again','returns'))]), /story cycle/);
  assert.throws(() => exploreStory([node('returns', choose('again','returns'))]), /story cycle/);
});

test('an available duplicate label or state-dependent dead end still fails', () => {
  assert.throws(() => exploreStory([
    node('returns', choose('a', 'e'), choose('b', 'e', { label: 'a' })), ending('e'),
  ]), /duplicate label a/);
  assert.throws(() => exploreStory([
    node('returns', choose('with', 'fork', { set: { key: true } }), choose('without', 'fork')),
    node('fork', choose('lock', 'e', { when: s => s.flags.key })), ending('e'),
  ]), /fork has no available choices/);
});
