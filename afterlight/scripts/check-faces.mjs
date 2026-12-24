// Build and draw all five in the wheelhouse and fail on a broken face: node scripts/check-faces.mjs [files to fingerprint]
// A slip in the face code only warns "face unavailable" and leaves raw, collarless faces; a shader slip only shows in a browser.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createGameServer } from './server.mjs';

const print = createHash('sha1');
for (const file of process.argv.slice(2)) print.update(await readFile(file));
console.log('FACES files', print.digest('hex'));

const server = createGameServer(fileURLToPath(new URL('..', import.meta.url)));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({channel:'chrome', headless:true, args:['--mute-audio']});
const problems = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /face unavailable/.test(message.text())) problems.push(message.text().slice(0, 300));
  });
  await page.goto(`http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/`);
  const missing = await page.evaluate(async () => {
    const T = await import('three');
    // paths held in variables: they are served by the game server, not resolvable from this file
    const castPath = '/src/film/cast.js', setsPath = '/src/film/sets/index.js', skinPath = '/src/film/kit/skin.js';
    const {createActor} = await import(castPath);
    const {createSet} = await import(setsPath);
    const {createLookLight} = await import(skinPath);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(800, 340);
    renderer.shadowMap.enabled = true;
    const scene = new T.Scene(), set = await createSet('wheelhouse', {renderer, quality:'high'});
    scene.add(set.group);
    scene.environment = set.environment;
    const key = new T.SpotLight(0xffbd82, 2);
    key.castShadow = true;
    key.position.set(1, 2.2, 2);
    scene.add(key);
    const look = createLookLight(scene, {intensity:0, lite:true, color:0xf2ddc2});
    const camera = new T.PerspectiveCamera(38, 800 / 340, .08, 600);
    camera.position.set(0, 1.5, 2.6);
    camera.lookAt(0, 1.4, 0);
    const bare = [];
    for (const [i, name] of ['sil', 'mara', 'teo', 'ines', 'oda'].entries()) {
      const actor = await createActor(name);
      scene.add(actor.root);
      actor.place(new T.Vector3((i - 2) * .5, 0, 0), 0);
      actor.lamp?.(look.lamp);
      for (let frame = 0; frame < 3; frame++) actor.update(1 / 30, {});
      if (!actor.root.getObjectByName('collar_fit')) bare.push(name);
    }
    renderer.render(scene, camera);
    return bare;
  });
  for (const name of missing) problems.push('collar MISSING ' + name);
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? 'FACES FAIL\n' + problems.slice(0, 10).join('\n') : 'FACES ok');
process.exitCode = problems.length ? 1 : 0;
