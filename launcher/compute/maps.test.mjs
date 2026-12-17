import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeBatch, decodeBatch } from './maps.mjs';

const fixture = `
const arg = flag => process.argv[process.argv.indexOf('--' + flag) + 1];
const mode = arg('mode'), count = mode === 'adjacent' ? 9 : 10;
const games = 2 * +arg('pairs') * count;
const tiers = Array.from({ length: count }, (_, i) =>
  ({ level: i + 11 - count, shots: 100, hits: 30, wins: 60 }));
console.log(JSON.stringify({map:arg('map'), mode, games, rounds:games * +arg('rounds'),
  seed:+arg('seed'), workers:+arg('workers'), tiers}));`;

test('run three validated modes for a map and reject cross-map results', () => {
  const dir = mkdtempSync(join(tmpdir(), 'crosswind-check-'));
  try {
    const { batch } = makeBatch(fixture, 'ridge');
    const packed = JSON.parse(execFileSync(process.execPath, ['--input-type=module'],
      { cwd: dir, input: batch, encoding: 'utf8' }));
    const reports = decodeBatch('ridge', packed);
    assert.deepEqual(reports.map(r => r.rounds), [1200, 1200, 1080]);
    assert.throws(() => decodeBatch('cape', packed), /Invalid trial/);
  } finally {
    unlinkSync(join(dir, 'trials.mjs'));
    rmdirSync(dir);
  }
});

test('tactical batch requests two modes and rejects incomplete reports', () => {
  const modes = ['self', 'paired'];
  const { commands } = makeBatch(fixture, 'storm', modes);
  assert.deepEqual(commands.map(args => args.at(-1)), modes);
  assert.ok(commands.every(args => args.includes('storm')));
  const dir = mkdtempSync(join(tmpdir(), 'blackwater-check-'));
  try {
    const { batch } = makeBatch(fixture, 'storm', modes);
    const packed = JSON.parse(execFileSync(process.execPath, ['--input-type=module'],
      { cwd: dir, input: batch, encoding: 'utf8' }));
    const reports = decodeBatch('storm', packed, modes);
    assert.deepEqual(reports.map(r => r.rounds), [1200, 1200]);
    assert.throws(() => decodeBatch('storm', packed), /Missing reports/);
  } finally {
    unlinkSync(join(dir, 'trials.mjs'));
    rmdirSync(dir);
  }
});
