import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { prepare, submit, script } from './render.mjs';

test('packet preserves arbitrary argv without interpolating into the shell script', () => {
  const args = ["' ; echo $HOME >&2", '--workers', '40', '∆', 'line\nbreak'];
  const source = 'console.log(JSON.stringify({ok:true}))';
  const job = prepare('demo.mjs', args, source);
  const packet = gunzipSync(Buffer.from(job.chunks.join(''), 'base64'));
  assert.deepEqual(JSON.parse(packet.toString()), { source, ext: '.mjs', args });
  assert.equal(createHash('sha256').update(packet).digest('hex'), job.digest);
  assert.ok(!script(job, 0).includes(args[0]));
  assert.ok(!script(job, 0).includes(source));
  assert.equal(execFileSync('sh', ['-n'], { input: script(job, 0) }).length, 0);
});

test('multichunk uploads require acknowledgment and return only the tagged report', () => {
  const job = prepare('demo.cjs', [], randomBytes(65000).toString('hex'));
  assert.ok(job.chunks.length > 1);
  let count = 0;
  const result = submit(job, cmd => {
    assert.equal(cmd, script(job, count));
    execFileSync('sh', ['-n'], { input: cmd });
    return ++count === job.chunks.length
      ? 'Enable succeeded:\n[stdout]\nRESULT_' + job.id + ' {"value":42}\n[stderr]\n'
      : 'PART_' + job.id + '_' + (count - 1);
  });
  assert.deepEqual(result, { value: 42 });
  assert.equal(count, job.chunks.length);
});

test('Azure wrapping a failed command in Enable succeeded does not count as a pass', () => {
  const job = prepare('bad.mjs', [], 'throw Error()');
  assert.throws(() => submit(job, () => 'Enable succeeded:\n[stderr]\nfailed'), /No acknowledgment/);
});

test('do not accept unbounded or unrelated inputs', () => {
  assert.throws(() => prepare('file.json', [], 'abc'), /bundle/);
  assert.throws(() => prepare('file.mjs', [], ''), /1 byte/);
  assert.throws(() => prepare('file.cjs', [], 'x'.repeat(1048577)), /1 byte/);
});
