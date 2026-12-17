import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { mergeProgress } from '../src/story/merge.js';
import { nodes } from '../src/story/index.js';

const toPromise = [
  'brass', 'turn', 'listen', 'return', 'ours', 'band', 'signal', 'moor',
  'clear', 'quay', 'pull', 'phone', 'doubt', 'tunnel', 'empty', 'cost',
  'ask', 'sign', 'board', 'water', 'raft',
];
const toBeds = ['baths', 'lift', 'floor'];

function take(game, choices) {
  for (const id of choices) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(id);
  }
  return game;
}

function finish(game) {
  while (!game.ended) game.advance();
  return game;
}

function atPromise() {
  const game = take(new Game(nodes), toPromise);
  assert.equal(game.node.id, 'ferry-promise');
  return game;
}

function completeBeds(save, promise) {
  const game = new Game(nodes, save);
  take(game, [promise, ...toBeds]);
  finish(game);
  assert.equal(game.node.id, 'ferry-beds');
  return game;
}

test('a stale writer keeps its exact place while gaining the other tab’s discoveries and ending', () => {
  const base = atPromise().serialize();
  const local = new Game(nodes, base);
  take(local, ['go']);
  local.advance();
  const localSave = local.serialize();
  const incoming = completeBeds(base, 'return').serialize();
  const snapshots = structuredClone({ base, local: localSave, incoming });

  const merged = mergeProgress(base, localSave, incoming);
  assert.deepEqual({ base, local: localSave, incoming }, snapshots, 'merge mutated an input save');

  const restored = new Game(nodes, merged);
  assert.equal(restored.node.id, 'ferry-landings');
  assert.equal(restored.line, 1);
  assert.equal(restored.state.flags.ferryPromise, 'go');
  assert.deepEqual(restored.discoveries['ferry-promise'].sort(), ['go', 'return']);
  assert.deepEqual(restored.endings, ['ferry-beds']);
  assert.equal(restored.completedState('ferry-beds').flags.ferryPromise, 'return');
  restored.replay('ferry-beds');
  assert.equal(restored.state.flags.ferryPromise, 'return');
});

test('an incoming ending witness supersedes an unchanged, partially replayed local witness', () => {
  const baseGame = completeBeds(atPromise().serialize(), 'go');
  const base = baseGame.serialize();
  const local = new Game(nodes, base);
  local.replay('ferry-beds');
  local.advance();
  const incoming = new Game(nodes, base);
  incoming.replay('ferry-promise');
  take(incoming, ['return', ...toBeds]);
  finish(incoming);

  const restored = new Game(nodes, mergeProgress(base, local.serialize(), incoming.serialize()));
  assert.equal(restored.node.id, 'ferry-beds');
  assert.equal(restored.line, 1);
  assert.equal(restored.state.flags.ferryPromise, 'go');
  assert.equal(restored.completedState('ferry-beds').flags.ferryPromise, 'return');
  restored.replay('ferry-beds');
  assert.equal(restored.state.flags.ferryPromise, 'return');
});

test('an actively completed ending keeps the local witness during a same-ending conflict', () => {
  const base = completeBeds(atPromise().serialize(), 'go').serialize();
  const local = new Game(nodes, base);
  local.replay('ferry-beds');
  finish(local);
  const incoming = new Game(nodes, base);
  incoming.replay('ferry-promise');
  take(incoming, ['return', ...toBeds]);
  finish(incoming);

  const restored = new Game(nodes, mergeProgress(base, local.serialize(), incoming.serialize()));
  assert.equal(restored.node.id, 'ferry-beds');
  assert.equal(restored.ended, true);
  assert.equal(restored.state.flags.ferryPromise, 'go');
  assert.equal(restored.completedState('ferry-beds').flags.ferryPromise, 'go');
});

test('a newly completed local ending survives restart and repeated merges stay canonical', () => {
  const base = atPromise().serialize();
  const local = completeBeds(base, 'go');
  local.restart();
  const localSave = local.serialize();
  const incoming = completeBeds(base, 'return').serialize();

  const merged = mergeProgress(base, localSave, incoming);
  assert.deepEqual(mergeProgress(base, localSave, merged), merged);
  assert.equal(new Set(merged.discoveries.map(path => JSON.stringify(path))).size,
    merged.discoveries.length, 'merge retained duplicate discovery paths');

  const restored = new Game(nodes, merged);
  assert.equal(restored.node.id, 'returns');
  assert.equal(restored.line, 0);
  assert.equal(restored.completedState('ferry-beds').flags.ferryPromise, 'go');
  restored.replay('ferry-beds');
  assert.equal(restored.state.flags.ferryPromise, 'go');
  assert.deepEqual(restored.discoveries['ferry-promise'].sort(), ['go', 'return']);
});

test('independent fresh tabs retain both completed routes without a common save', () => {
  const local = completeBeds(atPromise().serialize(), 'go');
  const incoming = finish(take(new Game(nodes), [
    ...toPromise.slice(0, toPromise.indexOf('water')), 'air', 'green', 'pilot', 'stairs', 'load',
  ]));
  const merged = mergeProgress(null, local.serialize(), incoming.serialize());
  const restored = new Game(nodes, merged);
  assert.equal(restored.node.id, 'ferry-beds');
  assert.equal(restored.ended, true);
  assert.deepEqual(restored.endings.sort(), ['ferry-beds', 'spire-triage']);
  restored.replay('spire-triage');
  assert.deepEqual(restored.state, incoming.state);
  restored.replay('ferry-beds');
  assert.deepEqual(restored.state, local.state);
});

test('completing an existing ending with a different vault document updates its witness after restart', () => {
  const local = completeBeds(atPromise().serialize(), 'go');
  const base = local.serialize();
  local.replay('archive');
  take(local, ['rent', 'count', ...toPromise.slice(toPromise.indexOf('cost')), 'go', ...toBeds]);
  finish(local);
  local.restart();
  const restored = new Game(nodes, mergeProgress(base, local.serialize(), base));
  assert.equal(restored.completedState('ferry-beds').flags.archive, 'rent');
  restored.replay('ferry-beds');
  assert.equal(restored.state.flags.archive, 'rent');
});
