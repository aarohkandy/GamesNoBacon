import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFlash, createFlashGate, flightTime, gathered, THROW_SPEED } from '../client/flash.js'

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

test('the thrown light is a front in the spot light, and it runs at THROW_SPEED', () => {
  // if three renames that line, the front silently becomes a plain lamp
  assert.match(THREE.ShaderChunk.lights_pars_begin, /burstShell\( lightDistance/)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const flash = createFlash(scene, new THREE.Scene())
  const spot = /** @type {THREE.SpotLight} */ (scene.children.find(node => /** @type {any} */ (node).isSpotLight))
  flash.burst({ origin: { x: 0, y: 1.4, z: -1 }, dir: { x: 0, y: 0, z: -1 }, cone: 8, range: 28 })
  flash.update(1 / 30, camera, null)
  flash.update(.2, camera, null)
  assert.ok(Math.abs(spot.distance - 0.2 * THROW_SPEED) < 1e-6 && spot.decay < 0 && spot.intensity > 0)
  for (let i = 0; i < 60; i++) flash.update(1 / 30, camera, null)
  assert.equal(spot.intensity, 0)
})

test('slow enough to follow: 0.4 to 0.7 s to somebody at the usual range', () => {
  assert.ok(flightTime(8) > .4 && flightTime(12.5) < .7)
  assert.ok(flightTime(1) >= .3 && flightTime(40) <= .75)
})

test('the light leaves the hand, carries a lamp out to whom it reaches, and lands when the crew answers', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 1.55, 0)
  camera.updateMatrixWorld()
  const flash = createFlash(scene, new THREE.Scene())
  for (let i = 0; i < 3; i++) flash.update(0, camera, null)
  const lamps = /** @type {THREE.PointLight[]} */ (scene.children.filter(node => /** @type {any} */ (node).isPointLight))
  const tongues = () => scene.children.filter(node => node.name === 'Thrown light' && node.visible).length
  const count = lamps.length
  flash.burst({ origin: { x: 0, y: 1.4, z: 0 }, dir: { x: 0, y: 0, z: -1 }, cone: 18, range: 10 })
  flash.flight(1, 1.2, -9)
  const nearest = () => Math.max(...lamps.filter(l => l.intensity > 1).map(l => -l.position.z))
  const land = flightTime(Math.hypot(1, 9))
  flash.update(1 / 60, camera, null)
  assert.equal(tongues(), 1)
  for (let t = 1 / 60; t < land / 2; t += 1 / 60) flash.update(1 / 60, camera, null)
  const half = nearest()
  assert.ok(half > 1.5 && half < 6.5, 'half way there: ' + half)
  for (let t = land / 2; t < land + .02; t += 1 / 60) flash.update(1 / 60, camera, null)
  assert.ok(nearest() > 7.5, 'there: ' + nearest())
  for (let i = 0; i < 60; i++) flash.update(1 / 60, camera, null)
  assert.equal(tongues(), 0)
  assert.equal(scene.children.filter(node => /** @type {any} */ (node).isPointLight).length, count, 'no lamp comes or goes in play')
})
