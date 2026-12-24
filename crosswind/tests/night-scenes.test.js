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
