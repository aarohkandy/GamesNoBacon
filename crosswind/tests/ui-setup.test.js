import assert from 'node:assert/strict'
import test from 'node:test'
import { lobbyAction, setupAction, sideName } from '../client/ui.js'

test('only a LAN owner can change the shared match, with confirmation during play', () => {
  for (const phase of ['buy', 'live', 'end', 'finished']) {
    assert.equal(setupAction({ mode: 'solo', phase, host: true }), 'change')
    assert.equal(setupAction({ mode: 'lan', phase, host: false }), 'leave')
    assert.equal(setupAction({ mode: 'lan', phase, host: true }), phase === 'finished' ? 'change' : 'confirm')
  }
  assert.equal(setupAction({ mode: 'lan', phase: 'buy', host: true, awaitPartner: true }), 'change')
})

test('a returning LAN guest waits until the host advertises a room', () => {
  const vacant = { lan: true, players: 0 }
  assert.equal(lobbyAction('lan', vacant, true, 'storm'), 'wait')

  assert.equal(lobbyAction('lan', { ...vacant, map: 'storm' }, true, 'storm'), 'join')
  assert.equal(lobbyAction('lan', { ...vacant, map: 'ridge' }, true, 'storm'), 'switch')
})

test('taking over hosting deliberately unlocks a vacant LAN room', () => {
  assert.equal(lobbyAction('lan', { lan: true, players: 0 }, false, 'cape'), 'host')
})

test('solo and offline states remain independent of the guest wait', () => {
  assert.equal(lobbyAction('solo', { lan: false }, true, 'storm'), 'solo')
  assert.equal(lobbyAction('lan', { lan: false }, false, 'storm'), 'offline')
})

test('Strike Night names the player\'s side the strikers from either spawn', () => {
  assert.equal(sideName('b', 'b', '2'), 'Strikers')
  assert.equal(sideName('a', 'b', '2'), 'Company')
  assert.equal(sideName('b', 'b'), 'Company')
})
