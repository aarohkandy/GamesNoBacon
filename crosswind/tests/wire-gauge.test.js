import assert from 'node:assert/strict'
import test from 'node:test'
import { wireShown } from '../client/ui.js'

const job = { type: 'linking', left: 1, site: 'B' }

test('the wire bar shows for a living player while a job or device runs in play', () => {
  assert.equal(wireShown({ screen: 'play', done: false, alive: true, job }), true)
  assert.equal(wireShown({ screen: 'play', done: false, alive: true, device: { remaining: 9, total: 25 } }), true)
})

test('the wire bar hides once the player is shot, even while planting or defusing', () => {
  assert.equal(wireShown({ screen: 'play', done: false, alive: false, job }), false)
  assert.equal(wireShown({ screen: 'play', done: false, alive: false, job: { type: 'cutting', left: 2, site: 'A' } }), false)
  assert.equal(wireShown({ screen: 'play', done: false, alive: false, device: { remaining: 9, total: 25 } }), false)
})

test('the wire bar hides outside play, at round end, or with nothing running', () => {
  assert.equal(wireShown({ screen: 'buy', done: false, alive: true, job }), false)
  assert.equal(wireShown({ screen: 'play', done: true, alive: true, job }), false)
  assert.equal(wireShown({ screen: 'play', done: false, alive: true }), false)
})
