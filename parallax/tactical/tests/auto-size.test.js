import test from 'node:test'
import assert from 'node:assert/strict'
import { createAutoSize, STEPS } from '../client/auto-size.js'

const run = (size, seconds, gpu, state = { moving: true }) => {
  for (let t = 0; t < seconds; t += 1 / 60) size.update(1 / 60, gpu, state)
  return size.scale
}

test('steps down after half a second over budget, and up only after five quiet seconds', () => {
  const size = createAutoSize()
  assert.equal(run(size, .4, 16), 1)
  assert.equal(run(size, .2, 16), STEPS[1])
  assert.equal(run(size, .6, 16), STEPS[2])
  assert.equal(run(size, 4, 6), STEPS[2])
  assert.equal(run(size, 1.2, 6), STEPS[1])
})

test('never changes during a burst or while the view is still', () => {
  const size = createAutoSize()
  assert.equal(run(size, 2, 20, { moving: false }), 1)
  assert.equal(run(size, 2, 20, { burst: true, moving: true }), 1)
  assert.equal(size.update(1 / 60, 20, {}), true, 'as the burst ends')
})

test('without a GPU timer it goes by missed refreshes, and does not pump', () => {
  const size = createAutoSize()
  for (let i = 0; i < 20; i++) size.update(1 / 30, null, { moving: true })
  assert.equal(size.scale, STEPS[1])
  run(size, 6, null)
  assert.equal(size.scale, 1)
  for (let i = 0; i < 20; i++) size.update(1 / 30, null, { moving: true })
  assert.equal(size.scale, STEPS[1])
  run(size, 6, null)
  assert.equal(size.scale, STEPS[1], 'a failed step up is not retried at once')
})
