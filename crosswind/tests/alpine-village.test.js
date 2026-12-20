import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildTerrain } from '../client/alpine-terrain.js'

test('Frostline valley roofs, recessed lights and snow shadows stay in one distant batch', () => {
  for (const quality of ['low', 'medium', 'high']) {
    const scene = new THREE.Scene()
    const stone = new THREE.ShaderMaterial()
    let seed = 273570
    buildTerrain(scene, quality, () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, stone)
    const village = scene.getObjectByName('Village on the opposite slope')
    const { geometry } = village
    assert.equal(scene.children.length, 5)
    assert.equal(geometry.groups.length, 0)
    assert.ok(geometry.index.array instanceof Uint16Array)
    assert.ok(geometry.index.count / 3 < (quality === 'low' ? 8500 : 12000), 'village triangle budget')
    const { position, normal, color } = geometry.attributes
    const { data, width } = stone.uniforms.shadeMap.value.image
    let glass = 0, shade = 0, reveals = 0
    const pitches = new Set(), fronts = new Set(), lane = new Set()
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i)
      assert.ok(x < -65, 'village must remain on the far side of the valley')
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i))
      if (nx > .74 && color.getX(i) > 1.4 && color.getY(i) > .65) {
        fronts.add(Math.round(normal.getZ(i) * 10))
      }
      // Road surface between the downhill houses and the chapel. Roof
      // pitches and window trim must not count toward lane coverage.
      if (x > -97 && x < -88 && ny > .94 && color.getX(i) > .23 && color.getX(i) < .41 &&
        color.getZ(i) > color.getX(i) + .08) lane.add(Math.round(z / 4))
      if (color.getZ(i) > .75 && nx < .01 && ny > .72 && nz > .25) {
        pitches.add(Math.round(100 * nz / ny))
      }
      // Bevels around the front glazing have horizontal normals angled into
      // the jamb. Sample the terrain just beyond the downhill wall below it.
      if (nx > .1 && nx < .95 && ny < .01 && nz > .2) reveals++
      if (nx < .99 || color.getX(i) < 1.4 || color.getY(i) < .65) continue
      glass++
      shade += data[Math.floor((z / 280 + .5) * width) * width + Math.floor(((x + .45) / 280 + .5) * width)]
    }
    assert.ok(pitches.size >= 4, 'varied gable pitches must read from the lookout')
    assert.ok(fronts.size >= 6, 'downhill glazing faces the bends in the lane')
    assert.ok(lane.size >= 12, 'the packed lane links the clusters across the hillside')
    assert.ok(glass > 120 && reveals > 300, 'bright downhill glass and dimensional window frames')
    assert.ok(shade / glass > 170, 'each downhill facade must meet shaded snow')
  }
})
