// Build every set of mine in a browser; print anchors and errors. cwd = afterlight. node anch.mjs
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const { chromium } = createRequire(join(root, 'package.json'))('playwright');
const { createGameServer } = await import(pathToFileURL(join(root, 'scripts/server.mjs')));
const server = createGameServer(join(root, 'dist'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
page.on('console', m => { if (/warn|error/.test(m.type()) && !/GL Driver|GPU stall|404/.test(m.text())) console.log('PAGE', m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
for (const name of ['quay', 'lane', 'kitchen', 'deck', 'wheelhouse', 'memory']) {
  console.log(name, await page.evaluate(async name => {
    const { createSet } = await import('/src/film/sets/index.js');
    const T = await import('three');
    const renderer = window.r ??= new T.WebGLRenderer();
    try {
      const set = await createSet(name, { renderer, quality: 'medium' });
      const scene = new T.Scene(); scene.add(set.group);
      set.write?.(['COAT: RETURNS', 'THREE BRASS TAGS', 'BADGE: M. VENN'], { id: 'ferry-nine' });
      set.update(1, .016, new T.PerspectiveCamera());
      renderer.compile(scene, new T.PerspectiveCamera());
      const out = Object.keys(set.anchors).join(' ');
      set.dispose();
      return out;
    } catch (error) { return 'ERROR ' + (error.stack || error.message).slice(0, 600); }
  }, name));
}
await browser.close();
server.close();
