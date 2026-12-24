import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildTerrain, ground } from '../client/alpine-terrain.js'
import { plots, road, villageTrees } from '../client/ridge-village.js'

const random = seed => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

test('Frostline village is one distant batch of varied, partly lit buildings along its road', () => {
  for (const quality of ['low', 'medium', 'high']) {
    const scene = new THREE.Scene()
    const stone = new THREE.ShaderMaterial()
    buildTerrain(scene, quality, random(273570), stone)
    const village = scene.getObjectByName('Village on the opposite slope')
    const { geometry } = village
    assert.equal(geometry.groups.length, 0)
    assert.ok(geometry.index.array instanceof Uint16Array)
    assert.ok(geometry.index.count / 3 < 12000, 'village triangle budget ' + geometry.index.count / 3)
    const { position, color } = geometry.attributes
    let lit = 0, dark = 0
    for (let i = 0; i < position.count; i++) {
      assert.ok(position.getX(i) < -88, 'village must remain on the far side of the valley')
      if (color.getX(i) > 1) lit++
      else if (color.getX(i) < .02 && color.getZ(i) > .008) dark++
    }
    // Some windows burn and some do not.
    assert.ok(lit > 250 && dark > 250, 'lit ' + lit + ' dark ' + dark)
    const smoke = scene.getObjectByName('Frostline chimney smoke')
    assert.equal(smoke.material.depthWrite, false)
    assert.ok(smoke.geometry.attributes.position.count >= 10 * 4 * 5)
  }
  assert.ok(new Set(plots.map(([kind]) => kind)).size >= 6, 'one chalet repeated reads as a toy')
  // Nothing stands in the road, and no two houses share a plot.
  for (const [i, [, x, z]] of plots.entries()) {
    assert.ok(road.every(([px, pz]) => Math.hypot(px - x, pz - z) > 6), 'house on the road at ' + [x, z])
    for (const [, u, w] of plots.slice(i + 1)) assert.ok(Math.hypot(u - x, w - z) > 8.5, 'houses overlap at ' + [x, z])
    assert.ok(Number.isFinite(ground(x, z)))
  }
  for (const [x, z] of villageTrees(random(4))) assert.ok(plots.every(([, u, w]) => Math.hypot(u - x, w - z) >= 13))
})
