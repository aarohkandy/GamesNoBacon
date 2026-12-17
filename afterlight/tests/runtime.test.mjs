import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createGameServer, gamePort } from '../scripts/server.mjs';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let fixtureRoot;
let server;
let baseUrl;

function request(pathname, options = {}) {
  const { headers, method = 'GET' } = options;

  return new Promise((resolve, reject) => {
    const req = http.request(
      `${baseUrl}${pathname}`,
      { headers, method },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            body: Buffer.concat(chunks),
            headers: response.headers,
            status: response.statusCode,
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

before(async () => {
  fixtureRoot = await mkdtemp(path.join(projectRoot, '.runtime-test-'));
  await mkdir(path.join(fixtureRoot, 'assets'));
  await writeFile(
    path.join(fixtureRoot, 'index.html'),
    '<!doctype html><title>Afterlight fixture</title>',
  );
  await writeFile(path.join(fixtureRoot, 'game.js'), 'export const light = true;\n');
  await writeFile(path.join(fixtureRoot, 'assets', 'still.webp'), Buffer.from('RIFFWEBP'));
  await writeFile(path.join(fixtureRoot, 'assets', 'display.woff2'), Buffer.from('wOF2font'));
  await writeFile(path.join(fixtureRoot, 'assets', 'score.m4a'), Buffer.from('M4A-audio'));

  server = createGameServer(fixtureRoot);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (fixtureRoot) await rm(fixtureRoot, { force: true, recursive: true });
});

test('uses the launcher port and retains the standalone default', () => {
  assert.equal(gamePort(),4782);
  assert.equal(gamePort('4892'),4892);
  for (const value of ['0','-1','65536','12.5','4892oops','/tmp/server.sock']) {
    assert.throws(() => gamePort(value), /PORT/);
  }
});

test('serves the game root and supports HEAD requests', async () => {
  const getResponse = await request('/');
  assert.equal(getResponse.status, 200);
  assert.match(getResponse.headers['content-type'], /^text\/html(?:;|$)/);
  assert.equal(getResponse.body.toString(), '<!doctype html><title>Afterlight fixture</title>');
  assert.equal(getResponse.headers['content-length'], String(getResponse.body.length));

  const headResponse = await request('/', { method: 'HEAD' });
  assert.equal(headResponse.status, 200);
  assert.equal(headResponse.body.length, 0);
  assert.equal(headResponse.headers['content-length'], getResponse.headers['content-length']);
});

test('sets useful MIME types for browser assets', async () => {
  const expectedTypes = new Map([
    ['/game.js', /^(?:text|application)\/javascript(?:;|$)/],
    ['/assets/still.webp', /^image\/webp(?:;|$)/],
    ['/assets/display.woff2', /^font\/woff2(?:;|$)/],
    ['/assets/score.m4a', /^audio\/mp4(?:;|$)/],
  ]);

  for (const [pathname, expectedType] of expectedTypes) {
    const response = await request(pathname);
    assert.equal(response.status, 200, pathname);
    assert.match(response.headers['content-type'], expectedType, pathname);
  }
});

test('returns 404 for absent files and rejects traversal outside the static root', async () => {
  const missing = await request('/missing.txt');
  assert.equal(missing.status, 404);

  for (const pathname of ['/../package.json', '/%2e%2e/package.json', '/%2e%2e%2fpackage.json']) {
    const response = await request(pathname);
    assert.ok(
      response.status === 400 || response.status === 403 || response.status === 404,
      `${pathname} returned ${response.status}`,
    );
    assert.doesNotMatch(response.body.toString(), /"scripts"\s*:/);
  }
});

test('returns 400 for malformed URI escapes', async () => {
  const response = await request('/%E0%A4%A');
  assert.equal(response.status, 400);
});

test('supports validators and conditional GET', async () => {
  const initial = await request('/game.js');
  assert.equal(initial.status, 200);
  const etag = initial.headers.etag;
  const lastModified = initial.headers['last-modified'];
  assert.ok(etag || lastModified, 'server should provide ETag or Last-Modified');

  const headers = etag
    ? { 'If-None-Match': etag }
    : { 'If-Modified-Since': lastModified };
  const conditional = await request('/game.js', { headers });
  assert.equal(conditional.status, 304);
  assert.equal(conditional.body.length, 0);
});

test('serves byte ranges and rejects unsatisfiable ranges', async () => {
  const complete = await request('/game.js');
  assert.equal(complete.headers['accept-ranges'], 'bytes');

  const partial = await request('/game.js', { headers: { Range: 'bytes=0-5' } });
  assert.equal(partial.status, 206);
  assert.equal(partial.body.toString(), 'export');
  assert.equal(partial.headers['content-range'], `bytes 0-5/${complete.body.length}`);
  assert.equal(partial.headers['content-length'], '6');

  const openEnded = await request('/game.js', { headers: { Range: 'bytes=7-' } });
  assert.equal(openEnded.status, 206);
  assert.deepEqual(openEnded.body, complete.body.subarray(7));
  assert.equal(
    openEnded.headers['content-range'],
    `bytes 7-${complete.body.length - 1}/${complete.body.length}`,
  );

  const suffix = await request('/game.js', { headers: { Range: 'bytes=-6' } });
  assert.equal(suffix.status, 206);
  assert.deepEqual(suffix.body, complete.body.subarray(-6));
  assert.equal(
    suffix.headers['content-range'],
    `bytes ${complete.body.length - 6}-${complete.body.length - 1}/${complete.body.length}`,
  );

  const staleIfRange = await request('/game.js', {
    headers: { 'If-Range': '"stale-validator"', Range: 'bytes=0-5' },
  });
  assert.equal(staleIfRange.status, 200);
  assert.deepEqual(staleIfRange.body, complete.body);
  assert.equal(staleIfRange.headers['content-range'], undefined);

  const unsatisfiable = await request('/game.js', { headers: { Range: 'bytes=99999-100000' } });
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers['content-range'], `bytes */${complete.body.length}`);
});

test('rejects unsupported methods', async () => {
  const response = await request('/', { method: 'POST' });
  assert.equal(response.status, 405);
  assert.match(response.headers.allow, /GET/);
  assert.match(response.headers.allow, /HEAD/);
});
