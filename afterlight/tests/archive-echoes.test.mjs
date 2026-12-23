import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { readLedger } from '../src/notes.js';
import { archiveBeat } from '../src/story/archive.js';
import { nodes } from '../src/story/index.js';
import { upgradeProgress } from '../src/story/progress.js';
import { dynamic } from '../src/ui.js';

const ferry = ['brass','turn','keep','deck','ours','band','signal','moor'];
const market = ['pull','phone','doubt','tunnel'];
const office = ['cost','ask','sign','board'];
const visits = {empty: [], living: ['register'], rent: ['count'], receipt: ['slips']};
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
  const spoken = [], echo = [];
  for (const [who, text] of game.node.lines) {
    const words = dynamic(text, game.state);
    assert.equal(typeof words, 'string');
    assert.ok(words.trim());
    assert.ok(who, game.node.id + ' is narrating');
    // the one line that depends on what she took from the shelves
    if (typeof text === 'function' && words === archiveBeat(game.node.id, game.state)) echo.push(words);
    else spoken.push([who, words]);
  }
  const choices = game.choices.map(({id, label, to, timeout}) => [id, dynamic(label, game.state), to, Boolean(timeout)]);
  assert.ok(spoken.length && choices.length, game.node.id + ' lost its dialogue or decisions');
  return {spoken, choices, echo};
}

for (const [station, entry] of stations) {
  test(entry + ' recalls four distinct visits without changing the other dialogue or available decisions', () => {
    let baseline;
    const echoes = new Set();
    for (const [choice, steps] of Object.entries(visits)) {
      let game = follow(atArchive(), choice, ...steps, ...office, station);
      assert.equal(game.node.id, entry);
      assert.equal(game.state.flags.archive, choice);
      const script = entryScript(game);
      assert.ok(script.echo.includes(archiveBeat(entry, game.state)));
      baseline ??= script;
      assert.deepEqual(script.spoken, baseline.spoken);
      assert.deepEqual(script.choices, baseline.choices);
      // Ignore typography and line breaks. The words themselves have to change.
      const words = script.echo.join(' ').toLowerCase().match(/\p{L}+/gu);
      assert.ok(words, 'missing echo for ' + choice);
      echoes.add(words.join(' '));

      game = reload(game);
      assert.equal(game.state.flags.archive, choice);
      assert.deepEqual(entryScript(game), script);
      game.restart();
      game.replay(entry);
      assert.equal(game.state.flags.archive, choice);
      assert.deepEqual(entryScript(game), script);
    }
    assert.equal(echoes.size, Object.keys(visits).length);
  });
}

test('all twelve vault follow-ups lead the ledger only after the current ending is fully read', () => {
  const titles = {empty:'An unsigned release', living:'The duty tags', rent:'Nell’s envelope', receipt:'The pink copy'};
  const outcomes = new Set();
  for (const [station, entry, finale] of stations) {
    for (const [choice, steps] of Object.entries(visits)) {
      const game = follow(atArchive(), choice, ...steps, ...office, station);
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
      assert.equal(first.title, titles[choice]);
      assert.equal(first.entry.id, game.node.id);
      assert.equal(first.text, expected);
      outcomes.add(first.text);
      assert.deepEqual(readLedger(reload(game), nodes).records[0], first);
      game.restart();
      game.replay(entry);
      assert.equal(game.state.flags.archive, choice);
      hidden();
    }
  }
  assert.equal(outcomes.size, 12);
});
