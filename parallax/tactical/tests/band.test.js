// The Relay Club band: the rules of conducting, and its four loops.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ALONE, createRules, HELP, LEAST, MOST, pick } from '../client/plays/band.js'
import { BEAT, gainOf, LOOP, PARTS, RATE, samples } from '../client/band-audio.js'

const run = (rules, seconds, hands = [null, null]) => {
  const out = []
  for (let s = 0; s < seconds - .001; s += .05) out.push(...rules.step(.05, hands))
  return out
}
const on = (i, pitch = 0) => [{ on: i, pitch }, null]

test('a hand is on the nearest player, and stays until another is clearly nearer', () => {
  const yaws = [-.33, -.1, .12, .33]
  assert.equal(pick(-.3, yaws), 0)
  assert.equal(pick(.1, yaws), 2)
  assert.equal(pick(1, yaws), -1)
  assert.equal(pick(.02, yaws, 1), 1)
  assert.equal(pick(.08, yaws, 1), 2)
})

test('a touch is answered at once, a held hand brings them in, and height is loudness', () => {
  const r = createRules()
  assert.deepEqual(r.step(.016, on(2)), [{ type: 'touch', i: 2 }])
  assert.ok(run(r, .4, on(2)).some(e => e.type === 'join' && e.i === 2))
  const entry = r.players[2].level
  run(r, .1, on(2, .2))
  assert.ok(r.players[2].level > entry)
  run(r, .1, on(2, -.5))
  assert.ok(r.players[2].level < .2 && r.players[2].on, 'softer, never gone')
  // a sweep across them brings nobody in
  for (const i of [0, 1, 3]) r.step(.05, on(i))
  assert.deepEqual(r.players.map(p => p.on), [false, false, true, false])
})

test('all four by hand: the party, then the end no sooner than 45 s', () => {
  const r = createRules()
  const events = [0, 1, 2, 3].flatMap(i => run(r, .5, on(i)))
  assert.equal(events.filter(e => e.type === 'all').length, 1)
  run(r, 30)
  assert.ok(!r.done())
  run(r, LEAST - r.t + .1)
  assert.ok(r.done())
})

test('two hands conduct two players at once', () => {
  const r = createRules()
  run(r, .5, [{ on: 0, pitch: 0 }, { on: 3, pitch: 0 }])
  assert.deepEqual(r.players.map(p => p.on), [true, false, false, true])
})

test('with no hand: help at 12 s, then they begin on their own, and it cannot fail', () => {
  const r = createRules()
  run(r, HELP - .2)
  assert.ok(!r.help)
  run(r, .4)
  assert.ok(r.help)
  run(r, ALONE - HELP + 14)
  assert.ok(r.players.every(p => p.on) && !r.touched)
  run(r, MOST - r.t + .1)
  assert.ok(r.done())
})

test('four parts of one length, in time, audible and never clipping together', () => {
  const { parts, hello, swell } = samples()
  assert.equal(parts.length, PARTS.length)
  for (const p of [...parts, swell]) assert.equal(p.length, Math.round(LOOP * RATE))
  assert.ok(LOOP > 15 && Number.isFinite(BEAT) && hello.length === 4)
  let peak = 0
  const loud = gainOf(1)
  for (let i = 0; i < parts[0].length; i++) {
    let v = swell[i] * 1.15
    for (const p of parts) v += p[i] * loud
    peak = Math.max(peak, Math.abs(v * .95 * .8))
  }
  assert.ok(peak < 1, 'peak ' + peak)
  for (const [n, p] of parts.entries()) assert.ok(Math.sqrt(p.reduce((s, v) => s + v * v, 0) / p.length) > .03, PARTS[n])
})
