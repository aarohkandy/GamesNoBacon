import assert from 'node:assert/strict'
import test from 'node:test'
import { arenaHref, launcherMode, storage } from '../client/launcher-mode.js'

const address = (host, query = '') => new URL('http://' + host + ':4781/' + query)

test('bare addresses advertised by the host open Private LAN', () => {
  for (const ip of ['10.0.0.3', '192.168.1.72', '172.16.0.1', '172.31.254.1', '169.254.3.8']) {
    assert.equal(launcherMode(address(ip)), 'lan', ip)
    assert.equal(launcherMode(address(ip, '?arena=ridge')), 'lan', ip)
  }
})

test('local launch and addresses outside the advertised ranges open Solo', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', '172.15.0.1', '172.32.0.1',
    '192.169.1.2', '10.0.0.5.example', '203.0.113.1']) {
    assert.equal(launcherMode(address(host)), 'solo', host)
  }
})

test('explicit mode links override the default for either host', () => {
  assert.equal(launcherMode(address('localhost', '?arena=cape&mode=lan')), 'lan')
  assert.equal(launcherMode(address('192.168.3.4', '?mode=solo&arena=storm')), 'solo')
  assert.equal(launcherMode(address('192.168.3.4', '?mode=unknown')), 'lan')
})

test('a map switch keeps the selected tab, even when session storage is blocked', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  let reads = 0
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      reads++
      throw new DOMException('Storage disabled', 'SecurityError')
    }
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous)
    else Reflect.deleteProperty(globalThis, 'sessionStorage')
  })

  const guest = address('192.168.0.5')
  assert.equal(launcherMode(guest), 'lan')
  const local = address('localhost')
  assert.equal(arenaHref(local, 'ridge', 'solo'), 'http://localhost:4781/?arena=ridge')
  for (const start of [guest, local, address('10.2.0.1', '?mode=solo'), address('localhost', '?mode=lan')]) {
    for (const choice of ['solo', 'lan']) {
      const next = new URL(arenaHref(start, 'cape', choice))
      assert.equal(next.origin, start.origin)
      assert.equal(next.searchParams.get('arena'), 'cape')
      assert.equal(launcherMode(next), choice)
      assert.equal(launcherMode(new URL(arenaHref(next, 'storm', choice))), choice)
    }
  }
  assert.equal(reads, 0)
})

test('blocked site data is remembered for the visit instead of stopping the game', t => {
  for (const name of ['localStorage', 'sessionStorage']) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error('blocked') } })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else delete globalThis[name]
    })
    const store = storage(name)
    assert.equal(store.getItem('k'), null)
    store.setItem('k', 7)
    assert.equal(store.getItem('k'), '7')
    store.removeItem('k')
    assert.equal(store.getItem('k'), null)
  }
})
