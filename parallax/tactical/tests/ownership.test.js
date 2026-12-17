import assert from 'node:assert/strict'
import test from 'node:test'
import { RULES, buy, createGame, joinGame, leaveGame, resumeGame, step } from '../shared/game.js'
import { ARMOR_PRICE, GEAR } from '../shared/gear.js'
import { spawns } from '../shared/arena.js'

function checkFresh(player) {
  const { kills, deaths, assists, money, gun, primary, armor, ammo, reserve } = player
  assert.deepEqual({ kills, deaths, assists, money, gun, primary, armor, ammo, reserve }, {
    kills: 0, deaths: 0, assists: 0, money: RULES.startMoney, gun: 'pulse', primary: null, armor: 0,
    ammo: GEAR.pulse.mag, reserve: GEAR.pulse.reserve
  })
  assert.deepEqual(Object.keys(player.inventory), ['pulse'])
  assert.equal(player.interact, 0)
  assert.equal(player.action, '')
}

function veteranBot(game) {
  const bot = game.players[0]
  bot.money = RULES.maxMoney
  assert.ok(buy(game, bot, 'prism'))
  assert.ok(buy(game, bot, 'armor'))
  Object.assign(bot, { money: 9400, kills: 7, assists: 5, deaths: 3, ammo: 4, reserve: 10, yaw: 1, pitch: .75 })
  return bot
}

test('a new owner during buy starts clean at the correct arena spawn, even with another room active', () => {
  const game = createGame({ mode: 'lan', map: 'ridge' })
  const spawn = { ...spawns.a[0] }
  game.round = 4
  const bot = veteranBot(game)
  createGame({ mode: 'solo', map: 'cape' })
  const player = joinGame(game, { name: 'South', team: 'a' })
  assert.equal(player, bot)
  assert.equal(player.x, spawn.x)
  assert.equal(player.z, spawn.z)
  assert.equal(player.yaw, spawn.yaw)
  assert.equal(player.pitch, 0)
  assert.ok(player.alive && !player.bot && !player.waiting)
  checkFresh(player)
  assert.ok(buy(game, player, 'vector'))
  assert.ok(buy(game, player, 'armor'))
  assert.equal(player.money, RULES.startMoney - GEAR.vector.price - ARMOR_PRICE)
})

test('a waiting join owns a separate, empty record until the next buy round', () => {
  const game = createGame({ mode: 'lan' })
  const bot = veteranBot(game)
  game.phase = 'live'
  Object.assign(bot, { action: 'Link A', interact: .43 })
  const original = structuredClone(bot)
  const observer = joinGame(game, { team: 'a' })
  assert.ok(observer.waiting && !observer.alive)
  checkFresh(observer)
  assert.notEqual(observer.inventory, bot.inventory)
  assert.deepEqual(bot, original)
  assert.equal(buy(game, observer, 'armor'), false)
  game.phase = 'end'
  game.remaining = .01
  step(game)
  const joined = resumeGame(game, observer)
  checkFresh(joined)
  assert.equal(joined.id, observer.id)
  assert.ok(joined.alive && !joined.waiting)
})

test('the same owner reconnecting in buy keeps their kit, while the next owner starts fresh', () => {
  const game = createGame({ mode: 'lan' })
  const owner = joinGame(game, { name: 'North', team: 'a' })
  assert.ok(buy(game, owner, 'vector'))
  assert.ok(buy(game, owner, 'armor'))
  owner.kills = 4
  leaveGame(game, owner.id)
  const restored = resumeGame(game, owner)
  assert.equal(restored.id, owner.id)
  assert.equal(restored.kills, 4)
  assert.equal(restored.money, RULES.startMoney - GEAR.vector.price - ARMOR_PRICE)
  assert.equal(restored.primary, 'vector')
  assert.equal(restored.armor, 100)
  leaveGame(game, restored.id)
  const next = joinGame(game, { name: 'South', team: 'a' })
  assert.notEqual(next.id, owner.id)
  assert.equal(next.index, owner.index)
  checkFresh(next)
})
