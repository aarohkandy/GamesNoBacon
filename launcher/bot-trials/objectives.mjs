import assert from 'node:assert/strict'
import * as crosswind from '../../crosswind/shared/game.js'
import * as crosswindArena from '../../crosswind/shared/arena.js'
import * as parallax from '../../parallax/tactical/shared/game.js'
import * as parallaxArena from '../../parallax/tactical/shared/arena.js'

// Isolate navigation and the full hold at both ends of a link. A gunfight
// could end a normal round without either player ever reaching a site.
function run(engine, arena, options, slot, target) {
  const { step, createGame, RULES } = engine
  const game = createGame(options)
  const attacker = game.players.find(p => p.team === 'a' && p.index === slot)
  const defender = game.players.find(p => p.team === 'b' && p.index === slot)
  const label = JSON.stringify({ ...options, slot, target })
  for (const player of game.players) player.alive = player === attacker || player === defender

  // The round needs a living opponent. Wait behind cover in the other lane
  // until the link, then start the lone defender at their own spawn.
  const wait = arena.nav.filter(n => (target === 'A' ? n.x : -n.x) > 20)
    .sort((a, b) => a.z - b.z)[0]
  assert.ok(wait, label)
  Object.assign(defender, { bot: false, x: wait.x, z: wait.z })
  game.remaining = 0
  const inputs = new Map()
  const limit = 60 * (RULES.live + RULES.signal + 1)
  let linkedAt
  for (let frame = 0; frame < limit; frame++) {
    step(game, inputs, 1 / 60)
    if (game.phase === 'end') break
    if (!game.device || linkedAt !== undefined) continue
    linkedAt = game.time
    assert.equal(game.device.site, target, label)
    attacker.alive = false
    Object.assign(defender, arena.spawns.b[slot], { bot: true, vx: 0, vz: 0 })
  }
  assert.equal(game.reason, 'Signal unlinked', label)
  assert.deepEqual(game.events.filter(e => ['shot', 'link', 'unlink'].includes(e.type))
    .map(e => [e.type, e.id, e.site]), [['link', attacker.id, target], ['unlink', defender.id, target]], label)
  return { link: linkedAt, retake: game.time - linkedAt }
}

for (const [game, engine, arena, maps] of [
  ['crosswind', crosswind, crosswindArena, ['storm', 'cape', 'ridge']],
  ['parallax', parallax, parallaxArena, ['cape', 'ridge', 'bay', 'quad']]
]) {
  for (const map of maps) {
    const results = []
    // These two round-one seeds open on opposite sites in both engines.
    for (const [seed, site] of [[1, 'A'], [4, 'B']]) {
      for (let level = 1; level <= 10; level++) {
        for (let slot = 0; slot < engine.RULES.teamSize; slot++) {
          results.push(run(engine, arena, { map, level, seed }, slot, site))
        }
      }
    }
    const slowest = key => Math.max(...results.map(row => row[key])).toFixed(2)
    console.log(game, map, results.length, 'links and retakes, slowest in seconds', slowest('link'), slowest('retake'))
  }
}
