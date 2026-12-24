// Truth mode, the part that runs beside the browser (truth.py sends it to the M3 Pro). Plays a game to a view,
// freezes it, photographs it, exports what is on screen and has Cycles path-trace the same picture.
//   node truth.mjs <game> <segment> <outdir> [--play] [--wait S] [--cam x,y,z:x,y,z:fov] [--drive file.mjs] [blender options]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { open } from '../segments.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [game, id, out, ...rest] = process.argv.slice(2);
const opt = k => { const i = rest.indexOf(k); return i < 0 ? null : rest[i + 1]; };
const work = mkdtempSync(join(tmpdir(), 'truth-'));
mkdirSync(out, { recursive: true });

const { page, stop } = await open(game, id, { size: { width: 1920, height: 1080 } });
try {
  await page.exposeFunction('__put', (name, data) => writeFileSync(join(work, name), Buffer.from(data, 'base64')));
  await page.addInitScript({ content: readFileSync(join(here, 'truth_capture.js'), 'utf8') });
  await page.reload();
  const loaded = () => page.waitForFunction(() => document.querySelector('canvas') && window.__truth?.calls.length
    && !/PREPARING|LIGHTING|LOADING/i.test(document.body.innerText), null, { timeout: 120000, polling: 500 })
    .catch(() => console.log('WARNING: still loading after 120 s'));
  await loaded();
  if (rest.includes('--play')) {
    const go = page.getByRole('button', { name: /^(continue|begin|start|play|new game)|quick match/i }).first();
    await go.click({ timeout: 10000 }).then(() => console.log('pressed a start button'), () => console.log('WARNING: no start button pressed'));
    await page.waitForTimeout(2000);
    await loaded();
  }
  if (opt('--drive')) await (await import(pathToFileURL(resolve(opt('--drive'))))).default(page);
  if (opt('--cam')) {
    const [from, to, fov] = opt('--cam').split(':');
    await page.evaluate(c => window.__truth.cam = c, { from: from.split(',').map(Number), to: to.split(',').map(Number), fov: Number(fov ?? 50) });
  }
  await page.waitForTimeout(1000 * Number(opt('--wait') ?? 8));
  await page.evaluate(() => window.__truth.freeze = true);
  await page.waitForTimeout(300);
  // the 3D picture alone: no menus or HUD over either side of the comparison
  await page.addStyleTag({ content: 'body * { visibility: hidden !important } canvas { visibility: visible !important }' });
  await page.screenshot({ path: join(out, 'game.jpg'), type: 'jpeg', quality: 93 });
  const t = Date.now();
  const scene = await page.evaluate(() => window.__truth.dump({}));
  writeFileSync(join(work, 'scene.json'), JSON.stringify(scene));
  console.log(`exported ${scene.objects.length} objects, ${scene.lights.length} lights, ${Object.values(scene.textures).filter(Boolean).length} textures in ${((Date.now() - t) / 1000).toFixed(0)} s`);
} finally { await stop(); }

// Five jobs share the M3's memory. A render the GPU refused comes out black or patchy: try again, then fail loudly.
for (let attempt = 1; ; attempt++) {
  const b = spawnSync(process.env.BLENDER ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', join(here, 'truth_blender.py'), '--', work, out, ...rest],
    { encoding: 'utf8', maxBuffer: 1 << 28 });
  const log = b.stdout + b.stderr, starved = /Insufficient Memory|MTLCommandBufferError|out of memory/i.test(log);
  console.log(log.split('\n').filter(l => /^\[|Error|Traceback|File /.test(l) && !/MTLCommandBuffer/.test(l)).join('\n'));
  if (!starved) process.exit(b.status ?? 1);
  if (attempt === 3) { console.log('Error: the GPU ran out of memory three times; no truth picture. Run again later.'); rmSync(join(out, 'truth.jpg'), { force: true }); rmSync(join(out, 'compare.jpg'), { force: true }); process.exit(1); }
  console.log('the GPU ran out of memory; rendering again in 40 s');
  await new Promise(r => setTimeout(r, 40000));
}
