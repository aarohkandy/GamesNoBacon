// Your own hand in the story: every entry is on a line that exists, names something that can be built,
// every ending has one on its last line, and no path asks you to only watch for long.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodes } from '../src/story/index.js';
import { MOMENTS } from '../src/film/moments.js';
import { KINDS } from '../src/film/things.js';

const byId = new Map(nodes.map(n => [n.id, n]));
const KIND = ['look', 'hold', 'let', 'turn'];

test('every moment is on a line of the story and can be done', () => {
  for (const [key, list] of Object.entries(MOMENTS)) {
    const [id, line] = key.split(':'), node = byId.get(id);
    assert.ok(node, key);
    assert.ok(Number(line) >= 0 && Number(line) < node.lines.length, key + ' is past the last line');
    for (const m of list) {
      assert.ok(KIND.includes(m.kind), key);
      assert.match(m.verb, /^[A-Z][a-z]+$/, key + ': one short word');
      assert.ok(m.verb.length <= 8, key + ': ' + m.verb);
      assert.ok(m.target || m.paper, key);
      if (m.prop) assert.ok(KINDS.includes(m.prop), key + ': nothing called ' + m.prop);
    }
  }
});

test('every ending has a last thing for your own hand, on its last line', () => {
  for (const node of nodes) {
    if (node.ending) assert.ok(MOMENTS[node.id + ':' + (node.lines.length - 1)], node.id);
  }
});

// How long the film gives a line (main.js scheduleAuto), taking the longest words any state gives it.
function seconds(line) {
  const text = line[1];
  let words = typeof text === 'string' ? text.split(/\s+/).length : 0;
  if (typeof text === 'function') {
    for (const vault of ['silk', 'slips', 'shelves', undefined]) {
      try { words = Math.max(words, String(text({flags:{vault}, bonds:{}})).split(/\s+/).length); } catch { /* not this state */ }
    }
    words ||= 16;
  }
  return Math.max(3.05, 1 + words * .365);
}

test('nowhere is there more than 25 seconds with nothing to do', () => {
  const into = new Map(nodes.map(n => [n.id, []]));
  for (const n of nodes) for (const c of n.choices) into.get(c.to)?.push(n.id);
  const done = new Map(), worst = [];
  // the longest quiet that any way in can still be carrying when this scene ends
  function carry(id) {
    if (done.has(id)) return done.get(id);
    done.set(id, {quiet:0, path:[]});
    const node = byId.get(id);
    let best = {quiet:0, path:[]};
    for (const from of into.get(id)) {
      const before = carry(from);
      if (before.quiet >= best.quiet) best = before;
    }
    let {quiet, path} = best;
    const did = where => {
      if (quiet > 25) worst.push(`${quiet.toFixed(1)} s before ${where}, over ${path.join(' ')}`);
      quiet = 0;
      path = [];
    };
    node.lines.forEach((line, i) => {
      if (MOMENTS[id + ':' + i]) did(id + ':' + i);
      quiet += seconds(line);
      path = [...path, id + ':' + i];
    });
    if (node.choices.length > 1 || node.interaction) did(id + ' (its choice or screen)');
    else if (!node.choices.length && quiet > 25) did(id + ' (the end)');
    done.set(id, {quiet, path});
    return done.get(id);
  }
  for (const n of nodes) carry(n.id);
  assert.deepEqual([...new Set(worst)].slice(0, 20), [], `${worst.length} long stretches`);
});
