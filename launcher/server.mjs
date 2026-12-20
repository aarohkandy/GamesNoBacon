import { createServer } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const filename = fileURLToPath(import.meta.url);
const rootDir = dirname(filename);
const host = '127.0.0.1';
const launcherId = 'local-game-suite';
const defaults = { crosswind: 4781, afterlight: 4782, parallax: 4783 };
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json'
};

function lanUrls(port) {
  const urls = new Set();
  for (const addresses of Object.values(networkInterfaces())) {
    for (const { address, family, internal } of addresses ?? []) {
      if (family === 'IPv4' && !internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) {
        urls.add('http://' + address + ':' + port + '/');
      }
    }
  }
  return [...urls];
}

function occupied(port, address) {
  return new Promise(resolve => {
    const socket = connect({ host: address, port });
    const done = value => { socket.destroy(); resolve(value); };
    socket.setTimeout(650, () => done(true));
    socket.once('connect', () => done(true));
    socket.once('error', error => done(!['ECONNREFUSED', 'EAFNOSUPPORT', 'ENETUNREACH'].includes(error.code)));
  });
}

// Only reuse a manual launch if macOS confirms who owns its listening socket.
async function existingGame(port, dir) {
  if (process.platform !== 'darwin') return null;
  try {
    const { stdout } = await run('/usr/sbin/lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpn'], { timeout: 6000 });
    const pids = [...stdout.matchAll(/^p(\d+)$/gm)];
    if (pids.length !== 1) return null;
    const cwd = await run('/usr/sbin/lsof', ['-a', '-p', pids[0][1], '-d', 'cwd', '-Fn'], { timeout: 6000 });
    const folder = cwd.stdout.match(/^n(.+)$/m)?.[1];
    if (!folder || realpathSync(folder) !== realpathSync(dir)) return null;
    return { pid: Number(pids[0][1]), mode: /^n\*:/m.test(stdout) ? 'lan' : 'solo' };
  } catch (error) {
    // A listener may disappear during a lookup. Never take over an unverifiable port.
    console.warn('Cannot identify listener on port ' + port + ': ' + error.message);
    return null;
  }
}

