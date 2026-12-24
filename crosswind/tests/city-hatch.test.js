import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { buildCityChanges } from '../client/city-changes.js'
import { scanMaps, SCAN_METRES } from '../client/materials.js'
import { CHANGES } from '../shared/changes.js'

function canvas() {
  const surface = { width: 0, height: 0 }
  const paint = () => ({ addColorStop() {} })
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  surface.getContext = () => new Proxy({
    canvas: surface, createLinearGradient: paint, createRadialGradient: paint,
    createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), measureText: () => ({ width: 10 })
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  return surface
}

test('the Portico hatch: nothing hangs in the opening, the leaves drop when the wedge is shot', () => {
  const existing = globalThis.document
  for (const id of Object.keys(SCAN_METRES)) scanMaps(id)
  globalThis.document = { createElement: canvas }
  try {
    const scene = new THREE.Scene()
    const update = buildCityChanges(scene, 'cape')
    const camera = new THREE.PerspectiveCamera()
    const net = CHANGES.cape.findIndex(c => c.id === 'net')
    const state = (mask, left) => ({ city: { mask, hp: CHANGES.cape.map((c, i) => i === net ? left : c.trigger.shoot?.hp ?? 0), pending: 0 } })
    const named = name => { let found; scene.traverse(o => { if (o.name === name) found = o }); return found }
    update(state(0, 60), 1, camera)
    scene.updateMatrixWorld(true)
    // Before: everything of the hatch above head height in the middle of the opening, and no card.
    const low = new THREE.Box3()
    for (const name of ['Change / hatch leaf', 'Change / hatch rope']) scene.traverse(o => {
      if (o.name !== name) return
      const box = new THREE.Box3().setFromObject(o)
      low.union(box)
    })
    assert.ok(low.min.y > 2.2, 'the hatch and its rope stay up in the vault: ' + low.min.y)
    // The rope reaches the cleat on the east wall, so that the one low thing in the arch is on the side.
    const fittings = new THREE.Box3().setFromObject(named('Change / hatch fittings'))
    assert.ok(fittings.max.x > 3.9, 'cleat on the east wall')
    const leaves = []
    scene.traverse(o => { if (o.name === 'Change / hatch leaf') leaves.push(o.parent) })
    assert.equal(leaves.length, 2)
    update(state(0, 20), 2, camera)
    assert.ok(Math.abs(leaves[0].rotation.z) < .05, 'still shut under fire')
    update(state(1, 0), 3, camera)
    update(state(1, 0), 4.5, camera)
    assert.ok(leaves[0].rotation.z < -1.3 && leaves[1].rotation.z > 1.3, 'leaves hang open: ' + leaves.map(l => l.rotation.z))
  } finally {
    if (existing === undefined) delete globalThis.document
    else globalThis.document = existing
  }
})
