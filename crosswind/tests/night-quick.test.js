import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BANNER, build } from '../client/nights/quick.js'

test('the big banner leaves the clock clear from the first spawn and stays in its budget', () => {
  const { group, update } = build({})
  const cloth = group.getObjectByName('Red cloth')
  const position = cloth.geometry.attributes.position, clock = { y: 21.11, z: -38.57, r: 3.77 }
  for (let i = 0; i < position.count; i++) {
    const t = (34 - clock.z) / (34 - position.getZ(i))
    const x = position.getX(i) * t, y = 1.6 + (position.getY(i) - 1.6) * t
    assert.ok(Math.hypot(x, y - clock.y) > clock.r, `cloth at x ${position.getX(i).toFixed(2)} hides the clock`)
  }
  let triangles = 0, draws = 0, lights = 0
  group.traverse(o => {
    if (o.isLight) lights++
    if (!o.isMesh && !o.isLineSegments) return
    draws++
    if (o.isMesh) triangles += o.geometry.index.count / 3
  })
  assert.ok(triangles < 60000 && draws <= 12 && lights === 0, `${triangles} triangles, ${draws} draws`)
  assert.ok(position.array.every(Number.isFinite))
  const box = new THREE.Box3().setFromBufferAttribute(position)
  assert.ok(box.min.y > 5.5 && box.min.x > -8.5 && box.max.x < 8.5 && box.max.y < BANNER.top + .2)
  assert.doesNotThrow(() => { update(12.5, null); update(13, { round: 1 }); update(20, { round: 2 }) })
})
