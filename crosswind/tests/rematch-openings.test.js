import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../shared/game.js'
import { requestRematch } from '../server/host.js'

function firstMove(game) {
  game.remaining = 0
  step(game)
  assert.equal(game.phase, 'live')
  return game.players.map(p => [Math.round(p.vx * 1000), Math.round(p.vz * 1000)])
}

function openings(seed, immediate) {
  const game = createGame({ seed })
  const moves = [firstMove(game)]
  for (let match = 1; match <= 2; match++) {
    // Exercise the ordinary round transition before the final point.
    Object.assign(game, { phase: 'end', round: 7, remaining: 0, score: { a: 4, b: 3 } })
    step(game)
    assert.equal(game.round, 8)
    firstMove(game)
    for (const p of game.players) if (p.team === 'b') p.alive = false
    step(game)
    assert.equal(game.phase, 'finished')
    if (immediate) assert.ok(requestRematch({ game }))
    for (let i = 0; game.phase === 'finished' && i < 101; i++) step(game, new Map(), .1)
    assert.equal(game.round, 1)
    assert.equal(game.phase, 'buy')
    moves.push(firstMove(game))
  }
  return moves
}

test('a fresh rematch changes the actual opening routes and preserves the first match', () => {
  const moves = openings(5, false)
  assert.ok(moves[0][0][0] < 0, 'the original seed 5 runner should open toward A')
  assert.notDeepEqual(moves[1], moves[0])
  assert.notDeepEqual(moves[2], moves[1])
})

test('automatic and requested rematches replay the same seeded sequence', () => {
  const expected = openings(12345, false)
  assert.deepEqual(openings(12345, false), expected)
  assert.deepEqual(openings(12345, true), expected)
})
