import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { buildNights, night, setNight } from '../client/nights.js'
import { buildSkyline } from '../client/skyline.js'

function cost(root) {
  let draws = 0, triangles = 0
  root.traverseVisible(o => {
    if (!o.isMesh && !o.isPoints) return
    draws++
    const g = o.geometry, many = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1
    triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3 * many
    assert.ok(g.getAttribute('position').array.every(Number.isFinite), o.name)
  })
  return { draws, triangles }
}

test('Tuesday’s tram and Sunday’s fallen face hang clear of the court, inside their budgets', () => {
  const scene = new THREE.Scene()
  buildSkyline(scene, 'high')
  const update = buildNights(scene, 'storm', 'high')
  const clock = scene.getObjectByName('Blackwater / clock face')
  try {
    for (const [key, name, floor] of [['Tuesday', 'No. 9', 5.6], ['Sunday', 'Sunday / fallen face', 9]]) {
      setNight(key)
      for (const t of [0, 1.2, 4.7, 9.4]) update(t, null)
      scene.updateMatrixWorld(true)
      const group = scene.getObjectByName('Night / ' + key)
      const hung = group.getObjectByName(name)
      const low = new THREE.Box3().setFromObject(hung, true).min.y
      assert.ok(low >= floor, `${name} comes down to ${low.toFixed(2)} m`)
      const { draws, triangles } = cost(group)
      console.log(key, draws, 'draws', Math.round(triangles), 'triangles, lowest', low.toFixed(2))
      assert.ok(draws <= 12 && triangles <= 60000, `${key}: ${draws} draws, ${triangles} triangles`)
      for (const light of Object.values(night.pool)) assert.ok(Number.isFinite(light.intensity))
      assert.equal(clock.visible, key !== 'Sunday')
    }
    setNight('quick')
    assert.equal(clock.visible, true)
  } finally {
    setNight('quick')
  }
})
