import test from 'node:test';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createLauncher, isLauncher, localPorts } from '../server.mjs';

async function listen(server, port = 0) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function ports() {
  const slots = [createServer(), createServer(), createServer()];
  const result = await Promise.all(slots.map(s => listen(s)));
  for (const slot of slots) slot.close();
  return result;
}

async function setup(t, { includeParallax = false, ...options } = {}) {
  const home = await mkdtemp(join(tmpdir(), 'game suite '));
  const launcher = join(home, 'launcher');
  const publicDir = join(launcher, 'public');
  await mkdir(publicDir, { recursive: true });
  await writeFile(join(publicDir, 'index.html'), 'home');
  await writeFile(join(launcher, 'hidden.txt'), 'private');
  await symlink(join(launcher, 'hidden.txt'), join(publicDir, 'escape'));
  const [crosswind, afterlight, parallax] = await ports();
  const gamePorts = { crosswind, afterlight, parallax };
  const installed = includeParallax ? Object.keys(gamePorts) : ['crosswind', 'afterlight'];
  for (const id of installed) {
    const dir = join(home, id);
    await mkdir(join(dir, 'dist'), { recursive: true });
    await writeFile(join(dir, 'dist/index.html'), 'fixture');
    await writeFile(join(dir, 'preview.jpg'), 'cover-' + id);
    await writeFile(join(dir, 'package.json'), JSON.stringify({
      name: id,
      scripts: { start: 'node stub.cjs', lan: 'node stub.cjs --lan' }
    }));
    await writeFile(join(dir, 'stub.cjs'), `
      const http = require('node:http');
      const fs = require('node:fs');
      fs.appendFileSync('starts', '1');
      const bind = fs.existsSync('ipv6') ? '::1' : '127.0.0.1';
      const onReady = () => console.log('fixture-' + process.argv.includes('--lan'));
      if (fs.existsSync('fail')) process.exit(9);
      if (fs.existsSync('hang')) setInterval(() => {}, 60000);
      else http.createServer((req, res) => {
        if (req.url === '/api/info' && !fs.existsSync('foreign')) {
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ lan: process.argv.includes('--lan'), players: 0, urls: ['http://127.0.0.1:${gamePorts[id]}'] }));
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(fs.existsSync('foreign') ? fs.readFileSync('foreign') : 'fixture');
      }).listen(${gamePorts[id]}, bind, onReady);
    `);
  }
  const server = createLauncher({ root: launcher, ports: gamePorts, ...options });
  const port = await listen(server);
  const url = 'http://127.0.0.1:' + port;
  const get = (path, opts) => fetch(url + path, opts);
  const post = (id, action = 'start', mode = 'solo') => get('/api/' + id + '/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: url }, body: JSON.stringify({ mode })
  });
  const games = async () => (await (await get('/api/status')).json()).games;
  const wait = async (id, state) => {
    let game;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      game = (await games()).find(g => g.id === id);
      if (game.state === state) return game;
      if (game.state === 'error') assert.fail(game.error);
      if (game.state === 'running' && state === 'error') assert.fail('Unexpected handoff to ' + game.url);
      await delay(80);
    }
    assert.fail('Expected ' + state + ', got ' + JSON.stringify(game));
  };
  t.after(async () => {
    await server.shutdown();
    await rm(home, { recursive: true, force: true });
  });
  return { home, launcher, server, port, get, post, games, wait, gamePorts };
}

test('serves only launcher assets and known previews, reports what is installed', async t => {
  const { get, games, port } = await setup(t);
  assert.equal(await isLauncher(port), true);
  assert.equal(await (await get('/')).text(), 'home');
  const cover = await get('/previews/crosswind.jpg');
  assert.equal(cover.headers.get('content-type'), 'image/jpeg');
  assert.equal(await cover.text(), 'cover-crosswind');
  for (const path of ['/escape', '/%2e%2e%2fhidden.txt', '/previews/parallax.jpg', '/previews/other.jpg', '/api/unknown']) {
    assert.equal((await get(path)).status, 404);
  }
  assert.deepEqual((await games()).map(g => [g.id, g.available, g.state]), [
    ['crosswind', true, 'stopped'], ['afterlight', true, 'stopped'], ['parallax', false, 'stopped']
  ]);
});

