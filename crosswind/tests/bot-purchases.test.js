import assert from 'node:assert/strict'
import test from 'node:test'
import { buy, createGame, step } from '../shared/game.js'

function closeShop(game) {
  game.remaining = 0
  step(game)
  assert.equal(game.phase, 'live')
}

test('bot premium rolls reserve armor credits and fall back to an affordable kit', () => {
  // Seed 1 rolls Vector for seats 1, 2, 3, 6, 8, 10 and Prism for seats 5 and 9.
  const game = createGame({ seed: 1 })
  const budgets = [2900, 2950, 2625, 2000, 3699, 1950, 1999, 2949, 3700, 2300]
  game.players.forEach((p, i) => { p.money = budgets[i] })
  game.players[2].armor = 50
  closeShop(game)
  assert.deepEqual(game.players.map(p => [p.primary, p.armor, p.money]), [
    ['gust', 100, 900], ['vector', 100, 0], ['vector', 100, 0], ['gust', 100, 0],
    ['vector', 100, 749], ['gust', 0, 600], ['gust', 0, 649], ['gust', 100, 949],
    ['prism', 100, 0], ['gust', 100, 300]
  ])
  assert.equal(game.rng, 2745540835, 'exactly one equipment roll per bot without a primary')
})

test('all ten tiers can still buy all three primary types at full-kit budgets', () => {
  for (let level = 1; level <= 10; level++) {
    const game = createGame({ level, seed: 2738162 })
    for (const p of game.players) p.money = 3700
    closeShop(game)
    assert.deepEqual(new Set(game.players.map(p => p.primary)), new Set(['gust', 'vector', 'prism']))
    assert.ok(game.players.every(p => p.armor === 100))
  }
})

test('a surviving bot retains its primary and pays only for missing armor without rolling', () => {
  const game = createGame({ seed: 1, money: 3200 })
  const [survivor, ...others] = game.players
  for (const p of others) p.bot = false
  assert.ok(buy(game, survivor, 'prism'))
  Object.assign(survivor, { armor: 91, money: 5000 })
  game.phase = 'end'
  game.remaining = 0
  step(game)
  closeShop(game)
  assert.equal(survivor.primary, 'prism')
  assert.equal(survivor.armor, 100)
  assert.equal(survivor.money, 4941)
  assert.equal(game.rng, 1)
})
