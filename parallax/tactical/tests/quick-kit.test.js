import assert from 'node:assert/strict'
import test from 'node:test'
import { createQuickKit } from '../client/quick-kit.js'
import { buy, createGame, joinGame } from '../shared/game.js'
import { ARMOR_PRICE, GEAR } from '../shared/gear.js'
import { snapshot } from '../server/host.js'

function setup(commit = false) {
  const game = createGame()
  const player = joinGame(game)
  const requests = []
  const update = createQuickKit(id => {
    requests.push(id)
    if (commit) assert.equal(buy(game, player, id), true)
  })
  function run(frames, holding, active = true, dt = 1/60) {
    let result
    while (frames-- > 0) result = update(dt, game, player, holding, active)
    return result
  }
  return { game, player, requests, update, run }
}

test('a deliberate shoulder hold buys missing armor and the top affordable primary once', () => {
  const { game, player, requests, update } = setup(true)
  const draw = holding => {
    const state = snapshot(game, 0, player)
    const owner = state.players.find(p => p.id === player.id)
    return update(1/60, state, owner, holding, true)
  }
  for (let i = 0; i < 20; i++) draw(false)
  const first = draw(true)
  assert.match(first.label, /Armor/)
  assert.match(first.label, /Vector/)
  assert.match(first.label, /2,950/)
  for (let i = 0; i < 70; i++) draw(true)
  assert.deepEqual(requests, [])
  assert.equal(draw(true).progress, 1)
  assert.deepEqual(requests, ['armor', 'vector'])
  assert.equal(player.armor, 100)
  assert.equal(player.gun, 'vector')
  assert.equal(player.money, 250)
  assert.equal(draw(true), null)
})

test('no purchase from a pose carried into a round, menu return or tracking recovery', () => {
  const { game, requests, run } = setup()
  assert.equal(run(100, true).progress, 0)
  run(15, false)
  run(60, true)
  assert.equal(run(1, false, false), null)
  run(90, true)
  run(15, false)
  run(60, true)
  game.round++
  run(100, true)
  run(15, false)
  run(60, true)
  run(2, false)
  run(90, true)
  assert.deepEqual(requests, [])
  run(15, false)
  run(75, true)
  assert.deepEqual(requests, ['armor', 'vector'])
})

test('interrupted, slow and invalid frames cannot finish a half-completed hold', () => {
  for (const dt of [0, -.01, Infinity, NaN, 5]) {
    const { run, requests } = setup()
    run(15, false)
    run(40, true)
    run(1, true, true, dt)
    run(90, true)
    assert.deepEqual(requests, [])
  }
})

test('the one-shot latch survives stale balances, pausing, tracking loss and fresh snapshots', () => {
  const { run, requests, game } = setup()
  for (let i = 0; i < 3; i++) {
    run(15, false)
    run(180, true)
    run(1, false, false)
  }
  assert.deepEqual(requests, ['armor', 'vector'])
  game.phase = 'live'
  assert.equal(run(90, true), null)
  game.phase = 'finished'
  run(1, false)
  game.phase = 'buy'
  game.round = 1
  run(90, true)
  assert.equal(requests.length, 2)
  run(15, false)
  run(90, true)
  assert.deepEqual(requests, ['armor', 'vector', 'armor', 'vector'])
})

test('a connection gap keeps the latch, but a fresh session can reuse the same round and player ID', () => {
  const { game, player, run, update, requests } = setup()
  game.time = 3
  run(15, false)
  run(75, true)
  update(1/60, null, null, false, false)
  game.time = 4
  run(15, false)
  run(75, true)
  assert.equal(requests.length, 2)
  const fresh = createGame()
  const owner = joinGame(fresh)
  assert.equal(owner.id, player.id)
  for (let i = 0; i < 100; i++) update(1/60, fresh, owner, i >= 15, true)
  assert.equal(requests.length, 4)
})

test('do not replace surviving equipment or top up partially depleted armor', () => {
  const { game, player, requests, run } = setup(true)
  player.money = 12000
  assert(buy(game, player, 'gust'))
  player.gun = 'pulse'
  run(15, false)
  run(72, true)
  assert.deepEqual(requests, ['armor'])
  assert.equal(player.primary, 'gust')
  game.round++
  player.armor = 41
  assert.equal(run(15, false), null)
  run(100, true)
  assert.deepEqual(requests, ['armor'])
})

test('the plan respects the exact budget and requires a fresh hold after a manual purchase', () => {
  for (const [money, armor, expected] of [
    [ARMOR_PRICE - 1, 0, []],
    [ARMOR_PRICE, 0, ['armor']],
    [ARMOR_PRICE + GEAR.gust.price, 0, ['armor', 'gust']],
    [GEAR.prism.price, 50, ['prism']],
    [GEAR.prism.price + ARMOR_PRICE, 0, ['armor', 'prism']],
  ]) {
    const { player, run, requests } = setup(true)
    Object.assign(player, { money, armor })
    run(15, false)
    run(75, true)
    assert.deepEqual(requests, expected)
    assert(player.money >= 0)
  }
  const { game, player, run, requests } = setup(true)
  run(15, false)
  run(65, true)
  assert(buy(game, player, 'gust'))
  run(90, true)
  assert.deepEqual(requests, [])
  run(15, false)
  run(75, true)
  assert.deepEqual(requests, ['armor'])
})

test('only a live participant can confirm during an active buy window', () => {
  for (const patch of [{ waiting: true }, { alive: false }, { money: NaN }, { armor: NaN }]) {
    const { player, run, requests } = setup()
    Object.assign(player, patch)
    assert.equal(run(15, false), null)
    assert.equal(run(80, true), null)
    assert.deepEqual(requests, [])
  }
  const { game, run, requests } = setup()
  run(15, false)
  run(65, true)
  game.remaining = 0
  assert.equal(run(15, true), null)
  assert.deepEqual(requests, [])
})
