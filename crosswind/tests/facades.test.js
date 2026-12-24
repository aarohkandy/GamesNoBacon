import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildArena } from '../client/arena.js'
import { night } from '../client/nights.js'

// The arena builder draws its sign atlases on a canvas; nothing here looks at the pixels.
function cape() {
  const previous = globalThis.document
  globalThis.document = {
    createElement() {
      const canvas = {}
      canvas.getContext = () => new Proxy({
        canvas,
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        measureText: text => ({ width: text.length * 8 }),
        getImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) })
      }, { get: (target, key) => target[key] ?? (() => {}) })
      return canvas
    }
  }
  try {
    return buildArena(new THREE.Scene(), 'high')
  } finally {
    globalThis.document = previous
  }
}

const group = cape()

test('a few windows are lit by day and most streets are awake on Thursday and Friday', () => {
  const glass = /** @type {THREE.Mesh} */ (group.getObjectByName('Solis / glazing'))
  const lamp = glass.geometry.getAttribute('paneLamp')
  assert.equal(lamp.count, glass.geometry.getAttribute('position').count)
  const share = () => {
    // The renderer calls this before each draw: it is where the hour reaches the shader.
    glass.onBeforeRender(...(/** @type {any} */ ([])))
    const shader = { uniforms: /** @type {any} */ ({}), vertexShader: '', fragmentShader: '' }
    ;/** @type {any} */ (glass.material).onBeforeCompile(shader)
    let lit = 0
    for (let i = 0; i < lamp.count; i += 4) if (lamp.getX(i) <= shader.uniforms.paneLit.value) lit++
    return lit / (lamp.count / 4)
  }
  const was = night.key
  try {
    night.key = 'quick'
    const day = share()
    night.key = 'Friday'
    const friday = share()
    assert.ok(day > 0 && day < .1, 'by day ' + day)
    assert.ok(friday > .2 && friday < .7, 'on Friday ' + friday)
  } finally {
    night.key = was
  }
})

test('the brick is the pale scan, painted by the walls, with little relief', () => {
  const material = /** @type {any} */ (group.getObjectByName('Solis / brick')).material
  assert.equal(material.map.name, '/materials/brick_pale-color.jpg')
  assert.equal(material.normalMap.name, '/materials/brick_wall_10-normal.jpg')
  assert.ok(material.normalScale.x < .5)
  assert.ok(material.color.r > material.color.b, 'warm, the shade does the blue')
})
