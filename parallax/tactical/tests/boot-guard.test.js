import test from 'node:test'
import assert from 'node:assert/strict'
import { retryByReload, loadedFine } from '../client/boot-guard.js'

function page() {
  const items = new Map()
  const it = {
    reloads: 0,
    sessionStorage: { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v), removeItem: k => items.delete(k) },
    location: { reload: () => { it.reloads++ } }
  }
  return it
}

test('a failed load reloads once by itself, then leaves it to the player', () => {
  const p = page()
  assert.equal(retryByReload(p), true)
  assert.equal(retryByReload(p), false)
  assert.equal(p.reloads, 1)
})

test('after a good load the next failure retries again', () => {
  const p = page()
  retryByReload(p)
  loadedFine(p)
  assert.equal(retryByReload(p), true)
})

test('without storage it never reloads by itself, so it cannot loop', () => {
  let reloads = 0
  const p = { get sessionStorage() { throw new Error('blocked') }, location: { reload: () => { reloads++ } } }
  assert.equal(retryByReload(p), false)
  loadedFine(p)
  assert.equal(reloads, 0)
})
