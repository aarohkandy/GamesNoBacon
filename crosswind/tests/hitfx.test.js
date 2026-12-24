import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlashGate } from '../client/flash.js'
import { bearingTo, killNotes, lastStanding, inChange, fallPose } from '../client/hitfx.js'

test('flash gate lets at most three through in any second', () => {
  const gate = createFlashGate()
  assert.deepEqual([0, .1, .2, .3, .9].map(gate), [true, true, true, false, false])
  assert.equal(gate(1), true, 'The first flash has aged out')
  assert.equal(gate(1.05), false)
})

test('damage bearing follows player yaw: ahead 0, a shooter on the right is -90 degrees', () => {
  assert.equal(bearingTo({ x: 0, z: 0 }, { x: 0, z: -5 }), 0)
  assert.equal(bearingTo({ x: 0, z: 0 }, { x: 5, z: 0 }), -Math.PI / 2)
})

test('the stub only says what is true of the kill', () => {
  const game = { map: 'storm', city: { mask: 0 }, players: [{ id: 7, x: 0, z: 13 }] }
  assert.deepEqual(killNotes(game, { hit: 7 }), [])
  assert.deepEqual(killNotes(game, { hit: 7, head: true }), ['head'])
  game.city.mask = 0b1001 // standpipe open, avenue fuses out
  assert.deepEqual(killNotes(game, { hit: 7, head: true }), ['head', 'in the flood', 'in the dark'])
  assert.deepEqual(killNotes(game, { hit: 7, type: 'crush' }).includes('under the load'), true)
  assert.equal(inChange(game, { x: 30, z: 0 }, 'flood'), false)
  assert.equal(inChange({ map: 'storm' }, { x: 0, z: 13 }, 'flood'), false, 'No city state yet')
})

test('last one standing is announced once, on the drop to one', () => {
  const state = (a, round = 1, phase = 'live') => ({
    round, phase, players: [...Array(3)].map((_, i) => ({ team: 'a', alive: i < a }))
      .concat({ team: 'b', alive: true }, { team: 'b', alive: true })
  })
  assert.deepEqual(lastStanding(state(2), state(1)), ['a'])
  assert.deepEqual(lastStanding(state(1), state(1)), [])
  assert.deepEqual(lastStanding(state(2, 1), state(1, 2)), [])
  assert.deepEqual(lastStanding(null, state(1)), [])
})

test('dying is a short heavy drop with a small roll, onto a readable height, turned to the killer', () => {
  const at = ms => fallPose(ms, { height: 1.55, low: .68, side: -1, turn: 1.2, pitch: .1, rest: -.05 })
  assert.deepEqual([at(0).eye, at(0).roll + 0, at(0).yaw + 0, at(0).pitch], [1.55, 0, 0, .1])
  assert.ok(at(550).eye <= .78, 'down within 550 ms, then settling')
  for (let ms = 0; ms <= 3000; ms += 16) {
    const pose = at(ms)
    assert.ok(Math.abs(pose.roll) <= 20 * Math.PI / 180, 'never over 20 degrees')
    assert.ok(pose.eye >= .6 && pose.eye <= 1.55 && Math.abs(pose.pitch) < .4)
  }
  assert.deepEqual([+at(1500).eye.toFixed(6), at(1500).yaw, +at(1500).pitch.toFixed(6), at(1500).zoom], [.68, 1.2, -.05, 1])
})
