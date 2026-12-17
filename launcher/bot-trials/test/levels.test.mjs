import test from 'node:test'
import assert from 'node:assert/strict'
import { botInput as decide } from '../../../crosswind/shared/bots.js'
import { assignSides, botInput } from '../team-levels.mjs'

test('unmodified path and per-team override use original decisions and restore the level', () => {
  const reads = []
  let current = 5
  const game = { phase: 'buy', get level() { return current }, set level(n) { current = n; reads.push(n) } }
  const player = { alive: true, team: 'a', yaw: 0, pitch: 0 }
  assert.deepEqual(botInput(game, player, 1 / 60), decide(game, player, 1 / 60))
  assert.deepEqual(reads, [])
  const visits = assignSides(game, { a: 1, b: 8 })
  botInput(game, player, 1 / 60)
  botInput(game, { ...player, team: 'b' }, 1 / 60)
  assert.deepEqual(reads, [1, 5, 8, 5])
  assert.deepEqual(visits, { a: 1, b: 1 })
  assert.equal(game.level, 5)
})
