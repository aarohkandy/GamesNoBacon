import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueId } from '../src/dialogue-id.js';
import { voiceManifest } from '../scripts/voices.mjs';

test('recording identity preserves speaker, punctuation, whitespace and pair boundaries', () => {
  const id = dialogueId('Mara', 'It’s me.');
  assert.match(id, /^[a-f0-9]{16}$/);
  assert.equal(id, dialogueId('Mara', 'It’s me.'));
  assert.equal(dialogueId('Mara', 'That’s how my mother used to come in.'), '0e9ffc878ae63cdb');
  assert.notEqual(id, dialogueId('Mara', "It's me."));
  assert.notEqual(id, dialogueId('Sil', 'It’s me.'));
  assert.notEqual(id, dialogueId('Mara', 'It’s me. '));
  assert.notEqual(dialogueId('AB', 'C'), dialogueId('A', 'BC'));
});

test('collects each reachable spoken variant once and keeps its source locations', () => {
  const story = [
    { id: 'returns', lines: [['', 'Cold rain.'], ['Sil', 'Ready?']], choices: [
      { id: 'wait', label: 'Wait', to: 'jetty', set: { wait: true }, bond: { teo: 1 } },
      { id: 'sail', label: 'Sail', to: 'jetty', set: { wait: false } },
      { id: 'skip', label: 'Skip', to: 'locked', when: () => false },
    ] },
    { id: 'jetty', ending: true, choices: [], lines: [
      ['Teo', s => s.flags.wait && s.bonds.teo > 0 ? 'Thanks.' : 'Too late.'],
      ['Sil', 'Ready?'], ['Teo', 'Ready?'],
    ] },
    { id: 'locked', ending: true, choices: [], lines: [['Sil', 'Impossible.']] },
  ];
  const clips = voiceManifest(story);
  assert.equal(Object.keys(clips).length, 4);
  assert.deepEqual(clips[dialogueId('Sil', 'Ready?')].uses, [
    { scene: 'returns', line: 1 }, { scene: 'jetty', line: 1 },
  ]);
  assert.equal(clips[dialogueId('Teo', 'Thanks.')].uses[0].exampleState.flags.wait, true);
  assert.equal(clips[dialogueId('Teo', 'Too late.')].uses[0].exampleState.flags.wait, false);
  assert.equal(clips[dialogueId('Teo', 'Ready?')].speaker, 'Teo');
});
