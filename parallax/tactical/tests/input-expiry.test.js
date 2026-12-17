import assert from 'node:assert/strict'
import { test } from 'node:test'
import { queueInput, snapshot, stepRoom } from '../server/host.js'
import { buy, createGame, joinGame } from '../shared/game.js'

function fixture() {
  const game = createGame()
  const player = joinGame(game, { team: 'a' })
  buy(game, player, 'vector')
  player.cooldown = 0
  game.phase = 'live'
  const room = { game, inputs: new Map() }
  let seq = 0
  return {
    game, player,
    send(now, options) { queueInput(room.inputs, player, { seq: ++seq, ...options }, now) },
    tick(now) { stepRoom(room, now) }
  }
}

test('wire snapshots carry a timestamp on the host input clock', () => {
  const { game, player } = fixture()
  const start = performance.now()
  const wire = JSON.parse(JSON.stringify(snapshot(game, 0, player)))
  assert(Number.isFinite(wire.sentAt))
  assert(wire.sentAt >= start && wire.sentAt <= performance.now())
})

test('motion that expires in transit cannot restart movement or a pending tap', () => {
  const { player, send, tick } = fixture()
  const { ammo, z } = player
  send(100, { fire: true, validForMs: 280 })
  send(170, { fire: true, jump: true, forward: 1, validForMs: 50, validUntilMs: 160 })
  tick(171)
  assert.deepEqual([player.ammo, player.z, player.y, player.lastSeq], [ammo, z, 0, 0])
})

test('the earlier deadline wins for a delayed packet and a future timestamp', () => {
  for (const [validForMs, validUntilMs, expires] of [[90, 137.5, 137.5], [40, 900, 140], [800, 900, 385]]) {
    const { player, send, tick } = fixture()
    send(100, { aim: true, validForMs, validUntilMs })
    tick(expires - .1)
    assert(player.aim)
    tick(expires)
    assert(!player.aim)
  }
})

test('malformed host deadlines revoke the previous input', () => {
  for (const validUntilMs of [null, NaN, Infinity, -Infinity, '250', false, undefined]) {
    const { player, send, tick } = fixture()
    send(100, { fire: true, validForMs: 90 })
    send(101, { fire: true, validForMs: 90, validUntilMs })
    tick(102)
    assert.equal(player.lastSeq, 0)
  }
})

test('a coalesced tap cannot outlive its host deadline', () => {
  const { player, send, tick } = fixture()
  const { ammo } = player
  send(100, { fire: true, jump: true, validForMs: 180, validUntilMs: 108 })
  send(105, { aim: true, validForMs: 180, validUntilMs: 220 })
  tick(108)
  assert(player.aim && player.grounded)
  assert.equal(player.ammo, ammo)
})

test('host drops expired motion before the first catch-up step and every step after it', () => {
  const { player, send, tick } = fixture()
  const { ammo, z } = player
  send(100, { fire: true, forward: 1, jump: true, validForMs: 20 })
  for (let i = 0; i < 12; i++) tick(301)
  assert.deepEqual([player.ammo, player.z, player.y, player.lastSeq], [ammo, z, 0, 0])
})

test('motion duration caps at 285 ms, with expiry inclusive at the deadline', () => {
  const { player, send, tick } = fixture()
  send(400, { fire: true, aim: true, validForMs: 999 })
  tick(684.9)
  assert(player.aim && player.trigger)
  tick(685)
  assert(!player.aim && !player.trigger)
})

test('invalid and zero durations immediately clear an earlier command', () => {
  for (const validForMs of [-5, 0, null, NaN, Infinity, '50']) {
    const { player, send, tick } = fixture()
    send(100, { fire: true, validForMs: 90 })
    send(101, { fire: true, validForMs })
    tick(101)
    assert.equal(player.lastSeq, 0)
  }
})

test('renewing a movement command cannot extend an unconsumed camera tap', () => {
  const { player, send, tick } = fixture()
  const { ammo } = player
  send(100, { fire: true, jump: true, validForMs: 10 })
  send(103, { aim: true, validForMs: 80 })
  tick(110)
  assert(player.aim && player.grounded)
  assert.equal(player.ammo, ammo)
})

test('timely taps survive coalescing, keyboard commands still use normal idle handling', () => {
  for (const validForMs of [undefined, 80]) {
    const { player, send, tick } = fixture()
    const { ammo } = player
    send(100, { fire: true, validForMs })
    send(102, { aim: true, validForMs })
    tick(105)
    assert.equal(player.ammo, ammo - 1)
    tick(405)
    assert.equal(player.aim, validForMs === undefined)
  }
})

test('dropping focus or switching to keyboard revokes pending camera actions', () => {
  for (const change of [{ focus: false, validForMs: 80 }, { aim: true }]) {
    const { player, send, tick } = fixture()
    const { ammo } = player
    send(100, { fire: true, jump: true, validForMs: 75 })
    send(102, change)
    tick(104)
    assert(player.grounded)
    assert.equal(player.ammo, ammo)
  }
})

test('a released camera tap fires for just one step if messages then stall', () => {
  const { player, send, tick } = fixture()
  const { ammo } = player
  send(100, { fire: true, validForMs: 240 })
  send(104, { aim: true, validForMs: 236 })
  for (let i = 0; i < 12; i++) tick(108 + 17 * i)
  assert.equal(player.ammo, ammo - 1)
  assert(player.aim && !player.trigger)
})
