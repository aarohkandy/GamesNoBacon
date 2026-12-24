import test from 'node:test'
import assert from 'node:assert/strict'
import { boxes } from '../shared/cape.js'
import { capeLife } from '../client/arena-life.js'
import { makeDressAtlas } from '../client/dress-posters.js'

// Distance in plan from the footprint of anything solid that stands on the ground.
const solid = boxes.filter(b => !b.y && b.kind !== 'plug')
const reach = (x, z) => Math.min(...solid.map(b => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2))))

test('Cape dressing adds nothing to stand behind and closes no line of sight', () => {
  const life = capeLife(makeDressAtlas())
  const bad = []
  for (const [name, list] of Object.entries(life.parts)) {
    for (const g of list) {
      const p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        assert.ok(Number.isFinite(x + y + z), name)
        // Flat on the ground, above head height, or no deeper out of a wall than a shin.
        if (y > .2 && y < 2.25 && reach(x, z) > .16) bad.push(`${name} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}: ${reach(x, z).toFixed(2)} m out`)
      }
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} points stand out in the open`)
})
