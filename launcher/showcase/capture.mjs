import { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { verify } from './verify.mjs';
import { listenToMix, record } from './record.mjs';

const base = import.meta.dirname;
const workspace = resolve(base, '../..');
const scenes = {
  crosswind: ['crosswind', 'storm', 'Crosswind - Blackwater'],
  orbital: ['parallax', 'cape', 'Parallax - Aphelion'],
  flypast: ['parallax', 'cape', 'Parallax - Transfer Flypast'],
  city: ['parallax', 'ridge', 'Parallax - Rain District'],
  helm: ['afterlight', '', 'Afterlight - The Crossing'],
  lantern: ['afterlight', '', 'Afterlight - The Lantern'],
};
const name = process.argv[2];
assert.ok(Object.hasOwn(scenes, name), 'Choose one of ' + Object.keys(scenes).join(', '));
const [game, arena, title] = scenes[name];

async function serve() {
  const root = resolve(workspace, game, 'dist');
  if (game === 'afterlight') {
    const { createGameServer } = await import('../../afterlight/scripts/server.mjs');
    const server = createGameServer(root);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    return { port: address.port, close: () => new Promise(resolve => server.close(resolve)) };
  }
  const { startHost } = game === 'parallax' ? await import('../../parallax/tactical/server/host.js')
    : await import('../../crosswind/server/host.js');
  return startHost({ root, port: 0, lan: false });
}

async function run(dir) {
  const { chromium } = await import('../qa/node_modules/playwright/index.mjs');
  const route = await import('./' + game + '.mjs');
  const suffix = { lantern: 'Lantern', flypast: 'Flypast' }[name] ?? '';
  const prepare = route['prepare' + suffix], play = route['play' + suffix];
  const host = await serve();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true,
      args: ['--enable-gpu', '--use-angle=metal', '--disable-background-timer-throttling'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => { console.error(e); errors.push(String(e)); });
    await page.addInitScript(listenToMix);
    const query = arena ? '?arena=' + arena + (game === 'parallax' ? '&qa=1' : '') : '';
    const response = await page.goto('http://127.0.0.1:' + host.port + '/' + query);
    assert.equal(response.status(), 200);
    const state = await prepare(page, arena);
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return value;
    });
    console.log(title, renderer);
    assert.match(renderer, /Apple|Metal/);
    assert.doesNotMatch(renderer, /SwiftShader/i);
    await record(page, dir, () => play(page, arena, state));
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await host.close();
  }
}

function encode(dir) {
  const { duration, audioTrim, fps, maxGap } = JSON.parse(readFileSync(join(dir, 'capture.json'), 'utf8'));
  assert.ok(fps > 15 && maxGap < 0.5 && duration > 5, 'Recording stuttered or too short, inspect the capture');
  const output = join(dir, 'clip.mp4');
  execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-threads', '2', '-filter_threads', '2',
    '-safe', '0', '-f', 'concat', '-i', 'frames.ffconcat', '-itsoffset', String(-audioTrim), '-i', 'mix.webm',
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'h264_videotoolbox', '-b:v', '9M', '-allow_sw', '0',
    '-metadata', 'title=' + title, '-c:a', 'aac', '-b:a', '160k', '-t', String(duration), '-movflags', '+faststart', output],
  { cwd: dir, stdio: 'inherit' });
  verify(output, duration);
  const folder = resolve(workspace, 'Gameplay');
  mkdirSync(folder, { recursive: true });
  const target = join(folder, title + '.mp4');
  renameSync(output, target);
  console.log(target, (statSync(target).size / 1e6).toFixed(1) + ' MB');
}

if (process.argv[3] === '--queued') {
  await run(process.argv[4]);
} else {
  const dir = mkdtempSync(join(base, '.take-'));
  try {
    execFileSync('python3', [resolve(base, '../one-browser.py'), process.execPath, import.meta.filename, name, '--queued', dir],
      { stdio: 'inherit' });
    encode(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
