import test from 'node:test'
import assert from 'node:assert/strict'
import { botInput, BOT_LEVELS, botRoute } from '../shared/bots.js'
import { spawns, sites, nav, activateMap, mapId } from '../shared/arena.js'
import { clearPath, visible, movePlayer } from '../shared/physics.js'
import { RULES } from '../shared/rules.js'
import { GEAR } from '../shared/gear.js'

const actor = (id, team, at) => ({
  id, team, bot: true, alive: true, hp: RULES.maxHealth, gun: 'vector', cooldown: 0,
  ammo: GEAR.vector.mag, reserve: GEAR.vector.reserve,
  crouch: false, reload: 0, yaw: 0, pitch: 0, ...at,
})
const match = (players, level = 5) => ({
  time: 30, phase: 'live', remaining: 90, round: 1, players, level, device: null,
})
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const face = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const dt = 1 / 30

test('each skill tier changes reaction, tracking, awareness and cooperation', () => {
  assert.equal(BOT_LEVELS.length, 10)
  assert.equal(new Set(BOT_LEVELS.map(p => p.name)).size, 10)
  for (let i = 1; i < BOT_LEVELS.length; i++) {
    const a = BOT_LEVELS[i - 1], b = BOT_LEVELS[i]
    assert.ok(a.reaction > b.reaction && a.error > b.error && a.scan > b.scan)
    assert.ok(a.memory < b.memory && a.turn < b.turn && a.teamwork < b.teamwork)
  }
})

function checkRoutes() {
  for (const p of [...spawns.a, ...spawns.b]) {
    for (const site of sites) {
      const route = botRoute(p, site)
      assert.ok(route.length, `No route from ${p.x},${p.z} to ${site.id}`)
      let prev = p
      for (const step of route) {
        assert.ok(clearPath(prev.x, prev.z, step.x, step.z, 0.38), JSON.stringify([prev, step]))
        prev = step
      }
      assert.ok(distance(prev, site) < site.r)
    }
  }
}

test('every spawn can reach both uplinks without clipping geometry', checkRoutes)

test('deployment, deactivation and reload controls obey match phase', () => {
  const a = actor('runner', 'a', sites[0]), g = match([a])
  g.phase = 'buy'
  assert.equal(botInput(g, a, dt).interact, false)
  g.phase = 'live'
  const deploy = botInput(g, a, dt)
  assert.ok(deploy.interact && !deploy.fire && !deploy.forward && !deploy.strafe)
  const b = actor('return', 'b', sites[0])
  g.players.push(b)
  g.device = { ...sites[0], site: sites[0].id, remaining: 4.1 }
  assert.equal(botInput(g, b, dt).interact, true)
  assert.equal(botInput(g, a, dt).interact, false)
  b.alive = false
  assert.equal(botInput(g, b, dt).interact, false)
  g.device = null
  a.x = spawns.a[0].x
  a.z = spawns.a[0].z
  a.ammo = 0
  assert.equal(botInput(g, a, dt).reload, true)
})

test('unseen opponents do not trigger shots, and confirmed contact has a reaction delay', () => {
  const at = spawns.a[0]
  const hidden = nav.find(n => !visible(at.x, at.z, n.x, n.z))
  assert.ok(hidden, 'Need an occluded map anchor')
  const p = actor(1, 'a', at), foe = actor(2, 'b', hidden)
  const game = match([p, foe], 10)
  for (let i = 0; i < 60; i++) {
    p.yaw = face(p, foe)
    assert.equal(botInput(game, p, dt).fire, false)
    game.time += dt
  }
  const seen = [...spawns.a, ...nav].find(n => distance(at, n) > 4 &&
    distance(at, n) < 14 && visible(at.x, at.z, n.x, n.z))
  assert.ok(seen, 'Need a visible map anchor')
  Object.assign(foe, seen)
  p.yaw = face(p, foe)
  let firstShot = null
  for (let i = 0; i < 90; i++) {
    const input = botInput(game, p, dt)
    p.yaw = input.yaw
    p.pitch = input.pitch
    if (input.fire) { firstShot = i * dt; break }
    game.time += dt
  }
  assert.ok(firstShot >= 0.07 && firstShot < 1.4, `unexpected first shot after ${firstShot}s`)
})

