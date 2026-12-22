import assert from 'node:assert/strict'
import test from 'node:test'
import { buy, createGame, joinGame } from '../shared/game.js'
import { recommendedKit } from '../shared/gear.js'

test('Q purchase matches the advertised price for every budget threshold', () => {
  for (const [money, primary, armor, price] of [
    [3200, 'vector', 100, 2950], [2950, 'vector', 100, 2950],
    [2949, 'gust', 100, 2000], [2000, 'gust', 100, 2000],
    [1999, 'gust', 0, 1350], [1350, 'gust', 0, 1350],
    [1349, null, 100, 650], [649, null, 0, 0]
  ]) {
    const g = createGame()
    const p = joinGame(g)
    p.money = money
    const offer = recommendedKit(p)
    assert.equal(offer?.price ?? 0, price)
    assert.equal(buy(g, p, 'kit'), price > 0)
    assert.equal(p.primary, primary)
    assert.equal(p.armor, armor)
    assert.equal(p.money, money-price)
    assert.equal(buy(g, p, 'kit'), false)
  }
})

test('a kit preserves surviving gear and only debits partial armor during buy', () => {
  const g = createGame({ money: 3200 })
  const p = joinGame(g)
  assert.ok(buy(g,p,'prism'))
  p.armor = 91
  p.money = 12000
  assert.equal(recommendedKit(p).price,59)
  assert.ok(buy(g,p,'kit'))
  assert.equal(p.primary,'prism')
  assert.equal(p.money,11941)
  assert.equal(recommendedKit(p),null)
  g.phase = 'live'
  p.armor = 0
  assert.equal(buy(g,p,'kit'),false)
  assert.equal(p.money,11941)
})
