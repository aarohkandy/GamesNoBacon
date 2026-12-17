import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceRoom, setFastForward } from '../shared/fast-forward.js'
import { createGame, joinGame, RULES } from '../shared/game.js'
import { stepRoom } from '../server/host.js'
import { createInput } from '../client/input.js'

function fixture() {
  const game = createGame({ mode: 'solo', seed: 19 })
  const player = joinGame(game, { team: 'a' })
  Object.assign(player, { alive: false, hp: 0 })
  game.phase = 'live'
  game.remaining = 30
  const sent = []
  const room = {
    game, inputs: new Map(), paused: false,
    clients: new Set([{ flush(now) { sent.push([now, game.ticks, game.phase]) } }])
  }
  return { room, game, player, sent }
}

test('only the eliminated solo player may accelerate a live round', () => {
  const { room, game, player } = fixture()
  for (const update of [{ mode: 'lan' }, { phase: 'buy' }, { phase: 'end' }, { phase: 'finished' }]) {
    assert.equal(setFastForward({ ...room, game: { ...game, ...update } }, player, true), false)
  }
  for (const change of [{ alive: true }, { bot: true }, { waiting: true }]) {
    const other = { ...player, ...change }
    const candidate = { ...room, game: { ...game, players: [other] } }
    assert.equal(setFastForward(candidate, other, true), false)
  }
  assert.equal(setFastForward(room, { ...player }, true), false, 'foreign roster slot')
  assert.equal(setFastForward({ ...room, paused: true }, player, true), false)
  assert.equal(setFastForward(room, player, 'true'), false)
  assert.equal(setFastForward(room, player, true), true)
  assert.equal(room.fastForward, true)
  assert.equal(setFastForward(room, player, false), false)
})

test('spectator controls step normally until held, then batch four fixed ticks with at most 30 Hz output', () => {
  const { room, game, player, sent } = fixture()
  const calls = []
  const tick = (r, now, broadcast = true) => {
    assert.equal(r, room)
    calls.push([now, broadcast])
    game.ticks++
  }
  assert.equal(advanceRoom(room, 10, tick), 1)
  for (const now of [20, 30, 40, 50]) {
    setFastForward(room, player, true)
    assert.equal(advanceRoom(room, now, tick), 4)
  }
  setFastForward(room, player, false)
  assert.equal(advanceRoom(room, 60, tick), 1)
  assert.deepEqual(calls.filter(([, broadcast]) => broadcast), [[10, true], [60, true]])
  assert.equal(calls.length, 18)
  assert.deepEqual(sent, [[20, 5, 'live'], [40, 13, 'live']])
})

test('round resolution stops immediately, flushes the final state, and never shortens the result screen', () => {
  for (const phase of ['end', 'finished']) {
    for (const stopAt of [1, 2, 3, 4]) {
      const { room, game, player, sent } = fixture()
      setFastForward(room, player, true)
      advanceRoom(room, 10, () => { game.ticks++ })
      const steps = advanceRoom(room, 20, () => {
        if (++game.ticks === 4 + stopAt) game.phase = phase
      })
      assert.equal(steps, stopAt)
      assert.equal(room.fastForward, false)
      assert.deepEqual(sent, [[10, 4, 'live'], [20, 4 + stopAt, phase]])
      assert.equal(advanceRoom(room, 30, () => { game.ticks++ }), 1)
      assert.equal(game.ticks, 5 + stopAt)
    }
  }
})

test('stale held input cannot accelerate a new round, new owner or revived player', () => {
  for (const invalidate of [
    ({ game }) => { game.round++ },
    ({ game }) => { game.mode = 'lan' },
    ({ game, player }) => { game.players = game.players.filter(p => p !== player) },
    ({ player }) => { player.alive = true }
  ]) {
    const f = fixture()
    setFastForward(f.room, f.player, true)
    invalidate(f)
    let calls = 0
    advanceRoom(f.room, 100, () => { calls++ })
    assert.equal(calls, 1)
    assert.equal(f.room.fastForward, false)
  }
})

test('real host stepping preserves the fixed simulation clock and emits only the final snapshot of a batch', () => {
  const { room, game, player, sent } = fixture()
  game.remaining = .1
  setFastForward(room, player, true)
  assert.equal(advanceRoom(room, 100, stepRoom), 4)
  assert.equal(advanceRoom(room, 117, stepRoom), 2)
  assert.deepEqual(sent, [[100, 4, 'live'], [117, 6, 'end']])
  assert.ok(Math.abs(game.time - .1) < 1e-8)
  assert.equal(game.remaining, RULES.end)
  assert.equal(game.winner, 'b')
  assert.equal(advanceRoom(room, 134, stepRoom), 1)
  assert.equal(game.remaining, RULES.end - 1 / 60)
})

test('holding F keeps click-to-spectate and Tab scores available, and releases on focus loss', t => {
  const oldDocument = globalThis.document, oldWindow = globalThis.window
  const canvas = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  globalThis.window = new EventTarget()
  t.after(() => {
    if (oldDocument === undefined) delete globalThis.document
    else globalThis.document = oldDocument
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  })
  const speed = [], scores = []
  let switches = 0
  const input = createInput(canvas, { blocked: false, showScores: value => scores.push(value) }, {
    hasMatch: () => true, pause() {}, pulse() {},
    fastForward: value => speed.push(value),
    spectate() { switches++; return true }
  })
  const key = (type, code) => document.dispatchEvent(Object.assign(new Event(type), { code }))
  key('keydown', 'KeyF')
  canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }))
  key('keydown', 'Tab')
  key('keyup', 'Tab')
  assert.deepEqual(scores, [true, false])
  assert.equal(switches, 1)
  assert.equal(input.sample().fire, false)
  assert.deepEqual(speed, [true])
  key('keyup', 'KeyF')
  key('keydown', 'KeyF')
  window.dispatchEvent(new Event('blur'))
  key('keyup', 'KeyF')
  assert.deepEqual(speed, [true, false, true, false])
})
