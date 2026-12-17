import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { buildGame } from '../scripts/build.mjs';

test('build copies only game files, removes stale files and survives a failed rebuild', async (t) => {
  const root = await mkdtemp(join(import.meta.dirname, '..', '.runtime-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src'));
  await mkdir(join(root, 'assets', 'audio'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<title>Afterlight</title>');
  await writeFile(join(root, 'src', 'app.js'), 'export const ready = true;');
  await writeFile(join(root, 'assets', 'audio', 'music.m4a'), 'track');
  await writeFile(join(root, 'assets', 'audio', 'generate.py'), 'source');
  await writeFile(join(root, 'assets', '.DS_Store'), 'metadata');
  await writeFile(join(root, 'notes.txt'), 'working notes');

  const dist = join(root, 'dist');
  await buildGame(root);
  assert.deepEqual((await readdir(dist)).sort(), ['assets', 'index.html', 'src']);
  assert.deepEqual(await readdir(join(dist, 'assets')), ['audio']);
  assert.deepEqual(await readdir(join(dist, 'assets', 'audio')), ['music.m4a']);
  assert.equal(await readFile(join(dist, 'assets', 'audio', 'music.m4a'), 'utf8'), 'track');
  assert.equal(await readFile(join(dist, 'src', 'app.js'), 'utf8'), 'export const ready = true;');

  await rm(join(root, 'src', 'app.js'));
  await writeFile(join(root, 'index.html'), 'second version');
  await buildGame(root);
  assert.deepEqual(await readdir(join(dist, 'src')), []);
  assert.equal(await readFile(join(dist, 'index.html'), 'utf8'), 'second version');

  await rm(join(root, 'assets'), { recursive: true });
  await writeFile(join(root, 'index.html'), 'broken version');
  await assert.rejects(buildGame(root), { code: 'ENOENT' });
  assert.equal(await readFile(join(dist, 'index.html'), 'utf8'), 'second version');
  assert.deepEqual((await readdir(root)).filter(name => name.startsWith('.dist-')), []);
});
