import assert from 'node:assert/strict'
import test from 'node:test'
import { updateSiteCall } from '../client/ui.js'

const fields = () => ({ panel: {}, keys: {}, caller: {}, site: {}, ack: {} })

test('buy instructions yield to the caller and optional bot response', () => {
  const ui = fields()
  const game = { phase: 'buy' }
  updateSiteCall(ui, game, true)
  assert.equal(ui.keys.hidden, false)
  assert.equal(ui.panel.hidden, true)
  game.call = { site: 'A', by: '<b>Robin</b>', at: 1 }
  updateSiteCall(ui, game, true)
  assert.equal(ui.keys.hidden, true)
  assert.equal(ui.panel.hidden, false)
  assert.equal(ui.caller.textContent, '<b>Robin</b>')
  assert.equal(ui.caller.innerHTML, undefined)
  assert.equal(ui.site.textContent, 'Site A')
  assert.equal(ui.ack.hidden, true)
  game.phase = 'live'
  game.call.ack = 'Piper'
  updateSiteCall(ui, game, false)
  assert.equal(ui.ack.hidden, false)
  assert.equal(ui.ack.textContent, '✓ Piper responding')
  assert.equal(ui.caller.textContent, '<b>Robin</b>')
  game.call = { site: 'B', by: 'Pax', at: 2 }
  updateSiteCall(ui, game, true)
  assert.equal(ui.site.textContent, 'Site B')
  assert.equal(ui.caller.textContent, 'Pax')
  assert.equal(ui.ack.hidden, true)
})

test('the hint stays out of play, and linked devices and round endings clear calls', () => {
  const ui = fields()
  const call = { site: 'B', by: 'Pax', ack: 'Piper' }
  for (const game of [
    { phase: 'live' }, { phase: 'live', call, device: { site: 'A' } },
    { phase: 'end', call }, { phase: 'finished', call }
  ]) {
    updateSiteCall(ui, { phase: 'live', call }, true)
    updateSiteCall(ui, game, true)
    assert.equal(ui.keys.hidden, true)
    assert.equal(ui.panel.hidden, true)
    assert.equal(ui.caller.textContent, '')
    assert.equal(ui.ack.textContent, '')
  }
  updateSiteCall(ui, { phase: 'buy' }, false)
  assert.equal(ui.keys.hidden, true)
})
