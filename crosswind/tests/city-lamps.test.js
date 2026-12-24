import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { buildCityChanges } from '../client/city-changes.js'
import { scanMaps, SCAN_METRES } from '../client/materials.js'
import { CHANGES } from '../shared/changes.js'

// Canvas pictures are judged in the browser; only the scene graph matters here.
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

test('the lamp night switches the avenue without breaking the fuse box again or resetting the city', () => {
  const existing = globalThis.document
  for (const id of Object.keys(SCAN_METRES)) scanMaps(id)
  globalThis.document = { createElement: canvas }
  try {
    const scene = new THREE.Scene()
    const update = buildCityChanges(scene, 'storm')
    const bit = 1 << CHANGES.storm.findIndex(c => c.kind === 'dark')
    const hydrant = 1 << CHANGES.storm.findIndex(c => c.id === 'hydrant')
    const box = scene.getObjectByName('Change / fusebox scorch')
    const camera = new THREE.PerspectiveCamera()
    const state = lit => ({ city: { mask: hydrant | (lit ? 0 : bit), pending: 0, hp: [], lamps: { lit } }, ledger: [], round: 1 })
    let t = 0
    for (const lit of [false, true, false, true, false]) {
      for (let i = 0; i < 4; i++) assert.equal(update(state(lit), t += 1 / 30, camera), !lit, 'the avenue follows the bit at once')
      assert.equal(box.visible, true, 'the box stays broken')
    }
  } finally {
    if (existing === undefined) delete globalThis.document
    else globalThis.document = existing
  }
})
