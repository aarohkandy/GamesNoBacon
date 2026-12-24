import assert from 'node:assert/strict'
import test from 'node:test'
import { RULES, buy, createGame, joinGame, openingLeft, step, storesOpen } from '../shared/game.js'
import { snapshot } from '../server/host.js'
import { buyPrompt, canShop } from '../client/ui.js'
import { createTutorial } from '../client/tutorial.js'

function goLive(g) {
  g.remaining = 0
  step(g)
  assert.equal(g.phase, 'live')
}
function nextRound(g) {
  g.phase = 'end'
  g.remaining = 0
  step(g)
  assert.equal(g.phase, 'buy')
}

test('the wait is long in the first round of a match and short from the second on', () => {
  const g = createGame()
  assert.equal(g.remaining, RULES.buy)
  goLive(g)
  nextRound(g)
  assert.equal(g.remaining, RULES.rebuy)
  g.phase = 'finished'
  g.remaining = 0
  step(g)
  assert.equal(g.remaining, RULES.buy)
  assert.deepEqual([RULES.buy, RULES.rebuy, RULES.grace], [15, 6, 8])
})

test('the stores stay open into the round, only near the start and only for a moment', () => {
  const g = createGame({ money: 4000 })
  const p = joinGame(g, { team: 'a' })
  goLive(g)
  const { x, z } = p
  assert.ok(storesOpen(g, p))
  p.x = x + RULES.reach + 1
  assert.equal(buy(g, p, 'armor'), false, 'not from across the map')
  assert.equal(snapshot(g, 0, p).shop, false)
  p.x = x
  p.z = z
  g.time = g.liveAt + RULES.grace - .1
  assert.equal(snapshot(g, 0, p).shop, true)
  assert.ok(snapshot(g, 0, p).opening > 0)
  assert.ok(buy(g, p, 'armor'))
  g.time = g.liveAt + RULES.grace
  assert.equal(openingLeft(g), 0)
  assert.equal(buy(g, p, 'vector'), false)
  assert.equal(snapshot(g, 0, p).shop, false)
})

test('bots have bought by the time the round is on', () => {
  const g = createGame({ money: 4000 })
  goLive(g)
  assert.ok(g.players.every(p => p.primary && p.armor === 100))
})

test('the screen offers the stores while they are open, and only the waistcoat on nights 1 and 2', () => {
  const me = { team: 'a', money: 4000, armor: 0, alive: true }
  assert.equal(canShop({ phase: 'buy' }), true)
  assert.equal(canShop({ phase: 'live', shop: true }), true)
  assert.equal(canShop({ phase: 'live', shop: false }), false)
  assert.match(buyPrompt(me, true, 'solo', undefined, undefined, 4.2), /Buy gear.*Stores open 5 s more/)
  const night = buyPrompt(me, true, 'solo', undefined, { issue: 'gust' }, 4.2)
  assert.match(night, /Waistcoat.*5 s more/)
  assert.doesNotMatch(night, /Buy gear|Ready/)
  assert.equal(buyPrompt({ ...me, armor: 100 }, true, 'solo', undefined, { issue: 'gust' }, 4), '')
})

test('a lesson plate read between rounds stays up into the round', () => {
  const update = createTutorial()
  const me = { alive: true, id: 1 }
  const state = { round: 2, events: [], device: null }
  const tram = 5
  assert.ok(update(tram, { ...state, phase: 'buy' }, me).text)
  assert.ok(update(tram, { ...state, phase: 'live', opening: 3 }, me).text)
  assert.equal(update(tram, { ...state, phase: 'live', opening: 0 }, me).step, tram + 1)
})
