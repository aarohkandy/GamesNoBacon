import test from 'node:test'
import assert from 'node:assert/strict'
import { nav, sites } from '../shared/arena.js'
import { createGame, joinGame, leaveGame, step } from '../shared/game.js'
import { botInput } from '../shared/bots.js'
import { eyeHeight, movePlayer, visible } from '../shared/physics.js'

const dt = 1 / 30
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function retake(map, index, human = false) {
  const game = createGame({ map, level: 5, seed: 5 })
  // Ember's last player has fallen. The planted signal is still running.
  const squad = game.players.filter(p => p.team === 'b')
  for (const p of game.players) p.alive = p.team === 'b'
  const site = sites[index]
  game.phase = 'live'
  game.remaining = 8
  game.device = { x: site.x, z: site.z, site: site.id, remaining: game.remaining }
  const [operator, ...cover] = squad
  Object.assign(operator, { x: site.x, z: site.z, bot: !human })
  const approaches = nav.filter(n => distance(n, site) > 4 && distance(n, site) < 12)
  cover.forEach((p, i) => Object.assign(p, approaches[i]))
  const inputs = new Map([[operator.id, { interact: true }]])
  return { game, site, operator, cover, inputs }
}

for (const map of ['cape', 'ridge', 'storm']) {
  for (const index of [0, 1]) {
    test(map + ' ' + 'AB'[index] + ' guards take separate posts during a late unlink', () => {
      for (const human of [false, true]) {
        const { game, site, operator, cover, inputs } = retake(map, index, human)
        for (let i = 0; i < 105; i++) step(game, inputs, dt)
        assert.ok(operator.interact > .85)
        assert.ok(cover.every(p => !p.interact), 'only one player should be working')
        for (const p of cover) {
          assert.ok(cover.every(q => q === p || distance(p, q) > 2), 'guards need separate angles')
          const d = distance(p, site)
          assert.ok(d > 2.5 && d < 11, p.name + ' is ' + d.toFixed(2) + ' m from the signal')
        }
        assert.ok(cover.filter(p => visible(p.x, p.z, site.x, site.z, eyeHeight(p), .44)).length >= 3)
        for (let i = 0; i < 15; i++) step(game, inputs, dt)
        assert.equal(game.reason, 'Signal unlinked')
        assert.equal(game.events.find(e => e.type === 'unlink').id, operator.id)
      }
    })
  }
}

test('a guard replaces an eliminated operator while there is still time to finish', () => {
  for (const map of ['cape', 'ridge', 'storm']) for (const index of [0, 1]) {
    const { game, operator, cover, inputs } = retake(map, index)
    for (let i = 0; i < 75; i++) step(game, inputs, dt)
    assert.ok(operator.interact > .6)
    operator.interact = 0
    operator.alive = false
    while (game.phase === 'live') step(game, inputs, dt)
    const replacement = game.events.find(e => e.type === 'unlink')?.id
    assert.ok(cover.some(p => p.id === replacement), map + ' ' + 'AB'[index] + ' lost its operator')
  }
})

test('two surviving Tide guards cover both sites after losing their opposite numbers', () => {
  for (const map of ['cape', 'ridge', 'storm']) {
    for (const slots of [[0, 2], [1, 3]]) {
      const game = createGame({ map, level: 5, seed: 5 })
      game.phase = 'live'
      game.remaining = 60
      const guards = game.players.filter(p => p.team === 'b' && slots.includes(p.index))
      for (const p of game.players) p.alive = guards.includes(p)
      // Isolate the assignments from enemy contacts and the tram.
      game.tram = null
      for (let i = 0; i < 30 * 25; i++) {
        for (const p of guards) movePlayer(p, botInput(game, p, dt), dt)
        game.time += dt
        game.remaining -= dt
      }
      for (const site of sites) {
        assert.ok(guards.some(p => distance(p, site) < 11 &&
          Math.cos(p.yaw - Math.atan2(p.x - site.x, p.z - site.z)) > .45 &&
          visible(p.x, p.z, site.x, site.z, eyeHeight(p), 1.55)),
        map + ' ' + site.id + ' left uncovered by slots ' + slots)
      }
    }
  }
})

for (const [map, x, z, height] of [
  ['cape', -13.75, 27.75, .82],
  ['ridge', -33, 32.25, .59],
  ['storm', -11.55, 14.8, .92],
]) {
  test(map + ' substitute steps down from cover and finishes a live retake', () => {
    const game = createGame({ map, mode: 'lan' })
    const human = joinGame(game, { team: 'b' })
    for (const p of game.players) p.alive = p === human
    const site = sites[0]
    game.phase = 'live'
    game.remaining = 35
    game.device = { x: site.x, z: site.z, site: site.id, remaining: game.remaining }
    Object.assign(human, { x, z, yaw: 0 })
    const input = { forward: 1, jump: true }
    const inputs = new Map([[human.id, input]])
    for (let i = 0; i < 51; i++) {
      input.forward = i < 29 ? 1 : 0
      input.jump = i === 0
      step(game, inputs)
    }
    assert.equal(human.y, height)
    assert.ok(human.grounded)
    leaveGame(game, human.id)
    const substitute = game.players.find(p => p.alive)
    assert.ok(substitute.bot)
    while (game.phase === 'live') step(game)
    assert.equal(game.reason, 'Signal unlinked')
    assert.equal(game.events.find(e => e.type === 'unlink').id, substitute.id)
  })
}
