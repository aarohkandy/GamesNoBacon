import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, boxes, spawns } from '../shared/arena.js'
import { spruceBeds, spruceTrees } from '../shared/ridge.js'
import { clearPath, movePlayer, traceShot, visible } from '../shared/physics.js'

function jumpOnto(x, z, forwardTicks) {
  const player = { x, z, yaw: 0 }
  for (let i = 0; i < 60; i++) {
    movePlayer(player, { forward: i < forwardTicks ? 1 : 0, jump: i === 0 }, 1 / 60)
  }
  return player
}

for (const map of ['cape', 'ridge']) {
  test(map + ' opens on protected running lanes for every starting slot', () => {
    activateMap(map)
    for (const a of spawns.a) for (const b of spawns.b) {
      assert.equal(visible(a.x, a.z, b.x, b.z), false)
    }
    for (const starts of Object.values(spawns)) {
      const players = starts.map(p => ({ ...p }))
      for (const { x, z, yaw } of starts) {
        assert.ok(clearPath(x, z, x - 13 * Math.sin(yaw), z - 13 * Math.cos(yaw), .6),
          'Narrow or blocked opening at ' + [x, z])
      }
      for (let tick = 0; tick < 120; tick++) {
        for (const p of players) movePlayer(p, { forward: 1 }, 1 / 60)
        for (const [i, a] of players.entries()) for (let j = i + 1; j < players.length; j++) {
          const b = players[j]
          assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .8, 'Overlapping teammates in opening lanes')
        }
      }
      for (const [i, p] of players.entries()) {
        assert.ok(Math.hypot(p.x - starts[i].x, p.z - starts[i].z) > 11)
      }
    }
  })
}

test('Frostline has room to run past the Clock Hall spruce bed without precise alignment', () => {
  activateMap('ridge')
  for (const x of [-9.55, -9.3, -9.05]) {
    const p = { x, z: 11.28, yaw: 0 }
    assert.ok(clearPath(x, p.z, x, 2.9, .42))
    for (let tick = 0; tick < 90; tick++) movePlayer(p, { forward: 1 }, 1 / 60)
    assert.equal(p.x, x)
    assert.ok(p.z < 3)
  }
})

test('Frostline spruce trunks block jumps, sight lines and tags above low beds', () => {
  activateMap('ridge')
  const trunks = boxes.filter(b => b.kind === 'trunk')
  assert.equal(trunks.length, spruceBeds.length * 2)
  for (const [x, z, w, d] of spruceBeds) {
    assert.equal(trunks.filter(b => Math.abs(x - b.x) < w / 2 && Math.abs(z - b.z) < d / 2).length, 2)
  }
  for (const tree of spruceTrees) {
    assert.ok(trunks.some(b => Math.hypot(b.x - tree.x, b.z - tree.z) < 1e-5))
  }
  const trunk = trunks.find(b => b.z > 8 && b.z < 9)
  const player = jumpOnto(trunk.x, 10.11, 36)
  assert.equal(player.y, .59)
  assert.ok(player.z >= trunk.z + trunk.d / 2 + .36 - 1e-5)
  assert.equal(visible(trunk.x, 11.3, trunk.x, 5.4), false)
  assert.equal(visible(trunk.x + .2, 11.3, trunk.x + .2, 5.4), true)
  const hit = traceShot({ x: trunk.x, z: 11.3, y: 0 }, [], 0, 0)
  assert.ok(Math.abs(hit.z - (trunk.z + trunk.d / 2)) < 1e-5)
})

test('Cape Market permits a full jump from the planter beneath the arch', () => {
  activateMap('cape')
  const p = jumpOnto(31.6, 9.36, 42)
  assert.equal(p.y, .95)
  assert.ok(p.z > 5 && p.z < 9)
  let peak = p.y
  for (let i = 0; i < 60; i++) {
    movePlayer(p, { jump: i === 0 }, 1 / 60)
    peak = Math.max(peak, p.y)
  }
  assert.ok(peak > 1.96)
  assert.equal(p.y, .95)
})
