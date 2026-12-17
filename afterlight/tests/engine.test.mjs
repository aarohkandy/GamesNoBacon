import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { loadGame, saveGame, clearGame } from '../src/storage.js';

const nodes = [
  {
    id: 'returns', lines: [['', 'The light.'], ['Sil', 'Open it?']],
    choices: [
      { id: 'play', to: 'channel', set: { light: 'played' }, bond: { sil: 1, teo: -1 } },
      { id: 'seal', to: 'bridge', set: { light: 'sealed' }, bond: { teo: 1 } },
    ],
  },
  {
    id: 'bridge', lines: [['', 'Stairs.']],
    choices: [{ id: 'cross', to: 'channel', set: { key: true }, bond: { teo: 1 } }],
  },
  {
    id: 'channel', seconds: 10, lines: [['', s => s.flags.light]],
    choices: [
      { id: 'ask', when: s => s.bonds.sil > 0, to: 'dawn' },
      { id: 'use', when: s => s.flags.key, to: 'dawn', bond: { teo: -1 } },
      { id: 'wait', timeout: true, to: 'dusk', set: { late: true } },
    ],
  },
  { id: 'dawn', lines: [['Sil', 'Look.']], ending: true, choices: [] },
  { id: 'dusk', lines: [['', 'Dark.']], ending: true, choices: [] },
];

function read(game) {
  while (game.line < game.node.lines.length) game.advance();
}

function choose(game, id) {
  read(game);
  game.choose(id);
}

function restore(game) {
  return new Game(nodes, JSON.parse(JSON.stringify(game.serialize())));
}

test('starts in Returns, advances through lines, and applies a choice only at the fork', () => {
  const game = new Game(nodes);
  assert.equal(game.node.id, 'returns');
  assert.deepEqual(game.state, { flags: {}, bonds: { sil: 0, teo: 0, ines: 0 } });
  assert.deepEqual(game.discoveries, { returns: [] });
  assert.deepEqual(game.history, [{ id: 'returns', choice: null }]);
  assert.equal(game.line, 0);
  game.advance();
  assert.throws(() => game.choose('play'));
  assert.equal(restore(game).line, 1);
  game.advance();
  assert.throws(() => game.advance());
  assert.equal(game.line, 2);
  game.choose('play');
  assert.equal(game.line, 0);
  assert.deepEqual(game.history, [{ id: 'returns', choice: 'play' }, { id: 'channel', choice: null }]);
  assert.deepEqual(game.state, { flags: { light: 'played' }, bonds: { sil: 1, teo: -1, ines: 0 } });
  assert.deepEqual(game.choices.map(c => c.id), ['ask', 'wait']);
  read(game);
  const previous = game.serialize();
  assert.throws(() => game.choose('use'));
  assert.throws(() => game.choose('missing'));
  assert.deepEqual(game.serialize(), previous);
});

test('timed inaction is a real decision and endings count only once, after the final line', () => {
  let game = new Game(nodes);
  choose(game, 'play');
  choose(game, 'wait');
  assert.equal(game.ended, false);
  assert.deepEqual(game.endings, []);
  game = restore(game);
  assert.equal(game.state.flags.late, true);
  assert.deepEqual(game.discoveries, { returns: ['play'], channel: ['wait'], dusk: [] });
  read(game);
  assert.equal(game.ended, true);
  assert.deepEqual(game.endings, ['dusk']);
  assert.throws(() => game.choose('wait'));
  game = restore(game);
  assert.equal(game.ended, true);
  game.replay('dusk');
  assert.equal(game.ended, false);
  assert.equal(game.line, 0);
  read(game);
  assert.deepEqual(game.endings, ['dusk']);
});

test('replay uses current choices for a shared scene and first-visit choices off the current path', () => {
  let game = new Game(nodes);
  choose(game, 'play');
  choose(game, 'ask');
  read(game);
  game.restart();
  assert.equal(game.node.id, 'returns');
  assert.equal(game.line, 0);
  assert.deepEqual(game.state.flags, {});
  assert.deepEqual(game.endings, ['dawn']);
  assert.throws(() => game.replay('bridge'));
  choose(game, 'seal');
  choose(game, 'cross');
  assert.equal(game.state.bonds.teo, 2);
  choose(game, 'use');
  assert.equal(game.state.bonds.teo, 1);
  game = restore(game);
  game.replay('channel');
  assert.equal(game.line, 0);
  assert.deepEqual(game.state.flags, { light: 'sealed', key: true });
  assert.equal(game.state.bonds.teo, 2);
  assert.equal(game.history.at(-1).choice, null);
  choose(game, 'wait');
  read(game);
  game.restart();
  game = restore(game);
  game.replay('channel');
  assert.deepEqual(game.state.flags, { light: 'played' });
  assert.deepEqual(game.endings, ['dawn', 'dusk']);
  assert.deepEqual(game.discoveries, {
    returns: ['play', 'seal'], bridge: ['cross'], channel: ['ask', 'use', 'wait'], dawn: [], dusk: [],
  });
  game.replay('bridge');
  assert.equal(game.history.length, 2);
  assert.deepEqual(game.state.flags, { light: 'sealed' });
});

