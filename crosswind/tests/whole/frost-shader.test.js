import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { lightRooms } from '../../client/ridge-light.js'

// Frostline is added to the end of three's light chunk, which closes on a bare "#endif". At Low
// quality nothing stood between the two, "#endifconst" did not compile, and the walls were gone.
test('Frostline light text joins three\'s on a new line at both qualities', () => {
  for (const low of [true, false]) {
    lightRooms(low)
    assert.doesNotMatch(THREE.ShaderChunk.lights_pars_begin, /#endif[^\s/]/, `low: ${low}`)
  }
})
