import assert from 'node:assert/strict'
import test from 'node:test'
import { createConnection } from '../client/network.js'

function fixture(t, mode = 'lan') {
  const sockets = [], changes = [], welcomes = [], ends = [], updates = []
  const items = new Map()
  class Socket extends EventTarget {
    static OPEN = 1
    readyState = 0
    sent = []
    constructor() { super(); sockets.push(this) }
    open() { this.readyState = Socket.OPEN; this.dispatchEvent(new Event('open')) }
    close() { this.readyState = 3; this.dispatchEvent(new Event('close')) }
    send(packet) { this.sent.push(JSON.parse(packet)) }
    reply(packet) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(packet) })) }
    welcome(resumeToken = 'seat') { this.reply({ type: 'welcome', id: 11, game: { mode }, resumeToken }) }
  }
  const globals = {
    WebSocket: Socket,
    location: { host: 'localhost:4783' },
    sessionStorage: {
      getItem: key => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      removeItem: key => items.delete(key)
    }
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
  const client = createConnection({
    onReconnecting: active => changes.push(active),
    onWelcome: (game, id, resumed) => welcomes.push([game.mode, id, resumed]),
    onState: game => updates.push(game),
    onPurchase: bill => updates.push(bill),
    onStatus() {},
    onEnd: reason => ends.push(reason)
  })
  client.join({ mode, team: 'a', level: 4, name: 'West' })
  sockets[0].open()
  return { client, changes, welcomes, ends, sockets, updates, items, tick: ms => t.mock.timers.tick(ms) }
}

test('room input and purchases wait for welcome, even when the socket is already open', t => {
  const { client, sockets, updates } = fixture(t)
  const first = sockets[0]
  client.send({ type: 'input', fire: true })
  first.reply({ type: 'state', game: 'unconfirmed' })
  first.reply({ type: 'purchase', ok: true })
  assert.deepEqual(first.sent.map(packet => packet.type), ['join'])
  assert.deepEqual(updates, [])
  first.welcome()
  const purchase = { type: 'buy', id: 'armor' }
  client.send(purchase)
  assert.deepEqual(first.sent.slice(1), [purchase])
  first.reply({ type: 'state', game: 'live' })
  assert.deepEqual(updates, ['live'])
})

test('LAN interruption freezes once through multiple retries and discards stale commands', t => {
  const { client, changes, welcomes, ends, sockets, updates, items, tick } = fixture(t)
  const first = sockets[0]
  assert.equal(client.reconnecting, false)
  first.welcome()
  first.close()
  assert.equal(client.reconnecting, true)
  assert.deepEqual(changes, [true])
  client.send({ type: 'input', fire: true })
  first.reply({ type: 'welcome', id: 99, game: { mode: 'stale' } })
  first.reply({ type: 'state', game: 'stale' })
  tick(900)
  sockets[1].close()
  tick(900)
  const replacement = sockets[2]
  replacement.open()
  client.send({ type: 'buy', id: 'vector' })
  assert.equal(client.reconnecting, true)
  assert.deepEqual(changes, [true])
  assert.deepEqual(updates, [])
  assert.equal(replacement.sent[0].resumeToken, 'seat')
  replacement.welcome('new-seat')
  assert.deepEqual(changes, [true, false])
  assert.equal(client.reconnecting, false)
  assert.deepEqual(welcomes, [['lan', 11, false], ['lan', 11, true]])
  assert.deepEqual([...items.values()], ['new-seat'])
  assert.deepEqual(replacement.sent.map(packet => packet.type), ['join'])
  client.send({ type: 'input', fire: false })
  assert.deepEqual(replacement.sent[1], { type: 'input', fire: false })
  tick(20000)
  assert.deepEqual(ends, [])
  assert.equal(sockets.length, 3)
})

for (const outcome of ['leave', 'expired', 'rejected']) {
  test('interrupted LAN ' + outcome + ' clears the freeze, reservation and all retry timers', t => {
    const { client, sockets, changes, ends, items, tick } = fixture(t)
    sockets[0].welcome()
    sockets[0].close()
    if (outcome === 'leave') client.leave()
    if (outcome === 'expired') tick(18000)
    if (outcome === 'rejected') {
      tick(900)
      sockets[1].open()
      sockets[1].reply({ type: 'error', message: 'Seat expired.' })
    }
    const count = sockets.length
    assert.equal(client.reconnecting, false)
    assert.deepEqual(changes, [true, false])
    assert.equal(items.size, 0)
    tick(30000)
    assert.equal(ends.length, outcome === 'leave' ? 0 : 1)
    assert.equal(sockets.length, count)
  })
}

test('solo loss ends immediately without announcing LAN recovery', t => {
  const { sockets, changes, ends, tick } = fixture(t, 'solo')
  sockets[0].welcome(null)
  sockets[0].close()
  tick(30000)
  assert.deepEqual(changes, [])
  assert.equal(sockets.length, 1)
  assert.equal(ends.length, 1)
})

test('switching to a solo match cancels an outstanding LAN handshake', t => {
  const { client, sockets, changes, welcomes, ends, tick } = fixture(t)
  sockets[0].welcome()
  sockets[0].close()
  tick(900)
  const stale = sockets[1]
  stale.open()
  client.join({ mode: 'solo', name: 'West', team: 'b' })
  stale.welcome('late-reply')
  const fresh = sockets[2]
  fresh.open()
  fresh.reply({ type: 'welcome', id: 13, game: { mode: 'solo' } })
  tick(30000)
  assert.deepEqual(welcomes, [['lan', 11, false], ['solo', 13, false]])
  assert.deepEqual(changes, [true, false])
  assert.deepEqual(ends, [])
  assert.equal(sockets.length, 3)
  assert.equal(fresh.sent[0].resumeToken, null)
})
