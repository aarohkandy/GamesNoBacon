import test from 'node:test'
import assert from 'node:assert/strict'
import { retryLoad, loaded, TRIES } from '../client/retry-load.js'

const fake = () => {
  const kept = new Map(), page = { search: '?arena=storm', reloads: 0, reload() { this.reloads++ } }
  const store = () => ({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) })
  return { kept, page, how: { store, page, pause: 0 } }
}

test('a failed load is tried three times quietly, then told, and Try again starts afresh', async () => {
  const { page, how, kept } = fake()
  for (let i = 0; i < TRIES; i++) assert.equal(await retryLoad(new Error('x'), how), true)
  assert.equal(await retryLoad(new Error('x'), how), false)
  assert.equal(page.reloads, 3)
  assert.equal(kept.size, 0)
})

test('a place that came up gets all its tries again, and each address counts its own', async () => {
  const { page, how, kept } = fake()
  await retryLoad(new Error('x'), how)
  await retryLoad(new Error('x'), { ...how, page: { ...page, search: '?prepare=Monday' } })
  assert.equal(kept.size, 2)
  loaded(how)
  assert.deepEqual([...kept.keys()], ['crosswind.reload?prepare=Monday'])
})

test('without storage the text is shown rather than going round for ever', async () => {
  const { page, how } = fake()
  assert.equal(await retryLoad(new Error('x'), { ...how, store: () => { throw new Error('blocked') } }), false)
  assert.equal(page.reloads, 0)
})
