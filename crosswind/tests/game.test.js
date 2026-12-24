import test from 'node:test'
import assert from 'node:assert/strict'

import { sites } from '../shared/arena.js'
import { GEAR, ARMOR_PRICE } from '../shared/gear.js'
import { createGame, joinGame, leaveGame, buy, step, RULES } from '../shared/game.js'
import { matchOptions } from '../server/host.js'

const FRAME = 1 / 60

function advance(game, seconds, inputs = new Map()) {
  const frames = Math.ceil(seconds / FRAME)
  for (let frame = 0; frame < frames; frame += 1) {
    const current = typeof inputs === 'function' ? inputs(game, frame) : inputs
    step(game, current, FRAME)
  }
}

function quiet(game) {
  for (const player of game.players) player.bot = false
  return game
}

function inputFor(player, overrides = {}) {
  return new Map([[player.id, {
    forward: 0,
    strafe: 0,
    yaw: player.yaw,
    pitch: 0,
    fire: false,
    interact: false,
    reload: false,
    crouch: false,
    jump: false,
    walk: false,
    aim: false,
    ...overrides
  }]])
}

function enterLive(game) {
  quiet(game)
  advance(game, 15.05)
  assert.equal(game.phase, 'live')
}

function placeAtSite(player, site = sites[0]) {
  Object.assign(player, {
    x: site.x,
    y: 0,
    z: site.z,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    crouch: false
  })
}

function deploy(game, attacker, site = sites[0]) {
  placeAtSite(attacker, site)
  advance(game, 3.1, () => inputFor(attacker, { interact: true }))
  assert.ok(game.device, 'holding interact at a site should deploy the weather link')
  assert.equal(game.device.site, site.id)
}

test('createGame starts a deterministic five-a-side buy phase', () => {
  const first = createGame({ level: 7, seed: 31415 })
  const second = createGame({ level: 7, seed: 31415 })

  assert.equal(first.players.length, 10)
  assert.equal(first.players.filter(({ team }) => team === 'a').length, 5)
  assert.equal(first.players.filter(({ team }) => team === 'b').length, 5)
  assert.equal(new Set(first.players.map(({ id }) => id)).size, 10)
  assert.ok(first.players.every(({ bot, alive, hp, money }) => bot && alive && hp === 100 && money === 800))
  assert.equal(first.phase, 'buy')
  assert.equal(first.remaining, 15)
  assert.equal(first.round, 1)
  assert.deepEqual(first.score, { a: 0, b: 0 })
  assert.equal(first.level, 7)
  assert.deepEqual(
    first.players.map(({ name, team, x, z }) => ({ name, team, x, z })),
    second.players.map(({ name, team, x, z }) => ({ name, team, x, z }))
  )
})

test('joining replaces a bot and leaving restores the five-a-side roster', () => {
  const game = createGame({ seed: 2 })
  const joined = joinGame(game, { name: 'Mistral', team: 'a' })

  assert.equal(game.players.length, 10)
  assert.equal(joined.bot, false)
  assert.equal(joined.name, 'Mistral')
  assert.equal(joined.team, 'a')
  assert.equal(game.players.filter(({ team }) => team === 'a').length, 5)
  assert.equal(game.players.filter(({ bot }) => !bot).length, 1)

  leaveGame(game, joined.id)

  assert.equal(game.players.length, 10)
  assert.equal(game.players.filter(({ team }) => team === 'a').length, 5)
  assert.equal(game.players.filter(({ bot }) => !bot).length, 0)
  assert.ok(!game.players.some(({ id }) => id === joined.id))
})

test('purchases debit money, equip gear, and are restricted to the buy phase', () => {
  const game = quiet(createGame({ seed: 3 }))
  const player = game.players[0]
  assert.equal(buy(game, player, 'vector'), false, 'round one cannot buy a carbine')
  player.money = 3200
  const startingMoney = player.money

  assert.equal(buy(game, player, 'vector'), true)
  assert.equal(player.primary, 'vector')
  assert.equal(player.gun, 'vector')
  assert.equal(player.ammo, GEAR.vector.mag)
  assert.equal(player.reserve, GEAR.vector.reserve)
  assert.equal(player.money, startingMoney - GEAR.vector.price)

  const afterGear = player.money
  assert.equal(buy(game, player, 'armor'), afterGear >= ARMOR_PRICE)
  if (afterGear >= ARMOR_PRICE) {
    assert.ok(player.armor > 0)
    assert.equal(player.money, afterGear - ARMOR_PRICE)
  }

  player.money = 0
  const currentPrimary = player.primary
  assert.equal(buy(game, player, 'prism'), false)
  assert.equal(player.primary, currentPrimary)
  assert.equal(player.money, 0)

  enterLive(game)
  // The stores stay open a moment into the round (buy-window.test.js), then shut.
  game.time = game.liveAt + 8
  player.money = 99999
  assert.equal(buy(game, player, 'gust'), false)
})

