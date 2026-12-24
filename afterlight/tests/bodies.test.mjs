// What bodies do, over every picture of the story, acted on the real skeletons (tests/bodies-run.mjs):
// nobody in the plain idle, no hands clasped, no two people in one pose, no hand in a body, nobody frozen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './bodies-run.mjs';

// the script itself asks for empty hands here: the old man before he is given her lantern
const BY_SCRIPT = new Set(['idle returns:0 shot 0 old_man']);
// ('for apart.js' is not a fault of the acting: film.js keeps bodies apart with film/apart.js)
const KINDS = ['idle', 'clasped', 'same job', 'same pose', 'hand in a body', 'through the body', 'short', 'feet slide', 'frozen'];

test('every picture of the story: each person has something of their own to do', async () => {
  const { list, faults } = await run();
  assert.ok(list.length > 500, 'the story was walked');
  for (const kind of KINDS) {
    const found = faults.filter(f => f.kind === kind && !BY_SCRIPT.has(`${f.kind} ${f.key} ${f.who}`));
    assert.deepEqual(found.map(f => `${f.key} ${f.who}${f.job ? ' (' + f.job + ')' : ''}`), [], kind);
  }
});
