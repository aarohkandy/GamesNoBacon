import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, RULES, step } from '../shared/game.js'
import { nav, sites } from '../shared/arena.js'
import { clearPath, visible } from '../shared/physics.js'

const dt = 1 / 60
const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
const idle = new Map()
const tick = (game, inputs = idle) => step(game, inputs, dt)

// Run normal host movement, objective checks and clocks. A stationary enemy
// keeps the round live. The final approach follows a clear aisle on each map.
function setup(map, team, index, seed, margin) {
  const game = createGame({ map, level: seed + 1, seed })
  const squad = game.players.filter(p => p.team === team)
  const [bot, partner] = squad
  const enemy = game.players.find(p => p.team !== team)
  const site = sites[index]
  const hold = team === 'a' ? RULES.link : RULES.unlink
  const event = team === 'a' ? 'link' : 'unlink'
  game.phase = 'live'
  game.remaining = hold + margin
  if (team === 'b') game.device = { site: site.id, x: site.x, z: site.z, remaining: game.remaining }
  for (const p of game.players) {
    p.bot = p === bot
    p.alive = p === bot || p === enemy
  }
  const angle = index ? Math.PI : Math.PI / 8
  const offset = d => ({ x: site.x + d * Math.cos(angle), z: site.z + d * Math.sin(angle) })
  Object.assign(bot, offset(7), { yaw: Math.atan2(Math.cos(angle), Math.sin(angle)) })
  assert.ok(clearPath(bot.x, bot.z, site.x, site.z))
  const outcome = () => game.events.find(e => e.type === event)
  return { game, squad, bot, partner, enemy, site, offset, outcome }
}

for (const map of ['cape', 'ridge']) {
  for (const team of ['a', 'b']) {
    const action = team === 'a' ? 'link' : 'unlink'
    test(`${map} all ten levels prioritize a last-chance ${action} under pressure at either site`, () => {
      for (const index of [0, 1]) for (let seed = 0; seed < 10; seed++) {
        const { game, bot, enemy, site, offset, outcome } = setup(map, team, index, seed, 1.7)
        Object.assign(bot, { hp: 15, ammo: 0, reserve: 0 })
        Object.assign(enemy, offset(-1))
        while (game.phase === 'live' && !outcome()) tick(game)
        assert.equal(outcome()?.id, bot.id, `level ${seed + 1}, site ${site.id}`)
      }
    })

    test(`${map} a late teammate cannot cancel the only viable ${action}`, () => {
      const { game, bot, partner, offset, outcome } = setup(map, team, 0, 4, .15)
      Object.assign(bot, offset(1))
      Object.assign(partner, offset(0), { alive: true })
      for (let i = 0; i < 24; i++) tick(game)
      assert.ok(bot.interact > 0)
      const late = new Map([[partner.id, { interact: true }]])
      while (game.phase === 'live' && !outcome()) tick(game, late)
      assert.equal(outcome()?.id, bot.id)
    })

    test(`${map} a bot takes over an interrupted ${action} from a human`, () => {
      for (const index of [0, 1]) for (const released of [true, false]) {
        const { game, bot, partner, offset, outcome } = setup(map, team, index, 0, 4)
        Object.assign(partner, offset(0), { alive: true })
        const use = new Map([[partner.id, { interact: true }]])
        for (let i = 0; i < 24; i++) tick(game, use)
        assert.ok(partner.interact > 0 && !bot.interact)
        partner.alive = released
        while (game.phase === 'live' && !outcome()) tick(game)
        assert.equal(outcome()?.id, bot.id)
      }
    })
  }

  test(`${map} other defenders spread out while a teammate unlinks at either site`, () => {
    for (const index of [0, 1]) for (const human of [false, true]) {
      const { game, bot, squad, site, outcome } = setup(map, 'b', index, 4, 4)
      Object.assign(bot, { x: site.x, z: site.z, bot: !human })
      const use = human ? new Map([[bot.id, { interact: true }]]) : idle
      const starts = nav.filter(p => distance(p, site) < 12 && distance(p, site) > 4)
      const guards = squad.slice(1)
      guards.forEach((q, i) => Object.assign(q, starts[i], { alive: true, bot: true }))
      for (let i = 0; i < 228; i++) {
        tick(game, use)
        assert.ok(guards.every(p => !p.interact))
      }
      assert.ok(bot.interact > .9)
      for (const p of guards) {
        assert.ok(distance(p, site) > 2.5, `guard ${p.id} crowded site ${site.id}`)
        assert.ok(visible(p.x, p.z, site.x, site.z, 1.55, .44))
      }
      while (game.phase === 'live') tick(game, use)
      assert.equal(outcome()?.id, bot.id)
    }
  })
}
