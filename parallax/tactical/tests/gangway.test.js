// Port Meridian's gangway (plays/gangway.js): two palms (two buttons) push it down, one alone does it slower,
// it stays when you let go, a hand lost for under a second still pushes, nobody pushing is helped and then it lets itself down, and it is over within a minute.
import test from 'node:test'
import assert from 'node:assert/strict'
import { words } from '../client/hand-help.js'
import { create } from '../client/plays/gangway.js'
import { PLACES } from '../client/places.js'
import { idleHand } from '../client/light-events.js'
import { createMouseSource } from '../client/mouse-light.js'

const DT = 1 / 30
function scene(camera = false) {
  const said = [], joins = [], earned = [], walkers = []
  const ctx = {
    camera, place: PLACES.find(p => p.id === 'port-meridian'), flash: {}, sound: {}, stage: null,
    join: on => joins.push(on), end() {}, carried() {}, say: line => said.push(line.text), earn: text => earned.push(text), photo() {},
    meet() {
      const person = { group: { position: { y: 0 } }, speed: 0, x: 0, z: 0, move(x, z) { this.x = x; this.z = z } }
      walkers.push(person)
      return person
    },
  }
  return { play: create(ctx), said, joins, earned, walkers }
}
// seconds of the same hands; returns how long until the situation ended, or null
function run(play, seconds, light) {
  for (let i = 1; i <= Math.round(seconds / DT); i++) if (play.update(DT, { light: light() })) return i * DT
  return null
}
function buttons() {
  const target = new EventTarget()
  let now = 0
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => now })
  const press = (type, button) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button, clientX: 800, clientY: 450 }))
  return { press, light: () => mouse.update(DT, now += DT * 1000).light }
}
const camera = (left, right) => () => ({
  left: { ...idleHand(), present: left !== null, open: left ?? 1 },
  right: { ...idleHand(), present: right !== null, open: right ?? 1 },
})

test('mouse: one button sinks it, both faster, and it stays where it was left', () => {
  const { play, joins } = scene(), { press, light } = buttons()
  assert.deepEqual(joins, [false], 'no big burst from two buttons here')
  run(play, 1, light)
  assert.equal(play.p, 0, 'idle mouse hands are open, and push nothing')
  press('mousedown', 0)
  run(play, 1, light)
  const one = play.p
  assert.ok(one > .05, 'one button: ' + one)
  press('mousedown', 2)
  run(play, 1, light)
  assert.ok(play.p - one > one, 'both are faster')
  press('mouseup', 0)
  press('mouseup', 2)
  run(play, 1.5, light)
  const left = play.p
  assert.ok(left > .2 && left < .8, 'part way: ' + left)
  run(play, 3, light)
  assert.equal(play.p, left, 'it stays')
})

test('camera: two fists push nothing; one palm lands it within 8 s, two sooner', () => {
  const fists = scene(true)
  run(fists.play, 4, camera(0, 0))
  assert.equal(fists.play.p, 0)
  for (const [light, most] of [[camera(1, null), 8], [camera(0, 1), 8]]) {
    const { play } = scene(true)
    run(play, .8, camera(null, null))
    run(play, most, light)
    assert.ok(play.landed, 'one palm, p ' + play.p)
  }
  const { play, said, joins, earned, walkers } = scene(true)
  assert.equal(play.goal(), words('push', true))
  assert.ok(play.filter({ type: 'shield' }) && play.filter({ type: 'burst' }), 'nothing is blocked or thrown here')
  run(play, .8, camera(null, null))
  run(play, 5.8, camera(.9, .9))
  assert.ok(play.landed && earned.length === 1, 'two palms: ' + play.p)
  assert.ok(run(play, 60, camera(.9, .9)), 'and the place ends')
  assert.deepEqual(said, ['Go up. We will not stop you again.', 'Bring her in. Then come and meet the children.'])
  assert.equal(joins.at(-1), true, 'the big burst is given back')
  assert.ok(walkers.length >= 4 && walkers.every(w => w.group.position.y > 5), 'they all got up to the roof')
})

test('camera: a hand lost for half a second goes on pushing, and stops when it stays away', () => {
  const { play } = scene(true)
  run(play, 2, camera(1, null))
  const before = play.p
  run(play, .5, camera(null, null))
  assert.ok(play.p > before + .04, 'still pushing: ' + before + ' -> ' + play.p)
  run(play, 1.5, camera(null, null))
  const left = play.p
  run(play, 1, camera(null, null))
  assert.equal(play.p, left)
})

test('nobody pushing: it asks at 12 s, goes down by itself from 25 s, and is over within a minute', () => {
  const { play } = scene(true), none = camera(null, null)
  run(play, 12.5, none)
  assert.equal(play.goal(), words('pushHelp', true))
  run(play, 12, none)
  assert.ok(play.p < .2, 'not yet: ' + play.p)
  run(play, 9, none)
  assert.ok(play.landed, 'down by itself')
  assert.ok(run(play, 30, none) !== null)
})

test('however it is played it ends within a minute', () => {
  // a push for a tenth of a second every 20 s keeps the help away for good
  const { play } = scene(true)
  let t = 0
  const took = run(play, 80, () => (t += DT) % 20 < .1 ? camera(1, 1)() : camera(null, null)())
  assert.ok(took && took <= 60, 'took ' + took)
})
