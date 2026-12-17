import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshot } from '../server/host.js'
import { sites, spawns } from '../shared/arena.js'
import { botRoute } from '../shared/bots.js'
import { createGame, buy, step, RULES } from '../shared/game.js'
import { GEAR } from '../shared/gear.js'
import { clearPath } from '../shared/physics.js'
import { canActivatePower, jumpBoost, POWER_DURATION, POWER_HOLD, powerSites } from '../shared/power.js'

function match(map, mode = 'solo') {
  const g = createGame({ map, mode })
  for (const p of g.players) p.bot = false
  return g
}

function start(g) {
  g.remaining = .01
  step(g)
  assert.equal(g.phase, 'live')
}

function stand(p, { x, z }) {
  Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0, grounded: true })
}

function hold(g, players, seconds = POWER_HOLD) {
  const inputs = new Map(players.map(p => [p.id, { interact: true }]))
  for (let i = 0; i < Math.round(seconds * 60); i++) step(g, inputs)
}

for (const map of ['cape', 'ridge']) {
  test(map + ' switch has a clear ground route for both teams and cannot be used from above or during buy', () => {
    const g = match(map), p = g.players[0], site = powerSites[map]
    for (const team of ['a', 'b']) {
      let from = spawns[team][0]
      const route = botRoute(from, site)
      for (const to of route) {
        assert.ok(clearPath(from.x, from.z, to.x, to.z))
        from = to
      }
      assert.deepEqual(from, { x: site.x, z: site.z })
    }
    for (const s of sites) assert.ok(Math.hypot(site.x - s.x, site.z - s.z) > site.radius + s.r)
    stand(p, site)
    hold(g, [p])
    assert.equal(g.power.used, false)
    assert.equal(canActivatePower(g, p), false)
    start(g)
    assert.ok(canActivatePower(g, p))
    assert.equal(canActivatePower(g, { ...p, y: 2.7 }), false)
    assert.equal(canActivatePower(g, { ...p, alive: false }), false)
    assert.equal(canActivatePower(g, { ...p, x: site.console.x + .5 }), false)
  })

  test(map + ' interruption clears the hold and simultaneous users spend one charge with no objective reward', () => {
    const g = match(map, 'lan'), a = g.players[0], b = g.players[5]
    start(g)
    for (const p of [a, b]) stand(p, powerSites[map])
    hold(g, [a], .8)
    assert.ok(a.interact > .6)
    assert.equal(a.action, 'power')
    step(g)
    assert.equal(a.interact, 0)
    hold(g, [a], .4)
    step(g, new Map([[a.id, { interact: true, jump: true }]]))
    assert.equal(a.interact, 0)
    stand(a, powerSites[map])
    hold(g, [a, b], POWER_HOLD - 1 / 60)
    assert.equal(g.power.used, false)
    hold(g, [a, b], 1 / 60)
    const events = g.events.filter(e => e.type === 'power')
    assert.equal(events.length, 1)
    assert.equal(events[0].effect, powerSites[map].effect)
    assert.deepEqual(g.power, { active: true, used: true, remaining: POWER_DURATION, owner: events[0].team })
    assert.equal(g.device, null)
    for (const p of [a, b]) {
      assert.equal(p.interact, 0)
      assert.equal(p.action, '')
      assert.equal(p.money, RULES.startMoney)
    }
  })
}

test('Hull Rail jump launches either team from ground to deck, never launching a player on the upper level', () => {
  const g = match('cape'), a = g.players[0], b = g.players[5]
  start(g)
  for (const p of [a, b]) stand(p, powerSites.cape)
  assert.equal(jumpBoost(g.power, g.map, b), 1)
  hold(g, [a])
  assert.equal(g.power.owner, 'a')
  assert.ok(jumpBoost(g.power, g.map, b) > 2)
  assert.equal(jumpBoost(g.power, g.map, { ...b, z: b.z + 2 }), 1)
  // Launch, then drift west above the lip of the mezzanine.
  for (let i = 0; i < 85; i++) {
    const input = { jump: i === 0, yaw: 0, strafe: i >= 15 && i < 44 ? -1 : 0 }
    step(g, new Map([[b.id, input]]))
  }
  assert.ok(b.grounded && b.x < -33.88)
  assert.equal(b.y, 3.04)
  assert.equal(jumpBoost(g.power, g.map, b), 1)
})