// A working directory alone cannot distinguish a game from another local server.
async function probe(url, type, limit) {
  const response = await fetch(url, { signal: AbortSignal.timeout(1500), redirect: 'manual' });
  if (response.status !== 200 || response.headers.get('content-type')?.split(';')[0] !== type) {
    await response.body?.cancel();
    return null;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function ready({ url, dir, id, mode, port }) {
  try {
    const index = await readFile(join(dir, 'dist', 'index.html'));
    const html = await probe(url, 'text/html', index.length);
    if (!html?.equals(index)) return false;
    if (id === 'afterlight') return true;
    // A static preview can serve identical HTML but has no live match API.
    const data = await probe(new URL('/api/info', url), 'application/json', 16384);
    if (!data) return false;
    const info = JSON.parse(data.toString('utf8'));
    return info?.lan === (mode === 'lan') && Number.isInteger(info.players) &&
      Array.isArray(info.urls) && info.urls.includes('http://127.0.0.1:' + port);
  } catch (error) {
    if (error.code === 'ENOENT' || error.name === 'TimeoutError' || error instanceof SyntaxError ||
        error.cause?.code || error.cause?.name === 'SocketError') return false;
    throw error;
  }
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    // Darwin may briefly retain only non-signalable zombies after group SIGTERM.
    if (signal === 0 && error.code === 'EPERM' && process.platform === 'darwin') return false;
    throw error;
  }
}

async function terminate(child) {
  if (!child?.pid || !signalGroup(child.pid, 'SIGTERM')) return;
  for (let n = 0; n < 40; n++) {
    await delay(50);
    if (!signalGroup(child.pid, 0)) return;
  }
  signalGroup(child.pid, 'SIGKILL');
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

class Game {
  state = 'stopped';
  mode = 'solo';
  error = null;
  active = null;
  externalPid = null;
  stopping = null;

  constructor(root, id, port, timeout, portable) {
    this.id = id;
    this.port = port;
    this.timeout = timeout;
    this.dir = resolve(root, '..', id);
    this.portable = portable;
    this.log = join(portable?.logs ?? join(root, 'logs'), id + '.log');
    this.url = 'http://localhost:' + port + '/';
  }

  script(mode) {
    if (this.portable) return existsSync(join(this.dir, 'dist', 'index.html'));
    try {
      const manifest = JSON.parse(readFileSync(join(this.dir, 'package.json'), 'utf8'));
      return Boolean(manifest.scripts?.[mode === 'lan' ? 'lan' : 'start']);
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) return false;
      throw error;
    }
  }

  status() {
    if (this.state === 'running' && this.externalPid) {
      try {
        process.kill(this.externalPid, 0);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
        this.externalPid = null;
        this.state = 'stopped';
      }
    }
    const { id, port, state, mode, url, error } = this;
    return {
      id, port, state, mode, url, error,
      managed: Boolean(this.active), available: this.script('solo'),
      lanUrls: state === 'running' && mode === 'lan' ? lanUrls(port) : []
    };
  }

  async start(mode) {
    const supportsLan = this.id === 'crosswind' || this.id === 'parallax';
    if (mode !== 'solo' && !(mode === 'lan' && supportsLan)) fail(400, 'Unsupported game mode.');
    if (this.state === 'stopping') fail(409, 'Wait for the game to stop.');
    if (this.state === 'running' && !this.active && !(await ready(this))) this.state = 'stopped';
    if (this.state === 'starting' || this.state === 'running') {
      if (mode !== this.mode) fail(409, 'Stop the current session before changing modes.');
      return;
    }
    if (!this.script(mode)) fail(409, 'This game is missing its ' + mode + ' launch script.');
    this.externalPid = null;
    this.state = 'starting';
    this.error = null;
    this.mode = mode;
    const attempt = this.active = {};
    this.launch(attempt).catch(error => this.finish(attempt, error.message));
  }

  async launch(attempt) {
    const used = await Promise.all([occupied(this.port, host), occupied(this.port, '::1')]);
    if (this.active !== attempt) return;
    if (used.some(Boolean)) {
      const listener = await ready(this) && await existingGame(this.port, this.dir);
      if (this.active !== attempt) return;
      if (listener?.mode !== this.mode) throw new Error('Port ' + this.port + ' is busy. Close the other server and try again.');
      this.externalPid = listener.pid;
      this.active = null;
      this.state = 'running';
      return;
    }
    mkdirSync(dirname(this.log), { recursive: true });
    const fd = openSync(this.log, 'w', 0o600);
    try {
      const command = this.portable ? process.execPath : 'npm';
      const args = this.portable ? [this.portable.entry, this.id, this.mode] :
        (this.mode === 'lan' ? ['run', 'lan'] : ['start']);
      attempt.child = spawn(command, args, {
        cwd: this.dir, stdio: this.portable ? ['ignore', fd, fd, 'ipc'] : ['ignore', fd, fd], detached: true,
        env: { ...process.env, PORT: String(this.port), BROWSER: 'none' }
      });
    } finally {
      closeSync(fd);
    }
    const logHint = this.portable ? ' Use Show Logs in the Arcade menu.' : ' See logs/' + this.id + '.log.';
    attempt.child.once('error', error => this.finish(attempt, error.message + logHint));
    attempt.child.once('exit', (code, signal) => {
      this.finish(attempt, 'Game server exited (' + (signal || code) + ').' + logHint);
    });
    const deadline = Date.now() + this.timeout;
    while (this.active === attempt) {
      if (await ready(this)) {
        if (this.active === attempt) this.state = 'running';
        return;
      }
      if (Date.now() > deadline) throw new Error('Game startup timed out.' + logHint);
      await delay(250);
    }
  }

  async finish(attempt, error = null) {
    if (this.active !== attempt) return;
    this.active = null;
    this.state = 'stopping';
    this.stopping = terminate(attempt.child).catch(cause => {
      console.error('Could not stop ' + this.id + ':', cause);
      error = 'Could not stop the game server. Check the launcher terminal.';
    });
    await this.stopping;
    this.stopping = null;
    this.error = error;
    this.state = error ? 'error' : 'stopped';
  }

  async stop() {
    if (this.active) await this.finish(this.active);
    else if (this.stopping) await this.stopping;
    else if (this.state === 'running') fail(409, 'This game was started separately. Stop it in its original terminal.');
    else { this.state = 'stopped'; this.error = null; }
  }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') fail(415, 'Expected JSON.');
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2048) fail(413, 'Request too large.');
  }
  let value;
  try { value = JSON.parse(body); } catch { fail(400, 'Malformed JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Expected a JSON object.');
  return value;
}

