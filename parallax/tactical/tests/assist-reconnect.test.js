import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, leaveGame, resumeGame, RULES, step } from '../shared/game.js'
import { GEAR } from '../shared/gear.js'

function setup(mode = 'lan') {
  const game = createGame({ mode, seed: 31415 })
  const first = joinGame(game, { name: 'P1', team: 'a' })
  const second = joinGame(game, { name: 'P2', team: 'a' })
  const foe = game.players[5]
  game.phase = 'live'
  Object.assign(first, { x: -1, z: 29 })
  Object.assign(second, { x: 1, z: 29 })
  // Keep the assist and elimination one tick apart on a wounded target.
  const remaining = GEAR.pulse.damage * 2
  Object.assign(foe, { x: 0, z: 25, hp: remaining })
  const fire = p => step(game, new Map([[p.id, {
    fire: true, aim: true, yaw: Math.atan2(p.x - foe.x, p.z - foe.z), pitch: 0
  }]]))
  fire(first)
  assert.ok(foe.alive && foe.hp < remaining)
  return { game, first, second, finish: () => {
    fire(second)
    assert.equal(second.kills, 1)
    assert.equal(second.assists, 0)
    assert.equal(second.money, RULES.startMoney + 300)
  } }
}

for (const drop of [false, true]) {
  test('a tag earns one assist and 100 credits ' + (drop ? 'across a one-tick disconnect' : 'while connected'), () => {
    const { game, first, finish } = setup()
    if (drop) leaveGame(game, first.id)
    finish()
    const owner = drop ? resumeGame(game, first) : first
    assert.equal(owner.id, first.id)
    assert.equal(owner.assists, 1)
    assert.equal(owner.money, RULES.startMoney + 100)
    assert.equal(game.players.reduce((sum, p) => sum + p.assists, 0), 1)
  })
}

test('a new player taking the same slot cannot collect its previous owner’s pending assist', () => {
  const { game, first, finish } = setup('solo')
  leaveGame(game, first.id)
  const newcomer = joinGame(game, { team: first.team, name: 'P3' })
  assert.equal(newcomer.index, first.index)
  assert.notEqual(newcomer.id, first.id)
  finish()
  assert.equal(newcomer.assists, 0)
  assert.equal(newcomer.money, RULES.startMoney)
})

test('reconnecting does not renew an expired assist window', () => {
  const { game, first, finish } = setup()
  leaveGame(game, first.id)
  game.time += 8
  finish()
  const owner = resumeGame(game, first)
  assert.equal(owner.assists, 0)
  assert.equal(owner.money, RULES.startMoney)
})
