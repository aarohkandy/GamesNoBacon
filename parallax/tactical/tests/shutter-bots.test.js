import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, relayShutter, spawns } from '../shared/arena.js'
import { botInput, botRoute } from '../shared/bots.js'
import { clearPath, movePlayer } from '../shared/physics.js'
import { freshPower, powerSites, POWER_HOLD } from '../shared/power.js'
import { createGame, step, RULES } from '../shared/game.js'
import { GEAR } from '../shared/gear.js'

const dt = 1 / 30
const west = { x: 21.5, z: relayShutter.z }
const east = { x: 31, z: relayShutter.z }
const actor = (id, team, at) => ({
  id, team, bot: true, alive: true, grounded: true, hp: RULES.maxHealth, gun: 'vector', cooldown: 0,
  ammo: GEAR.vector.mag, reserve: GEAR.vector.reserve, crouch: false, reload: 0,
  yaw: 0, pitch: 0, y: 0, ...at,
})
// With this opening, the first player on each side is assigned support.
const match = (...players) => ({
  map: 'ridge', phase: 'live', round: 1, seed: 47, level: 10, time: 21, remaining: 87,
  device: null, power: freshPower(), players,
})
const eastward = u => -Math.sin(u.yaw) * u.forward + Math.cos(u.yaw) * u.strafe

test.beforeEach(() => activateMap('ridge'))
test.afterEach(() => activateMap('cape'))

function routeLength(a, b, open) {
  activateMap('ridge', { used: open })
  const route = botRoute(a, b)
  assert.ok(route.length > 1, 'exercise the graph, not the direct path shortcut')
  let length = 0, crosses = false
  for (const step of route) {
    assert.ok(clearPath(a.x, a.z, step.x, step.z, .38))
    const t = (relayShutter.x - a.x) / (step.x - a.x)
    if (t >= 0 && t <= 1 && Math.abs(a.z + t * (step.z - a.z) - relayShutter.z) < relayShutter.d / 2) crosses = true
    length += Math.hypot(a.x - step.x, a.z - step.z)
    a = step
  }
  assert.equal(crosses, open)
  return length
}

test('alternating Rain rooms use separate graphs and prefer the open shortcut both ways', () => {
  const a = { x: 19.4, z: 14.2 }, b = powerSites.ridge
  for (const [from, to] of [[a, b], [b, a]]) {
    const detour = routeLength(from, to, false)
    assert.ok(routeLength(from, to, true) < detour)
    assert.equal(routeLength(from, to, false), detour)
  }
})

for (const team of ['a', 'b']) {
  test(`team ${team} reroutes on opening and closing, and can cross after the charge expires`, () => {
    const sign = team === 'a' ? 1 : -1
    const p = actor(1, team, sign > 0 ? west : east)
    const ally = { ...actor(2, team, sign > 0 ? east : west), lastHurt: 20, bot: false }
    const g = match(p, ally)
    function step(open) {
      g.power.used = open
      activateMap(g.map, g.power)
      g.time += dt
      return botInput(g, p, dt)
    }
    assert.ok(sign * eastward(step(false)) < .8)
    assert.ok(sign * eastward(step(true)) > .99)
    assert.ok(sign * eastward(step(false)) < .8)
    for (let i = 0; i < 32; i++) movePlayer(p, step(true), dt)
    assert.ok(sign * (p.x - relayShutter.x) > 0)
    assert.ok(Math.abs(p.z - relayShutter.z) < .5)
  })
}

test('opening the shutter does not erase a recent contact or restart the squad opening', () => {
  const p = actor(1, 'a', spawns.a[0]), opponent = actor(2, 'b', spawns.a[3])
  const g = match(p, opponent)
  p.yaw = Math.atan2(p.x - opponent.x, p.z - opponent.z)
  botInput(g, p, dt)
  Object.assign(opponent, { x: 6.5, z: 13 })
  g.time += .2
  g.power.used = true
  activateMap(g.map, g.power)
  const u = botInput(g, p, dt)
  assert.equal(u.yaw, p.yaw, 'aim at the last known position')
  assert.equal(u.fire, false)
  g.round++
  g.power = freshPower()
  activateMap(g.map, g.power)
  assert.notEqual(botInput(g, p, dt).yaw, p.yaw, 'a new round clears contacts')
})

test('a depleted bot can use a passing Relay, leaving it available to a teammate already working', () => {
  const p = actor(1, 'b', powerSites.ridge)
  const ally = { ...actor(2, 'b', east), bot: false }
  const g = match(p, ally)
  assert.equal(botInput(g, p, dt).interact, false)
  p.reserve -= GEAR.vector.mag
  ally.interact = .4
  ally.action = 'power'
  assert.equal(botInput(g, p, dt).interact, false)
  ally.interact = 0
  assert.equal(botInput(g, p, dt).interact, false)
  ally.action = ''
  assert.equal(botInput(g, p, dt).interact, true)
  g.players.push({ ...actor(3, 'a', { x: 31, z: 6.6 }), action: 'power', interact: .3 })
  assert.equal(botInput(g, p, dt).interact, false)
  g.players.pop()
  g.power.used = true
  activateMap(g.map, g.power)
  assert.equal(botInput(g, p, dt).interact, false)
})

test('a passing B flanker holds for the Arcade approach only on a relevant round', () => {
  const g = createGame({ map: 'ridge', seed: 4, level: 6 })
  const [ally, flank] = g.players
  for (const q of g.players) q.bot = false
  for (const round of [1, 2]) {
    if (round === 2) {
      flank.bot = false
      Object.assign(g, { phase: 'end', remaining: .01 })
      step(g)
    }
    Object.assign(g, { remaining: .01 })
    step(g)
    assert.equal(g.round, round)
    assert.equal(g.power.used, false)
    Object.assign(ally, west)
    Object.assign(flank, { x: 31, z: 5.6, bot: true })
    for (let t = 1; t < POWER_HOLD * 60; t++) step(g)
    assert.equal(g.power.used, false)
    step(g)
    assert.equal(g.power.used, round === 1)
    assert.equal(g.events.filter(e => e.type === 'power').length, 1)
  }
})

test('two depleted teammates yield to a single Relay operator', () => {
  const g = createGame({ map: 'ridge', seed: 47 })
  for (const q of g.players) q.bot = false
  Object.assign(g, { remaining: .01 })
  step(g)
  const operators = g.players.slice(5, 7).map((p, i) =>
    Object.assign(p, { x: 31, z: 5 + i, bot: true, reserve: 0, action: '', interact: 0 }))
  for (let i = 0; i < POWER_HOLD * 60; i++) {
    step(g)
    assert.ok(operators.filter(p => p.action === 'power' && p.interact > 0).length <= 1)
  }
  assert.equal(g.power.owner, 'b')
  assert.equal(g.events.filter(e => e.type === 'power').length, 1)
})
