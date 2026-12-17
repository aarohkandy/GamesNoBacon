import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { nodes } from '../src/story/index.js';
import { opening } from '../src/story/opening.js';
import { pump } from '../src/story/pump.js';
import { ferry } from '../src/story/ferry.js';
import { spire } from '../src/story/spire.js';
import { coverage } from '../src/story/coverage.js';
import { artURL } from '../src/ui.js';

test('shot changes refer to existing beats and leave all dialogue and consequences intact', async () => {
  const script = [...opening,...pump,...spire,...ferry];
  const art = new Set(['inspect-letters','inspect-pencil','inspect-key','inspect-lamp']);
  for (const [scene, edits] of Object.entries(coverage)) {
    const original = script.find(n => n.id === scene);
    const projected = nodes.find(n => n.id === scene);
    assert.ok(projected,scene);
    assert.equal(projected.choices,original.choices);
    assert.equal(projected.lines.length, original.lines.length);
    for (const [index,shot] of Object.entries(edits)) {
      assert.ok(original.lines[index],scene + ' missing line ' + index);
      assert.equal(projected.lines[index][0],original.lines[index][0]);
      assert.equal(projected.lines[index][1],original.lines[index][1]);
      assert.equal(projected.lines[index][2],shot);
      art.add(shot);
    }
  }
  for (const shot of art) await access(resolve(import.meta.dirname,'..',artURL(shot)));
});

test('each vault document gets a distinct corresponding cutaway at every rescue station', async () => {
  const frames = new Set();
  for (const [route, line] of [['pump',2],['ferry',2],['spire',0]]) {
    const entry = nodes.find(n => n.id === route+'-entry');
    const [speaker, caption, frame] = entry.lines[line];
    assert.equal(speaker,'');
    for (const archive of ['living','rent','receipt','empty']) {
      const state = {flags:{archive}};
      assert.ok(caption(state).trim());
      const key = frame(state);
      assert.equal(key,'echo-'+route+'-'+archive);
      await access(resolve(import.meta.dirname,'..',artURL(key)));
      frames.add(key);
    }
  }
  assert.equal(frames.size,12);
});
