import assert from 'node:assert/strict'
import test from 'node:test'

import { sites } from '../shared/arena.js'
import { buy, createGame, joinGame, leaveGame, resumeGame, step } from '../shared/game.js'
import { snapshot } from '../server/host.js'

const FRAME = 1 / 60

function input(player, overrides = {}) {
  return new Map([[player.id, {
    forward: 0, strafe: 0, yaw: player.yaw, pitch: player.pitch,
    fire: false, interact: false, reload: false, crouch: false,
    jump: false, walk: false, aim: false, ...overrides
  }]])
}

function place(player, x, z) {
  Object.assign(player, {
    x, y: 0, z, yaw: 0, pitch: -.12,
    vx: 0, vy: 0, vz: 0, grounded: true, crouch: false
  })
}

test('round report is private, award-accurate, reconnect-safe and reset for the rematch', () => {
  const game = createGame({ mode: 'lan', map: 'cape', seed: 31, money: 3200 })
  let owner = joinGame(game, { name: 'Robin', team: 'a' })
  const assistant = joinGame(game, { name: 'Pax', team: 'a' })
  const capped = joinGame(game, { name: 'Vale', team: 'a' })

  assert.equal(snapshot(game, 0, owner).summary, undefined)
  assert.equal(buy(game, assistant, 'gust'), true)
  // Purses low enough that the pay fits under the wallet's limit.
  owner.money = 800
  assistant.money = 1000
  const spentBalance = assistant.money
  capped.money = 4450
  game.score.a = 4
  game.phase = 'live'
  game.remaining = 95

  const waiting = joinGame(game, { name: 'Late', team: 'b' })
  assert.equal(waiting.waiting, true)
  for (const player of game.players) player.bot = false

  Object.assign(owner, {
    x: sites[0].x, y: 0, z: sites[0].z,
    vx: 0, vy: 0, vz: 0, grounded: true, crouch: false
  })
  for (let tick = 0; tick < 31; tick++) step(game, input(owner, { interact: true }), .1)
  assert.ok(game.device, 'owner should receive the objective award before the result')
  assert.equal(owner.money, 1100)

  const seatOwner = owner
  leaveGame(game, owner.id)
  owner = resumeGame(game, seatOwner)
  assert.ok(owner && owner.id === seatOwner.id, 'brief reconnect should recover the same seat')

  // Buying the Gust must not count as negative earnings. Switch back to the
  // starter tagger so both damage assertions use the same known body damage.
  assistant.gun = 'pulse'
  Object.assign(assistant, assistant.inventory.pulse)
  const target = game.players.find(player => player.team === 'b')
  for (const player of game.players) {
    if (player !== owner && player !== assistant && player !== target) place(player, 30, 30)
    if (player.team === 'b' && player !== target) Object.assign(player, { alive: false, hp: 0 })
  }
  place(owner, 2, 4)
  place(assistant, 2, 4)
  place(target, 2, 0)
  Object.assign(target, { hp: 35, armor: 100, alive: true })

  step(game, input(assistant, { fire: true, pitch: -.12, seq: 1 }), FRAME)
  assert.equal(target.hp, 17, 'armor should reduce the first Pulse hit to 18 HP damage')
  step(game, input(owner, { fire: true, pitch: -.12, seq: 1 }), FRAME)
  assert.equal(target.hp, 0, 'the final hit should remove only the remaining 17 HP')
  assert.equal(game.phase, 'finished')

  assert.deepEqual(snapshot(game, 0, owner).summary, {
    tags: 1, assists: 0, damage: 17, earned: 3100
  })
  assert.deepEqual(snapshot(game, 0, assistant).summary, {
    tags: 0, assists: 1, damage: 18, earned: 2700
  })
  assert.deepEqual(snapshot(game, 0, capped).summary, {
    tags: 0, assists: 0, damage: 0, earned: 50
  })
  assert.equal(assistant.money, spentBalance + 2700, 'spending is excluded from earned credits')
  assert.equal(snapshot(game, 0, waiting).summary, undefined)

  game.remaining = 0
  step(game, new Map(), FRAME)
  assert.equal(game.phase, 'buy')
  assert.equal(snapshot(game, 0, owner).summary, undefined)

  owner.money = 0
  game.phase = 'live'
  game.remaining = 95
  for (const player of game.players.filter(player => player.team === 'b')) {
    Object.assign(player, { alive: false, hp: 0 })
  }
  step(game, new Map(), FRAME)
  assert.equal(game.phase, 'end')
  assert.deepEqual(snapshot(game, 0, owner).summary, {
    tags: 0, assists: 0, damage: 0, earned: 2600
  })
})
