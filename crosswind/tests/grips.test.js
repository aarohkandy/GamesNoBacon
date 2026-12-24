import test from 'node:test'
import assert from 'node:assert/strict'
import { firstPerson } from './load-fp.js'
import { solveGrips } from '../client/weapon-view.js'
import grips from '../client/weapon-grips.js'

await firstPerson()

test('the stored grips are the ones the guns, hands and solver give now', () => {
  const fresh = solveGrips()
  const old = 'client/weapon-grips.js is old: run node scripts/bake-grips.js'
  assert.deepEqual(Object.keys(grips), Object.keys(fresh), old)
  for (const [kind, guns] of Object.entries(fresh)) {
    assert.deepEqual(Object.keys(grips[kind]), Object.keys(guns), old)
    for (const [gun, hands] of Object.entries(guns)) {
      for (const [hand, numbers] of Object.entries(hands)) {
        const stored = grips[kind][gun][hand]
        assert.equal(stored?.length, numbers.length, old)
        const off = Math.max(...numbers.map((v, i) => Math.abs(v - stored[i])))
        assert.ok(off < 2e-4, `${old} (${kind} ${gun} ${hand} differs by ${off.toFixed(4)})`)
      }
    }
  }
})
