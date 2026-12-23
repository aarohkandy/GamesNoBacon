// node test.mjs out.png 'body=mara&clip=walk' ['js to run before shooting']   (headless, serves kit files itself)
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.join(here, '../../GamesNoBacon/afterlight/node_modules');
const { chromium } = createRequire(path.join(game, 'x.js'))('playwright');
const roots = { '/three/': path.join(game, 'three/'), '/motion/': here + '/', '/humans/': path.join(here, '../humans/out/') };
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const [out, query = '', script = 'frame(1)'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 640, height: 720 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
await page.route('http://kit/**', async route => {
  const url = new URL(route.request().url());
  const hit = Object.keys(roots).find(r => url.pathname.startsWith(r));
  const file = hit ? path.join(roots[hit], url.pathname.slice(hit.length)) : path.join(here, url.pathname);
  try { await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? 'application/octet-stream' }); }
  catch { await route.fulfill({ status: 404 }); }
});
try {
  await page.goto(`http://kit/motion/example.html?${query}`);
  await page.waitForFunction('window.ready', null, { timeout: 30000 });
  console.log(await page.evaluate(script) ?? '');
  await page.screenshot({ path: out });
} finally {
  if (errors.length) console.log('PAGE ERRORS:', errors.slice(0, 8).join('\n'));
  await browser.close();
}
