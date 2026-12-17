import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { readLedger } from '../src/notes.js';
import { archiveBeat } from '../src/story/archive.js';
import { nodes } from '../src/story/index.js';
import { completedSummary, upgradeProgress } from '../src/story/progress.js';
import { dynamic } from '../src/ui.js';

const ferry = ['brass','turn','keep','deck','ours','band','signal','moor'];
const market = ['pull','phone','doubt','tunnel'];
const office = ['cost','ask','sign','board'];
const visits = {empty: [], living: ['register'], rent: ['count'], receipt: ['slips']};
const rescues = Object.entries(visits).flatMap(([document, steps]) =>
  ['sign', 'refuse'].map(key => ({document, key, path: [document, ...steps, 'cost', 'ask', key, 'board']})));
const stations = [
  ['engine', 'pump-entry', ['hands','ways','draw','names','pilot','ninety']],
  ['air', 'spire-entry', ['green','pilot','stairs','load']],
  ['water', 'ferry-entry', ['raft','go','nine','account','witness']],
];

function follow(game, ...choices) {
  for (const choice of choices) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(choice);
  }
  return game;
}

function atArchive() {
  return follow(new Game(nodes), ...ferry, 'clear', 'quay', ...market);
}

function reload(game) {
  return new Game(nodes, upgradeProgress(JSON.parse(JSON.stringify(game.serialize()))));
}

test('the vault decision sets the document immediately, and replaying before it clears the flag', () => {
  let game = atArchive();
  assert.equal(game.node.id, 'archive');
  assert.deepEqual(game.choices.map(c => c.id).sort(), Object.keys(visits).sort());
  const before = game.state;
  for (const choice of Object.keys(visits)) {
    while (game.line < game.node.lines.length) game.advance();
    assert.equal(Object.hasOwn(game.state.flags, 'archive'), false);
    game.choose(choice);
    assert.deepEqual(game.state.flags, {...before.flags, archive: choice});
    assert.deepEqual(game.state.bonds, before.bonds);
    game = reload(game);
    assert.equal(game.state.flags.archive, choice);
    game.replay('archive');
    assert.deepEqual(game.state, before);
  }
});

test('a version-one tunnel to office save reconstructs the empty-handed visit on reload and replay', () => {
  const path = [...ferry, ...market, ...office, 'engine'];
  const original = {version: 1, path, discoveries: [path], line: 0, endings: []};
  const game = new Game(nodes, upgradeProgress(original));
  const current = follow(atArchive(), 'empty', ...office, 'engine');
  assert.equal(game.node.id, 'pump-entry');
  assert.equal(game.state.flags.archive, 'empty');
  assert.deepEqual(game.state, current.state);
  assert.deepEqual(game.history, current.history);
  game.restart();
  game.replay('pump-entry');
  assert.equal(game.state.flags.archive, 'empty');
});

test('replaying a scene on the current route keeps the new document over the first discovery', () => {
  const game = follow(atArchive(), 'receipt', 'slips', ...office, 'engine', 'hands');
  game.replay('archive');
  follow(game, 'rent', 'count', ...office, 'engine', 'strap');
  const restored = reload(game);
  restored.replay('pump-entry');
  assert.equal(restored.state.flags.archive, 'rent');
  assert.equal(restored.history.find(step => step.id === 'archive').choice, 'rent');
});

function entryScript(game) {
  const spoken = [], narration = [];
  for (const [who, text] of game.node.lines) {
    const words = dynamic(text, game.state);
    assert.equal(typeof words, 'string');
    assert.ok(words.trim());
    if (who) spoken.push([who, words]);
    else narration.push(words);
  }
  const choices = game.choices.map(({id, label, to, timeout}) => [id, dynamic(label, game.state), to, Boolean(timeout)]);
  assert.ok(spoken.length && choices.length, game.node.id + ' lost its dialogue or decisions');
  return {spoken, choices, narration};
}

