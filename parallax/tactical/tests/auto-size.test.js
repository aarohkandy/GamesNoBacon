import test from 'node:test'
import assert from 'node:assert/strict'
import { createAutoSize, STEPS } from '../client/auto-size.js'

const run = (size, seconds, gpu, state = { moving: true }) => {
  for (let t = 0; t < seconds; t += 1 / 60) size.update(1 / 60, gpu, state)
  return size.scale
}

test('GPU time alone takes one step; the next needs late frames', () => {
  const size = createAutoSize()
  assert.equal(run(size, .4, 16), 1)
  assert.equal(run(size, .2, 16), STEPS[1])
  assert.equal(run(size, 30, 16), STEPS[1], 'frames on time stay at 85')
})

test('a warm machine missing one frame in twelve steps down within seconds, to the smallest', () => {
  const size = createAutoSize()
  const warm = seconds => { for (let t = 0, i = 0; t < seconds; i++) { const dt = i % 12 ? 1 / 60 : 1 / 30; size.update(dt, null); t += dt } return size.scale }
  assert.equal(warm(2.5), STEPS[1])
  assert.equal(warm(2.5), STEPS[2])
  assert.equal(warm(60), STEPS[2])
})

test('camera play at 30 a second is not counted late', () => {
  const size = createAutoSize()
  for (let i = 0; i < 300; i++) size.update(1 / 30, 16, { frame: 1 / 30 })
  assert.equal(size.scale, 1)
})

test('never changes during a burst', () => {
  const size = createAutoSize()
  assert.equal(run(size, 2, 20, { burst: true }), 1)
  assert.equal(size.update(1 / 60, 20, {}), true, 'as the burst ends')
})

test('climbs back only after a long quiet, and a failed climb waits longer', () => {
  const size = createAutoSize()
  const late = () => { for (let i = 0; i < 8; i++) size.update(1 / 30, null) }
  late()
  assert.equal(size.scale, STEPS[1])
  assert.equal(run(size, 18, null), STEPS[1])
  assert.equal(run(size, 4, null), 1)
  late()
  assert.equal(size.scale, STEPS[1])
  assert.equal(run(size, 50, null), STEPS[1], 'a failed step up is not retried soon')
})
