import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ember } from '../client/flash.js'
import { around, createFerry, ferryOn, FLIGHT, GATHER, RAIN, END } from '../client/ferry.js'

const hand = (held = false) => ({ present: true, open: held ? 0 : 1, charge: held ? 1 : 0, aim: { yaw: 0, pitch: 0 } })
function moment() {
  const cues = [], said = [], windows = [0, 1].map(i => ({ mesh: { visible: true, position: { x: -20 - i * 5, z: 9 } } }))
  const ferry = createFerry({
    miss: () => said.push('miss'), launch: () => said.push('launch'), land: () => (said.push('land'), windows),
    answer: () => said.push('answer'), end: () => said.push('end'), cue: beat => cues.push(beat)
  })
  // seconds of frames: held = the palm is up, k = how far its light has gathered
  const step = (seconds, held = false, k = null) => {
    for (let t = 0; t < seconds - 1e-9; t += .05) {
      ferry.update(.05, { left: hand(), right: hand(held), gathering: () => k === null ? null : { hand: 'right', k } })
    }
  }
  return { ferry, step, said, windows, cues }
}
const shot = (by) => ({ type: 'burst', hand: 'right', ...(by ? { by } : {}) })

test('rain hangs while the light gathers, the gathered shot lights the road, and it falls when the hand goes down', () => {
  ember.hang = 0
  const { ferry, step, said, windows, cues } = moment()
  assert.equal(ferry.line(false), 'Hold the left button to light the road.')
  step(GATHER * .9, true, .9)
  assert.ok(ember.hang > 0 || ember.still > 0, 'the rain is not held')
  assert.equal(ferry.line(false), 'Keep holding, the ferry lamp is waking.')
  assert.equal(ferry.takes(shot('lock')), true)
  step(.05, true)
  assert.deepEqual(said, ['launch'])
  assert.equal(ferry.line(false), '')
  step(FLIGHT, true)
  assert.deepEqual(said, ['launch', 'land'])
  assert.ok(windows.every(w => !w.mesh.visible), 'windows wait for the road')
  step(.5)
  assert.ok(!(ember.hang > .2 || ember.still > 0), 'the hand is down, the rain falls')
  step(END - FLIGHT, false)
  assert.deepEqual(said, ['launch', 'land', 'answer', 'end'])
  assert.ok(windows.every(w => w.mesh.visible))
  assert.deepEqual(cues, ['palm', 'road', 'windows'])
  assert.ok(RAIN < END)
})

test('it cannot fail a try: two plain shots or two clicks still light it, and doing nothing does not', () => {
  const two = moment()
  assert.equal(two.ferry.takes(shot(), false), false)
  assert.equal(two.ferry.takes(shot()), false) // the first one is thrown as any throw is
  assert.equal(two.ferry.takes(shot()), true)
  assert.deepEqual(two.said, ['launch'])

  const clicks = moment()
  for (let i = 0; i < 2; i++) clicks.step(.1, true, .06), clicks.step(.6)
  assert.deepEqual(clicks.said, ['miss', 'launch'])

  const idle = moment()
  idle.step(120)
  assert.deepEqual(idle.said, [])
})

test('the switch and the targets', () => {
  assert.equal(ferryOn(''), true)
  assert.equal(ferryOn('?probe=1&ferry=0'), false)
  assert.ok(around({ yaw: 0, pitch: 0 }).every(a => a.gather === GATHER))
})
