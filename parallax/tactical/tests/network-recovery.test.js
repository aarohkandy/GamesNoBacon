import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnection } from '../client/network.js'
import { resolveResume } from '../server/host.js'

// Native event delivery, a virtual clock and no dependency on an OS socket.
// A half-open endpoint can remain CLOSING indefinitely without a close event.
function fixture(t) {
  const sockets = [], items = new Map(), welcomes = [], freezes = [], states = [], failures = []
  class Socket extends EventTarget {
    static OPEN = 1
    readyState = 0
    sent = []
    constructor() { super(); sockets.push(this) }
    send(message) { this.sent.push(JSON.parse(message)) }
    close() { this.readyState = 2 }
    drop() { this.readyState = 3; this.dispatchEvent(new Event('close')) }
    open() { this.readyState = 1; this.dispatchEvent(new Event('open')); return this.sent[0] }
    reply(message) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) })) }
    welcome(resumeToken, player) {
      this.reply({ type: 'welcome', resumeToken, id: player.id, game: { players: [player] } })
    }
  }
  t.after(() => client.leave())
  for (const [key, value] of Object.entries({
    location: { host: 'localhost:4783' },
    WebSocket: Socket,
    sessionStorage: {
      getItem: key => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      removeItem: key => items.delete(key),
    },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const tick = ms => t.mock.timers.tick(ms)
  const client = createConnection({
    onWelcome: (game, id, resumed) => welcomes.push({ player: game.players.find(p => p.id === id), resumed }),
    onState: game => states.push(game),
    onPurchase() {}, onStatus() {},
    onReconnecting: frozen => freezes.push(frozen), onEnd: reason => failures.push(reason),
  })
  client.join({ mode: 'lan', team: 'a', level: 5, name: 'P2' })
  const player = { name: 'P2', id: 12, gun: 'pulse', money: 3200 }
  const first = sockets[0]
  first.open()
  first.welcome('seat-a', player)
  client.send({ type: 'buy', id: 'vector' })
  first.reply({ type: 'purchase', id: 'vector', ok: true })
  player.gun = 'vector'
  player.money = 900
  return { client, first, sockets, items, welcomes, freezes, states, failures, tick, player }
}

test('losing a replacement welcome retries exactly the same seat transaction, then rotates it', t => {
  const { client, first, sockets, items, welcomes, freezes, failures, tick, player } = fixture(t)
  first.drop()
  tick(900)
  const join = sockets[1].open()
  assert.equal(join.resumeToken, 'seat-a')
  assert.match(join.resumeAttempt, /^[0-9a-f]{48}$/)
  // The host has rotated the seat token, but none of this welcome arrives.
  const seat = { owner: player }
  const firstTry = resolveResume(new Map([['seat-a', seat]]), join.resumeToken, join.resumeAttempt, 0)
  assert.equal(firstTry.seat, seat)
  const rotated = new Map([['seat-b', { owner: player, recovery: firstTry.recovery }]])
  assert.equal(resolveResume(rotated, 'seat-a', undefined, 500), undefined)
  assert.equal(resolveResume(rotated, 'seat-a', 'f'.repeat(48), 500), undefined)
  sockets[1].drop()
  tick(900)
  const retry = sockets[2].open()
  assert.equal(retry.resumeToken, join.resumeToken)
  assert.equal(retry.resumeAttempt, join.resumeAttempt)
  client.send({ type: 'buy', id: 'prism' })
  client.send({ type: 'input', fire: true })
  assert.deepEqual(sockets[2].sent.map(m => m.type), ['join'])
  const recovered = resolveResume(rotated, retry.resumeToken, retry.resumeAttempt, 900)
  assert.equal(recovered.recovery.until, firstTry.recovery.until)
  assert.equal(resolveResume(rotated, retry.resumeToken, retry.resumeAttempt, 18000), undefined)
  sockets[2].welcome('seat-c', recovered.seat.owner)
  assert.deepEqual(welcomes.at(-1), { player: { name: 'P2', id: 12, gun: 'vector', money: 900 }, resumed: true })
  assert.deepEqual([...items.values()], ['seat-c'])
  assert.deepEqual(freezes, [true, false])
  assert.deepEqual(failures, [])
  sockets[2].drop()
  tick(900)
  const later = sockets[3].open()
  assert.equal(later.resumeToken, 'seat-c')
  assert.notEqual(later.resumeAttempt, join.resumeAttempt)
})

test('a half-open buyer freezes and reconnects even when the stale socket never closes', t => {
  const { client, first, sockets, welcomes, freezes, failures, states, tick, player } = fixture(t)
  for (let i = 0; i < 7; i++) {
    tick(1000)
    first.reply({ type: 'state', game: { phase: 'buy', remaining: 12 - i } })
  }
  assert.equal(sockets.length, 1)
  assert.equal(client.reconnecting, false)
  tick(4000)
  assert.equal(client.reconnecting, true)
  assert.equal(first.readyState, 2)
  client.send({ type: 'input', fire: true })
  assert.deepEqual(first.sent.map(packet => packet.type), ['join', 'buy'])
  tick(900)
  assert.equal(sockets.length, 2)
  assert.equal(sockets[1].open().resumeToken, 'seat-a')
  sockets[1].welcome('seat-b', player)
  sockets[1].reply({ type: 'state', game: { phase: 'live' } })
  first.drop()
  first.reply({ type: 'state', game: { phase: 'stale' } })
  assert.equal(states.at(-1).phase, 'live')
  assert.equal(welcomes.at(-1).player.gun, 'vector')
  assert.deepEqual(freezes, [true, false])
  assert.deepEqual(failures, [])
  client.leave()
  tick(30000)
  assert.equal(sockets.length, 2)
})

test('a stalled replacement handshake can retry without receiving a close event', t => {
  const { sockets, first, player, tick, freezes, failures } = fixture(t)
  first.drop()
  tick(900)
  const join = sockets[1].open()
  tick(5000)
  tick(900)
  assert.equal(sockets.length, 3)
  assert.deepEqual(sockets[2].open(), join)
  sockets[2].welcome('seat-c', player)
  assert.deepEqual(freezes, [true, false])
  assert.deepEqual(failures, [])
})
