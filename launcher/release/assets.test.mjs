import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBundleImports, checkDistCopy, checkGlb, checkVoices } from './assets.mjs';

const id = '12345678abcdefab';
const quiet = 'fedcba0987654321';
const catalog = values => '// Generated file\nexport const voiceCatalog = ' + JSON.stringify(values) + ';\n';
const voice = 'assets/voices/' + id + '.m4a';
const index = 'src/voice-catalog.js';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'release asset '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const put = async (name, data) => {
    const dest = join(root, name);
    await mkdir(join(dest, '..'), { recursive: true });
    await writeFile(dest, data);
  };
  return { root, put };
}

function m4a() {
  function box(name, size) {
    const bytes = Buffer.alloc(size);
    bytes.writeUInt32BE(size, 0);
    bytes.write(name, 4);
    return bytes;
  }
  return Buffer.concat([box('ftyp', 20), box('moov', 32), box('mdat', 640)]);
}

test('no silent release when a voice catalog is missing, empty or only marked silent', async t => {
  const { root, put } = await fixture(t);
  await assert.rejects(checkVoices(root), /voice-catalog/);
  for (const entries of [{}, { [quiet]: 0 }, { [quiet]: null }]) {
    await put(index, catalog(entries));
    await assert.rejects(checkVoices(root), /no rendered voices/i);
  }
});

test('positive-duration recordings are required and validated, explicit silences are skipped', async t => {
  const { root, put } = await fixture(t);
  await put(index, catalog({ [id]: 1.5, [quiet]: 0 }));
  await assert.rejects(checkVoices(root), new RegExp(id));
  await put(voice, Buffer.alloc(600));
  await assert.rejects(checkVoices(root), /Invalid.*m4a/);
  await put(voice, m4a().subarray(0, 610));
  await assert.rejects(checkVoices(root), /Invalid.*m4a/);
  await put(voice, m4a());
  assert.deepEqual(await checkVoices(root), [voice]);
  await put(index, catalog({ [id]: -1 }));
  await assert.rejects(checkVoices(root), /duration/);
  await put(index, catalog({ '../escape': 1 }));
  await assert.rejects(checkVoices(root), /voice ID/);
});

test('a preview catalog cannot replace the full author-approved catalog', async t => {
  const { root, put } = await fixture(t);
  const source = join(root, 'source');
  await put('source/scripts/voices.mjs', 'export function voiceManifest() { return { "' + id + '": {} }; }');
  await put('source/scripts/transmissions.mjs', 'export function transmissions() { return {}; }');
  await put(index, catalog({ [id]: 1.5 }));
  await put(voice, m4a());
  await put('source/' + index, catalog({}));
  await assert.rejects(checkVoices(root, source), /no rendered voices/i);
  await put('source/' + index, catalog({ [id]: 1.5, [quiet]: 1.7 }));
  await assert.rejects(checkVoices(root, source), /installed voice catalog/);
  await put('source/' + index, catalog({ [id]: 1.5, [quiet]: null }));
  await put('source/' + voice, m4a());
  assert.deepEqual(await checkVoices(root, source), [voice]);
  const replacement = m4a();
  replacement[200] = 1;
  await put('source/' + voice, replacement);
  await assert.rejects(checkVoices(root, source), /Stale Afterlight recording/);
});

test('a release checks both live story and call IDs even when installed and staged catalogs match', async t => {
  const { root, put } = await fixture(t);
  const source = join(root, 'source');
  const call = '0123456789abcdef';
  await put('source/scripts/voices.mjs', 'export function voiceManifest() { return { "' + id + '": {} }; }');
  await put('source/scripts/transmissions.mjs', 'export function transmissions() { return { "' + call + '": {} }; }');
  const callFile = 'assets/voices/' + call + '.m4a';
  for (const dir of ['', 'source/']) {
    await put(dir + voice, m4a());
    await put(dir + callFile, m4a());
  }
  for (const missing of [call, id]) {
    const entries = { [id]: 1.5, [call]: 2 };
    delete entries[missing];
    for (const dir of ['', 'source/']) await put(dir + index, catalog(entries));
    assert.equal((await checkVoices(root)).length, 1, 'Previews allow a partial bank');
    await assert.rejects(checkVoices(root, source), new RegExp('Missing.*' + missing));
  }
  for (const dir of ['', 'source/']) await put(dir + index, catalog({ [id]: 1.5, [call]: 2 }));
  assert.deepEqual(await checkVoices(root, source), [voice, callFile]);
});

test('the staged copy needs every dist file with matching bytes', async t => {
  const { root, put } = await fixture(t);
  const src = join(root, 'source');
  const dest = join(root, 'app');
  await put('source/assets/icon.png', 'content');
  await put('source/fonts/OFL.txt', 'notice');
  await put('app/assets/icon.png', 'content');
  await assert.rejects(checkDistCopy(src, dest), /OFL.txt/);
  await put('app/fonts/OFL.txt', 'NOTICE');
  await assert.rejects(checkDistCopy(src, dest), /OFL.txt/);
  await put('app/fonts/OFL.txt', 'notice');
  assert.equal(await checkDistCopy(src, dest), 2);
});

test('hashed arena imports are checked independently of whatever files were copied', async t => {
  const { root, put } = await fixture(t);
  await put('assets/entry-abc.js', 'import("./storm-scene-new.js")');
  await assert.rejects(checkBundleImports(root), /storm-scene-new.js/);
  await put('assets/storm-scene-new.js', 'import "./ridge-a.js"');
  await assert.rejects(checkBundleImports(root), /ridge-a.js/);
  await put('assets/ridge-a.js', 'console.log("ready")');
  assert.equal((await checkBundleImports(root)).length, 3);
});

test('GLB model headers must match their actual length', async t => {
  const { root, put } = await fixture(t);
  const bytes = Buffer.alloc(28);
  bytes.write('glTF');
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  await put('tern.glb', bytes.subarray(0, 20));
  await assert.rejects(checkGlb(join(root, 'tern.glb')), /Invalid GLB/);
  await put('tern.glb', bytes);
  await checkGlb(join(root, 'tern.glb'));
});
