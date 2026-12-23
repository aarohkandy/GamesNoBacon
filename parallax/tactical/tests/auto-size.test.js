import test from 'node:test'
import assert from 'node:assert/strict'
import { createAutoSize, STEPS } from '../client/auto-size.js'

const run = (size, seconds, gpu, state = { moving: true }) => {
  for (let t = 0; t < seconds; t += 1 / 60) size.update(1 / 60, gpu, state)
  return size.scale
}

test('GPU time alone takes one step; the smallest size needs late frames', () => {
  const size = createAutoSize()
  assert.equal(run(size, .4, 16), 1)
  assert.equal(run(size, .2, 16), STEPS[1])
  assert.equal(run(size, 20, 16), STEPS[1], 'frames on time stay at 85')
  for (let i = 0; i < 75; i++) size.update(1 / 30, 16, { moving: true })
  assert.equal(size.scale, STEPS[2])
  assert.equal(run(size, 4, 12), STEPS[2])
  assert.equal(run(size, 1.2, 12), STEPS[1], 'climbs back when frames are on time')
  assert.equal(run(size, 6, 7), 1)
})

test('camera play at 30 a second is not counted late', () => {
  const size = createAutoSize()
  for (let i = 0; i < 300; i++) size.update(1 / 30, null, { moving: true, frame: 1 / 30 })
  assert.equal(size.scale, 1)
})

test('never changes during a burst or while the view is still', () => {
  const size = createAutoSize()
  assert.equal(run(size, 2, 20, { moving: false }), 1)
  assert.equal(run(size, 2, 20, { burst: true, moving: true }), 1)
  assert.equal(size.update(1 / 60, 20, {}), true, 'as the burst ends')
})

test('without a GPU timer it goes by late frames, and does not pump', () => {
  const size = createAutoSize()
  const late = () => { for (let i = 0; i < 20; i++) size.update(1 / 30, null, { moving: true }) }
  late()
  assert.equal(size.scale, STEPS[1])
  run(size, 6, null)
  assert.equal(size.scale, 1)
  late()
  assert.equal(size.scale, STEPS[1])
  run(size, 6, null)
  assert.equal(size.scale, STEPS[1], 'a failed step up is not retried at once')
})
