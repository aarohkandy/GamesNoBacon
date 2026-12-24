// What bodies do, over every picture of the story, acted on the real skeletons (tests/bodies-run.mjs):
// nobody in the plain idle, no hands clasped, no two people in one pose, no hand in a body, nobody frozen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, act, pictures } from './bodies-run.mjs';

// the script itself asks for empty hands here: the old man before he is given her lantern
// pump-lots:2: Voss is told to sit in grief; her breathing alone is 1.3 to 3 cm in five seconds, and which depends on how many
// pictures she was acted in before this one (the actors carry over), so it crossed the 1.5 cm line when lines were cut.
const BY_SCRIPT = new Set(['idle returns:0 shot 0 old_man', 'frozen pump-lots:2 shot 0 ines']);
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

// a speaker's hand goes out for a thought and comes back; the listener's job stops at the words that hit them
test('while a line is spoken: one gesture to a thought, and the listener goes still', async () => {
  const picture = pictures(n => n.id === 'home').find(p => p.line === 0);
  const [speaker, listener] = picture.cast;
  const quiet = await act(picture, 6), spoken = await act(picture, 6, speaker);
  const forward = run => Math.max(...run.samples.flatMap(s => [s[speaker].left.at[2], s[speaker].right.at[2]]));
  assert.ok(forward(spoken) > .25, 'a hand comes out in front');
  const travel = run => run.samples.slice(9, 12).reduce((sum, s, i, a) => i ?
    sum + Math.hypot(...[0, 1, 2].map(k => s[listener].left.at[k] - a[i - 1][listener].left.at[k])) : 0, 0);
  assert.ok(travel(spoken) <= travel(quiet) + .02, 'the listener is not busier than in silence');
});
