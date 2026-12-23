import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The hands were added to the built coat files by hand (scripts/humans.py does not make them
// yet), so a rebuild would silently drop them. The work_* bodies take theirs at run time.
test('every coated player model keeps its hands mesh', () => {
  for (const name of ['coat_male', 'coat_female']) {
    const glb = readFileSync(new URL('../public/humans/' + name + '.glb', import.meta.url))
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString())
    assert.ok(json.meshes.some(m => m.name === 'hands'), name + ' has no "hands" mesh')
  }
})
