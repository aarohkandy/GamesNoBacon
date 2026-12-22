import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFlash, createFlashGate } from '../client/flash.js'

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
