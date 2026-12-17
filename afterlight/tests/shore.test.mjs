import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { createShore } from '../src/finale/shore.js'

test('the three searchlights hit their own distress brackets across open water', t => {
  const previous = globalThis.document
  const ctx = { fillRect() {}, fillText() {}, createLinearGradient: () => ({ addColorStop() {} }) }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  t.mock.method(T.TextureLoader.prototype, 'load', url => {
    assert.ok(existsSync(new URL(url)), 'Missing local texture ' + url)
    return new T.Texture()
  })

  const camera = new T.PerspectiveCamera(48, 16 / 9, .05, 320)
  camera.position.set(0, 5, 0)
  const scene = new T.Scene()
  const fog = scene.fog = new T.Fog(0x808080, 1, 200)
  const background = scene.background = new T.Color(0x000000)
  const renderer = { extensions: { has: () => false } }
  for (const quality of ['high', 'low']) {
    const shore = createShore(scene, { camera, quality, motion: false, renderer, sound: null })
    // Low omits the planar reflection pass, so no native WebGL context is
    // needed to drive the complete weather loop in that mode.
    if (quality === 'low') shore.update(1, 1 / 60)
    scene.updateMatrixWorld(true)
    assert.equal(scene.getObjectByName('Signal beam').visible, false)
    assert.equal(scene.getObjectByName('Signal flare').visible, false)
    assert.equal(scene.getObjectByName('South channel · water').material.uniforms.tideTime.value, 0)
    assert.equal(scene.getObjectByName('Mercy / funnel smoke').material.uniforms.seconds.value, 0)
    const solid = []
    const objects = new Set()
    scene.traverseVisible(m => {
      if (!m.isMesh) return
      if (m.isInstancedMesh) {
        assert.ok(m.instanceMatrix.array.every(Number.isFinite), m.name)
        objects.add(m)
        if (!m.material.transparent) solid.push(m)
      }
      if (m.name === 'Mercy / riveted hull') solid.push(m)
      objects.add(m.geometry)
      objects.add(m.material)
      if (m.material.map) objects.add(m.material.map)
    })
    for (const [degrees, site] of [[-38, 'Salt Baths'], [0, 'The Thread'], [38, 'The Mercy']]) {
      const bearing = degrees * Math.PI / 180
      const target = new T.Vector3(65 * Math.sin(bearing), 3.9, -65 * Math.cos(bearing))
      const distance = camera.position.distanceTo(target)
      const direction = target.clone().sub(camera.position).normalize()
      const ray = new T.Raycaster(camera.position, direction, .1, 70)
      const [hit] = ray.intersectObjects(solid, false)
      assert.equal(hit?.object.parent.name, site)
      assert.ok(hit.distance > distance && hit.distance < distance + .6, site + ' must sit just behind its signal')
      assert.ok(hit.object.material.isMeshStandardMaterial, site + ' must accept the searchlight')
    }
    const disposed = new Set()
    for (const object of objects) object.addEventListener('dispose', () => disposed.add(object))
    shore.dispose()
    shore.dispose()
    assert.equal(disposed.size, objects.size)
    assert.equal(scene.children.length, 0)
    assert.equal(scene.background, background)
    assert.equal(scene.fog, fog)
  }
})
