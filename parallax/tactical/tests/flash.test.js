import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFlash, createFlashGate, ember, gathered } from '../client/flash.js'
import { FRONT_SPEED } from '../client/light-events.js'

test('no one-second window ever holds more than three full-strength flashes', () => {
  const gate = createFlashGate()
  const full = []
  // Thirteen shots a second for ten seconds, as fast as the automatic gear fires.
  for (let t = 0; t < 10; t += .075) if (gate(t)) full.push(t)
  assert.ok(full.length >= 27)
  for (let i = 3; i < full.length; i++) assert.ok(full[i] - full[i - 3] >= 1)
})

test('a bare-hand burst passes the same three-per-second gate', () => {
  const scene = new THREE.Scene()
  const flash = createFlash(scene, new THREE.Scene())
  const shot = { origin: { x: 0, y: 1.4, z: 0 }, dir: { x: 0, y: 0, z: -1 }, cone: 8, range: 28 }
  assert.deepEqual([1, 2, 3, 4].map(() => flash.burst(shot)), [true, true, true, false])
})

test('the gather is brighter at .8 s and again at 1.5 s', () => {
  assert.equal(gathered(0), 0)
  assert.ok(gathered(.1) > 0 && gathered(.1) < gathered(.75))
  assert.ok(gathered(.8) > gathered(.79) + .2)
  assert.ok(gathered(1.5) > gathered(1.49) + .2)
})

test('the thrown light is a front in the spot light, and it runs at FRONT_SPEED', () => {
  // if three renames that line, the front silently becomes a plain lamp
  assert.match(THREE.ShaderChunk.lights_pars_begin, /burstShell\( lightDistance/)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const flash = createFlash(scene, new THREE.Scene())
  const spot = /** @type {THREE.SpotLight} */ (scene.children.find(node => /** @type {any} */ (node).isSpotLight))
  flash.burst({ origin: { x: 0, y: 1.4, z: -1 }, dir: { x: 0, y: 0, z: -1 }, cone: 8, range: 28 })
  flash.update(1 / 30, camera, null)
  flash.update(.2, camera, null)
  assert.ok(Math.abs(spot.distance - .2 * FRONT_SPEED) < 1e-6 && spot.decay < 0 && spot.intensity > 0)
  for (let i = 0; i < 60; i++) flash.update(1 / 30, camera, null)
  assert.equal(spot.intensity, 0)
})

test('the big one holds half a beat, the rain hanging, and then throws', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const flash = createFlash(scene, new THREE.Scene())
  const spot = /** @type {THREE.SpotLight} */ (scene.children.find(node => /** @type {any} */ (node).isSpotLight))
  flash.burst({ origin: { x: 0, y: 1.4, z: -1 }, dir: { x: 0, y: 0, z: -1 }, cone: 45, range: 18, big: true })
  for (let t = 0; t < .2; t += .033) flash.update(.033, camera, null)
  assert.ok(spot.intensity === 0 && ember.hang > 0)
  for (let t = 0; t < .1; t += .033) flash.update(.033, camera, null)
  assert.ok(spot.intensity > 0 && ember.hang === 0)
})
