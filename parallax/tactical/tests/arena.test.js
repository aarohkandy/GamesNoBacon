import test from 'node:test'
import assert from 'node:assert/strict'
import { boxes, nav, sites, spawns } from '../shared/arena.js'
import { clearPath, visible } from '../shared/physics.js'

test('every start and uplink connects to the same navigable street network', () => {
  const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
  const reached = new Set([nodes[0]])
  for (const a of reached) {
    assert.ok(clearPath(a.x, a.z, a.x, a.z), JSON.stringify(a))
    for (const b of nodes) {
      if (!reached.has(b) && clearPath(a.x, a.z, b.x, b.z)) reached.add(b)
    }
  }
  assert.deepEqual(nodes.filter(n => !reached.has(n)), [])
  for (const a of spawns.a) for (const b of spawns.b) {
    assert.ok(!visible(a.x, a.z, b.x, b.z), 'opposing starts need solid cover')
  }
  for (const b of boxes) {
    assert.ok(b.w > 0 && b.d > 0 && b.h > 0 && b.y >= 0)
    assert.ok(b.kind === 'arch' ? b.y > 2.8 : b.y === 0)
  }
})
