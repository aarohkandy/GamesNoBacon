import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, mapId, spawns } from '../shared/arena.js'
import { clearPath, visible, eyeHeight, movePlayer, traceShot } from '../shared/physics.js'

const actor = (x = 0, z = 29, team = 'a') => ({
  x, z, y: 0, yaw: 0, pitch: 0, team, alive: true, grounded: true,
  vx: 0, vy: 0, vz: 0, crouch: false, walk: false,
})
const near = (value, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} ≠ ${expected}`)
function advance(player, input, ticks = 60, dt = 1 / 60) {
  for (let i = 0; i < ticks; i++) movePlayer(player, input, dt)
  return player
}

test('spawn clearances, point occupancy, overhead arches and low cover', () => {
  for (const { x, z } of [...spawns.a, ...spawns.b]) assert.ok(clearPath(x, z, x, z))
  assert.equal(clearPath(-14, 20, -14, 20), false)
  assert.equal(clearPath(3.7, 20, 3.7, 20), false)
  assert.ok(clearPath(3.5, 20, 3.5, 20))
  assert.equal(clearPath(0, 32, 0, 36), false)
  assert.ok(clearPath(0, 24, 0, 15))
  assert.ok(visible(0, 24, 0, 15))
  assert.equal(visible(0, 24, 0, 15, 4, 4), false)
  assert.equal(clearPath(0, 24, 0, 3), false)
  assert.equal(visible(0, 24, 0, 3), false)
  assert.equal(clearPath(5, 28, 5, 23.6), false)
  assert.ok(visible(5, 28, 5, 23.6))
  assert.equal(visible(5, 28, 5, 23.6, 1.55, 0.4), false)
})

test('movement uses correct coordinate convention and normalized diagonal speed', () => {
  const p = advance(actor(), { forward: 1 })
  near(p.vz, -5.8)
  assert.ok(p.z < 24 && p.z > 23)
  const diagonal = advance(actor(), { forward: 1, strafe: 1 }, 15)
  near(Math.hypot(diagonal.vx, diagonal.vz), 5.8)
  near(diagonal.vx, -diagonal.vz)
  const turn = advance(actor(), { yaw: Math.PI / 2, forward: 1 }, 15)
  near(turn.vx, -5.8)
  near(turn.vz, 0)
  const slow = advance(actor(), { walk: true, strafe: 1 }, 20)
  near(slow.vx, 3.2)
  near(eyeHeight(slow), 1.55)
  advance(slow, { crouch: true, strafe: 1 }, 20)
  near(slow.vx, 2.35)
  near(eyeHeight(slow), 1.02)
  advance(slow, {}, 20)
  near(slow.vx, 0)
})

test('a player slides along solid walls and remains within the harbour bounds', () => {
  const p = advance(actor(3.5, 21), { strafe: 1, forward: 1 }, 45)
  near(p.x, 3.64)
  assert.ok(p.z < 18.5)
  const edge = advance(actor(), { forward: -1 }, 3, 0.5)
  near(edge.z, 35.64)
  near(edge.vz, 0)
})

test('jump clears a planter and gravity lands on the upper surface and back on the quay', () => {
  const p = advance(actor(6, 26), { forward: 1 }, 30)
  near(p.z, 25.11)
  let apex = 0
  for (let i = 0; i < 44; i++) {
    movePlayer(p, { forward: i < 30 ? 1 : 0, jump: i === 0 }, 1 / 60)
    apex = Math.max(apex, p.y)
  }
  near(apex, 1.02, 0.01)
  assert.ok(p.z < 24.75 && p.grounded)
  near(p.y, 0.9)
  advance(p, { forward: -1 })
  assert.ok(p.grounded)
  near(p.y, 0)
})

test('a tag trace excludes teammates and eliminated opponents and respects nearer occlusion', () => {
  const p = actor(), ally = actor(0, 27), victim = actor(0, 20, 'b')
  const out = { ...actor(0, 25, 'b'), alive: false }
  const more = actor(0, 17, 'b')
  const players = [p, ally, out, more, victim]
  const head = traceShot(p, players, 0, 0)
  assert.equal(head.hit, victim)
  assert.equal(head.head, true)
  near(head.y, 1.55)
  assert.ok(head.z > victim.z && head.z < victim.z + 0.4)
  const body = traceShot(p, players, 0, -0.06)
  assert.equal(body.hit, victim)
  assert.equal(body.head, false)
  const wall = traceShot(p, [p, actor(0, 4, 'b')], 0, 0)
  assert.equal(wall.hit, null)
  near(wall.z, 8)
  const ground = traceShot(p, [p], 0, -Math.PI / 4)
  near(ground.y, 0)
  near(ground.z, 29 - 1.55)
})

test('rounded path clearance allows a player to leave a tight corner but cannot cross solid space', () => {
  assert.ok(clearPath(25.38, -2.26, 26.2, -1.8, 0.36))
  assert.equal(clearPath(25.38, -2.26, 26.2, -1.8, 0.38), false)
  assert.equal(clearPath(25.38, -2.26, 24, -3, 0.36), false)
  assert.equal(clearPath(0, 24, 0, 3, 0.00001), false)
})

test('substeps match fixed ticks and a held jump only fires once', () => {
  const input = { forward: 1, jump: true }
  const slow = advance(actor(), input, 30, 1 / 30)
  const fast = advance(actor(), input, 60, 1 / 60)
  near(slow.z, fast.z)
  near(slow.y, fast.y)
  near(slow.y, 0)
  assert.ok(slow.grounded)
  movePlayer(slow, {}, 1 / 60)
  movePlayer(slow, input, 1 / 60)
  assert.ok(slow.y > 0 && !slow.grounded)
})

test('crouching lowers the hit zones and elevated cover shifts them up', () => {
  const p = actor()
  const victim = { ...actor(0, 20, 'b'), crouch: true }
  assert.equal(traceShot(p, [victim], 0, 0).hit, null)
  const hit = traceShot(p, [victim], 0, Math.atan2(1.02 - 1.55, 9))
  assert.equal(hit.hit, victim)
  assert.equal(hit.head, true)
  victim.y = 0.9
  assert.equal(traceShot(p, [victim], 0, 0).head, false)
  assert.equal(traceShot(p, [victim], 0, 0).hit, victim)
})

test('alternating rooms use their own center-lane walls for movement, sightlines and tags', () => {
  const initial = mapId
  try {
    for (const map of ['cape', 'ridge', 'cape', 'ridge']) {
      activateMap(map)
      const wallZ = map === 'cape' ? 8 : 11.3
      const p = actor(0, 29)
      near(traceShot(p, [], 0, 0).z, wallZ)
      assert.equal(visible(0, 29, 0, 9.5), map === 'cape')
      assert.equal(clearPath(0, 29, 0, 9.5), map === 'cape')
      advance(p, { forward: 1 }, 240)
      near(p.z, wallZ + 0.36)
    }
  } finally {
    activateMap(initial)
  }
})