test('tags apply damage to opponents without friendly fire', () => {
  const game = quiet(createGame({ seed: 31 }))
  enterLive(game)
  const shooter = game.players.find(({ team }) => team === 'a')
  const ally = game.players.find(player => player.team === 'a' && player !== shooter)
  const target = game.players.find(({ team }) => team === 'b')

  for (const player of game.players.filter(player => player !== shooter && player !== target)) {
    Object.assign(player, { x: 30, z: 30 })
  }
  Object.assign(shooter, { x: 2, y: 0, z: 4, yaw: 0, pitch: -0.12, vx: 0, vy: 0, vz: 0, grounded: true })
  Object.assign(target, { x: 2, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true })
  const targetHp = target.hp

  step(game, inputFor(shooter, { fire: true, pitch: -0.12 }), FRAME)
  assert.ok(target.hp < targetHp, 'a shot through an opponent hit zone should deal damage')
  assert.equal(game.events.at(-1).type, 'shot')
  assert.equal(game.events.at(-1).hit, target.id)

  shooter.cooldown = 0
  shooter.trigger = false
  Object.assign(target, { x: 30, z: 30 })
  Object.assign(ally, { x: 2, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true })
  const allyHp = ally.hp
  step(game, inputFor(shooter, { fire: true, pitch: -0.12 }), FRAME)

  assert.equal(ally.hp, allyHp)
  assert.notEqual(game.events.at(-1).hit, ally.id)
})

test('reload transfers reserve tags and slot switching preserves both magazines', () => {
  const game = quiet(createGame({ seed: 32, money: 3200 }))
  const player = game.players[0]
  assert.equal(buy(game, player, 'vector'), true)
  enterLive(game)

  player.ammo = 7
  player.reserve = 30
  step(game, inputFor(player, { reload: true }), FRAME)
  assert.ok(player.reload > 0)
  advance(game, GEAR.vector.reload + 0.05)
  assert.equal(player.ammo, GEAR.vector.mag)
  assert.equal(player.reserve, 12)

  step(game, inputFor(player, { slot: 2 }), FRAME)
  assert.equal(player.gun, 'pulse')
  const pulseAmmo = player.ammo
  step(game, inputFor(player, { slot: 1 }), FRAME)
  assert.equal(player.gun, 'vector')
  assert.equal(player.ammo, GEAR.vector.mag)
  assert.equal(player.reserve, 12)
  step(game, inputFor(player, { slot: 2 }), FRAME)
  assert.equal(player.ammo, pulseAmmo)
})

test('buy phase advances to live play and an unlinked round times out for Tide', () => {
  const game = quiet(createGame({ seed: 4 }))

  advance(game, 14.9)
  assert.equal(game.phase, 'buy')
  advance(game, 0.2)
  assert.equal(game.phase, 'live')

  advance(game, 95.1)
  assert.equal(game.phase, 'end')
  assert.equal(game.winner, 'b')
  assert.equal(game.score.b, 1)
  assert.match(game.reason, /time|timeout|held/i)
})

test('Ember can deploy at either objective and wins when the link completes', () => {
  for (const site of sites) {
    const game = quiet(createGame({ seed: site.id.charCodeAt(0) }))
    enterLive(game)
    const attacker = game.players.find(({ team }) => team === 'a')

    deploy(game, attacker, site)
    assert.ok(game.device.remaining <= 35 && game.device.remaining > 34)

    advance(game, 35.1)
    assert.equal(game.phase, 'end')
    assert.equal(game.winner, 'a')
    assert.equal(game.score.a, 1)
    assert.match(game.reason, /link|signal|weather|complete/i)
  }
})

