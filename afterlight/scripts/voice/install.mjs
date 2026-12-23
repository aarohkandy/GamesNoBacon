// Merge a batch of delivered takes into the game. usage: node install.mjs <mirror dir holding index.json and *.m4a>
// Unlike install-voices.mjs this keeps every recording already in the catalog: batches arrive a few lines at a time.
import { copyFile, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { voiceCatalog } from '../../src/voice-catalog.js';

const project = resolve(import.meta.dirname, '../..');
const source = resolve(process.argv[2]);
const index = JSON.parse(await readFile(resolve(source, 'index.json'), 'utf8'));
const catalog = { ...voiceCatalog };
const wordsPath = resolve(project, 'assets/voices/words.json');
const words = JSON.parse(await readFile(wordsPath, 'utf8').catch(() => '{}'));
let copied = 0;
for (const [id, take] of Object.entries(index)) {
  if (!/^[\da-f]{16}$/.test(id) || !(take.seconds > .12 && take.seconds < 60)) throw new Error('Bad entry ' + id);
  const from = resolve(source, id + '.m4a'), to = resolve(project, 'assets/voices', id + '.m4a');
  const next = await stat(from).catch(() => null);
  if (!next || next.size < 500) continue; // not mirrored yet
  const bytes = await readFile(from);
  if (!bytes.equals(await readFile(to).catch(() => Buffer.alloc(0)))) { await copyFile(from, to); copied++; }
  catalog[id] = take.seconds;
  words[id] = take.words;
}
const sorted = Object.fromEntries(Object.keys(catalog).sort().map(k => [k, catalog[k]]));
const path = resolve(project, 'src/voice-catalog.js');
await writeFile(path + '.tmp', '// Durations in seconds. Generated from the finished mono AAC recordings.\nexport const voiceCatalog = ' + JSON.stringify(sorted, null, 2) + ';\n');
await rename(path + '.tmp', path);
await writeFile(wordsPath, JSON.stringify(words) + '\n');
const takes = Object.values(index);
console.log(`installed ${copied} changed; delivered ${takes.length}, cast ${takes.filter(t => !t.stand_in).length}, stand-ins ${takes.filter(t => t.stand_in).length}; catalog ${Object.keys(sorted).length}`);
