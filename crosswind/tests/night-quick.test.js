import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BANNER, FLOOD, build } from '../client/nights/quick.js'

test('the big banner leaves the clock clear from the first spawn and stays in its budget', () => {
  const { group, update } = build({})
  const cloth = group.getObjectByName('Red cloth')
  const position = cloth.geometry.attributes.position, clock = { y: 21.11, z: -38.57, r: 3.77 }
  const tag = cloth.geometry.attributes.cloth, hung = []
  for (let i = 0; i < position.count; i++) if (tag.getZ(i) > 2.5) hung.push(i)
  // The wall strips keep above a standing head, and there are some in every quarter of the map.
  assert.ok(hung.every(i => position.getY(i) > 1.75))
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) assert.ok(hung.some(i => position.getX(i) * x > 3 && position.getZ(i) * z > 3), `no cloth in quarter ${x} ${z}`)
  const big = i => tag.getZ(i) < 2.5
  for (let i = 0; i < position.count; i++) {
    if (!big(i)) continue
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
  const box = new THREE.Box3()
  for (let i = 0; i < position.count; i++) if (big(i)) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, i))
  const bills = group.getObjectByName('Strike bills').geometry.attributes.position
  assert.ok(bills.count > 300 && bills.array.every(Number.isFinite))
  assert.ok(box.min.y > 5.5 && box.min.x > -8.5 && box.max.x < 8.5 && box.max.y < BANNER.top + .2)
  assert.doesNotThrow(() => { update(12.5, null); update(13, { round: 1 }); update(20, { round: 2 }) })
})

test('one spare spot lights the banner from a lamp that can be seen, in front of the cloth', () => {
  const spot2 = new THREE.SpotLight(0xffffff, 0), { group, update } = build({ lights: { spot2 } })
  update(3, null)
  assert.ok(spot2.intensity > 0 && spot2.userData.beam > 0)
  assert.ok(spot2.position.equals(FLOOD.at) && spot2.position.z > BANNER.z + 5)
  // Every corner of the cloth lies inside the cone.
  const axis = FLOOD.aim.clone().sub(FLOOD.at)
  for (const x of [BANNER.left, BANNER.right]) for (const y of [BANNER.bottom, BANNER.top]) {
    assert.ok(axis.angleTo(new THREE.Vector3(x, y, BANNER.z).sub(FLOOD.at)) < spot2.angle, `corner ${x} ${y} is dark`)
  }
  assert.ok(group.getObjectByName('Banner lamp'))
})
