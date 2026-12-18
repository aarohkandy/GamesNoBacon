// Run with the Node binary inside the finished bundle. No browser, npm or fixed ports.
import assert from 'node:assert/strict';
import { checkVoices } from './assets.mjs';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, realpath, readFile, readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const app = process.argv[2];
const fixture = process.argv[3] === 'fixture';
assert.equal(await realpath(process.execPath), await realpath(join(app, 'Contents/Helpers/node')));
const entry = pathToFileURL(join(app, 'Contents/Resources/Suite/launcher/arcade.mjs')).href;
const { startArcade } = await import(entry);
const logs = await mkdtemp(join(tmpdir(), 'arcade-check-'));

async function nativeSignal(preferred, fallback) {
  const controller = join(app, 'Contents/MacOS/PlayArcade');
  const { stdout } = await promisify(execFile)(controller,
    ['--check-runtime', String(preferred), String(fallback)], { timeout: 20000 });
  return stdout.trim();
}

async function reserve(port = 0) {
  const server = createServer((req, res) => res.end('other app'));
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function settings() {
  const listeners = [];
  try {
    for (let i = 0; i < 4; i++) listeners.push(await reserve());
    const [port, crosswind, afterlight, parallax] = listeners.map(s => s.address().port);
    return { port, ports: { crosswind, afterlight, parallax }, logs };
  } finally {
    for (const server of listeners) server.close();
  }
}

async function run() {
  const options = await settings();
  const base = 'http://127.0.0.1:' + options.port;
  const get = async (path, init) => {
    const reply = await fetch(new URL(path, base), { signal: AbortSignal.timeout(7000), ...init });
    assert.ok(reply.ok, path + ' returned ' + reply.status);
    return reply;
  };
  const post = (game, action, mode = 'solo') => get('/api/' + game + '/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode })
  });
  const collision = await reserve(options.port);
  try {
    await assert.rejects(startArcade(options), /Another application/);
    // The native controller must receive the actual fallback port, even when
    // the primary library address belongs to another application.
    const fallback = options.ports.crosswind;
    assert.equal(await nativeSignal(options.port, fallback), 'READY ' + fallback);
    assert.equal(await (await get('/')).text(), 'other app');
  } finally { collision.close(); }

  const child = spawn(process.execPath, ['--input-type=module', '-e',
    'import { supervise } from ' + JSON.stringify(entry) + '; await supervise(' + JSON.stringify(options) + ');'
  ], { stdio: ['pipe', 'pipe', 'inherit'], cwd: logs });
  const exited = once(child, 'exit');
  try {
    const signal = await Promise.race([once(child.stdout, 'data'), exited]);
    assert.equal(String(signal[0]).trim(), 'READY ' + options.port);
    assert.equal(await nativeSignal(options.port, options.ports.crosswind), 'REUSED ' + options.port);
    const busy = await reserve(options.ports.crosswind);
    try {
      assert.equal(await nativeSignal(busy.address().port, options.port), 'REUSED ' + options.port);
    } finally { busy.close(); }
    assert.equal(await startArcade(options), null, 'Should reuse the existing library');
    assert.match(await (await get('/')).text(), /library/i);
    const initial = await (await get('/api/status')).json();
    assert.equal(initial.games.length, 3);
    assert.ok(initial.games.every(g => g.available && g.state === 'stopped'));
    for (const game of initial.games) {
      const id = game.id;
      await (await get('/previews/' + id + '.jpg')).arrayBuffer();
      await post(id, 'start');
      const deadline = Date.now() + 30000;
      let running = false;
      while (Date.now() < deadline) {
        const state = (await (await get('/api/status')).json()).games.find(g => g.id === id);
        if (state.state === 'error') {
          const detail = await readFile(join(logs, id + '.log'), 'utf8');
          throw Error(id + ': ' + state.error + '\n' + detail.slice(-1400));
        }
        if (state.state === 'running') { running = true; break; }
        await sleep(150);
      }
      assert.ok(running, id + ' timed out');
      const html = await (await get(game.url)).text();
      if (fixture) assert.equal(html, id);
      else {
        assert.match(html, /<html/i);
        for (const [, src] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
          if (src.startsWith('data:')) continue;
          const url = new URL(src, game.url);
          assert.equal(url.origin, new URL(game.url).origin, 'Remote dependency in ' + id + ': ' + src);
          await (await get(url.href)).arrayBuffer();
        }
        const dist = join(app, 'Contents/Resources/Suite', id, 'dist');
        if (id === 'afterlight') {
          const [take] = await checkVoices(dist);
          const reply = await get(game.url + take, { headers: { Range: 'bytes=0-31' } });
          assert.equal(reply.status, 206, 'Voice seeking requires byte-range support');
          assert.equal((await reply.arrayBuffer()).byteLength, 32);
        } else {
          const assets = (await readdir(join(dist, 'assets')))
            .filter(name => /\.(?:js|css)$/.test(name)).map(name => 'assets/' + name);
          if (id === 'parallax') {
            assert.match(await (await get(game.url + 'roam.html')).text(), /<html/i);
            assets.push('models/tern.glb', 'models/kestrel.glb', 'vision/hand_landmarker.task', 'vision/face_landmarker.task',
              'vision/pose_landmarker_lite.task', 'vision/wasm/vision_wasm_module_internal.wasm',
              'vision/wasm/vision_wasm_module_internal.js');
          }
          for (const asset of assets) {
            const data = await (await get(game.url + asset)).arrayBuffer();
            assert.equal(data.byteLength, (await stat(join(dist, asset))).size, 'Unexpected length for ' + asset);
          }
        }
      }
      // Keep the final session alive to test native controller cleanup.
      if (id !== 'parallax') await post(id, 'stop');
    }
  } finally {
    child.stdin.end();
    const timer = setTimeout(() => child.kill('SIGKILL'), 8000);
    const [code, signal] = await exited;
    clearTimeout(timer);
    assert.equal(code, 0, 'Arcade did not stop cleanly: ' + signal);
  }
  for (const port of [options.port, ...Object.values(options.ports)]) (await reserve(port)).close();
  console.log((fixture ? 'Fixture' : 'Production') + ' verified with bundled ' + process.version +
    '. Three games, native READY and REUSED on fallback ports, and shutdown passed on private temporary ports.');
}
try { await run(); }
finally { await rm(logs, { recursive: true, force: true }); }
