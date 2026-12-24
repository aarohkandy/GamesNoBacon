import { mkdir, copyFile, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transmissions } from './transmissions.mjs';
import { LINES } from '../src/night/lines.js';
import { dialogueId } from '../src/dialogue-id.js';

const project = resolve(import.meta.dirname,'..');

// The model and intermediates never enter the game. Validate the entire bank
// before changing the published catalog, which is the player's only index.
export async function installVoices(source, destination, known, allowPartial = false) {
  const durations = JSON.parse(await readFile(resolve(source,'durations.json'),'utf8'));
  const ids = Object.keys(durations).sort();
  if (!ids.length) throw new Error('No takes to install');
  for (const id of ids) {
    if (!/^[\da-f]{16}$/.test(id) || !Object.hasOwn(known,id)) throw new Error('Unknown recording ' + id);
    if (!Number.isFinite(durations[id]) || !(durations[id] > .12 && durations[id] < 60)) {
      throw new Error('Invalid recording duration for ' + id);
    }
    const file = await stat(resolve(source,id+'.m4a'));
    if (!file.isFile() || file.size < 500) throw new Error('Invalid recording for ' + id);
  }
  const missing = Object.keys(known).filter(id => !Object.hasOwn(durations,id));
  if (missing.length && !allowPartial) throw new Error('Missing ' + missing.length + ' of ' + Object.keys(known).length + ' recordings');
  const folder = resolve(destination,'assets/voices');
  await mkdir(folder,{recursive:true});
  const catalog = {};
  for (const id of ids) {
    await copyFile(resolve(source,id+'.m4a'),resolve(folder,id+'.m4a'));
    catalog[id] = durations[id];
  }
  const path = resolve(destination,'src/voice-catalog.js');
  const next = '// Durations in seconds. Generated from the finished mono AAC recordings.\nexport const voiceCatalog = ' +
    JSON.stringify(catalog,null,2) + ';\n';
  await writeFile(path+'.tmp',next);
  await rename(path+'.tmp',path);
  return {recordings:ids.length,missing:missing.length,seconds:Math.round(Object.values(durations).reduce((a,b)=>a+b,0))};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const preview = process.argv.includes('--preview');
  const work = resolve(project,'test-results/voice-work');
  const lines = JSON.parse(await readFile(resolve(work,'manifest.json'),'utf8'));
  const night = Object.fromEntries(Object.values(LINES).map(([speaker,text]) => [dialogueId(speaker,text),{speaker,text}]));
  const known = {...lines,...transmissions(),...night};
  const target = preview ? resolve(project,'dist') : project;
  // --partial ships whatever takes are finished; captions cover the rest.
  const partial = preview || process.argv.includes('--partial');
  console.log(await installVoices(resolve(work,'full'),target,known,partial));
}
