import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshot } from '../server/host.js'
import { activateMap, boxes, nav, isShutterOpen, relayShutter } from '../shared/arena.js'
import { createGame, step } from '../shared/game.js'
import { clearPath, traceShot, visible } from '../shared/physics.js'
import { POWER_DURATION, POWER_HOLD, powerSites } from '../shared/power.js'
import * as ridge from '../shared/ridge.js'

const west = 21.5, east = 31, { z } = relayShutter
const passage = () => clearPath(west, z, east, z, .45)
function round() {
  const g = createGame({ map: 'ridge', mode: 'lan' })
  for (const p of g.players) p.bot = false
  g.remaining = .01
  step(g)
  return g
}
function run(g, player, command, frames) {
  const inputs = new Map([[player.id, command]])
  for (let i = 0; i < frames; i++) step(g, inputs)
}
function charge(g) {
  const { x, z } = powerSites.ridge
  const p = g.players[1]
  Object.assign(p, { x, z })
  run(g, p, { interact: true }, POWER_HOLD * 60 - 1)
  assert.equal(passage(), false)
  run(g, p, { interact: true }, 1)
  assert.equal(passage(), true)
}

test('the Relay hold opens both faces atomically for sight, tags and walking, preserving the roof and sidewalls', () => {
  const g = round()
  const a = Object.assign(g.players[0], { x: west, z, yaw: -Math.PI / 2 })
  const b = Object.assign(g.players[5], { x: east, z, yaw: Math.PI / 2 })
  assert.equal(visible(west,z,east,z), false)
  assert.equal(traceShot(a,[b]).x, 23.5)
  assert.equal(traceShot(b,[a]).x, 29)
  run(g, a, { forward: 1 }, 45)
  assert.ok(Math.abs(a.x - (23.5 - .36)) < 1e-6)
  charge(g)
  assert.ok(isShutterOpen(g.map, g.power))
  assert.equal(traceShot(a,[b]).hit, b)
  assert.equal(traceShot(b,[a]).hit, a)
  assert.ok(visible(west,z,east,z,2.84,2.84))
  assert.equal(visible(west,z,east,z,2.86,2.86), false)
  assert.ok(clearPath(west,9.99,east,9.99))
  assert.ok(clearPath(west,12.41,east,12.41))
  assert.equal(clearPath(west,9.97,east,9.97), false)
  assert.equal(clearPath(west,12.43,east,12.43), false)
  run(g, a, { forward: 1 }, 79)
  assert.ok(a.x > 29.36 && a.grounded)
  run(g, b, { forward: 1 }, 96)
  assert.ok(b.x < 23.14 && b.grounded)
  run(g, g.players[1], { interact: true }, POWER_HOLD * 60)
  assert.equal(g.events.filter(e => e.type === 'power').length, 1)
})

test('expiration leaves an occupied passage usable until everyone respawns', () => {
  const g = round()
  charge(g)
  const p = Object.assign(g.players[5], { x: relayShutter.x, z, yaw: 0 })
  for (let i = 0; i < POWER_DURATION * 10; i++) step(g, new Map(), .1)
  assert.equal(g.power.active, false)
  assert.equal(g.power.used, true)
  assert.ok(passage())
  run(g, p, { strafe: -1 }, 46)
  assert.ok(p.x < 23.14)
  run(g, p, { strafe: 1 }, 46)
  assert.ok(p.x > 23.5 && p.x < 29)
  g.remaining = .01
  step(g)
  assert.equal(g.phase, 'end')
  assert.ok(passage())
  g.remaining = .01
  step(g)
  assert.equal(g.phase, 'buy')
  assert.equal(passage(), false)
  for (const actor of g.players) {
    const spawn = ridge.spawns[actor.team][actor.index]
    assert.equal(actor.x, spawn.x)
    assert.equal(actor.z, spawn.z)
    assert.ok(clearPath(actor.x,actor.z,actor.x,actor.z))
  }
})

test('interleaved Rain rooms, snapshots and changing arenas select independent cached layouts', () => {
  const open = round(), shut = round()
  charge(open)
  const openBoxes = boxes, openNav = nav
  assert.notEqual(openBoxes, ridge.boxes)
  assert.notEqual(openNav, ridge.nav)
  assert.equal(ridge.boxes.some(b => b.x === relayShutter.x && b.d === 11.5), true)
  step(shut)
  assert.equal(boxes, ridge.boxes)
  assert.equal(nav, ridge.nav)
  assert.equal(passage(), false)
  const wire = JSON.parse(JSON.stringify(snapshot(open, 0, open.players[0])))
  assert.equal(boxes, openBoxes)
  assert.equal(nav, openNav)
  assert.ok(passage())
  snapshot(shut, 0, shut.players[5])
  assert.equal(passage(), false)
  activateMap('cape', wire.power)
  assert.equal(isShutterOpen('cape', wire.power), false)
  assert.notEqual(boxes, openBoxes)
  activateMap(wire.map, wire.power)
  assert.equal(boxes, openBoxes)
  assert.equal(nav, openNav)
  assert.ok(passage())
  activateMap('ridge')
  assert.equal(passage(), false)
  step(open)
  assert.ok(passage())
})
