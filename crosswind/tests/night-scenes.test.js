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
  const head = new THREE.Vector3()
  // Two full cycles: the avenue sweep and the swing over both sides of town.
  for (let t = 0; t < 64; t += .5) {
    update(t, null)
    const axis = spot.target.position.clone().sub(spot.position).normalize()
    for (let x = -36; x <= 36; x += 3) for (let z = -36; z <= 36; z += 3) {
      assert.ok(head.set(x, 2.1, z).sub(spot.position).angleTo(axis) > spot.angle, `a head at ${x},${z} is inside the cone at t=${t}`)
    }
  }
  setNight('quick')
})

// Node cannot compile GLSL, and a shader that does not compile simply is not drawn. These words are
// reserved in GLSL but look like fine names in JavaScript.
test('no night shader uses a reserved GLSL word as a name', () => {
  for (const map of ['storm', 'cape', 'ridge']) {
    const scene = new THREE.Scene()
    buildNights(scene, map)
    scene.traverse(o => {
      for (const source of [o.material?.vertexShader, o.material?.fragmentShader]) {
        assert.doesNotMatch(source ?? '', /\b(float|int|vec[234]|mat[34])\s+([\w]+\s*,\s*)*(long|short|half|fixed|input|output|filter|active|common|partition|cast|using)\b/, map + ': ' + o.name)
      }
    })
  }
  setNight('quick')
})