test('rejects unexpected callers, unknown games, unavailable projects, invalid launch modes', async t => {
  const { get, post, games } = await setup(t);
  const path = '/api/crosswind/start';
  assert.equal((await get(path, { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await get(path, { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
  assert.equal((await get(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await post('other')).status, 404);
  assert.equal((await post('parallax')).status, 409);
  assert.equal((await post('afterlight', 'start', 'lan')).status, 400);
  assert.equal((await post('crosswind', 'start', 'invalid')).status, 400);
  assert.equal((await games()).every(g => g.state === 'stopped'), true);
});

test('concurrent start is idempotent, LAN needs explicit selection, stop releases ports', async t => {
  const { post, wait, home, launcher, server, gamePorts } = await setup(t);
  const responses = await Promise.all([post('crosswind'), post('crosswind'), post('afterlight')]);
  assert.ok(responses.every(r => r.ok));
  const game = await wait('crosswind', 'running');
  assert.equal(game.mode, 'solo');
  assert.equal(game.managed, true);
  assert.deepEqual(game.lanUrls, []);
  assert.equal(await (await fetch(game.url)).text(), 'fixture');
  await wait('afterlight', 'running');
  assert.equal(await readFile(join(home, 'crosswind', 'starts'), 'utf8'), '1');
  assert.equal((await post('crosswind', 'start', 'lan')).status, 409);
  assert.ok((await post('crosswind', 'stop')).ok);
  await wait('crosswind', 'stopped');
  assert.ok((await post('crosswind', 'start', 'lan')).ok);
  assert.equal((await wait('crosswind', 'running')).mode, 'lan');
  assert.match(await readFile(join(launcher, 'logs', 'crosswind.log'), 'utf8'), /fixture-true/);
  assert.match(await readFile(join(launcher, 'logs', 'afterlight.log'), 'utf8'), /fixture-false/);
  await server.shutdown();
  for (const port of [gamePorts.crosswind, gamePorts.afterlight]) {
    const probe = createServer();
    await listen(probe, port);
    probe.close();
  }
});

test('Parallax keeps the host on localhost and exposes LAN only after explicit opt-in', async t => {
  const { post, get, wait, home, launcher, gamePorts } = await setup(t, { includeParallax: true });
  const log = join(launcher, 'logs', 'parallax.log');
  const hostUrl = 'http://localhost:' + gamePorts.parallax + '/';
  const solo = await get('/api/parallax/start', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.ok(solo.ok);
  const first = await wait('parallax', 'running');
  assert.equal(first.mode, 'solo');
  assert.equal(first.url, hostUrl);
  assert.deepEqual(first.lanUrls, []);
  assert.match(await readFile(log, 'utf8'), /fixture-false/);
  assert.equal((await post('parallax', 'start', 'lan')).status, 409);
  assert.ok((await post('parallax', 'stop')).ok);
  assert.ok((await post('parallax', 'start', 'lan')).ok);
  const hosted = await wait('parallax', 'running');
  assert.equal(hosted.mode, 'lan');
  assert.equal(hosted.url, hostUrl);
  assert.equal(await (await fetch(hosted.url)).text(), 'fixture');
  for (const address of hosted.lanUrls) {
    const link = new URL(address);
    assert.equal(link.port, String(gamePorts.parallax));
    assert.notEqual(link.hostname, 'localhost');
  }
  assert.match(await readFile(log, 'utf8'), /fixture-true/);
  assert.ok((await post('parallax', 'stop')).ok);
  assert.deepEqual((await wait('parallax', 'stopped')).lanUrls, []);
  await writeFile(join(home, 'parallax', 'package.json'), JSON.stringify({ scripts: { start: 'node stub.cjs' } }));
  assert.equal((await post('parallax', 'start', 'lan')).status, 409);
});

test('library and Afterlight avoid unrelated listeners without moving either LAN endpoint', async t => {
  const { port: library } = await setup(t);
  const other = createServer((req, res) => res.end('busy'));
  t.after(() => other.close());
  const busy = await listen(other);
  const [free] = await ports();
  assert.equal((await localPorts(library, free)).port, library);
  assert.deepEqual(await localPorts(library, busy), {
    port: library, ports: { crosswind: 4781, afterlight: 4882, parallax: 4783 }
  });
  assert.equal((await localPorts(busy, free)).ports.afterlight, free);
  assert.deepEqual(await localPorts(busy, busy), {
    port: 4880, ports: { crosswind: 4781, afterlight: 4882, parallax: 4783 }
  });
  assert.equal(await (await fetch('http://127.0.0.1:' + busy)).text(), 'busy');
});

test('a different app answering on IPv6 localhost keeps its port even alongside an IPv4 library', async t => {
  const { port } = await setup(t);
  const other = createServer((req, res) => res.end('IPv6 app'));
  other.listen(port, '::1');
  await once(other, 'listening');
  t.after(() => other.close());
  const [free, fallback] = await ports();
  assert.equal((await localPorts(port, free, fallback)).port, fallback);
  await assert.rejects(localPorts(port, free, port), /Another application/);
  assert.equal(await isLauncher(port), true);
  assert.equal(await (await fetch('http://[::1]:' + port)).text(), 'IPv6 app');
});

test('existing unrelated process is never used, replaced or killed', async t => {
  const { post, gamePorts, wait } = await setup(t);
  const foreign = createServer((req, res) => res.end('unrelated'));
  t.after(() => foreign.close());
  await listen(foreign, gamePorts.crosswind);
  assert.equal(await isLauncher(gamePorts.crosswind), false);
  await post('crosswind');
  const game = await wait('crosswind', 'error');
  assert.match(game.error, /port/i);
  assert.equal(game.managed, false);
  await post('crosswind', 'stop');
  assert.equal(await (await fetch(game.url)).text(), 'unrelated');
});

test('failures include log path and permit retry', async t => {
  const { post, home, wait } = await setup(t);
  const file = join(home, 'crosswind', 'fail');
  await writeFile(file, '');
  await post('crosswind');
  assert.match((await wait('crosswind', 'error')).error, /crosswind\.log/);
  await rm(file);
  await post('crosswind');
  await wait('crosswind', 'running');
});

test('hangs time out cleanly', async t => {
  const { post, home, wait } = await setup(t, { timeout: 1700 });
  await writeFile(join(home, 'afterlight', 'hang'), '');
  await post('afterlight');
  assert.match((await wait('afterlight', 'error')).error, /timed out/i);
});

async function manualGame(t, home, id) {
  const external = spawn(process.execPath, ['stub.cjs'], {
    cwd: join(home, id), stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(() => { if (external.exitCode === null && !external.signalCode) external.kill(); });
  await once(external.stdout, 'data');
  return external;
}

for (const portable of [false, true]) {
  test('rejects a different app served from the same game directory (' + (portable ? 'portable' : 'dev') + ')', async t => {
    const { home, gamePorts, post, wait } = await setup(t, { includeParallax: true,
      portable: portable ? { entry: 'must-not-start', logs: tmpdir() } : undefined });
    const other = '<h1>OTHER LOCAL APP</h1>';
    await writeFile(join(home, 'parallax', 'foreign'), other);
    await manualGame(t, home, 'parallax');
    assert.ok((await post('parallax')).ok);
    const game = await wait('parallax', 'error');
    assert.match(game.error, /port.*busy/i);
    assert.equal(game.managed, false);
    await post('parallax', 'stop');
    assert.equal(await (await fetch('http://127.0.0.1:' + gamePorts.parallax + '/')).text(), other);
  });
}

test('a static preview of the matching game page cannot impersonate a match host', async t => {
  const { home, post, wait } = await setup(t);
  await writeFile(join(home, 'crosswind', 'foreign'), 'fixture');
  await manualGame(t, home, 'crosswind');
  await post('crosswind');
  assert.match((await wait('crosswind', 'error')).error, /port.*busy/i);
});

test('a manually launched game is reusable but never owned or stopped by the launcher', {
  skip: process.platform !== 'darwin'
}, async t => {
  const { home, gamePorts, post, wait, server } = await setup(t);
  await manualGame(t, home, 'crosswind');
  const url = 'http://127.0.0.1:' + gamePorts.crosswind + '/';
  assert.ok((await post('crosswind')).ok);
  const game = await wait('crosswind', 'running');
  assert.equal(game.managed, false);
  assert.equal((await post('crosswind', 'stop')).status, 409);
  await server.shutdown();
  assert.equal(await (await fetch(url)).text(), 'fixture');
});

test('a closed external game disappears from the launcher and a new session can start', {
  skip: process.platform !== 'darwin'
}, async t => {
  const { home, post, wait } = await setup(t);
  const external = await manualGame(t, home, 'afterlight');
  await post('afterlight');
  assert.equal((await wait('afterlight', 'running')).managed, false);
  const exited = once(external, 'exit');
  external.kill();
  await exited;
  await wait('afterlight', 'stopped');
  assert.ok((await post('afterlight')).ok);
  assert.equal((await wait('afterlight', 'running')).managed, true);
});

test('localhost-only games that prefer the IPv6 loopback can start', async t => {
  const { home, post, wait } = await setup(t);
  await writeFile(join(home, 'afterlight', 'ipv6'), '');
  assert.ok((await post('afterlight')).ok);
  const game = await wait('afterlight', 'running');
  assert.equal(await (await fetch(game.url)).text(), 'fixture');
});

test('Finder entry rejects old Node versions and opens the launcher on supported versions', async t => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const home = await mkdtemp(join(tmpdir(), 'finder check '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const bin = join(home, '.local/node/bin');
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, 'node'), `#!/bin/sh
if [ "$1" = '-e' ]; then
  exec "$REAL_NODE" -e "Object.defineProperty(process.versions, 'node', {value:process.env.TEST_VERSION}); $2"
fi
printf '%s' "$*"
`, { mode: 0o755 });
  await writeFile(join(bin, 'npm'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const launch = version => run(join(import.meta.dirname, '..', 'Play Games.command'), [], {
    env: { HOME: home, PATH: '/usr/bin:/bin', REAL_NODE: process.execPath, TEST_VERSION: version }
  });
  for (const version of ['20.19.0', '22.12.1']) await assert.rejects(launch(version), /22\.13 or newer/);
  for (const version of ['22.13.0', '24.18.0']) assert.equal((await launch(version)).stdout, './server.mjs --open');
});
