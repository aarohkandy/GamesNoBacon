import test from 'node:test';
import assert from 'node:assert/strict';
import { nodes } from '../src/story/index.js';
import { Game } from '../src/engine.js';
import { prices, hintFor, costOf, consequence } from '../src/prices.js';
import { chapterForks } from '../src/chart.js';

const byId = new Map(nodes.map(node => [node.id, node]));
const views = new Set(['satchel','tuner','harbor','bell','vault','authority','stations','manifold','broadcast','searchlight']);

test('every price belongs to a choice the story still has', () => {
  for (const key of Object.keys(prices)) {
    const [scene, id] = key.split(':');
    assert.ok(byId.get(scene)?.choices.some(choice => choice.id === id), key);
  }
});

test('a choice made with the story buttons says what it costs', () => {
  for (const node of nodes) {
    const offered = node.choices.filter(choice => !choice.timeout);
    if (offered.length < 2 || views.has(node.interaction)) continue;
    for (const choice of offered) assert.ok(hintFor(node, choice), node.id + ':' + choice.id);
  }
});

test('the story’s own hint wins, and the camera is told whom to look at', () => {
  const rent = byId.get('rent');
  assert.equal(hintFor(rent, {id:'cost', hint:'Told by the story'}), 'Told by the story');
  assert.equal(costOf(rent, rent.choices.find(c => c.id === 'cost'), {flags:{}, bonds:{}}).on, 'ines');
  assert.match(consequence(rent, {id:'x', bond:{sil:-1}}), /Sil trusts you less/);
  assert.equal(consequence(rent, {id:'x'}), '');
});

test('a chapter’s end offers only forks that were offered, and names none of the scenes behind them', () => {
  const game = new Game(nodes);
  while (game.node.chapter === 1) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(game.choices.find(choice => !choice.timeout).id);
  }
  const known = id => Object.hasOwn(game.discoveries, id);
  const forks = chapterForks(nodes, game.history, 1, known);
  assert.ok(forks.length);
  for (const fork of forks) {
    assert.equal(byId.get(fork.id).chapter, 1);
    for (const other of fork.left) {
      assert.ok(other.why);
      for (const node of nodes) if (!known(node.id)) assert.ok(!other.why.includes(node.title), other.why);
    }
  }
});
