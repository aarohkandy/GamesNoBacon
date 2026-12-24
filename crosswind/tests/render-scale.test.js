import test from 'node:test'
import assert from 'node:assert/strict'
import { STEPS, createGovernor } from '../client/render-scale.js'

// Feeds `seconds` of frames, the gap chosen per rung and frame; returns the rung reached.
function play(govern, seconds, gap, rung = 0) {
  let time = 0
  for (let i = 0; time < seconds * 1000; i++) {
    const ms = gap(rung, i)
    time += ms
    rung = govern(ms)
  }
  return rung
}
const late = (rung, i) => i % 3 ? 33.3 : 16.7

test('a machine that keeps up, or stalls now and then, keeps the whole picture', () => {
  const govern = createGovernor(STEPS.length + 1)
  assert.equal(play(govern, 30, (_, i) => i % 200 === 7 ? 90 : i % 300 === 9 ? 900 : 16.7), 0)
})

test('after two seconds, late frames soon lower the picture, to the bottom if they go on', () => {
  const govern = createGovernor(5)
  assert.equal(play(govern, 1.5, late), 0)
  assert.ok(play(govern, 2.5, late) >= 2)
  assert.equal(play(govern, 8, late), 4)
})

test('it climbs back when the trouble is over, and does not try a failed size again', () => {
  const govern = createGovernor(5)
  play(govern, 4, late)
  assert.equal(play(govern, 60, () => 16.7), 0)
  // Full size is too much here, one rung down is fine.
  const heavy = createGovernor(5)
  const gap = (rung, i) => rung === 0 ? late(rung, i) : 16.7
  play(heavy, 45, gap)
  let changes = 0, last = play(heavy, 1, gap)
  play(heavy, 60, (rung, i) => { if (rung !== last) changes++, last = rung; return gap(rung, i) }, last)
  assert.ok(last > 0)
  assert.equal(changes, 0)
})