function checkCarriers() {
  for (let level = 1; level <= 10; level++) {
    const p = actor(1, 'a', spawns.a[level % spawns.a.length])
    const game = match([p], level)
    let deployed = false
    for (let tick = 0; tick < 45 / dt; tick++) {
      const u = botInput(game, p, dt)
      assert.ok(Number.isFinite(u.yaw) && Number.isFinite(u.pitch))
      if (u.interact) {
        assert.ok(sites.some(s => distance(s, p) < s.r))
        deployed = true
        break
      }
      movePlayer(p, u, dt)
      game.time += dt
      game.remaining -= dt
    }
    assert.ok(deployed, `level ${level} stalled at ${p.x},${p.z}`)
  }
}

test('isolated carriers at every skill level can navigate to an uplink', checkCarriers)

test('players pressed into a rounded corner can recover a route', () => {
  // The market wall corner is at (25.25, -2.6). A .36m player can rest
  // diagonally against it, overlapping the conservative square nav margin.
  const corner = { x: 25.38, z: -2.26 }
  assert.ok(botRoute(corner, sites[1]).length)
})

test('a defender on the other side of a crate walks around it to unlink', () => {
  const b = actor(6, 'b', { x: 25, z: -15.4 })
  const g = match([b])
  g.device = { x: 25, z: -13.17, site: 'B', remaining: 20 }
  assert.ok(!visible(b.x, b.z, g.device.x, g.device.z, 1.55, .44))
  const u = botInput(g, b, dt)
  assert.ok(!u.interact && Math.hypot(u.forward, u.strafe) > .5)
})

test('match seeds vary squad openings while preserving exact replays', () => {
  const play = seed => {
    const team = spawns.a.map((spawn, i) => actor(i + 1, 'a', spawn))
    const g = { ...match(team), seed }
    return team.map(p => botInput(g, p, dt))
  }
  const first = play(12345)
  assert.deepEqual(first, play(12345))
  assert.notDeepEqual(first, play(12346))
})

test('bots take out a charged backup when no primary reload is available', () => {
  const bot = actor(2, 'b', spawns.b[0])
  bot.ammo = bot.reserve = 0
  bot.inventory = { pulse: { ammo: 7, reserve: 0 } }
  const g = match([bot])
  assert.equal(botInput(g, bot, dt).slot, 2)
  bot.inventory.pulse.ammo = 0
  assert.ok(!botInput(g, bot, dt).slot)
})

test('shots behind a bot attract attention without granting a target lock', () => {
  const heard = (x, sound) => {
    const p = actor(1, 'a', spawns.a[0])
    const foe = actor(7, 'b', { x, z: 32, lastShot: sound ? 29.95 : -100 })
    return botInput(match([p, foe], 10), p, dt)
  }
  assert.deepEqual(heard(5, false), heard(-5, false))
  const left = heard(-5, true), right = heard(5, true)
  assert.ok(left.yaw > 0 && right.yaw < 0)
  assert.ok(!left.fire && !right.fire)
})

test('a lost contact is remembered at the last visible position', () => {
  const p = actor(1, 'a', spawns.a[0])
  const foe = actor(7, 'b', spawns.a[3])
  p.yaw = face(p, foe)
  const g = match([p, foe], 10)
  botInput(g, p, dt)
  const behindWall = nav.find(n => !visible(p.x, p.z, n.x, n.z) && n.x > 4)
  Object.assign(foe, behindWall)
  g.time += .2
  const remembered = botInput(g, p, dt)
  assert.ok(!remembered.fire)
  assert.equal(remembered.yaw, p.yaw)
  g.time += 2
  assert.notEqual(botInput(g, p, dt).yaw, p.yaw)
})

function checkRetakes() {
  for (const site of sites) {
    const p = actor('retake', 'b', spawns.b[2])
    const g = match([p])
    const device = g.device = { ...site, site: site.id, remaining: 35 }
    let held = 0
    while (device.remaining > 0 && held < 4) {
      const u = botInput(g, p, dt)
      movePlayer(p, u, dt)
      g.time += dt
      device.remaining -= dt
      const canReach = distance(p, site) < 2.5 &&
        visible(p.x, p.z, site.x, site.z, 1.55, .44)
      held = u.interact && canReach && Math.hypot(p.vx, p.vz) <= 1.15 ? held + dt : 0
    }
    assert.ok(held >= 4, `did not retake site ${site.id} from ${p.x},${p.z}`)
  }
}

test('a lone defender can retake either uplink before the clock expires', checkRetakes)

