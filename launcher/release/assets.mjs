import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Keep distribution filtering identical to the packager. Check byte equality,
// including binaries referenced dynamically after a game or arena loads.
export function includeAsset(path) {
  const name = basename(path);
  return !name.startsWith('.') && name !== 'README.md' && !name.endsWith('.map');
}

export async function checkDistCopy(source, staged) {
  let count = 0;
  for (const file of await readdir(source, { recursive: true })) {
    if (!file.split(sep).every(includeAsset)) continue;
    const original = join(source, file);
    if ((await stat(original)).isDirectory()) continue;
    const copy = await readFile(join(staged, file));
    if (!copy.length || !copy.equals(await readFile(original))) {
      throw Error('Missing, empty or stale release asset ' + original);
    }
    count++;
  }
  if (!count) throw Error('Empty game build ' + source);
  return count;
}

async function readings(root) {
  const file = join(root, 'src/voice-catalog.js');
  const text = await readFile(file, 'utf8');
  const definition = text.match(/export\s+const\s+voiceCatalog\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!definition) throw Error('Unknown Afterlight voice catalog format in ' + file);
  const clips = new Map();
  for (const [id, seconds] of Object.entries(JSON.parse(definition[1]))) {
    // DialogueTrack skips absent, silent and explicitly unvoiced entries.
    if (seconds === null || seconds === false || seconds === 0) continue;
    if (!/^[0-9a-f]{16}$/.test(id)) throw Error('Invalid Afterlight voice ID ' + id);
    if (!Number.isFinite(seconds) || seconds <= 0.12 || seconds >= 60) {
      throw Error('Invalid voice duration for ' + id);
    }
    clips.set(id, seconds);
  }
  if (!clips.size) throw Error('Afterlight has no rendered voices in ' + file);
  return clips;
}

// The approved mono AAC takes use standard MP4 boxes. Checking box boundaries
// catches an interrupted file copy even when enough header bytes survived.
function completeTake(bytes) {
  if (bytes.length < 500 || bytes.toString('ascii', 4, 8) !== 'ftyp') return false;
  const boxes = new Set();
  for (let offset = 0; offset < bytes.length;) {
    if (offset + 8 > bytes.length) return false;
    const size = bytes.readUInt32BE(offset);
    if (size < 8 || offset + size > bytes.length) return false;
    if (size > 8) boxes.add(bytes.toString('ascii', offset + 4, offset + 8));
    offset += size;
  }
  return boxes.has('moov') && boxes.has('mdat');
}

// Only final builds have the story graph and its traversal code. Matching
// catalogs alone can both omit a new branch or a radio call.
async function checkDialogueCoverage(installed, clips) {
  const script = name => import(pathToFileURL(join(installed, 'scripts', name)).href);
  const { voiceManifest } = await script('voices.mjs');
  const { transmissions } = await script('transmissions.mjs');
  const required = new Set([...Object.keys(voiceManifest()), ...Object.keys(transmissions())]);
  const missing = [...required].filter(id => !clips.has(id));
  if (missing.length) {
    throw Error('Missing ' + missing.length + ' of ' + required.size + ' Afterlight recordings, including ' + missing[0]);
  }
}

export async function checkVoices(staged, installed) {
  const clips = await readings(staged);
  if (installed) {
    const approved = await readings(installed);
    if (clips.size !== approved.size || [...approved].some(([id, duration]) => clips.get(id) !== duration)) {
      throw Error('Rebuild Afterlight. The staged bank differs from the installed voice catalog.');
    }
    await checkDialogueCoverage(installed, clips);
  }
  const files = [];
  for (const id of clips.keys()) {
    const file = 'assets/voices/' + id + '.m4a';
    const bytes = await readFile(join(staged, file));
    if (!completeTake(bytes)) throw Error('Invalid Afterlight recording ' + file);
    if (installed && !bytes.equals(await readFile(join(installed, file)))) {
      throw Error('Stale Afterlight recording ' + file + '. Rebuild the game before release.');
    }
    files.push(file);
  }
  return files;
}

