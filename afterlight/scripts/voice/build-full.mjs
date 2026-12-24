// Joins the game's line ids with direction.txt into the render list. usage: node build-full.mjs out.json
import { readFileSync, writeFileSync } from 'node:fs';
import { nodes } from '../../src/story/index.js';
import { voiceManifest } from '../voices.mjs';
import { transmissions } from '../transmissions.mjs';
import { LINES } from '../../src/night/lines.js';
import { dialogueId } from '../../src/dialogue-id.js';

const clips = { ...voiceManifest(), ...transmissions() };
// n in direction.txt is the order of first use, scene by scene.
const order = new Set();
for (const scene of nodes) {
  scene.lines.forEach((_, i) => {
    for (const [id, c] of Object.entries(clips)) if (c.uses.some(u => u.scene === scene.id && u.line === i)) order.add(id);
  });
  for (const [id, c] of Object.entries(clips)) if (c.uses[0].scene === scene.id && c.uses[0].line === -1) order.add(id);
}
const LEVEL = {
  q: ['Quiet and close, almost private.', [.4, .35]], n: ['Conversational, natural.', [.5, .45]],
  u: ['Urgent, quicker, under pressure.', [.7, .35]], s: ['Raised voice, calling out.', [.85, .35]],
  b: ['Emotional, the voice close to breaking.', [.65, .3]],
};
const sheet = new Map(readFileSync(new URL('direction.txt', import.meta.url), 'utf8').split('\n')
  .filter(l => /^\d/.test(l)).map(l => { const [n, level, direction] = l.split('|'); return [+n, { level, direction }]; }));
/** @type {any[]} */
const rows = [...order].map((id, i) => {
  const d = sheet.get(i + 1);
  if (!d) throw new Error('No direction for line ' + (i + 1) + ': ' + clips[id].text);
  return { n: i + 1, id, speaker: clips[id].speaker, text: clips[id].text, level: d.level, direction: d.direction, manner: LEVEL[d.level][0], cb: LEVEL[d.level][1] };
});
if (rows.length !== sheet.size) throw new Error(`Direction has ${sheet.size} rows, script has ${rows.length}. Script changed: renumber.`);
// The night's pieces speak keyed lines (src/night/lines.js) with their own direction sheet. A line a scene already says is skipped.
const night = new Map(readFileSync(new URL('night-direction.txt', import.meta.url), 'utf8').split('\n')
  .filter(l => /^\w+\|/.test(l)).map(l => { const [key, level, direction] = l.split('|'); return [key, { level, direction }]; }));
const said = new Set(rows.map(r => r.id));
for (const [key, [speaker, text]] of Object.entries(LINES)) {
  const id = dialogueId(speaker, text), d = night.get(key);
  if (said.has(id)) continue;
  if (!d) throw new Error('No direction for night line ' + key);
  rows.push({ n: rows.length + 1, key, night: true, id, speaker, text, level: d.level, direction: d.direction, manner: LEVEL[d.level][0], cb: LEVEL[d.level][1] });
}
writeFileSync(process.argv[2], JSON.stringify(rows));
console.log(rows.length, 'lines');