test('a human near the signal can choose to cover the retaking bot', () => {
  const device = { ...sites[1], site: 'B', remaining: 28 }
  const bot = actor('helper', 'b', spawns.b[1])
  const human = { ...actor('human', 'b', device), bot: false, interact: 0 }
  const g = { ...match([bot, human]), device }
  let arrived = false
  for (let tick = 0; tick < 16 / dt; tick++) {
    const u = botInput(g, bot, dt)
    if (u.interact) { arrived = true; break }
    movePlayer(bot, u, dt)
    g.time += dt
    device.remaining -= dt
  }
  assert.ok(arrived, 'An idle teammate near the device should not prevent a bot retake')
  human.interact = .1
  assert.equal(botInput(g, bot, dt).interact, false)
})

test('alternating arenas preserves independent routes, attacks and retakes', () => {
  const previous = mapId
  try {
    for (const id of ['ridge', 'cape', 'ridge']) {
      activateMap(id)
      checkRoutes()
      checkCarriers()
      checkRetakes()
    }
  } finally {
    activateMap(previous)
  }
})

test('two simultaneous rooms reproduce their independent navigation tick for tick', () => {
  const setup = id => {
    activateMap(id)
    const p = actor(1, 'a', spawns.a[3])
    return { id, p, g: { ...match([p]), seed: 12345 } }
  }
  const advance = room => {
    const { id, p, g } = room
    activateMap(id)
    const input = botInput(g, p, dt)
    movePlayer(p, input, dt)
    g.time += dt
    g.remaining -= dt
    return [p.x, p.z, p.yaw, input.interact]
  }
  const previous = mapId
  try {
    const solo = ['cape', 'ridge'].map(id => {
      const room = setup(id)
      return Array.from({ length: 380 }, () => advance(room))
    })
    const rooms = [setup('cape'), setup('ridge')]
    for (let tick = 0; tick < 380; tick++) {
      rooms.forEach((room, i) => assert.deepEqual(advance(room), solo[i][tick]))
    }
  } finally {
    activateMap(previous)
  }
})

test('a recent sighting never grants rear vision, even at close range', () => {
  const p = actor(1, 'a', spawns.a[0])
  const foe = actor(6, 'b', { x: 0, z: 24 })
  const g = match([p, foe], 10)
  botInput(g, p, dt)
  // Just past the shoulder, still unobstructed.
  Object.assign(foe, { x: -6, z: 29.1 })
  g.time += .3
  assert.equal(botInput(g, p, dt).yaw, 0)
  const behind = actor(7, 'b', { x: 0, z: 30.5 })
  const quiet = actor(8, 'a', spawns.a[0])
  assert.deepEqual(botInput(match([quiet, behind]), quiet, dt), botInput(match([quiet]), quiet, dt))
})

test('assigned runners split between the outer approach, inside lane and opposite site', () => {
  // Seed 5 assigns the first runner to A, the third to flank and the fifth to scout B.
  const team = spawns.a.map((s, i) => actor(i + 1, 'a', s))
  const g = { ...match(team), seed: 5 }
  for (let i = 0; i < 6.5 / dt; i++) {
    for (const p of team) movePlayer(p, botInput(g, p, dt), dt)
    g.time += dt
  }
  assert.ok(team[2].x < -30, 'flanker should be on the outer waterfront')
  assert.ok(team[0].x > -28 && team[0].x < -16, 'runner should take the inner waterfront')
  assert.ok(team[4].x > 18, 'scout should apply pressure at the other site')
  assert.ok(distance(team[1], team[3]) > 4, 'inside runners should use separate approaches')
})

test('the support role diverts to an injured ally, then resumes the round objective', () => {
  const p = actor(1, 'a', spawns.a[0])
  const ally = actor(2, 'a', { x: 14, z: 29, lastHurt: 29.6, bot: false })
  const g = { ...match([p, ally], 10), seed: 0 }
  const approach = botInput(g, p, dt)
  const east = u => Math.cos(u.yaw) * u.strafe - Math.sin(u.yaw) * u.forward
  assert.ok(east(approach) > .9)
  g.time += 7
  assert.ok(east(botInput(g, p, dt)) < .5)
})

test('a linked squad keeps guards on site while scouts move between sightlines', () => {
  const team = spawns.a.map((_, i) => actor(i + 1, 'a', sites[1]))
  const g = { ...match(team), seed: 5, device: { ...sites[1], site: 'B', remaining: 35 } }
  let settled
  for (let i = 0; i < 12 / dt; i++) {
    for (const p of team) movePlayer(p, botInput(g, p, dt), dt)
    g.time += dt
    g.device.remaining -= dt
    if (i === 5 / dt) settled = team.map(p => ({ x: p.x, z: p.z }))
  }
  assert.ok(distance(team[0], settled[0]) < 1)
  assert.ok(distance(team[4], settled[4]) > 2)
  assert.ok(team.every(p => distance(p, g.device) < 12))
})