test('Relay refills only the activator’s reserves, then doubles reload speed for either team while nearby', () => {
  const g = match('ridge'), a = g.players[0], b = g.players[5], far = g.players[6]
  assert.ok(buy(g, b, 'vector'))
  start(g)
  for (const p of [a, b]) stand(p, powerSites.ridge)
  Object.assign(b, { ammo: 3, reserve: 0 })
  b.inventory.pulse.reserve = 2
  a.reserve = 7
  hold(g, [b])
  assert.equal(g.power.owner, 'b')
  assert.equal(b.ammo, 3)
  assert.equal(b.reserve, GEAR.vector.reserve)
  assert.equal(b.inventory.pulse.reserve, GEAR.pulse.reserve)
  assert.equal(a.reserve, 7)
  assert.equal(jumpBoost(g.power, g.map, b), 1)
  for (const p of [a, b, far]) Object.assign(p, { reload: .6, ammo: 1 })
  step(g, new Map(), .1)
  assert.ok(Math.abs(a.reload - .4) < 1e-8 && Math.abs(b.reload - .4) < 1e-8)
  assert.equal(far.reload, .5)
  stand(a, spawns.a[0])
  step(g, new Map(), .1)
  assert.ok(Math.abs(a.reload - .3) < 1e-8)
  assert.ok(Math.abs(b.reload - .2) < 1e-8)
  step(g, new Map(), .1)
  assert.equal(b.ammo, GEAR.vector.mag)
  assert.equal(b.reserve, GEAR.vector.reserve - GEAR.vector.mag + 1)
})

test('a spent field expires and cannot be restarted until the next round', () => {
  const g = match('cape'), p = g.players[0]
  start(g)
  stand(p, powerSites.cape)
  hold(g, [p])
  for (let i = 0; i < POWER_DURATION * 10; i++) step(g, new Map(), .1)
  assert.deepEqual(g.power, { active: false, used: true, remaining: 0, owner: 'a' })
  hold(g, [p])
  assert.equal(jumpBoost(g.power, g.map, p), 1)
  assert.equal(g.events.filter(e => e.type === 'power').length, 1)
  g.remaining = .01
  step(g)
  assert.equal(g.phase, 'end')
  g.remaining = .01
  step(g)
  assert.equal(g.phase, 'buy')
  assert.equal(g.round, 2)
  assert.deepEqual(g.power, { active: false, used: false, remaining: 0, owner: null })
  start(g)
  stand(p, powerSites.cape)
  hold(g, [p])
  assert.equal(g.power.active, true)
  g.remaining = .01
  step(g)
  assert.equal(g.power.active, false)
})

test('moving a hold onto an objective starts a full link and does not consume the switch', () => {
  const g = match('ridge'), a = g.players[0]
  start(g)
  stand(a, powerSites.ridge)
  hold(g, [a], 1)
  stand(a, sites[0])
  hold(g, [a], RULES.link - 1 / 60)
  assert.equal(g.device, null)
  hold(g, [a], 1 / 60)
  assert.equal(g.device.site, sites[0].id)
  assert.equal(g.power.used, false)
})

test('LAN snapshots share power with both teams and keep simultaneous arena rooms independent', () => {
  const cape = match('cape', 'lan'), ridge = match('ridge', 'lan')
  start(cape)
  start(ridge)
  const actor = cape.players[0]
  stand(actor, powerSites.cape)
  for (let i = 0; i < POWER_HOLD * 60; i++) {
    step(cape, new Map([[actor.id, { interact: true }]]))
    step(ridge)
  }
  for (const viewer of [actor, cape.players[5]]) {
    const wire = JSON.parse(JSON.stringify(snapshot(cape, 0, viewer)))
    assert.equal(wire.power.active, true)
    assert.equal(wire.power.owner, actor.team)
    assert.equal(wire.events.filter(e => e.type === 'power').length, 1)
  }
  const otherRoom = snapshot(ridge, 0, ridge.players[0])
  assert.equal(otherRoom.power.used, false)
  assert.equal(otherRoom.events.some(e => e.type === 'power'), false)
})
