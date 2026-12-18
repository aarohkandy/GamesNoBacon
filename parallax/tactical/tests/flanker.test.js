import test from 'node:test'
import assert from 'node:assert/strict'
import { botInput } from '../shared/bots.js'
import { GEAR } from '../shared/gear.js'
import { createGame, leaveGame, RULES, step } from '../shared/game.js'
import { movePlayer, traceShot } from '../shared/physics.js'
import { sites } from '../shared/arena.js'
import { canActivatePower, powerSites, activatePower } from '../shared/power.js'

const dt = 1 / 60
const routes = {
  cape: { site: 'A', seed: 5, round: 2, x: -34.8, south: 16.42, north: -5.16, height: 3.04 },
  ridge: { site: 'B', seed: 4, round: 1, x: 34.66, south: 1.45, north: -15.08, height: 2.73 },
}

// Isolate the flanker after the squad makes its opening split. Use only bot
// inputs and physical movement from spawn, never private planner state.
function approach(map, team) {
  const route = routes[map]
  const game = createGame({ map, seed: route.seed, level: 6 })
  game.players = game.players.filter(p => p.team === team)
  game.phase = 'live'
  game.remaining = RULES.live
  if (team === 'b') game.round = route.round
  for (let i = 0; i < 13 / dt; i++) {
    for (const p of game.players) {
      movePlayer(p, botInput(game, p, dt), dt)
      if (p.y >= .55) {
        assert.ok(Math.abs(route.x - p.x) < .66)
        assert.ok(Math.abs(p.z - (team === 'a' ? route.south : route.north)) < 1.5)
        game.players = [p]
        return { game, p, route }
      }
    }
    game.time += dt
    game.remaining -= dt
  }
  assert.fail(map + ' ' + team + ' did not reach the assigned stair')
}

function advance(game, p, blocked = false) {
  game.time += dt
  game.remaining -= dt
  if (game.device) game.device.remaining -= dt
  const input = botInput(game, p, dt)
  if (!blocked) movePlayer(p, input, dt)
  return input
}

for (const map of Object.keys(routes)) {
  for (const team of ['a', 'b']) {
    test(map + ' ' + team + ' crosses the upper flank and rejoins street navigation', () => {
      const { game, p, route } = approach(map, team)
      let peak = 0, exit, recovered = false
      const site = sites.find(s => s.id === route.site)
      for (let i = 0; i < 15 / dt; i++) {
        const input = advance(game, p)
        peak = Math.max(peak, p.y)
        if (!exit && p.y === 0 && p.grounded) exit = { x: p.x, z: p.z }
        if (exit && (team === 'a' ? input.interact : Math.hypot(p.x - site.x, p.z - site.z) < 9)) {
          recovered = true
          break
        }
      }
      assert.equal(peak, route.height)
      assert.ok(exit)
      assert.ok(Math.abs(exit.z - (team === 'a' ? route.north : route.south)) < 1.2)
      assert.ok(recovered, 'bot did not resume its objective')
    })
  }

  test(map + ' an uplink during ascent turns the defender back to the nearer foot and a retake', () => {
    const { game, p, route } = approach(map, 'b')
    const site = sites.find(s => s.id === route.site)
    game.device = { site: site.id, x: site.x, z: site.z, remaining: 25 }
    for (let i = 0; i < 15 / dt; i++) {
      const input = advance(game, p)
      assert.ok(p.y < 1.6, 'detour should have been cancelled')
      if (input.interact) {
        assert.equal(p.y, 0)
        assert.ok(Math.hypot(site.x - p.x, site.z - p.z) < 2.28)
        return
      }
    }
    assert.fail('defender never reached the signal')
  })

  test(map + ' direct contact cancels the climb while keeping a line of fire', () => {
    const { game, p, route } = approach(map, 'a')
    game.players.push({
      id: 100, team: 'b', alive: true, x: route.x, y: route.height, z: route.south - 7,
      vx: 0, vz: 0, lastShot: -100,
    })
    let fired = false
    for (let i = 0; i < 2 / dt; i++) {
      const u = advance(game, p)
      fired ||= u.fire
      assert.ok(p.y < 2, 'flanker ignored the defender above')
      if (fired && p.y === 0 && p.z > route.south) return
    }
    assert.fail('bot did not engage and fall back')
  })

  test(map + ' a healthy climber can secure the last risers under fire', () => {
    const { game, p, route } = approach(map, 'a')
    for (let i = 0; p.y < 1.65 && i < 2 / dt; i++) advance(game, p)
    game.players.push({
      id: 100, team: 'b', alive: true, x: route.x, y: route.height, z: route.south - 10,
      vx: 0, vz: 0, lastShot: game.time,
    })
    for (let i = 0; i < 2 / dt; i++) {
      const u = advance(game, p)
      if (u.fire && p.grounded && p.y === route.height) return
    }
    assert.fail('the bot yielded the high ground instead of contesting the landing')
  })

  test(map + ' a stand-in can leave a disconnected human’s stair position', () => {
    const { game, p } = approach(map, 'a')
    p.bot = false
    leaveGame(game, p.id)
    const replacement = game.players[0]
    assert.notEqual(replacement, p)
    for (let i = 0; i < 4 / dt; i++) {
      advance(game, replacement)
      if (replacement.y === 0 && replacement.grounded) return
    }
    assert.fail('stand-in stranded on a riser')
  })

  test(map + ' a stalled flanker backs off without abandoning the objective', () => {
    const { game, p } = approach(map, 'a')
    for (let i = 0; i < 2.1 / dt; i++) advance(game, p, true)
    for (let i = 0; i < 18 / dt; i++) {
      const input = advance(game, p)
      assert.ok(p.y < 1.6, 'bot did not give up on the blocked route')
      if (input.interact) return
    }
    assert.fail('attacker did not recover from blocked stair')
  })
}


