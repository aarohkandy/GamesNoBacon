import { execFileSync } from 'node:child_process';
import { checkAssets, includeAsset } from './assets.mjs';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, copyFile, cp, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

const here = import.meta.dirname;
const suite = resolve(here, '../..');
const output = join(here, 'out');
const appName = 'Play Arcade.app';
const archiveName = 'Play Arcade Mac.zip';
const marker = 'Play Arcade • portable production build v1\n';
const release = process.argv.includes('--release');
const fixture = process.argv.includes('--fixture');
if (fixture && release) throw Error('Test fixtures cannot replace a production release.');
if (process.platform !== 'darwin' || process.arch !== 'arm64') throw Error('Build on an Apple Silicon Mac.');
const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], ...options }).toString().trim();
const verifyNode = file => run('/usr/bin/codesign', ['--verify', '--strict',
  '-R=anchor apple generic and certificate leaf[subject.OU] = "HX7739G8FX"', file]);
const verifyApp = app => run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
const target = join(release ? suite : output, appName);
const exists = async path => {
  try { await lstat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
};
const copy = async (src, dst) => { await mkdir(dirname(dst), { recursive: true }); await copyFile(src, dst); };
async function tree(src, dst) {
  await cp(src, dst, { recursive: true, filter: includeAsset });
}

async function native(contents) {
  const binary = join(contents, 'MacOS/PlayArcade');
  const resources = join(contents, 'Resources');
  const helper = join(contents, 'Helpers/node');
  await mkdir(dirname(binary), { recursive: true });
  await mkdir(resources, { recursive: true });
  await copy(join(here, 'Info.plist'), join(contents, 'Info.plist'));
  await copy(process.execPath, helper);
  verifyNode(helper);
  await copy(resolve(process.execPath, '../../LICENSE'), join(resources, 'Licenses/Node-LICENSE.txt'));
  // Reuse only local, unmodified native artifacts when refreshing game content.
  const source = join(here, 'Arcade.swift');
  const fingerprint = createHash('sha256').update(await readFile(source)).digest('hex');
  const cache = join(output, 'native-' + fingerprint);
  const cached = join(cache, 'PlayArcade');
  const icns = join(cache, 'Arcade.icns');
  if (!await exists(icns) || !await exists(cached)) {
    await mkdir(cache, { recursive: true });
    const icons = join(cache, 'Arcade.iconset');
    await mkdir(icons, { recursive: true });
    run('/usr/bin/nice', ['-n', '15', '/usr/bin/xcrun', 'swiftc', '-swift-version', '5', '-j', '1',
      '-target', 'arm64-apple-macosx13.5', source, '-o', cached]);
    run(cached, ['--iconset', icons]);
    run('/usr/bin/iconutil', ['-c', 'icns', '-o', icns, icons]);
  }
  await copy(cached, binary);
  await copy(icns, join(resources, 'Arcade.icns'));
}

async function copyGame(id, resources) {
  const game = join(suite, id);
  const dest = join(resources, 'Suite', id);
  const dist = join(dest, 'dist');
  await tree(join(game, 'dist'), dist);
  await copy(join(game, 'preview.jpg'), join(dest, 'preview.jpg'));
  await copy(join(game, 'node_modules/three/LICENSE'), join(resources, 'Licenses', id + '-Three.txt'));
  if (await exists(join(game, 'ATTRIBUTION.md'))) {
    await copy(join(game, 'ATTRIBUTION.md'), join(resources, 'Licenses', id + '-assets.md'));
  }
  if (id === 'afterlight') {
    const credits = await readFile(join(game, 'scripts/voice-sources.md'), 'utf8');
    await writeFile(join(resources, 'Licenses/afterlight-voices.md'), credits.split('## Regenerating dialogue')[0]);
    await copy(join(game, 'scripts/server.mjs'), join(dest, 'server/media.mjs'));
    return;
  }
  const sim = id === 'parallax' ? join(game, 'tactical') : game;
  await copy(join(sim, 'server/host.js'), join(dest, 'server/host.js'));
  for (const file of await readdir(join(sim, 'shared'))) {
    if (file.endsWith('.js')) await copy(join(sim, 'shared', file), join(dest, 'shared', file));
  }
  await writeFile(join(dest, 'package.json'), '{"private":true,"type":"module"}\n');
  await tree(join(game, 'node_modules/ws'), join(dest, 'node_modules/ws'));
  if (id === 'parallax') {
    await access(join(dist, 'roam.html'));
    const notices = await readFile(join(dist, 'vision/NOTICE.txt'), 'utf8');
    for (const model of ['pose_landmarker_lite', 'hand_landmarker']) {
      const hash = createHash('sha256').update(await readFile(join(dist, 'vision', model + '.task'))).digest('hex');
      if (!notices.includes(hash)) throw Error('Unexpected camera model checksum for ' + model);
    }
  }
}

async function stageApp(app) {
  const contents = join(app, 'Contents');
  await native(contents);
  const resources = join(contents, 'Resources');
  await writeFile(join(resources, 'PlayArcade.release'), marker);
  const launcher = join(resources, 'Suite/launcher');
  for (const file of ['arcade.mjs', 'session.mjs']) await copy(join(here, file), join(launcher, file));
  await copy(join(here, '../server.mjs'), join(launcher, 'server.mjs'));
  if (fixture) {
    const { fixtures } = await import('./fixtures.mjs');
    await fixtures(join(resources, 'Suite'));
  } else {
    await tree(join(here, '../public'), join(launcher, 'public'));
    for (const id of ['crosswind', 'afterlight', 'parallax']) await copyGame(id, resources);
    await checkAssets(resources, suite, release);
  }
  for (const entry of await readdir(resources, { recursive: true, withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isFile()) throw Error('Unexpected file type in app: ' + entry.name);
  }
  run('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', app]);
  verifyApp(app);
  console.log(run(join(contents, 'MacOS/PlayArcade'), ['--check-runtime'], { timeout: 20000 }));
  const helper = join(contents, 'Helpers/node');
  verifyNode(helper);
  console.log(run(helper, [join(here, 'check.mjs'), app, fixture ? 'fixture' : 'production'], {
    env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
    timeout: 125000
  }));
  verifyApp(app);
}

async function digest(file) {
  const hash = createHash('sha256');
  for await (const block of createReadStream(file)) hash.update(block);
  return hash.digest('hex');
}

async function publish(app, stage) {
  const archive = join(stage, archiveName);
  const zipTarget = join(dirname(target), archiveName);
  const receipt = join(output, release ? 'release.zip.sha256' : 'preview.zip.sha256');
  const zip = process.argv.includes('--zip');
  if (zip) {
    run('/usr/bin/ditto', ['-c', '-k', '--norsrc', '--keepParent', app, archive]);
    const unpacked = join(stage, 'unpacked');
    run('/usr/bin/ditto', ['-x', '-k', archive, unpacked]);
    verifyApp(join(unpacked, appName));
    verifyNode(join(unpacked, appName, 'Contents/Helpers/node'));
    await writeFile(join(stage, 'next.sha256'), await digest(archive));
  }
  // Replace only previously generated output. Save files live in the browser.
  if (await exists(target)) {
    const identifier = run('/usr/bin/plutil', ['-extract', 'CFBundleIdentifier', 'raw', join(target, 'Contents/Info.plist')]);
    if (!(await lstat(target)).isDirectory() || identifier !== 'local.playarcade.library' ||
        await readFile(join(target, 'Contents/Resources/PlayArcade.release'), 'utf8') !== marker) {
      throw Error('Another application already uses this name.');
    }
    verifyApp(target);
    if (run('/bin/ps', ['-ax', '-o', 'comm=']).split('\n').some(line => line.endsWith('/Play Arcade.app/Contents/MacOS/PlayArcade'))) {
      throw Error('Quit Play Arcade before refreshing it.');
    }
  }
  if (zip && await exists(zipTarget)) {
    if (!(await lstat(zipTarget)).isFile() || !await exists(receipt) ||
        await readFile(receipt, 'utf8') !== await digest(zipTarget)) {
      throw Error('Archive is not our last generated copy. Move it aside before refreshing.');
    }
  }
  const outputs = [[app, target]];
  if (zip) outputs.push([archive, zipTarget], [join(stage, 'next.sha256'), receipt]);
  const moves = [];
  try {
    for (const [source, destination] of outputs) {
      if (await exists(destination)) {
        const backup = join(stage, 'previous-' + basename(destination));
        await rename(destination, backup);
        moves.push([backup, destination]);
      }
      await rename(source, destination);
      moves.push([destination, source]);
    }
  } catch (error) {
    for (const [to, from] of moves.reverse()) await rename(to, from);
    throw error;
  }
  console.log(target);
  if (zip) console.log(zipTarget, (await stat(zipTarget)).size, 'bytes');
}

verifyNode(process.execPath);
await mkdir(output, { recursive: true });
const stage = await mkdtemp(join(output, 'stage-'));
let published = false;
try {
  const app = join(stage, appName);
  await stageApp(app);
  if (!fixture && !process.argv.includes('--check-only')) await publish(app, stage);
  published = true;
} finally {
  // Keep the backup if an unusual filesystem error interrupted rollback.
  if (!published && (await readdir(stage)).some(name => name.startsWith('previous-'))) {
    console.error('Previous release retained at ' + stage);
  } else {
    await rm(stage, { recursive: true, force: true });
  }
}
