import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlashGate } from '../client/flash.js'

test('no one-second window ever holds more than three full-strength flashes', () => {
  const gate = createFlashGate()
  const full = []
  // Thirteen shots a second for ten seconds, as fast as the automatic gear fires.
  for (let t = 0; t < 10; t += .075) if (gate(t)) full.push(t)
  assert.ok(full.length >= 27)
  for (let i = 3; i < full.length; i++) assert.ok(full[i] - full[i - 3] >= 1)
})
