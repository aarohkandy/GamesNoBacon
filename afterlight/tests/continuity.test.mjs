import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { readShift } from '../src/notes.js';
import { nodes } from '../src/story/index.js';
import { completedSummary } from '../src/story/progress.js';
import { dynamic } from '../src/ui.js';

const ending = 'spire-office-hours';

function follow(game, ...choices) {
  for (const choice of choices) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(choice);
  }
  return game;
}

function tower() {
  return follow(new Game(nodes), 'brass', 'turn', 'keep', 'deck', 'ours', 'band', 'signal',
    'moor', 'clear', 'quay', 'pull', 'phone', 'doubt', 'tunnel', 'empty', 'name', 'ask',
    'sign', 'board', 'air');
}

function finish(game) {
  assert.equal(game.node.id, ending);
  while (!game.ended) game.advance();
  const lines = readShift(game, nodes).at(-1).lines;
  return {
    scene: lines.map(([, text]) => text).join(' '),
    recap: completedSummary(game, ending),
    queue: dynamic(game.node.lines[2][2],game.state),
  };
}

test('missing the broadcast deadline leaves Mara’s words with the families and skips the witness decision', () => {
  const game = follow(tower(), 'red', 'slip', 'office', 'confess-no');
  assert.ok(!game.history.some(entry => entry.id === 'spire-pledge'));
  const { scene, recap, queue } = finish(game);
  assert.equal(queue, 'ep-spire-returns');
  assert.doesNotMatch(recap, /unsigned|signed|tore off/);
  assert.match(recap, /microphone/);
  assert.match(scene, /Same desk\. Same hand\./);
  assert.match(scene, /three hundred families/);
  assert.match(scene, /sump/);
});

test('replaying the tower distinguishes tearing off the witness line from signing the flood order', () => {
  const game = follow(tower(), 'black', 'refuse', 'office', 'confess-no');
  const refused = finish(game);
  assert.equal(refused.queue, 'ep-spire-returns');
  assert.match(refused.scene, /witness line/);
  assert.match(refused.recap, /tore off/);
  assert.doesNotMatch(refused.scene, /Same desk/);

  game.replay('spire-pledge');
  follow(game, 'witness', 'office', 'confess-no');
  const restored = new Game(nodes, game.serialize());
  assert.equal(completedSummary(restored, ending), refused.recap);
  const signed = finish(restored);
  assert.equal(signed.queue, 'grief');
  assert.match(signed.scene, /joint order/);
  assert.match(signed.recap, /signed Ines’s flood order/);
  assert.equal(completedSummary(new Game(nodes, restored.serialize()), ending), signed.recap);
  assert.deepEqual(restored.endings, [ending]);
});