test('letting go of interact cancels partial objective progress', () => {
  const game = quiet(createGame({ seed: 33 }))
  enterLive(game)
  const attacker = game.players.find(({ team }) => team === 'a')
  placeAtSite(attacker)

  advance(game, 1, () => inputFor(attacker, { interact: true }))
  assert.ok(attacker.interact > 0.3 && attacker.interact < 0.36)
  assert.equal(game.device, null)

  step(game, inputFor(attacker, { interact: false }), FRAME)
  assert.equal(attacker.interact, 0)
  advance(game, 2.2, () => inputFor(attacker, { interact: true }))
  assert.equal(game.device, null, 'progress before releasing interact must not be retained')
  advance(game, 0.9, () => inputFor(attacker, { interact: true }))
  assert.ok(game.device)
})

test('Tide can unlink a deployed device by holding interact for the whole cut', () => {
  const game = quiet(createGame({ seed: 5 }))
  enterLive(game)
  const attacker = game.players.find(({ team }) => team === 'a')
  const defender = game.players.find(({ team }) => team === 'b')
  deploy(game, attacker)

  placeAtSite(defender, sites[0])
  advance(game, RULES.unlink - .2, () => inputFor(defender, { interact: true }))
  assert.equal(game.phase, 'live', 'an unlink must require the full hold')
  assert.ok(game.device)

  advance(game, 0.3, () => inputFor(defender, { interact: true }))
  assert.equal(game.phase, 'end')
  assert.equal(game.winner, 'b')
  assert.equal(game.score.b, 1)
  assert.match(game.reason, /unlink|disconnect|deactiv|defus/i)
})

test('elimination resolves a round and the next round restores every player', () => {
  const game = quiet(createGame({ seed: 6 }))
  enterLive(game)
  for (const defender of game.players.filter(({ team }) => team === 'b')) {
    defender.hp = 0
    defender.alive = false
  }

  step(game, new Map(), FRAME)
  assert.equal(game.phase, 'end')
  assert.equal(game.winner, 'a')
  assert.equal(game.score.a, 1)
  assert.match(game.reason, /elimin/i)

  advance(game, 5.1)
  assert.equal(game.phase, 'buy')
  assert.equal(game.round, 2)
  assert.equal(game.device, null)
  assert.ok(game.players.every(({ alive, hp }) => alive && hp === 100))
})

test('first to five enters match end, then resets for a rematch', () => {
  const game = quiet(createGame({ seed: 7 }))
  game.score.a = 4
  enterLive(game)
  for (const defender of game.players.filter(({ team }) => team === 'b')) {
    defender.hp = 0
    defender.alive = false
  }

  step(game, new Map(), FRAME)
  assert.equal(game.score.a, 5)
  assert.equal(game.phase, 'finished')
  assert.equal(game.winner, 'a')

  advance(game, 10.1)
  assert.equal(game.phase, 'buy')
  assert.equal(game.round, 1)
  assert.deepEqual(game.score, { a: 0, b: 0 })
  assert.ok(game.players.every(({ alive, hp }) => alive && hp === 100))
})

test('armor refills cost only the missing protection, rounded up', () => {
  const g = createGame()
  const p = g.players[0]
  p.armor = 99
  p.money = 7
  assert.equal(buy(g, p, 'armor'), true)
  assert.equal(p.money, 0)
  assert.equal(p.armor, 100)
  assert.equal(buy(g, p, 'armor'), false)
})

test('the economy: losses pay more as they run, and match options hold', () => {
  const g = quiet(createGame({ seed: 8, wins: 4, money: 2400, gear: ['gust'], live: 75 }))
  assert.equal(g.players[0].money, 2400)
  assert.equal(buy(g, g.players[0], 'vector'), false)
  assert.equal(buy(g, g.players[0], 'gust'), true)
  const paid = []
  for (let round = 0; round < 4; round++) {
    if (round < 3) g.players[0].money = 0
    g.remaining = .01
    step(g)
    assert.equal(g.remaining, 75)
    const loser = g.players[5]
    loser.money = 0
    g.remaining = .01
    step(g)
    assert.equal(g.winner, 'b', 'time expired')
    const beaten = g.players[0]
    paid.push(beaten.roundStats.earned)
    assert.equal(loser.money, RULES.winPay)
    if (g.phase === 'finished') break
    g.remaining = .01
    step(g)
  }
  assert.deepEqual(paid, [2400, 2700, 3000, 1500]) // the last is cut off at maxMoney
  assert.equal(g.phase, 'finished', 'first to four')
  assert.equal(matchOptions({ money: 1e9 }), null)
  assert.equal(matchOptions({ gear: ['toString'] }), null)
  assert.deepEqual(matchOptions({ mask: 3, name: 'x' }), { mask: 3 })
})
