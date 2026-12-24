import test from 'node:test'
import assert from 'node:assert/strict'
import { botInput, BOT_LEVELS, botRoute, loudGround, nextStep, radioLine } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { spawns, sites, nav, activateMap, mapId } from '../shared/arena.js'
import { callSite, createGame, step, RULES } from '../shared/game.js'
import { PANELS, TRAM_DISTANCE, TRAM_HOLD, tramControl, tramState } from '../shared/tram.js'
import { clearPath, visible, movePlayer } from '../shared/physics.js'

const actor = (id, team, at) => ({
  id, team, bot: true, alive: true, hp: 100, gun: 'vector', cooldown: 0, ammo: 24, reserve: 48,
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
  g.device = { ...sites[0], site: sites[0].id, remaining: RULES.unlink + .6 }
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
    for (const [id, shift] of [['ridge'], ['storm', 0], ['storm', 6], ['storm', 12], ['cape'], ['ridge']]) {
      activateMap(id, shift)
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

test('Blackwater routes respect the closed, moving and parked tram in concurrent rooms', () => {
  const previous = mapId
  try {
    for (const shift of [0, .02, 7, 11.99, 12, 0, 12, 4]) {
      activateMap('storm', shift)
      const moving = shift > 0 && shift < 12
      for (const x of [0, 12]) {
        const start = { x, z: -2.5 }, end = { x, z: 3.5 }
        const route = botRoute(start, end)
        const blocked = moving || (x === 0 ? shift === 0 : shift === 12)
        assert.ok(route.length && (route.length > 1) === blocked, `shift ${shift} at x=${x}`)
        let last = start
        for (const next of route) {
          assert.ok(clearPath(last.x, last.z, next.x, next.z, .38, moving))
          last = next
        }
        assert.deepEqual(last, end)
      }
    }
  } finally {
    activateMap(previous)
  }
})

test('a bot already on the track clears the swept area before resuming its route', () => {
  const previous = mapId
  try {
    activateMap('storm', 1)
    const p = actor(8, 'a', { x: 12, z: .5 })
    const g = { ...match([p]), tram: { moving: true, activatedBy: 2, shift: 1 } }
    assert.ok(!clearPath(p.x, p.z, p.x, p.z, .35, true))
    for (let i = 0; i < 20; i++) {
      movePlayer(p, botInput(g, p, dt), dt)
      g.time += dt
    }
    assert.ok(clearPath(p.x, p.z, p.x, p.z, .35, true))
  } finally {
    activateMap(previous)
  }
})

test('selected inside runners and scouts can walk to their own tram panel and hold it', () => {
  const previous = mapId
  try {
    activateMap('storm')
    for (const [team, seed, index] of [['a', 4, 0], ['b', 2, 1]]) {
      // By the time bots may touch the city, he is out in the avenue and within reach of his panel.
      const panel = PANELS[index]
      const p = actor(1, team, { x: panel.x, z: panel.z + panel.side * 3 })
      const g = { ...match([p], 10), tram: tramState(), seed }
      let held = 0
      botInput(g, p, dt)
      g.time += 20
      for (let i = 0; i < 15 / dt && held < TRAM_HOLD; i++) {
        const u = botInput(g, p, dt)
        movePlayer(p, u, dt)
        if (u.interact && Math.hypot(p.vx, p.vz) <= 1.15) {
          assert.equal(tramControl(p), PANELS[index])
          assert.ok(!u.fire && !u.forward && !u.strafe)
          held += dt
        } else held = 0
        g.time += dt
        g.remaining -= dt
      }
      assert.ok(held >= TRAM_HOLD, `team ${team} did not complete the panel hold`)
      g.tram.activatedBy = p.id
      g.tram.moving = true
      assert.ok(!botInput(g, p, dt).interact)
    }
  } finally {
    activateMap(previous)
  }
})

test('tram controls are optional, and a human, threat or active link takes priority', () => {
  const previous = mapId
  try {
    activateMap('storm')
    const use = (seed, mode = '') => {
      const panel = PANELS[0]
      const p = actor(1, 'a', { x: panel.x, z: panel.z + 1 })
      const g = { ...match([p], 10), tram: tramState(), seed }
      botInput(g, p, dt)
      g.time += 21
      if (mode === 'human') g.players.push({ ...actor(2, 'a', panel), bot: false, interact: .25 })
      if (mode === 'track') g.players.push(actor(2, 'a', { x: 12, z: .5 }))
      if (mode === 'threat') p.lastHurt = g.time - .4
      if (mode === 'link') g.device = { ...sites[0], site: 'A', remaining: 30 }
      return botInput(g, p, dt).interact
    }
    assert.ok(use(4))
    assert.ok(!use(20), 'the same role should sometimes bypass the control')
    for (const mode of ['human', 'threat', 'link', 'track']) assert.ok(!use(4, mode), mode)
  } finally {
    activateMap(previous)
  }
})

test('an autonomous Blackwater player operates the actual match tram once and resumes play', () => {
  const previous = mapId
  try {
    const game = createGame({ map: 'storm', seed: 4, level: 10 })
    const runner = game.players[0]
    // No combat interference while checking the full hold and moving transition.
    for (const p of game.players) p.alive = p === runner || p.id === 6
    // A teammate left standing at the start sees the tram go: bots do not move it unwatched.
    const watcher = game.players[1]
    Object.assign(watcher, { alive: true, bot: false })
    game.players[5].bot = false
    Object.assign(game.players[5], { x: -31, z: -23.7 })
    game.remaining = .01
    step(game, new Map(), dt)
    Object.assign(watcher, { alive: true, hp: 100, x: -2.4, z: 30.5 })
    // The round's opening is over; the runner is still on his way up the avenue.
    step(game, new Map(), dt)
    game.time += 20
    Object.assign(runner, { x: PANELS[0].x, z: PANELS[0].z + 7 })
    for (let tick = 0; tick < 70 / dt && !game.device; tick++) step(game, new Map(), dt)
    assert.equal(game.tram.activatedBy, runner.id)
    assert.equal(game.tram.shift, TRAM_DISTANCE)
    assert.equal(game.events.filter(event => event.type === 'tram').length, 1)
    assert.ok(game.device, `failed to deploy after tram movement at ${runner.x},${runner.z}`)
  } finally {
    activateMap(previous)
  }
})

test('a late human interaction cannot strand a more advanced link or unlink', () => {
  for (const team of ['a', 'b']) {
    const game = createGame({ map: 'cape' })
    const [bot, human] = game.players.filter(p => p.team === team)
    const opponent = game.players.find(p => p.team !== team)
    for (const p of game.players) {
      p.alive = p === bot || p === human || p === opponent
      p.bot = p === bot
    }
    const site = sites[0]
    game.phase = 'live'
    game.remaining = .8
    if (team === 'b') game.device = { ...site, site: site.id, remaining: game.remaining }
    Object.assign(bot, { x: site.x, z: site.z, interact: team === 'a' ? .875 : 1 - .5 / RULES.unlink })
    Object.assign(human, { x: site.x + .8, z: site.z, interact: .01 })
    const inputs = new Map([[human.id, { interact: true }]])
    for (let i = 0; i < 20 && game.phase === 'live'; i++) step(game, inputs, dt)
    const event = game.events.find(e => e.type === (team === 'a' ? 'link' : 'unlink'))
    assert.equal(event?.id, bot.id)
  }
})

test('a teammate resumes an abandoned link instead of guarding an empty site', () => {
  const p = actor(1, 'a', { x: -19, z: -11 })
  const partner = { ...actor(2, 'a', sites[0]), bot: false, interact: .2 }
  const g = { ...match([p, partner], 10), seed: 4 }
  botInput(g, p, dt)
  partner.alive = false
  g.time += .5
  const u = botInput(g, p, dt)
  const x = Math.cos(u.yaw) * u.strafe - Math.sin(u.yaw) * u.forward
  assert.ok(x < -.9, 'once the operator falls, move directly west onto the uplink')
})

test('a vulnerable bot under fire reaches and holds the last viable objective', () => {
  const site = sites[0]
  for (const team of ['a', 'b']) {
    const p = actor(1, team, { x: -19, z: -11, hp: 12, yaw: Math.PI / 2 })
    const enemy = actor(2, team === 'a' ? 'b' : 'a', site)
    const g = { ...match([p, enemy], 10), seed: 4, remaining: team === 'a' ? 4.1 : RULES.unlink + 1.3 }
    if (team === 'b') g.device = { ...site, site: site.id, remaining: g.remaining }
    assert.ok(visible(p.x, p.z, enemy.x, enemy.z))
    let held = 0
    const duration = team === 'a' ? RULES.link : RULES.unlink
    while (g.remaining > 0 && held < duration) {
      const u = botInput(g, p, dt)
      movePlayer(p, u, dt)
      const inRange = distance(p, site) <= (team === 'a' ? site.r : 2.5)
      held = u.interact && inRange && Math.hypot(p.vx, p.vz) <= 1.15 ? held + dt : 0
      p.interact = held / duration
      g.time += dt
      g.remaining -= dt
      if (g.device) g.device.remaining = g.remaining
    }
    assert.ok(held >= duration, `team ${team} broke off with only ${held}s held`)
  }
})

function calledSquad(team, site) {
  const players = spawns[team].map((spawn, i) => ({ ...actor(i + 1, team, spawn), index: i, name: 'Pilot ' + i }))
  players[0].bot = false
  const game = { ...match(players), seed: 5, calls: { [team]: { site, by: 'Captain', at: 29 } } }
  return { game, bots: players.slice(1) }
}

function advanceSquad(game, bots, seconds) {
  const attempts = []
  for (let i = 0; i < seconds / dt; i++) {
    for (const p of bots) {
      if (!p.alive) continue
      const u = botInput(game, p, dt)
      if (u.interact) attempts.push(sites.find(s => distance(s, p) < s.r)?.id)
      movePlayer(p, u, dt)
    }
    game.time += dt
    game.remaining -= dt
  }
  return attempts
}

test('Ember sends the main push to the called uplink without letting the scout link elsewhere', () => {
  const { game, bots } = calledSquad('a', 'B')
  const attempts = advanceSquad(game, bots, 6)
  assert.equal(bots.filter(p => p.x > 0).length, 3)
  assert.ok(bots[3].x < 0, 'the scout should still pressure the opposite flank')
  attempts.push(...advanceSquad(game, bots, 8))
  assert.ok(attempts.length && attempts.every(id => id === 'B'))
})

test('Tide rotates on a changed call and replaces a lost weak-side spotter', () => {
  const { game, bots } = calledSquad('b', 'A')
  const onSide = sign => bots.filter(p => p.alive && p.x * sign > 10)
  advanceSquad(game, bots, 12)
  assert.equal(onSide(-1).length, 3)
  assert.equal(onSide(1).length, 1)
  game.calls.b = { site: 'B', by: 'Captain', at: game.time }
  advanceSquad(game, bots, 15)
  assert.equal(onSide(1).length, 3)
  assert.equal(onSide(-1).length, 1)
  onSide(-1)[0].alive = false
  advanceSquad(game, bots, 15)
  assert.equal(onSide(1).length, 2)
  assert.equal(onSide(-1).length, 1)
})

test('commands respect the decision delay and never leak between teams', () => {
  const p = actor(1, 'a', spawns.a[0])
  p.name = 'Piper'
  const g = { ...match([p]), seed: 5, calls: { a: { site: 'B', at: 30, by: 'Captain' } } }
  const east = u => Math.cos(u.yaw) * u.strafe - Math.sin(u.yaw) * u.forward
  assert.ok(east(botInput(g, p, dt)) < 0)
  g.time += .05
  assert.ok(east(botInput(g, p, dt)) < 0)
  assert.equal(g.calls.a.ack, undefined)
  g.time += 1.2
  assert.ok(east(botInput(g, p, dt)) > 0)
  assert.equal(g.calls.a.ack, p.name)
  for (const team of ['a', 'b']) {
    const plain = calledSquad(team, 'A'), privateCall = calledSquad(team, 'A')
    delete plain.game.calls
    privateCall.game.calls = { [team === 'a' ? 'b' : 'a']: { site: 'B', at: 15, by: 'Opponent' } }
    advanceSquad(plain.game, plain.bots, 5)
    advanceSquad(privateCall.game, privateCall.bots, 5)
    assert.deepEqual(privateCall.bots, plain.bots)
    assert.equal(Object.values(privateCall.game.calls)[0].ack, undefined)
  }
})

test('players at an alternate site respect the call unless the clock or actual uplink overrides it', () => {
  const runner = actor(1, 'a', sites[0])
  const game = { ...match([runner]), calls: { a: { site: 'B', at: 29, by: 'Captain' } } }
  assert.equal(botInput(game, runner, dt).interact, false)
  game.remaining = 4
  assert.equal(botInput(game, runner, dt).interact, true)
  const retake = actor(6, 'b', sites[0])
  const linked = { ...match([retake]), calls: { b: { site: 'B', at: 29, by: 'Captain' } },
    device: { ...sites[0], site: 'A', remaining: 18 } }
  assert.equal(botInput(linked, retake, dt).interact, true)
})

test('only the first responder on the called approach acknowledges each new order', () => {
  const { game, bots } = calledSquad('a', 'B')
  botInput(game, bots[3], dt)
  assert.equal(game.calls.a.ack, undefined, 'an opposite-site scout is not the first responder')
  botInput(game, bots[0], dt)
  botInput(game, bots[1], dt)
  assert.equal(game.calls.a.ack, bots[0].name)
  game.calls.a = { site: 'A', by: 'Captain', at: game.time }
  game.time += .02
  botInput(game, bots[1], dt)
  assert.equal(game.calls.a.ack, undefined)
  game.time += 1.2
  botInput(game, bots[1], dt)
  assert.equal(game.calls.a.ack, bots[1].name)
})

test('defensive calls defer to visible threats before acknowledging a rotation', () => {
  const { game, bots } = calledSquad('b', 'B')
  const p = bots[1]
  const foe = actor(9, 'a', spawns.b[4])
  p.yaw = face(p, foe)
  game.players.push(foe)
  botInput(game, p, dt)
  assert.equal(game.calls.b.ack, undefined)
  foe.alive = false
  game.time += 7
  botInput(game, p, dt)
  assert.equal(game.calls.b.ack, p.name)
})

test('simultaneous match calls receive independent in-team replies on live ticks', () => {
  const previous = mapId
  try {
    const game = createGame({ map: 'storm', level: 5, seed: 5 })
    for (const team of ['a', 'b']) {
      const captain = game.players.find(p => p.team === team)
      captain.bot = false
      assert.ok(callSite(game, captain, team === 'a' ? 'B' : 'A'))
    }
    game.remaining = .01
    step(game, new Map(), dt)
    assert.ok(!game.calls.a.ack && !game.calls.b.ack)
    for (let tick = 0; tick < 50; tick++) step(game, new Map(), dt)
    for (const team of ['a', 'b']) {
      const reply = game.calls[team].ack
      assert.ok(game.players.some(p => p.team === team && p.bot && p.name === reply))
    }
  } finally {
    activateMap(previous)
  }
})

const bit = id => 1 << CHANGES.storm.findIndex(c => c.id === id)
function onStorm(run) {
  const previous = mapId
  try {
    activateMap('storm')
    run()
  } finally {
    activateMap(previous)
  }
}
const storm = (players, level = 10, mask = 0) => ({ ...match(players, level), map: 'storm', city: { mask, hp: [] } })

test('one attacker a round may shoot a brass tag, a chance at every tier', () => onStorm(() => {
  const shoots = (level, seed, mask = 0) => {
    const p = actor(1, 'a', { x: -13, z: 10.2 })
    const g = { ...storm([p], level, mask), seed }
    botInput(g, p, dt)
    g.time += 21
    // An opening is made for the push behind it, so the squad is out in the street with time to use it.
    for (let i = 0; i < 45; i++) {
      const u = botInput(g, p, dt)
      p.yaw = u.yaw
      p.pitch = u.pitch
      if (u.fire) return true
      g.time += dt
    }
    return false
  }
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1)
  const keen = seeds.filter(seed => shoots(10, seed))
  assert.ok(keen.length > 3 && keen.length < 12, 'a chance, not a certainty: ' + keen.length)
  const green = seeds.filter(seed => shoots(3, seed))
  assert.ok(green.length < 12, 'not every round: ' + green.length)
  const all = CHANGES.storm.reduce((m, c) => m | bit(c.id), 0)
  assert.ok(seeds.every(seed => !shoots(10, seed, all)), 'nothing left to change')
}))

test('wading gives a walker away, and crouching does not', () => onStorm(() => {
  const turn = (mask, crouch) => {
    const p = actor(1, 'a', { x: 0, z: 26 })
    const foe = actor(7, 'b', { x: 5, z: 14, walk: true, crouch, vx: 3.2, vz: 0 })
    p.yaw = Math.PI
    return botInput(storm([p, foe], 10, mask), p, dt).yaw - p.yaw
  }
  assert.equal(loudGround({ map: 'storm', city: { mask: bit('hydrant') } }, { x: 0, z: 14 }), 'flood')
  assert.notEqual(turn(bit('hydrant'), false), turn(0, false))
  assert.equal(turn(bit('hydrant'), true), turn(0, true))
}))

test('a dead fusebox hides an enemy more than twelve metres away', () => onStorm(() => {
  const fires = (mask, z) => {
    const p = actor(1, 'a', { x: 1.5, z: -4 })
    const foe = actor(7, 'b', { x: 1.5, z })
    p.yaw = face(p, foe)
    const g = storm([p, foe], 10, mask)
    assert.ok(visible(p.x, p.z, foe.x, foe.z))
    for (let i = 0; i < 45; i++) {
      const u = botInput(g, p, dt)
      p.yaw = u.yaw
      p.pitch = u.pitch
      if (u.fire) return true
      g.time += dt
    }
    return false
  }
  assert.ok(fires(0, -18))
  assert.ok(!fires(bit('fusebox'), -18))
  assert.ok(fires(bit('fusebox'), -14))
}))

test('skilled bots pull the muzzle down against the spray', () => {
  const pitch = burst => {
    const p = actor(1, 'a', spawns.a[0])
    const foe = actor(7, 'b', { x: p.x, z: p.z - 9 })
    // Cooling down, so it only aims: no shot, no head-or-chest choice.
    Object.assign(p, { burst, bloom: 0, cooldown: 1 })
    const g = match([p, foe], 10)
    let u
    for (let i = 0; i < 30; i++) {
      p.lastShot = g.time - .1
      u = botInput(g, p, dt)
      p.yaw = u.yaw
      p.pitch = u.pitch
      g.time += dt
    }
    return u.pitch
  }
  assert.ok(pitch(8) < pitch(0) - .04, 'eight shots in, the aim sits well below')
})

test('the squad radios a change in its own words', () => onStorm(() => {
  const g = storm([{ ...actor(3, 'a', spawns.a[0]), name: 'Kite' }])
  assert.equal(radioLine(g, { type: 'change', id: 'chandlery', by: 9, team: 'b' }, 'a'), "Kite: they've opened the chandlery!")
  assert.ok(!radioLine(g, { type: 'change', id: 'chandlery', by: 9, team: 'b' }, 'b'))
}))

test('a burning shopfront is a wall: routes go round it and a bot inside walks out', () => onStorm(() => {
  const due = [{ i: CHANGES.storm.findIndex(c => c.id === 'chandlery'), at: 99, by: 9 }]
  const burning = players => ({ ...storm(players, 10, bit('chandlery')), city: { mask: bit('chandlery'), hp: [], due } })
  const inHeat = p => p.x > -17.2 && p.x < -10.6 && p.z > 2.5 && p.z < 10.1
  // Straight through the heat is the short way from one side to the other.
  const p = actor(1, 'a', { x: -19, z: 9.6 })
  const g = { ...burning([p]), device: { x: -8.6, z: 9.6, site: 'A', remaining: 30 } }
  for (let i = 0; i < 4 / dt; i++) {
    movePlayer(p, botInput(g, p, dt), dt)
    g.time += dt
    assert.ok(!inHeat(p), `walked into the fire at ${p.x},${p.z}`)
  }
  const caught = actor(2, 'a', { x: -13.9, z: 9.4 })
  const trapped = burning([caught])
  for (let i = 0; i < 2 / dt; i++) {
    movePlayer(caught, botInput(trapped, caught, dt), dt)
    trapped.time += dt
  }
  assert.ok(!inHeat(caught), `still burning at ${caught.x},${caught.z}`)
}))

test('a goal that shifts by less than the replan distance is still walked to', () => {
  activateMap('ridge')
  // Seen in a match: the route ended .71 m from the new goal, outside the .6 m that counts as there.
  const end = { x: -25, z: -14 }, goal = { x: -24.5, z: -14.5 }
  const mind = { route: [end], check: Infinity, retryAt: 0 }
  assert.deepEqual(nextStep(mind, actor(1, 'a', end), 1, goal), goal)
})
