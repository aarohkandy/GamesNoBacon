import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, mapId } from '../shared/arena.js'
import { bounds, boxes, sites, spawns, nav } from '../shared/ridge.js'
import { clearPath, visible, traceShot } from '../shared/physics.js'

test('Rain District spawns, flanks and both relay centres share a connected walkable plan', () => {
  const previous = mapId
  activateMap('ridge')
  try {
    const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
    const reached = new Set([nodes[0]])
    for (const a of reached) {
      assert.ok(clearPath(a.x,a.z,a.x,a.z,.42), 'Blocked anchor ' + JSON.stringify(a))
      for (const b of nodes) {
        if (!reached.has(b) && clearPath(a.x,a.z,b.x,b.z,.42)) reached.add(b)
      }
    }
    assert.deepEqual(nodes.filter(n => !reached.has(n)), [])
    for (const a of spawns.a) for (const b of spawns.b) {
      assert.equal(visible(a.x,a.z,b.x,b.z), false)
    }
    assert.deepEqual(bounds, { minX:-36, maxX:36, minZ:-36, maxZ:36 })
    for (const b of boxes) {
      assert.ok(b.w>0 && b.d>0 && b.h>0)
      assert.ok(b.kind === 'canopy' ? b.y>=3.5 : b.y===0)
    }
    // The east relay has clear entrances and a solid ceiling. Cableway A is open.
    const [a,b] = sites
    assert.ok(clearPath(12,-10,b.x,b.z))
    assert.ok(clearPath(b.x,b.z,20.6,-9.25))
    assert.ok(clearPath(20.6,-9.25,20.6,1.4))
    assert.ok(clearPath(-29,-10,a.x,a.z))
    for (const [site,expected] of [[a,125],[b,4.85]]) {
      const end = traceShot({ ...site, y:0, yaw:0, pitch:Math.PI/2 },[])
      if (site === b) assert.ok(Math.abs(end.y-expected) < 1e-6)
      else assert.ok(end.y > expected)
    }
  } finally {
    activateMap(previous)
  }
})
