import assert from 'node:assert/strict'
import test from 'node:test'
import { personalResult, deathLine } from '../client/ui.js'

const summary = { tags: 2, assists: 1, damage: 178, earned: 3250 }

test('formats the player result during the round and match results', () => {
  const expected = '2 down · 1 assist · 178 damage · +£3,250'
  assert.equal(personalResult({ phase: 'end', summary }), expected)
  assert.equal(personalResult({ phase: 'finished', summary }), expected)
})

test('uses singular and plural assist labels and keeps zero values visible', () => {
  assert.equal(personalResult({
    phase: 'end', summary: { tags: 1, assists: 2, damage: 0, earned: 0 }
  }), '1 down · 2 assists · 0 damage · +£0')
  assert.equal(personalResult({
    phase: 'finished', summary: { tags: 0, assists: 0, damage: 0, earned: 0 }
  }), '0 down · 0 assists · 0 damage · +£0')
})

test('hides the result outside result phases and for a queued guest without a summary', () => {
  for (const phase of ['buy', 'live']) assert.equal(personalResult({ phase, summary }), null)
  assert.equal(personalResult({ phase: 'end' }), null)
  assert.equal(personalResult({ phase: 'finished' }), null)
})

test('the death card names the shooter, or what else did it', () => {
  assert.equal(deathLine({ killer: 'Ciro', head: true }), 'Ciro shot you, head')
  assert.equal(deathLine({ killer: 'Ciro', head: false }), 'Ciro shot you')
  assert.equal(deathLine({ killer: '', cause: 'load' }), 'Crushed under the load')
  assert.equal(deathLine(undefined), 'You were shot')
})
