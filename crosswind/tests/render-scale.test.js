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
// Two frames in three late, at any size: the processor is short.
const late = (rung, i) => i % 3 ? 33.3 : 16.7
// The graphics card is short: each smaller picture is quicker, and even the smallest is late.
const heavyGpu = rung => 80 - rung * 14

test('a machine that keeps up, or stalls now and then, keeps the whole picture', () => {
  const govern = createGovernor(STEPS.length + 1)
  assert.equal(play(govern, 30, (_, i) => i % 200 === 7 ? 90 : i % 300 === 9 ? 900 : 16.7), 0)
})

test('after five seconds, late frames soon lower the picture, to the bottom if they go on', () => {
  const govern = createGovernor(5)
  assert.equal(play(govern, 4.5, heavyGpu), 0)
  const rung = play(govern, 2.5, heavyGpu)
  assert.ok(rung >= 2)
  assert.equal(play(govern, 10, heavyGpu, rung), 4)
})

test('it climbs back when the trouble is over, and does not try a failed size again', () => {
  const govern = createGovernor(5)
  play(govern, 4, heavyGpu)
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

test('a step down that leaves the frames as late is taken back, and tried less and less often', () => {
  for (const gap of [late, (_, i) => i % 8 ? 16.7 : 33.3]) {
    const govern = createGovernor(4)
    let rung = 0, small = 0, total = 0, tries = 0
    play(govern, 300, (now, i) => {
      const ms = gap(now, i)
      if (now && !rung) tries++
      rung = now
      total += ms
      if (now) small += ms
      return ms
    })
    assert.ok(tries >= 1 && tries <= 6, `tries: ${tries}`)
    assert.ok(small / total < .08, `share of time small: ${small / total}`)
  }
})

test('a step down that did help is kept when the next one does not', () => {
  // The first step cures the graphics card; a fifth of the frames stay late whatever the size.
  const govern = createGovernor(4)
  const gap = (rung, i) => rung === 0 ? 33.3 : i % 5 ? 16.7 : 33.3
  // All frames late: two rungs at once. The third is tried, gains nothing and is given back.
  const rung = play(govern, 40, gap)
  assert.equal(rung, 2)
})
