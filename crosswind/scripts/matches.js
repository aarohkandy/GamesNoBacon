// An independent, fixed-tick check of three complete matches. Unlike quick
// round tests, let the economy, credit cap, clock, tram and rematches run.
import assert from 'node:assert/strict'
import { createGame, RULES, step } from '../shared/game.js'
import { GEAR, armorCost } from '../shared/gear.js'

const seed = Number(process.argv[2] ?? 2738162)
const level = Number(process.argv[3] ?? 4)
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Expected a 32-bit seed')
assert.ok(Number.isInteger(level) && level >= 1 && level <= 10, 'Expected a level from 1 to 10')
console.log('Seed', seed, 'level', level)
for (const map of ['ridge', 'cape', 'storm']) {
  const g = createGame({ seed, map, level })
  const inputs = new Map(), rounds = [], route = new Map(), unarmored = { a:0, b:0 }
  const maxTicks = 60 * (2*RULES.wins-1) * (RULES.buy + RULES.live + RULES.signal + RULES.end + 2)
  for (let i=0; i<maxTicks && g.phase !== 'finished'; i++) {
    const before = g.phase
    if (before === 'buy' && g.remaining <= 1/60 + 1e-8) {
      for (const p of g.players) {
        const needed = (p.primary ? 0 : GEAR.gust.price) + armorCost(p.armor)
        route.set(p.id, { x:p.x, z:p.z, canProtect:p.money >= needed, moved:false })
      }
    }
    step(g, inputs, 1/60)
    if (before === 'buy' && g.phase === 'live') {
      for (const p of g.players) {
        if (p.armor < 100) {
          unarmored[p.team]++
          assert.ok(!route.get(p.id).canProtect, 'Bot skipped affordable armor on ' + map)
        }
      }
    }
    if (g.phase === 'live' && i % 30 === 0) {
      for (const p of g.players) {
        assert.ok(Number.isFinite(p.x + p.z + p.y + p.hp + p.money))
        const start = route.get(p.id)
        if (Math.hypot(p.x-start.x, p.z-start.z) > 2) start.moved = true
      }
    }
    if (before === 'live' && g.phase !== 'live') {
      const moved = [...route.values()].filter(p => p.moved).length
      assert.equal(moved, 10, 'A bot failed to leave its start on ' + map)
      rounds.push([g.winner, g.reason])
    }
  }
  assert.equal(g.phase, 'finished')
  assert.equal(g.score[g.winner], RULES.wins)
  assert.equal(g.round, rounds.length)
  assert.equal(g.round, g.score.a + g.score.b)
  console.log(map, g.score, 'unarmored starts', unarmored, 'ticks', g.ticks, rounds)
  for (let i=0; i<RULES.finished*60+2 && g.phase==='finished'; i++) step(g,inputs,1/60)
  assert.equal(g.phase, 'buy')
  assert.deepEqual(g.score, {a:0,b:0})
  assert.equal(g.rematch, 1)
  console.log('Fresh rematch verified on', map)
}
