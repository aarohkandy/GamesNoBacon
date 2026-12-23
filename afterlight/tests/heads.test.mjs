import test from 'node:test';
import assert from 'node:assert';
import { statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { heads } from '../src/film/acting/heads.js';

test('the installed heads are the compressed ones, not the 14 MB masters', () => {
  for (const name of heads) for (const file of [`head_${name}.glb`, `head_${name}_lite.glb`]) {
    const size = statSync(new URL('../assets/models/humans/' + file, import.meta.url)).size;
    assert.ok(size <= 5 * 1024 * 1024, `${file} is ${size} bytes: install with kit/humans/install.sh`);
  }
});

// A runtime slip in the face code only warns "face unavailable" and leaves raw, collarless faces: build all five.
test('all five people build with their face and collar', async () => {
  globalThis.self = globalThis;
  globalThis.ProgressEvent = class { constructor(type, init) { Object.assign(this, init); } };
  globalThis.createImageBitmap = async () => ({width:4, height:4, close() {}});
  const image = () => {
    const on = {}, img = {width:4, height:4, addEventListener:(k, f) => { on[k] = f; }, removeEventListener() {}, set src(v) { setImmediate(() => on.load?.call(img)); }};
    return img;
  };
  globalThis.document = {createElementNS:image, createElement:() => ({getContext:() => ({drawImage() {}, getImageData:(x, y, w, h) => ({data:new Uint8Array(w * h * 4).fill(200)})})})};
  const web = fetch;
  globalThis.fetch = async (request, init) => {
    const url = request.url ?? String(request);
    return url.startsWith('file:') ? new Response(await readFile(fileURLToPath(url))) : web(request, init);
  };
  const warnings = [], warn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    const {createActor} = await import('../src/film/cast.js');
    for (const name of heads) {
      const actor = await createActor(name);
      assert.ok(actor.root.getObjectByName('collar_fit'), name + ': collar missing');
      actor.dispose();
    }
  } finally { console.warn = warn; }
  assert.deepEqual(warnings.filter(w => /face unavailable/.test(w)), []);
});