// A quiet player on the overlook is initially behind the guard. Hold the
// observer at its post while letting the normal sensing and aim pipeline turn
// the view. Only count a shot if it actually reaches the upper hit volume.
for (const [map, post, ledge] of [
  ['cape', [-28.2, 4.15], [-31.12, 4.1]],
  ['ridge', [22, -10], [26.82, -4.52]],
]) {
  test(map + ' a guard checks the upper crossfire and tags a quiet elevated operator', () => {
    const game = createGame({ map, level: 9 })
    const [human, guard] = [game.players[0], game.players[5]]
    game.players = [human, guard]
    game.phase = 'live'
    game.remaining = 50
    Object.assign(human, { x: ledge[0], z: ledge[1], y: routes[map].height, bot: false })
    Object.assign(guard, { x: post[0], z: post[1], yaw: Math.atan2(human.x - post[0], human.z - post[1]) })
    for (let i = 0; i < 9 / dt; i++) {
      const u = botInput(game, guard, dt)
      guard.yaw = u.yaw
      guard.pitch = u.pitch
      game.time += dt
      if (i < 10) assert.equal(u.fire, false, 'reaction must not bypass line of sight')
      if (u.fire && traceShot(guard, game.players).hit === human) {
        assert.ok(u.pitch > .23, 'aim should have elevated above the street')
        return
      }
    }
    assert.fail('guard never checked the upper angle')
  })
}

test('the Rain flanker stays behind Night Market cover instead of peeling off through middle', () => {
  const game = createGame({ map: 'ridge', seed: 4, level: 4 })
  game.phase = 'live'
  game.remaining = 95
  game.players = game.players.filter(q => q.team === 'a')
  const p = game.players[1]
  for (let i = 0; i < 5 / dt; i++) {
    advance(game, p)
    if (p.x >= 20) {
      assert.ok(p.z > 25)
      return
    }
  }
  assert.fail('missed the covered Night Market approach')
})


test('a designated Ember flank can power the Hull Rail lift and land on the upper deck', () => {
  const game = createGame({ map: 'cape', seed: 0 })
  // Give the flanker cover without sending another AI to the uplink first.
  const p = game.players[4]
  for (const actor of game.players) actor.bot = actor === p
  game.remaining = dt
  const inputs = new Map()
  let lift = false, jump = false
  for (let i = 0; i < 17 / dt; i++) {
    step(game, inputs, dt)
    if (game.power.owner === p.team) lift = true
    if (p.y > 3.8 && !p.grounded) jump = true
    if (jump && p.grounded) {
      assert.ok(lift)
      assert.equal(p.y, routes.cape.height)
      assert.ok(Math.abs(p.x - routes.cape.x) < .75)
      return
    }
  }
  assert.fail('flanker failed to use the live lift')
})

function atCharger() {
  const game = createGame({ map: 'ridge', level: 5 })
  const p = game.players[0]
  const pad = powerSites.ridge
  game.phase = 'live'
  game.remaining = 80
  Object.assign(p, { x: pad.x, z: pad.z, action: 'power', ammo: 7, reserve: 18 })
  assert.ok(canActivatePower(game, p))
  return { game, p }
}

test('a depleted operator can charge and reload in the field', () => {
  const { game, p } = atCharger()
  const inputs = new Map()
  for (const actor of game.players) actor.bot = actor === p
  for (let i = 0; i < 2 / dt && !game.power.used; i++) step(game, inputs, dt)
  assert.equal(game.power.owner, 'a')
  assert.ok(p.reserve > 18)
  assert.equal(botInput(game, p, dt).reload, true)
})

test('a live signal, an immediate contact or a full kit rules out a console stop', () => {
  const { game, p } = atCharger()
  game.device = { ...sites[1], site: 'B', remaining: 10 }
  assert.equal(botInput(game, p, dt).interact, false)
  const other = atCharger()
  other.p.reserve = GEAR[other.p.gun].reserve
  other.p.ammo = GEAR[other.p.gun].mag
  assert.equal(botInput(other.game, other.p, dt).interact, false)
  const threat = atCharger()
  Object.assign(threat.game.players[5], { x: 31, z: 2 })
  assert.equal(botInput(threat.game, threat.p, dt).interact, false)
})

test('a used capacitor cannot strand a bot in a second activation attempt', () => {
  const { game, p } = atCharger()
  assert.equal(activatePower(game, p), true)
  assert.equal(botInput(game, p, dt).interact, false)
})
