// The nights' scene: all of a map's nights are built once and only the one that is on is seen.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildNights, night, setNight } from '../client/nights.js'

test('a night is switched by visibility; no light or object is added after the build', () => {
  const scene = new THREE.Scene()
  const update = buildNights(scene, 'storm')
  const count = () => { let n = 0; scene.traverse(() => n++); return n }
  const seen = () => scene.children.filter(o => o.name.startsWith('Night / ') && o.visible).map(o => o.name)
  const built = count()
  for (const [key, on] of [['Monday', 'Monday'], ['Wednesday', 'Wednesday'], ['Sunday', 'Sunday'], ['Thursday', 'quick'], ['quick', 'quick'], ['nonsense', 'quick']]) {
    setNight(key)
    update(1, null)
    assert.equal(night.key, on)
    assert.deepEqual(seen(), ['Night / ' + on])
    assert.equal(count(), built)
  }
})

test('the searchlight cone never comes down to head height where a player stands', () => {
  const scene = new THREE.Scene()
  const update = buildNights(scene, 'storm')
  setNight('Monday')
  const spot = night.pool.spot1
  for (let t = 0; t < 14; t += .5) {
    update(t, null)
    const axis = spot.target.position.clone().sub(spot.position).normalize()
    // The steepest ray of the cone falls by (slope) metres per metre of street.
    const slope = Math.tan(Math.asin(-axis.y) + spot.angle)
    const height = spot.position.y - slope * (34 - spot.position.z) / Math.hypot(axis.x, axis.z) * Math.hypot(axis.x, axis.z)
    assert.ok(height > 2.3, `cone at ${height.toFixed(2)} m at the south spawn, t=${t}`)
  }
  setNight('quick')
})
