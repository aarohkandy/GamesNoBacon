import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createEnding } from '../client/lamp-set.js'
import { freshSave } from '../client/campaign.js'
import { idleHand } from '../client/light-events.js'

function run(hands, { seconds = 240, osei = null } = {}) {
  const stage = new THREE.Scene(), said = []
  stage.fog = new THREE.FogExp2(0, .01)
  const ending = createEnding(stage, { save: { ...freshSave(), osei }, say: line => said.push(line.text) })
  const dt = 1 / 20, seen = []
  let s, t = 0
  for (; t < seconds && !s?.done; t += dt) {
    const { events = [], ...light } = hands(t, s?.phase)
    s = ending.update(dt, { events, light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0, ...light } })
    if (seen.at(-1) !== s.phase) seen.push(s.phase)
  }
  ending.dispose()
  return { done: !!s.done, seen, said, t, stage }
}

const PHASES = ['arrive', 'behind', 'join', 'open', 'come', 'deck']
const up = { ...idleHand(), present: true }

test('nobody touching anything still reaches her deck and ends', () => {
  const result = run(() => ({ left: up, right: up }))
  assert.ok(result.done, 'stalled in ' + result.seen.at(-1))
  assert.deepEqual(result.seen, PHASES)
  // Everything the ending hid or changed is handed back.
  assert.equal(result.stage.children.length, 0)
  assert.equal(result.stage.background, null)
})

test('a camera that never sees a hand cannot stall it either', () => {
  const result = run(() => ({ lostMs: 5000 }))
  assert.ok(result.done, 'stalled in ' + result.seen.at(-1))
})

test('a throw at the lamp is answered and undoes some of the hold', () => {
  const fist = { ...up, open: 0, charge: 1, joined: true }
  let thrown = 0
  const hold = run((t, phase) => phase === 'join' ? { left: fist, right: fist } : { left: up, right: up })
  const result = run((t, phase) => {
    if (phase !== 'join') return { left: up, right: up }
    thrown ||= t + 2
    const event = t >= thrown && t < thrown + .05 ? [{ type: 'burst', hand: 'right', tier: 'small', aim: { yaw: 0, pitch: 0 }, charge: 1, t }] : []
    return { left: fist, right: fist, events: event }
  })
  assert.ok(result.said.some(line => /Don't throw/.test(line)))
  assert.ok(result.t > hold.t + .5, `${result.t} against ${hold.t}`)
  assert.ok(result.done)
})
