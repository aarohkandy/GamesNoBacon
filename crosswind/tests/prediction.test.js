import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap } from '../shared/arena.js'
import { movePlayer, displaceTram } from '../shared/physics.js'
import { createGame, joinGame, step } from '../shared/game.js'
import { predictMotion } from '../client/prediction.js'
import { queueInput, stepRoom } from '../server/host.js'

const pose = (x, z) => ({ x, z, y: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, alive: true })
const frame = 1 / 60

test('correction cannot extrapolate a running player into a wall', () => {
  activateMap('cape')
  const me = { ...pose(3.63, 19), vx: 5.8 }
  const control = { strafe: 1 }
  let predicted = predictMotion(null, me, control, frame, 0, true)
  for (let i = 0; i < 20; i++) {
    predicted = predictMotion(predicted, me, control, frame, 0.02, true)
    assert.ok(predicted.x <= 3.64, 'prediction entered the wall')
    movePlayer(me, control, frame)
  }
  assert.equal(predicted.x, me.x)
})

test('tram displacement reaches the local prediction before movement and correction', () => {
  activateMap('storm')
  const me = pose(5.76, 0.5), control = { strafe: -1 }
  let predicted = predictMotion(null, me, control, frame, 0, true, 0)
  let previous = 0
  for (const shift of [0.08, 0.2, 0.31, 0.43, 0.75]) {
    activateMap('storm', shift)
    displaceTram(me, previous, shift)
    movePlayer(me, control, frame)
    for (const age of [0, frame]) {
      predicted = predictMotion(predicted, me, control, frame, age, true, shift)
      assert.ok(Math.abs(predicted.x - me.x) < 1e-7, 'camera entered the tram')
    }
    previous = shift
  }
})

test('prediction keeps a player on raised cover and accepts authoritative teleports', () => {
  activateMap('cape')
  const me = { ...pose(6, 24), y: 0.9 }
  let predicted = predictMotion(null, me, {}, frame, 0, true)
  predicted = predictMotion(predicted, { ...me, y: 0.88, vy: -1.5 }, {}, frame, 0.03, true)
  assert.equal(predicted.y, 0.9)
  const next = pose(0, 29)
  predicted = predictMotion(predicted, next, { forward: 1 }, frame, 0.03, true)
  assert.equal(predicted.z, next.z)
  assert.equal(predicted.y, 0)
  assert.notEqual(predicted, next)
})

test('both tick parities broadcast a clean spawn and discard delayed controls from the last round', () => {
  // Round two opens on the side's next start (starts.js): its look is read off a game walked there.
  const twin = createGame(), seat = joinGame(twin, { team: 'a' })
  twin.phase = 'end'
  twin.remaining = frame
  step(twin, new Map(), frame)
  const { yaw, pitch } = seat
  for (const ticks of [100, 101]) {
    const game = createGame()
    const p = joinGame(game, { team: 'a' })
    const sends = []
    const client = {
      enterRound() { sends.push('enter') },
      flush() { sends.push([game.round, p.yaw, p.pitch]) },
    }
    const room = { game, clients: new Set([client]), inputs: new Map() }
    game.phase = 'end'
    game.remaining = frame
    game.ticks = ticks
    const stale = { round: 1, seq: 700, yaw: 2.6, pitch: 1.31, jump: true, slot: 2 }
    queueInput(room, p, stale)
    stepRoom(room, 1000)
    assert.deepEqual(sends, ['enter', [2, yaw, pitch]])
    assert.equal(room.inputs.size, 0)
    assert.equal(queueInput(room, p, stale), false)
    stepRoom(room, 1017)
    assert.equal(p.yaw, yaw)
    assert.equal(p.pitch, pitch)
    assert.equal(queueInput(room, p, { ...stale, round: 2, yaw: 0.5 }), true)
    stepRoom(room, 1034)
    assert.equal(p.yaw, 0.5)
  }
})