for (const [station, entry] of stations) {
  test(entry + ' remembers the key and all four visits without changing dialogue or decisions', () => {
    let baseline;
    const echoes = new Set();
    for (const {document, key, path} of rescues) {
      let game = follow(atArchive(), ...path, station);
      assert.equal(game.node.id, entry);
      assert.equal(game.state.flags.archive, document);
      assert.equal(game.state.flags.key, key === 'sign');
      const script = entryScript(game);
      const rescue = archiveBeat(entry, game.state);
      assert.ok(script.narration.includes(rescue));
      if (key === 'sign') assert.match(rescue, /key/);
      baseline ??= script;
      assert.deepEqual(script.spoken, baseline.spoken);
      assert.deepEqual(script.choices, baseline.choices);
      // Ignore typography and line breaks. The words themselves have to change.
      const words = rescue.toLowerCase().match(/\p{L}+/gu);
      assert.ok(words, 'missing narration for ' + document);
      echoes.add(words.join(' '));

      game = reload(game);
      assert.equal(game.state.flags.archive, document);
      assert.deepEqual(entryScript(game), script);
      game.restart();
      game.replay(entry);
      assert.equal(game.state.flags.archive, document);
      assert.deepEqual(entryScript(game), script);
    }
    assert.equal(echoes.size, 8);
  });
}

test('all 24 vault follow-ups lead the ledger only after the current ending is fully read', () => {
  const titles = {empty:'An unsigned release', living:'The duty tags', rent:'Nell’s envelope', receipt:'The pink copy'};
  const outcomes = new Set();
  for (const [station, entry, finale] of stations) {
    for (const {document, key, path} of rescues) {
      const game = follow(atArchive(), ...path, station);
      const expected = archiveBeat(entry, game.state, true);
      assert.notEqual(expected, archiveBeat(entry, game.state));
      const hidden = () => assert.ok(readLedger(game,nodes).records.every(row => row.text !== expected));
      hidden();
      follow(game, ...finale);
      assert.ok(game.node.ending);
      while (game.line < game.node.lines.length - 1) game.advance();
      hidden();
      game.advance();
      assert.ok(game.ended);
      const [first] = readLedger(game, nodes).records;
      assert.equal(first.title, document === 'empty' && key === 'sign' ? 'On my authority' : titles[document]);
      assert.equal(first.entry.id, game.node.id);
      assert.equal(first.text, expected);
      outcomes.add(first.text);
      assert.deepEqual(readLedger(reload(game), nodes).records[0], first);
      game.restart();
      game.replay(entry);
      assert.equal(game.state.flags.archive, document);
      hidden();
    }
  }
  assert.equal(outcomes.size, 24);
});

test('the bypass hearing honors the key and the chart remembers the last completed reading', () => {
  const game = follow(atArchive(), 'receipt', 'slips', 'cost', 'ask');
  const order = ['board', 'air', 'red', 'private', 'fitters', 'mine'];
  follow(game, 'sign', ...order);
  assert.equal(game.node.id, 'spire-voice');
  assert.equal(completedSummary(game, 'spire-voice'), null);
  while (!game.ended) game.advance();
  const hearing = readLedger(game, nodes).entries.at(-1).lines;
  assert.match(hearing[2][1], /key tag/);
  assert.match(hearing[2][1], /six fitters/);
  const signed = completedSummary(game, 'spire-voice');
  assert.match(signed, /evidence/);
  assert.doesNotMatch(signed, /arrest/);

  game.replay('authority');
  follow(game, 'refuse', ...order);
  const restored = reload(game);
  assert.equal(completedSummary(restored, 'spire-voice'), signed);
  while (!restored.ended) restored.advance();
  const arrest = readLedger(restored, nodes).entries.at(-1).lines;
  assert.match(arrest[2][1], /arrest/);
  assert.deepEqual(arrest.filter(([who]) => who), hearing.filter(([who]) => who));
  assert.match(completedSummary(reload(restored), 'spire-voice'), /arrest/);
  assert.deepEqual(restored.endings, ['spire-voice']);
});
