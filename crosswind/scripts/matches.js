// An independent, fixed-tick check of three complete matches. Unlike quick
// round tests, let the economy, credit cap, clock, tram and rematches run.
// `matches.js <seed> <level> nights` puts the seven campaign nights through the same checks.
import assert from 'node:assert/strict'
import { botIdle, botMoving } from '../shared/bots.js'
import { MATCHES, matchOptions, newSave } from '../shared/campaign.js'
import { createGame, RULES, step } from '../shared/game.js'
import { GEAR, armorCost } from '../shared/gear.js'

const seed = Number(process.argv[2] ?? 2738162)
const level = Number(process.argv[3] ?? 4)
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Expected a 32-bit seed')
assert.ok(Number.isInteger(level) && level >= 1 && level <= 10, 'Expected a level from 1 to 10')
console.log('Seed', seed, 'level', level)
const nights = process.argv[4] === 'nights'
const games = nights
  ? MATCHES.map((night, i) => [night.day, { ...matchOptions({ ...newSave(), match: i }), seed: seed + i }])
  : ['ridge', 'cape', 'storm'].map(map => [map, { seed, map, level }])
for (const [label, options] of games) {
  const map = options.map, g = createGame(options)
  // On a campaign night a bot of the given level sits in the player's seat.
  if (nights) g.players.find(p => p.team === options.team && p.index === 0).level = level
  const inputs = new Map(), rounds = [], route = new Map(), unarmored = { a:0, b:0 }
  const maxTicks = 60 * (2*RULES.wins-1) * (RULES.buy + RULES.live + RULES.signal + RULES.end + 2)
  // Stuck: a bot that keeps asking to move yet stays within 0.6 m for over 3 s (walking into a wall).
  const anchors = new Map(), idle = new Map(), changes = []
  let worst = 0, seen = 0, liveAt = 0
  for (let i=0; i<maxTicks && g.phase !== 'finished'; i++) {
    const before = g.phase
    if (before === 'buy' && g.remaining <= 1/60 + 1e-8) {
      for (const p of g.players) {
        const needed = (p.primary ? 0 : GEAR.gust.price) + armorCost(p.armor)
        route.set(p.id, { x:p.x, z:p.z, canProtect:p.money >= needed, moved:false })
      }
    }
    step(g, inputs, 1/60)
    for (const e of g.events) {
      if (e.n <= seen) continue
      seen = e.n
      if (e.type === 'change' || e.type === 'tram') changes.push(g.round + ':' + (e.id && e.type === 'change' ? e.id : 'tram'))
    }
    for (const p of g.players) {
      const at = anchors.get(p.id)
      if (g.phase !== 'live' || !p.alive || p.interact > 0 || !botMoving(g, p)) anchors.delete(p.id)
      else if (!at || Math.hypot(p.x-at.x, p.z-at.z) > .6) anchors.set(p.id, { x:p.x, z:p.z, since:g.time })
      else if (g.time - at.since > worst) {
        worst = g.time - at.since
        assert.ok(worst <= 3, p.name + ' stuck on ' + map + ' round ' + g.round + ' at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1))
      }
    }
    // Nothing to do: no fight, not working anything, short of where it means to be, for five seconds.
    for (const p of g.players) {
      const at = idle.get(p.id)
      if (g.phase !== 'live' || !p.alive || p.interact > 0 || !botIdle(g, p)) idle.delete(p.id)
      else if (!at || Math.hypot(p.x-at.x, p.z-at.z) > .6) idle.set(p.id, { x:p.x, z:p.z, since:g.time })
      else assert.ok(g.time - at.since <= 5, p.name + ' stood idle on ' + map + ' round ' + g.round + ' at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1))
    }
    if (before === 'buy' && g.phase === 'live') {
      liveAt = g.time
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
      // A man shot in the first seconds never had the chance; everyone else must have left.
      const idle = g.players.filter(p => !route.get(p.id).moved && (p.alive || p.eliminatedAt - liveAt > 4))
      assert.deepEqual(idle.map(p => p.name), [], 'A bot failed to leave its start on ' + map)
      rounds.push([g.winner, g.reason])
    }
  }
  assert.equal(g.phase, 'finished')
  assert.equal(g.score[g.winner], g.wins)
  console.log(label, 'longest stall', worst.toFixed(1), 's; changes', changes.join(' ') || 'none')
  // Levels 1-3 leave the city alone; above that both sides fight over it.
  if (!nights && map === 'storm' && level > 3) assert.ok(changes.length >= 2, 'Bots made ' + changes.length + ' city changes')
  assert.equal(g.round, rounds.length)
  assert.equal(g.round, g.score.a + g.score.b)
  console.log(label, g.score, 'unarmored starts', unarmored, 'ticks', g.ticks, rounds)
  for (let i=0; i<RULES.finished*60+2 && g.phase==='finished'; i++) step(g,inputs,1/60)
  assert.equal(g.phase, 'buy')
  assert.deepEqual(g.score, {a:0,b:0})
  assert.equal(g.rematch, 1)
  console.log('Fresh rematch verified on', label)
}
