import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parallel } from '../pool.mjs'
const fixture = new URL('./worker.mjs', import.meta.url)
const config = { workers: 2, rounds: 2 }

test('changing worker count preserves ordering and results', async () => {
  const work = Array.from({ length: 50 }, (_, n) => n)
  const single = await parallel(fixture, work, { ...config, workers: 1 })
  const multi = await parallel(fixture, work, config)
  assert.deepEqual(single, work.map(n => n * 2))
  assert.deepEqual(single, multi)
})

test('worker failures propagate without partial reporting', async () => {
  await assert.rejects(parallel(fixture, [1, 'fail', 3], config), /Fixture failure/)
})

test('deadline tears down outstanding workers', async () => {
  await assert.rejects(parallel(fixture, ['hang'], config, 100), /exceeded time limit/)
})
