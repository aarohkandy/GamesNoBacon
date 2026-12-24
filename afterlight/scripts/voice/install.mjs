// Merge a batch of delivered takes into the game. usage: node install.mjs <mirror dir holding index.json and *.m4a> [--final]
// --final removes every recording that has no acceptable new take: the game then shows the subtitle only.
// Unlike install-voices.mjs this keeps every recording already in the catalog: batches arrive a few lines at a time.
import { copyFile, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { voiceCatalog } from '../../src/voice-catalog.js';
import { LINES } from '../../src/night/lines.js';
import { LOSS_LINES } from '../../src/film/loss.js';
import { dialogueId } from '../../src/dialogue-id.js';

const project = resolve(import.meta.dirname, '../..');
const source = resolve(process.argv[2]);
const final = process.argv.includes('--final');
// A take with the wrong words, noise or a cut ending is worse than silence.
const bad = take => (take.rejected ?? []).some(why => ['error', 'words', 'clipped', 'cut ending', 'noise', 'rambles'].includes(why));
// The night's lines and the ending's pictures are in no scene's list: a --final install of the script's takes must not drop them.
const night = new Set([...Object.values(LINES), ...LOSS_LINES].map(([speaker, text]) => dialogueId(speaker, text)));
const index = JSON.parse(await readFile(resolve(source, 'index.json'), 'utf8'));
const catalog = { ...voiceCatalog };
const wordsPath = resolve(project, 'assets/voices/words.json');
const words = JSON.parse(await readFile(wordsPath, 'utf8').catch(() => '{}'));
let copied = 0;
for (const [id, take] of Object.entries(index)) {
  if (!/^[\da-f]{16}$/.test(id) || !(take.seconds > .12 && take.seconds < 60)) throw new Error('Bad entry ' + id);
  const from = resolve(source, id + '.m4a'), to = resolve(project, 'assets/voices', id + '.m4a');
  const next = await stat(from).catch(() => null);
  if (!next || next.size < 500 || bad(take)) continue; // not mirrored yet, or not good enough
  const bytes = await readFile(from);
  if (!bytes.equals(await readFile(to).catch(() => Buffer.alloc(0)))) { await copyFile(from, to); copied++; }
  catalog[id] = take.seconds;
  words[id] = take.words;
  const lips = await readFile(resolve(source, 'lips', id + '.json')).catch(() => null); // face curves, when they came with the takes
  if (lips) await writeFile(resolve(project, 'assets/lips', id + '.json'), lips);
}
let dropped = 0;
if (final) for (const id of Object.keys(catalog)) {
  if (index[id] ? !bad(index[id]) : night.has(id)) continue;
  delete catalog[id];
  delete words[id];
  await rm(resolve(project, 'assets/voices', id + '.m4a'), { force: true });
  dropped++;
}
const sorted = Object.fromEntries(Object.keys(catalog).sort().map(k => [k, catalog[k]]));
const path = resolve(project, 'src/voice-catalog.js');
await writeFile(path + '.tmp', '// Durations in seconds. Generated from the finished mono AAC recordings.\nexport const voiceCatalog = ' + JSON.stringify(sorted, null, 2) + ';\n');
await rename(path + '.tmp', path);
await writeFile(wordsPath, JSON.stringify(words) + '\n');
const takes = Object.values(index);
console.log(`installed ${copied} changed; delivered ${takes.length}, cast ${takes.filter(t => !t.stand_in).length}, stand-ins ${takes.filter(t => t.stand_in).length}; catalog ${Object.keys(sorted).length}, dropped ${dropped}`);
