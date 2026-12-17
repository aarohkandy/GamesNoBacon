import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(root, '../../parallax');
const routes = [
  ['/tasks-vision/', path.join(root, 'node_modules/@mediapipe/tasks-vision')],
  ['/vision/', path.join(appRoot, 'public/vision')],
  ['/', path.join(root, 'static')]
];

const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.task', 'application/octet-stream']
]);

function resolveRequest(urlPath) {
  for (const [prefix, base] of routes) {
    if (!urlPath.startsWith(prefix)) continue;
    const relative = prefix === '/' ? (urlPath === '/' ? 'index.html' : urlPath.slice(1)) : urlPath.slice(prefix.length);
    const candidate = path.resolve(base, relative);
    if (candidate === base || candidate.startsWith(`${base}${path.sep}`)) return candidate;
  }
  return null;
}

const server = http.createServer(async (request, response) => {
  try {
    const urlPath = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    const file = resolveRequest(urlPath);
    if (!file || !(await stat(file)).isFile()) throw new Error('missing');
    response.writeHead(200, {
      'Content-Type': types.get(path.extname(file)) || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});

server.listen(4793, '127.0.0.1', () => console.log('Camera QA fixture server at http://127.0.0.1:4793'));