export async function checkGlb(file) {
  const data = await readFile(file);
  if (data.length < 20 || data.toString('ascii', 0, 4) !== 'glTF' ||
      data.readUInt32LE(4) !== 2 || data.readUInt32LE(8) !== data.length) {
    throw Error('Invalid GLB model ' + file);
  }
}

async function requireAsset(path) {
  const entry = await stat(path);
  if (!entry.isFile() || !entry.size) throw Error('Expected a nonempty asset at ' + path);
}

export async function checkBundleImports(dist) {
  const assets = join(dist, 'assets');
  const files = (await readdir(assets)).filter(name => /\.(?:js|css)$/.test(name));
  if (!files.length) throw Error('Missing game bundles in ' + assets);
  for (const name of files) {
    const file = join(assets, name);
    const script = await readFile(file, 'utf8');
    // Vite emits relative ESM imports, absolute model URLs and a dependency
    // table using root-relative assets/... paths. Resolve the actual hashes.
    const refs = /["'`]((?:\/|\.\.?\/|assets\/)[\w./-]+\.(?:m?js|css|wasm|glb|task|woff2|jpe?g|webp|png))["'`]/g;
    for (const [, ref] of script.matchAll(refs)) {
      const path = ref.startsWith('.') ? resolve(dirname(file), ref) : resolve(dist, ref.replace(/^\//, ''));
      if (!path.startsWith(resolve(dist) + sep)) throw Error('Asset outside game directory ' + ref);
      await requireAsset(path);
    }
  }
  return files;
}

export async function checkAssets(resources, suite, final) {
  const packaged = join(resources, 'Suite');
  const licenses = join(resources, 'Licenses');
  const offlineFiles = [
    'launcher/public/fonts/barlow-condensed-OFL.txt', 'launcher/public/fonts/cormorant-garamond-OFL.txt',
    'launcher/public/fonts/manrope-OFL.txt', 'afterlight/dist/assets/vendor/three/LICENSE.txt',
    'afterlight/dist/assets/fonts/SOURCES.txt', 'parallax/dist/vision/NOTICE.txt',
    'parallax/dist/vision/RUNTIME-NOTICE.txt', 'parallax/dist/vision/LICENSE.txt',
    'parallax/dist/vision/wasm/vision_wasm_module_internal.wasm',
    'parallax/dist/vision/wasm/vision_wasm_module_internal.js'
  ];
  for (const file of offlineFiles) await requireAsset(join(packaged, file));
  for (const name of ['Node-LICENSE.txt', 'afterlight-voices.md', 'crosswind-assets.md']) {
    await requireAsset(join(licenses, name));
  }
  for (const id of ['crosswind', 'parallax', 'afterlight']) {
    const game = join(packaged, id);
    const dist = join(game, 'dist');
    await requireAsset(join(licenses, id + '-Three.txt'));
    const count = await checkDistCopy(join(suite, id, 'dist'), dist);
    if (id === 'afterlight') {
      await checkDistCopy(join(suite, id, 'assets/fonts'), join(dist, 'assets/fonts'));
      const clips = await checkVoices(dist, final ? join(suite, id) : undefined);
      console.log('Afterlight:', count, 'files including', clips.length, 'valid voice recordings.');
    } else {
      await requireAsset(join(game, 'node_modules/ws/LICENSE'));
      // Vite passes the public folder through untouched. A stale build can
      // otherwise omit a new model, texture or license at both checked paths.
      await checkDistCopy(join(suite, id, 'public'), dist);
      const bundles = await checkBundleImports(dist);
      console.log(id + ':', count, 'files including', bundles.length, 'bundles and lazy dependencies.');
    }
  }
  for (const name of ['tern.glb', 'kestrel.glb']) await checkGlb(join(packaged, 'parallax/dist/models', name));
}