test('serialization is detached, deterministic and cannot restore inaccessible paths or endings', () => {
  const game = new Game(nodes);
  choose(game, 'play');
  choose(game, 'ask');
  read(game);
  const save = game.serialize();
  assert.deepEqual(restore(game).serialize(), save);
  for (const bad of [
    {}, false, 'bad', [], { ...save, version: 0 },
    { ...save, path: ['play', 'use'] }, { ...save, path: ['seal'] },
    { ...save, path: 'play' }, { ...save, line: -1 }, { ...save, line: 1.1 },
    { ...save, line: 2 }, { ...save, endings: [] }, { ...save, endings: ['dawn', 'dusk'] },
    { ...save, endings: ['returns'] }, { ...save, endings: ['dawn', 'dawn'] },
    { ...save, discoveries: [['play', 'use']] }, { ...save, discoveries: null },
  ]) assert.throws(() => new Game(nodes, bad), /save/i);
  save.path.reverse();
  save.discoveries[0].pop();
  save.endings.pop();
  assert.deepEqual(game.endings, ['dawn']);
  assert.equal(restore(game).node.id, 'dawn');
  assert.deepEqual(restore(game).discoveries, game.discoveries);
});

test('only the game save is cleared, malformed storage and write errors are explicit', t => {
  const store = new Map([['settings', 'preserved']]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: key => store.delete(key),
    },
  });
  assert.equal(loadGame(), null);
  const game = new Game(nodes);
  choose(game, 'seal');
  saveGame(game.serialize());
  assert.deepEqual(new Game(nodes, loadGame()).serialize(), game.serialize());
  const key = [...store.keys()].find(key => key !== 'settings');
  for (const raw of ['null', '{broken', '[]', 'false']) {
    store.set(key, raw);
    assert.throws(loadGame);
  }
  clearGame();
  assert.equal(loadGame(), null);
  assert.deepEqual([...store.entries()], [['settings', 'preserved']]);
  localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  assert.throws(() => saveGame(game.serialize()), /Quota/);
});

test('story state can only change through recorded decisions, including after restore and replay', () => {
  const game = new Game(nodes);
  const check = current => {
    const before = current.serialize();
    assert.throws(() => { current.state.flags.key = true; }, TypeError);
    assert.throws(() => { current.state.bonds.sil += 10; }, TypeError);
    assert.throws(() => { current.state.flags = { key: true }; }, TypeError);
    assert.deepEqual(current.serialize(), before);
  };
  check(game);
  choose(game, 'play');
  check(game);
  assert.deepEqual(game.choices.map(choice => choice.id), ['ask', 'wait']);
  const restored = restore(game);
  check(restored);
  choose(restored, 'ask');
  restored.replay('channel');
  check(restored);
  restored.restart();
  check(restored);
});

test('completed endings keep the last finished path across interrupted replays, restarts and reloads', () => {
  let game = new Game(nodes);
  choose(game, 'play');
  choose(game, 'ask');
  assert.equal(game.completedState('dawn'), null);
  assert.deepEqual(game.completedDecisions, {});
  game.restart();
  choose(game, 'seal');
  choose(game, 'cross');
  choose(game, 'use');
  read(game);
  const completed = game.serialize();
  assert.deepEqual(completed.endingPaths.dawn, ['seal','cross','use']);
  game.restart();
  choose(game, 'play');
  choose(game, 'ask');
  game = restore(game);
  assert.equal(game.ended, false);
  assert.equal(game.state.flags.light, 'played');
  assert.equal(game.completedState('dawn').flags.light, 'sealed');
  assert.deepEqual(game.completedDecisions.dawn, { id: 'channel', choice: 'use' });
  const saved = game.serialize();
  saved.endingPaths.dawn.reverse();
  game.completedDecisions.dawn.choice = 'wait';
  assert.throws(() => { game.completedState('dawn').flags.key = false; }, TypeError);
  assert.deepEqual(game.serialize().endingPaths,completed.endingPaths);
  assert.equal(game.completedDecisions.dawn.choice,'use');
  game.restart();
  game.replay('dawn');
  assert.equal(game.state.flags.light,'sealed');
  assert.equal(game.line,0);
  game.restart();
  choose(game,'play');
  choose(game,'ask');
  read(game);
  game = restore(game);
  assert.deepEqual(game.endings,['dawn']);
  assert.equal(game.completedState('dawn').flags.light,'played');
  assert.equal(game.completedDecisions.dawn.choice,'ask');
});

test('save restoration rejects contradictory, malformed and undiscovered ending witnesses', () => {
  const game = new Game(nodes);
  choose(game, 'play');
  choose(game, 'ask');
  read(game);
  const save = game.serialize();
  for (const endingPaths of [null, 'bad', [], {}, {other:['play','ask']}, {dawn:[]},
    {dawn:['seal','cross','use']}, {dawn:['play','use']}, {dawn:['play','wait']},
    {dawn:['play','ask'],dusk:['play','wait']}]) {
    assert.throws(() => new Game(nodes, {...save,endingPaths}), /save/i);
  }
  game.restart();
  choose(game,'seal');
  choose(game,'cross');
  choose(game,'use');
  read(game);
  const next = game.serialize();
  assert.throws(() => new Game(nodes,{...next,endingPaths:save.endingPaths}), /different completed path/i);
  delete next.endingPaths;
  const legacy = new Game(nodes,next);
  assert.equal(legacy.completedDecisions.dawn.choice,'use');
  legacy.restart();
  legacy.replay('dawn');
  assert.equal(legacy.state.flags.light,'sealed');
});