async function asset(res, directory, path) {
  const type = mime[extname(path)];
  if (!type || path.includes('\0')) fail(404, 'Asset not found.');
  try {
    const file = await realpath(join(directory, path));
    if (!file.startsWith(realpathSync(directory) + sep)) fail(404, 'Asset not found.');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': type });
    res.end(body);
  } catch (error) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) fail(404, 'Asset not found.');
    throw error;
  }
}

export function createLauncher({ root = rootDir, ports = defaults, timeout = 120000, portable } = {}) {
  const games = new Map(Object.entries(ports).map(([id, port]) => [id, new Game(root, id, port, timeout, portable)]));
  let closing = false;
  async function handle(req, res) {
    const authority = req.headers.host;
    const port = req.socket.localPort;
    if (![host + ':' + port, 'localhost:' + port].includes(authority)) fail(403, 'Local clients only.');
    if (req.headers.origin && req.headers.origin !== 'http://' + authority) fail(403, 'Invalid origin.');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const { pathname } = new URL(req.url, 'http://' + authority);
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (pathname === '/api/health') return json(res, 200, { launcher: launcherId });
      if (pathname === '/api/status') return json(res, 200, { games: [...games.values()].map(g => g.status()) });
      const cover = pathname.match(/^\/previews\/([a-z]+)\.jpg$/);
      if (cover && games.has(cover[1])) return asset(res, games.get(cover[1]).dir, 'preview.jpg');
      let path;
      try { path = decodeURIComponent(pathname); } catch { fail(400, 'Malformed URL.'); }
      return asset(res, join(root, 'public'), path === '/' ? 'index.html' : path);
    }
    if (req.method !== 'POST') fail(405, 'Unsupported method.');
    const route = pathname.match(/^\/api\/([a-z]+)\/(start|stop)$/);
    const game = route && games.get(route[1]);
    if (!game) fail(404, 'Unknown game or action.');
    const body = await readBody(req);
    if (closing) fail(503, 'Launcher shutting down.');
    if (route[2] === 'start') await game.start(body.mode ?? 'solo');
    else await game.stop();
    return json(res, 200, game.status());
  }
  const server = createServer((req, res) => {
    handle(req, res).catch(error => {
      if (!error.status) console.error(error);
      json(res, error.status || 500, { error: error.status ? error.message : 'Launcher error. Check the terminal.' });
    });
  });
  server.shutdown = async () => {
    if (closing) return;
    closing = true;
    server.close();
    server.closeAllConnections();
    await Promise.all([...games.values()].filter(g => g.active || g.stopping).map(g => g.stop()));
  };
  return server;
}

export async function isLauncher(port) {
  try {
    const data = await probe('http://' + host + ':' + port + '/api/health', 'application/json', 4096);
    return Boolean(data && JSON.parse(data.toString('utf8'))?.launcher === launcherId);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError || error.name === 'TimeoutError') return false;
    throw error;
  }
}

// Keep stable browser origins across restarts. The two shooters retain their
// advertised LAN ports, especially the port validated by the Parallax guest.
export async function localPorts(port = 4780, afterlight = defaults.afterlight, fallback = 4880) {
  // The library binds IPv4. Browsers can prefer an unrelated IPv6 listener on localhost.
  if (await occupied(port, '::1') || (await occupied(port, host) && !await isLauncher(port))) {
    if (await occupied(fallback, '::1')) throw Error('Another application is using port ' + fallback + '.');
    port = fallback;
  }
  if (afterlight && (await occupied(afterlight, host) || await occupied(afterlight, '::1')) &&
      !await existingGame(afterlight, join(rootDir, '..', 'afterlight'))) {
    afterlight = 4882;
  }
  return { port, ports: { ...defaults, afterlight } };
}

async function main() {
  const { port, ports } = await localPorts();
  const server = createLauncher({ ports });
  const url = 'http://localhost:' + port + '/';
  const open = process.argv.includes('--open');
  function show() {
    console.log('Play games at ' + url);
    if (open) run('/usr/bin/open', [url]).catch(error => console.error('Open the URL above. ' + error.message));
  }
  server.on('error', async error => {
    if (error.code === 'EADDRINUSE' && await isLauncher(port)) return show();
    console.error(error.code === 'EADDRINUSE' ? 'Another app is using port ' + port + '.' : error);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    show();
    console.log('Keep this window open. Press Control-C to stop the launcher and its games.');
    const stop = () => server.shutdown().catch(error => { console.error(error); process.exitCode = 1; });
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, stop);
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === filename) await main();
