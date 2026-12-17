import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { artURL } from '../src/ui.js';
import { Game } from '../src/engine.js';
import { nodes, summaries, epilogues } from '../src/story/index.js';
import { assertStaticDag, exploreStory, routeOf } from './paths.mjs';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const allowedMoods = new Set([
  'title', 'rain', 'warm', 'machine', 'tension', 'storm', 'hush', 'dawn', 'grief',
]);
assertStaticDag(nodes);
const graph = exploreStory(nodes);

function choicesFor(node, state) {
  return node.choices.filter((choice) => !choice.when || choice.when(state));
}

function dynamicValues(node, state) {
  const values = [typeof node.art === 'function' ? node.art(state) : node.art];
  for (const line of node.lines) {
    if (line[2]) values.push(typeof line[2] === 'function' ? line[2](state) : line[2]);
  }
  return values;
}

function summaryFor(endingId, state) {
  const summary = summaries[endingId];
  return typeof summary === 'function' ? summary(state) : summary;
}

async function findArtFile(key) {
  const file = path.resolve(projectRoot, artURL(key));
  try { await access(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  return file;
}

test('each completed ending has an authored final shot in the shipped art directory', async () => {
  const ends = nodes.filter(n => n.ending);
  assert.deepEqual(Object.keys(epilogues).sort(),ends.map(n => n.id).sort());
  assert.ok(new Set(Object.values(epilogues)).size >= 47);
  for (const node of ends) {
    assert.equal(node.epilogue,epilogues[node.id]);
    assert.ok(await findArtFile(node.epilogue),node.id);
  }
});

test('each ending with its own film still uses it for the final shot', async () => {
  for (const node of nodes.filter(node => node.ending)) {
    const shot = 'ep-' + node.id;
    if (await findArtFile(shot)) assert.equal(node.epilogue, shot, node.id);
  }
});

function walkGame(choicePath) {
  const game = new Game(nodes);
  for (const step of choicePath) {
    assert.equal(game.node.id, step.from, `path diverged before ${step.choice}`);
    while (game.line < game.node.lines.length) game.advance();
    assert.ok(
      game.choices.some((choice) => choice.id === step.choice),
      `${step.from}/${step.choice} unavailable in Game`,
    );
    game.choose(step.choice);
    assert.equal(game.node.id, step.to, `${step.from}/${step.choice} reached wrong node`);
  }
  while (game.node.ending && game.line < game.node.lines.length) game.advance();
  return game;
}

test('story graph is structurally valid, acyclic and completely reachable', () => {
  assert.equal(graph.reachableNodes.size, nodes.length, [
    'unreachable nodes:',
    ...nodes.filter((node) => !graph.reachableNodes.has(node.id)).map((node) => node.id),
  ].join(' '));

  for (const node of nodes) {
    assert.match(node.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${node.id} has an unsafe ID`);
    assert.ok(Number.isInteger(node.chapter) && node.chapter >= 1 && node.chapter <= 7, node.id);
    assert.equal(typeof node.title, 'string', `${node.id} title`);
    assert.ok(node.title.trim(), `${node.id} has no title`);
    assert.equal(typeof node.place, 'string', `${node.id} place`);
    assert.match(node.time, /^\d\d:\d\d$/, `${node.id} time`);
    assert.ok(allowedMoods.has(node.mood), `${node.id} uses unknown mood ${node.mood}`);
    assert.ok(Array.isArray(node.lines) && node.lines.length > 0, `${node.id} has no lines`);
    assert.ok(Array.isArray(node.choices), `${node.id} has no choices array`);
    assert.equal(new Set(node.choices.map((choice) => choice.id)).size, node.choices.length,
      `${node.id} has duplicate choice IDs`);
    if (node.ending) {
      assert.equal(node.chapter, 7, `${node.id} ending must be chapter 7`);
      assert.equal(node.choices.length, 0, `${node.id} ending must be terminal`);
    } else {
      assert.ok(node.choices.length > 0, `${node.id} must offer a choice`);
    }

    const timeoutChoices = node.choices.filter((choice) => choice.timeout);
    if (node.seconds != null) {
      assert.ok(Number.isFinite(node.seconds) && node.seconds > 0, `${node.id} invalid timer`);
      assert.equal(timeoutChoices.length, 1, `${node.id} timed scene needs one timeout`);
    } else {
      assert.equal(timeoutChoices.length, 0, `${node.id} has timeout without seconds`);
    }

    for (const [index, line] of node.lines.entries()) {
      assert.ok(Array.isArray(line) && line.length >= 2 && line.length <= 3,
        `${node.id} line ${index} malformed`);
      assert.equal(typeof line[0], 'string', `${node.id} line ${index} speaker`);
      assert.ok(['string', 'function'].includes(typeof line[1]), `${node.id} line ${index} text`);
      if (line[2] != null) {
        assert.ok(['string', 'function'].includes(typeof line[2]), `${node.id} line ${index} art`);
      }
    }

    for (const choice of node.choices) {
      assert.match(choice.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${node.id}/${choice.id}`);
      assert.equal(typeof choice.label, 'string', `${node.id}/${choice.id} label`);
      assert.ok(choice.label.length > 0 && choice.label.length <= 40,
        `${node.id}/${choice.id} label length`);
      if (choice.hint != null) {
        assert.equal(typeof choice.hint, 'string', `${node.id}/${choice.id} hint`);
        assert.ok(choice.hint.length <= 60, `${node.id}/${choice.id} hint length`);
      }
      assert.equal(typeof choice.to, 'string', `${node.id}/${choice.id} destination`);
      assert.ok(graph.byId.has(choice.to), `${node.id}/${choice.id} -> missing ${choice.to}`);
      assert.ok(!choice.set || Object.values(choice.set).every((value) => typeof value !== 'function'),
        `${node.id}/${choice.id} has dynamic set`);
      assert.ok(!choice.bond || Object.values(choice.bond).every(Number.isFinite),
        `${node.id}/${choice.id} has invalid bond change`);
      assert.ok(graph.reachableChoices.has(`${node.id}\u0000${choice.id}`),
        `${node.id}/${choice.id} is a dead choice`);
    }
  }
});

test('all reachable prose and art resolve for every state', async () => {
  const usedArt = new Set();
  for (const [nodeId, states] of graph.statesByNode) {
    const node = graph.byId.get(nodeId);
    for (const state of states) {
      for (const [index, line] of node.lines.entries()) {
        const text = typeof line[1] === 'function' ? line[1](state) : line[1];
        assert.equal(typeof text, 'string', `${node.id} line ${index} did not resolve to text`);
        assert.ok(text.trim(), `${node.id} line ${index} resolved empty`);
      }
      for (const art of dynamicValues(node, state)) {
        assert.equal(typeof art, 'string', `${node.id} art did not resolve to a key`);
        assert.match(art, /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
          `${node.id} uses unsafe art key ${art}`);
        usedArt.add(art);
      }
    }
  }

  const missing = [];
  for (const key of usedArt) {
    if (!await findArtFile(key)) missing.push(key);
  }
  assert.deepEqual(missing, [], `missing art files: ${missing.join(', ')}`);
});

test('the finale has at least 81 distinct authored, reachable outcomes', () => {
  const endings = nodes.filter((node) => node.ending);
  assert.ok(endings.length >= 81, `expected at least 81 endings, found ${endings.length}`);
  assert.equal(graph.pathsByEnding.size, endings.length, 'every authored ending must be reachable');
  assert.equal(new Set(endings.map((node) => node.title.trim().toLowerCase())).size, endings.length,
    'ending titles must be unique');

  const prose = endings.map((node) => node.lines
    .map((line) => typeof line[1] === 'string' ? line[1] : String(line[1]))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase());
  assert.equal(new Set(prose).size, prose.length, 'ending prose must be distinct');

  for (const route of ['pump', 'spire', 'ferry']) {
    const routeEndings = endings.filter((node) => routeOf(node.id) === route);
    assert.ok(routeEndings.length >= 27, `${route} needs 27 endings, found ${routeEndings.length}`);
    assert.ok(graph.reachableNodes.has(`${route}-entry`), `${route} entry is unreachable`);
    for (const ending of routeEndings) {
      const path = graph.pathsByEnding.get(ending.id);
      assert.ok(path.some((step) => step.to === `${route}-entry`),
        `${ending.id} bypasses ${route}-entry`);
    }
  }
});

test('every ending has one distinct, state-aware summary', () => {
  const endings = nodes.filter((node) => node.ending);
  const endingIds = endings.map((node) => node.id).sort();
  assert.equal(endingIds.length, 81, 'the integrated finale should have exactly 81 endings');
  assert.deepEqual(Object.keys(summaries).sort(), endingIds,
    'summary IDs must match ending IDs exactly');

  const ownerByText = new Map();
  for (const ending of endings) {
    const states = graph.statesByNode.get(ending.id) ?? [];
    assert.ok(states.length > 0, `${ending.id} has no reachable summary state`);
    const variants = new Set();
    for (const state of states) {
      const resolved = summaryFor(ending.id, state);
      assert.equal(typeof resolved, 'string', `${ending.id} summary did not resolve to text`);
      const text = resolved.trim();
      assert.ok(text.length >= 60, `${ending.id} summary is too short (${text.length})`);
      assert.ok(text.length <= 210, `${ending.id} summary is too long (${text.length})`);
      variants.add(text);

      const normalized = text.replace(/\s+/g, ' ').toLowerCase();
      const previous = ownerByText.get(normalized);
      assert.ok(!previous || previous === ending.id,
        `${ending.id} duplicates the summary for ${previous}`);
      ownerByText.set(normalized, ending.id);
    }
    if (typeof summaries[ending.id] === 'function') {
      assert.ok(variants.size >= 2,
        `${ending.id} has a dynamic summary without reachable state variants`);
    }
  }
});

test('each finale route receives every independent shared story state', () => {
  const variants = [
    ['light', (state) => state.flags.light, new Set(['played', 'sealed'])],
    ['ledger', (state) => Boolean(state.flags.ledger), new Set([false, true])],
    ['fleet', (state) => Boolean(state.flags.fleet), new Set([false, true])],
    ['evacuated', (state) => Boolean(state.flags.evacuated), new Set([false, true])],
    ['key', (state) => Boolean(state.flags.key), new Set([false, true])],
    ['teo trust', (state) => state.bonds.teo >= 1, new Set([false, true])],
    ['sil trust', (state) => state.bonds.sil >= 1, new Set([false, true])],
    ['ines trust', (state) => state.bonds.ines >= 1, new Set([false, true])],
  ];

  for (const route of ['pump', 'spire', 'ferry']) {
    const states = graph.statesByNode.get(`${route}-entry`) ?? [];
    assert.ok(states.length > 0, `${route} has no entry states`);
    for (const [name, read, expected] of variants) {
      const actual = new Set(states.map(read));
      assert.deepEqual(actual, expected, `${route} entry cannot vary ${name}`);
    }
  }
});

test('each branch is observably different in every state where choices coexist', () => {
  for (const [nodeId, states] of graph.statesByNode) {
    const node = graph.byId.get(nodeId);
    for (const state of states) {
      const signatures = new Set();
      for (const choice of choicesFor(node, state)) {
        const signature = JSON.stringify({
          bond: choice.bond ?? {},
          set: choice.set ?? {},
          timeout: Boolean(choice.timeout),
          to: choice.to,
        });
        assert.ok(!signatures.has(signature),
          `${node.id} has indistinguishable available branch ${choice.id}`);
        signatures.add(signature);
      }
    }
  }
});

test('every sampled ending path plays through the real engine and restores exactly', () => {
  for (const [endingId, pathToEnding] of graph.pathsByEnding) {
    const game = walkGame(pathToEnding);
    assert.equal(game.node.id, endingId);
    assert.equal(game.ended, true, `${endingId} should mark the run ended`);
    assert.ok(game.endings.includes(endingId), `${endingId} should be recorded`);
    const chosenSummary = summaryFor(endingId, game.state);
    assert.equal(typeof chosenSummary, 'string', `${endingId} has no summary for its final state`);

    const restored = new Game(nodes, game.serialize());
    assert.equal(restored.node.id, endingId, `${endingId} save restored wrong node`);
    assert.deepEqual(restored.state, game.state, `${endingId} state changed on restore`);
    assert.deepEqual(restored.history, game.history, `${endingId} history changed on restore`);
    assert.deepEqual(restored.discoveries, game.discoveries,
      `${endingId} discoveries changed on restore`);
    assert.deepEqual(restored.endings, game.endings, `${endingId} endings changed on restore`);
    assert.equal(summaryFor(endingId, restored.state), chosenSummary,
      `${endingId} summary changed when its final state was restored`);
  }
});

test('replay and restart preserve discoveries while restoring a playable timeline', () => {
  const longest = [...graph.pathsByEnding.values()].sort((a, b) => b.length - a.length)[0];
  assert.ok(longest?.length >= 3, 'story needs a replayable path');
  const game = walkGame(longest);
  const discoveries = structuredClone(game.discoveries);
  const target = game.history[Math.floor(game.history.length / 2)].id;

  game.replay(target);
  assert.equal(game.node.id, target);
  assert.equal(game.line, 0);
  assert.equal(game.ended, false);
  assert.deepEqual(game.discoveries, discoveries);

  game.restart();
  assert.equal(game.node.id, 'returns');
  assert.equal(game.line, 0);
  assert.equal(game.ended, false);
  assert.deepEqual(game.discoveries, discoveries);
});

test('graph exploration stays bounded and includes every timed failure path', () => {
  assert.ok(graph.visitedConfigurations < 500_000,
    `state graph exploded to ${graph.visitedConfigurations} configurations`);
  const timedChoices = nodes.flatMap((node) => node.choices
    .filter((choice) => choice.timeout)
    .map((choice) => `${node.id}\u0000${choice.id}`));
  for (const key of timedChoices) {
    assert.ok(graph.reachableChoices.has(key), `unreachable timeout ${key.replace('\u0000', '/')}`);
  }
});
