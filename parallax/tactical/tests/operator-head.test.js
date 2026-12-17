import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAvatar } from '../client/models.js'
import { RUBBER } from '../client/operator-mesh.js'

test('unmasked crew share one closed facial surface and retain one indexed kit draw', () => {
  for (const team of ['a', 'b']) {
    const actor = createAvatar(team, 2)
    try {
      const body = actor.group.getObjectByName('Athlete')
      const { geometry, skeleton } = body
      const { position, normal, color, skinIndex, uv } = geometry.attributes
      const head = skeleton.bones.findIndex(b => b.name === 'Helmet')
      assert.ok(geometry.index.count / 3 <= 10000)
      assert.equal(geometry.groups.length, 0)
      assert.ok(!Array.isArray(body.material))

      // The warm skin on the helmet joint uses the smooth, non-emissive tile.
      const skin = new Set()
      for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== head || color.getX(i) <= color.getY(i)) continue
        if (Math.floor(uv.getX(i) * 2) + 2 * Math.floor(uv.getY(i) * 4) === RUBBER) skin.add(i)
      }
      assert.ok(skin.size)
      const edges = new Map()
      const point = new THREE.Vector3()
      for (let i = 0; i < geometry.index.count; i += 3) {
        const tri = Array.from(geometry.index.array.subarray(i, i + 3))
        if (!skin.has(tri[0])) continue
        for (const [j, a] of tri.entries()) {
          const b = tri[(j + 1) % 3]
          assert.ok(skin.has(a))
          assert.ok(Math.abs(point.fromBufferAttribute(normal, a).lengthSq() - 1) < .001)
          const edge = Math.min(a, b) * position.count + Math.max(a, b)
          edges.set(edge, (edges.get(edge) ?? 0) + 1)
        }
      }
      assert.ok([...edges.values()].every(count => count === 2), 'open seams in facial surface')
      // A closed, connected triangular shell has Euler characteristic two.
      assert.equal(skin.size - edges.size / 3, 2)
      const front = [...skin].filter(i => Math.abs(position.getX(i)) < .0001 && position.getZ(i) < -.1)
      const nose = front.filter(i => position.getY(i) < .001 && position.getY(i) > -.019)
      const lips = front.filter(i => position.getY(i) < -.034 && position.getY(i) > -.05)
      const depth = ids => Math.max(...ids.map(i => -position.getZ(i)))
      assert.ok(depth(nose) - depth(lips) > .011 && depth(nose) - depth(lips) < .028)
      assert.ok(lips.length >= 4)
      assert.ok(Math.min(...lips.map(i => color.getY(i))) < .5 * Math.max(...lips.map(i => color.getY(i))))
    } finally {
      actor.dispose()
    }
  }
})
