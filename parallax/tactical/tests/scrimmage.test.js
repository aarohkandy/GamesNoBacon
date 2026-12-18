import test from 'node:test'
import assert from 'node:assert/strict'

import { RULES, createGame, step } from '../shared/game.js'
import { ARMOR_PRICE, GEAR } from '../shared/gear.js'

// Run the host's 60 Hz loop without teleporting players, shortening clocks or
// overriding their decisions. Even a ninth round linked at the buzzer is bounded.
const maxRounds = RULES.wins * 2 - 1
const maxTicks = 60 * (maxRounds * (RULES.buy + RULES.live + RULES.signal + RULES.end) + RULES.finished + 1)

function scrimmage(map, seed) {
  const g = createGame({ map, level: 4, seed })
  const inputs = new Map()
  const roster = new Map(g.players.map(p => [p.id, p.team]))
  const score = { a: 0, b: 0 }
  const kills = { a: 0, b: 0 }
  const replay = []
  let matchOver = false, linked = null, seen = 0, starts = 0
  assert.equal(roster.size, 10)
  for (const team of ['a', 'b']) assert.equal(g.players.filter(p => p.team === team).length, 5)

  while (g.ticks < maxTicks) {
    step(g, inputs)
    if (g.eventId === seen) continue
    // A shot, link and result can occur together. Consume every new event
    // before the next step rotates the bounded event history.
    for (const event of g.events.slice(seen - g.eventId)) {
      assert.equal(event.n, ++seen)
      replay.push(event)
      if (event.type === 'round') {
        linked = null
        assert.equal(g.phase, 'buy')
        assert.ok(g.players.every(p => p.bot && p.alive && p.hp === RULES.maxHealth && roster.get(p.id) === p.team))
        if (matchOver) {
          assert.equal(g.round, 1)
          assert.deepEqual(g.score, { a: 0, b: 0 })
          assert.ok(g.players.every(p => p.money === RULES.startMoney && !p.primary && !p.kills && !p.deaths))
          return replay
        }
        assert.equal(g.round, starts + 1)
      } else if (event.type === 'start') {
        assert.equal(++starts, g.round)
        assert.equal(g.phase, 'live')
        for (const p of g.players) {
          assert.ok(p.money >= 0 && p.money <= RULES.maxMoney)
          if (starts > 1) continue
          assert.ok(p.primary && p.gun === p.primary)
          const spent = GEAR[p.primary].price + (p.armor ? ARMOR_PRICE : 0)
          assert.equal(p.money, RULES.startMoney - spent)
        }
      } else if (event.type === 'shot') {
        if (event.hit) assert.notEqual(roster.get(event.hit), event.team)
        if (event.kill) kills[event.team]++
      } else if (event.type === 'link') {
        assert.equal(roster.get(event.id), 'a')
        assert.equal(linked, null)
        assert.equal(g.device.site, event.site)
        linked = event.site
      } else if (event.type === 'unlink') {
        assert.equal(roster.get(event.id), 'b')
        assert.equal(event.site, linked)
      } else if (event.type === 'result') {
        score[event.winner]++
        assert.deepEqual(g.score, score)
        assert.equal(g.round, score.a + score.b)
        assert.ok(g.round <= maxRounds)
        matchOver = score[event.winner] === RULES.wins
        assert.equal(g.phase, matchOver ? 'finished' : 'end')
        if (!matchOver) continue
        assert.equal(g.winner, event.winner)
        assert.equal(Math.max(score.a, score.b), RULES.wins)
        assert.ok(kills.a && kills.b, 'both squads should win engagements')
        assert.equal(g.players.reduce((n, p) => n + p.deaths, 0), kills.a + kills.b)
      }
    }
  }
  assert.fail(`${map} seed ${seed} stalled at round ${g.round}, ${g.phase}, tick ${g.ticks}`)
}

// Exercise a long, contested game plus an independent opening on each map.
// A sweep or single-site attack is legal. Check tactical variety across fixtures.
for (const [map, seed] of [['cape', 17], ['ridge', 2026]]) {
  test(`${map} bots finish a 5v5 match, reset for a rematch and replay identically`, () => {
    const first = scrimmage(map, seed)
    assert.deepEqual(scrimmage(map, seed), first)
    const events = first.concat(scrimmage(map, 313))
    const sites = events.filter(e => e.type === 'link').map(e => e.site)
    assert.deepEqual(new Set(sites), new Set(['A', 'B']))
    assert.ok(events.some(e => e.type === 'unlink'), 'defenders never completed a retake')
  })
}
