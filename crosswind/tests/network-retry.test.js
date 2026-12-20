import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnection } from '../client/network.js'
import { mapId } from '../shared/arena.js'

const expired = 'Your reconnect slot expired. Join again to reserve a new place.'
const tokenKey = 'crosswind.lan.resume.' + mapId
const settings = { mode: 'lan', team: 'b', name: 'Zephyr', level: 7 }

function fixture(t, saved) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 })
  const sockets = [], welcomes = [], states = [], errors = [], notices = []
  const lobbies = []
  const storage = new Map()
  if (saved) storage.set(tokenKey, saved)
  class Socket extends EventTarget {
    static OPEN = 1
    readyState = 0
    sent = []
    constructor() { super(); sockets.push(this) }
    open() { this.readyState = 1; this.dispatchEvent(new Event('open')) }
    send(json) { this.sent.push(JSON.parse(json)) }
    // A broken Wi-Fi connection may never acknowledge the closing handshake.
    close() { this.readyState = 2 }
    dropped() { this.readyState = 3; this.dispatchEvent(new Event('close')) }
    receive(message) {
      this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }))
    }
    welcome(resumeToken) { this.receive({ type: 'welcome', game: {}, id: 12, resumeToken }) }
  }
  const globals = {
    WebSocket: Socket, location: { host: '192.168.1.15:4781' },
    sessionStorage: {
      setItem: (key, value) => storage.set(key, value),
      getItem: key => storage.get(key) ?? null,
      removeItem: key => storage.delete(key)
    }
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete globalThis[key]
    })
  }
  const connection = createConnection({
    onLobby: msg => lobbies.push(msg),
    onWelcome: (_game, _id, resumed) => welcomes.push(resumed), onState: game => states.push(game),
    onEnd: message => errors.push(message), onStatus: message => notices.push(message)
  })
  return { connection, sockets, lobbies, storage, welcomes, states, errors, notices, tick: ms => t.mock.timers.tick(ms) }
}

test('LAN snapshot watchdog replaces a silent socket without waiting for close', t => {
  const { connection, sockets, storage, welcomes, states, notices, tick } = fixture(t)
  connection.join(settings)
  const first = sockets[0]
  first.open()
  assert.equal(first.sent[0].waitForPartner, true)
  first.welcome('seat')
  tick(3000)
  first.receive({ type: 'state', game: { round: 1 } })
  tick(3000)
  assert.equal(sockets.length, 1)
  tick(1100)
  tick(900)
  assert.equal(sockets.length, 2)
  assert.equal(first.readyState, 2)
  assert.match(notices[0], /rejoining/i)
  sockets[1].open()
  assert.equal(sockets[1].sent[0].resumeToken, 'seat')
  assert.equal(sockets[1].sent[0].waitForPartner, true)
  sockets[1].welcome('rotated')
  first.receive({ type: 'state', game: { round: 9 } })
  first.receive({ type: 'error', message: 'Superseded.' })
  first.dropped()
  assert.deepEqual(states, [{ round: 1 }])
  assert.deepEqual(welcomes, [false, true])
  assert.equal(storage.get(tokenKey), 'rotated')
  connection.leave()
  tick(30000)
  assert.equal(storage.size, 0)
  assert.equal(sockets.length, 2)
})

test('a reconnect discards controls from the old view until the replacement welcome', t => {
  const { connection, sockets, tick } = fixture(t)
  connection.join(settings)
  sockets[0].open()
  sockets[0].welcome('seat')
  const stale = { type: 'input', round: 1, seq: 12, forward: 1, fire: true, interact: true }
  connection.send(stale)
  assert.deepEqual(sockets[0].sent.at(-1), stale)
  sockets[0].dropped()
  tick(900)
  const replacement = sockets[1]
  replacement.open()
  connection.send(stale)
  connection.send({ type: 'buy', id: 'kit' })
  connection.send({ type: 'call', site: 'A', round: 1 })
  assert.deepEqual(replacement.sent.map(m => m.type), ['join'])
  replacement.welcome('rotated')
  const fresh = { ...stale, seq: 13, forward: 0, fire: false, interact: false }
  connection.send(fresh)
  assert.deepEqual(replacement.sent.slice(1), [{ type: 'resumeAck' }, fresh])
})

test('an explicit leave can still release a seat while awaiting the replacement welcome', t => {
  const { connection, sockets, storage, tick } = fixture(t, 'saved')
  connection.join(settings)
  sockets[0].open()
  connection.leave()
  assert.deepEqual(sockets[0].sent.map(m => m.type), ['join', 'leave'])
  assert.equal(storage.size, 0)
  tick(30000)
  assert.equal(sockets.length, 1)
})

test('manual LAN join retries an expired saved seat once with the selected settings', t => {
  const { connection, sockets, storage, errors, welcomes } = fixture(t, 'old')
  connection.join(settings)
  sockets[0].open()
  assert.equal(sockets[0].sent[0].resumeToken, 'old')
  sockets[0].receive({ type: 'error', message: expired })
  assert.equal(storage.size, 0)
  assert.equal(sockets.length, 2)
  sockets[1].open()
  assert.deepEqual(sockets[1].sent[0], { ...settings, map: mapId, type: 'join', resumeToken: null, waitForPartner: true })
  sockets[0].dropped()
  sockets[1].welcome('fresh')
  assert.deepEqual(welcomes, [false])
  assert.equal(storage.get(tokenKey), 'fresh')
  assert.deepEqual(errors, [])
})

test('automatic recovery never creates a fresh player when its reservation expires', t => {
  const { connection, sockets, storage, errors, tick } = fixture(t)
  connection.join(settings)
  sockets[0].open()
  sockets[0].welcome('seat')
  sockets[0].dropped()
  tick(900)
  sockets[1].open()
  sockets[1].receive({ type: 'error', message: expired })
  tick(30000)
  assert.equal(sockets.length, 2)
  assert.deepEqual(errors, [expired])
  assert.equal(storage.size, 0)
})

test('paused solo play tolerates silence and an explicit leave cancels a pending LAN retry', t => {
  const { connection, sockets, errors, tick } = fixture(t)
  connection.join({ ...settings, mode: 'solo' })
  sockets[0].open()
  assert.equal(sockets[0].sent[0].waitForPartner, false)
  sockets[0].welcome()
  tick(60000)
  assert.equal(sockets[0].readyState, 1)
  connection.leave()
  connection.join(settings)
  sockets[1].open()
  sockets[1].welcome('seat')
  sockets[1].dropped()
  connection.leave()
  tick(30000)
  assert.equal(sockets.length, 2)
  assert.deepEqual(errors, [])
})

test('a missing welcome is bounded even when the browser never fires close', t => {
  const { connection, sockets, errors, tick } = fixture(t)
  connection.join(settings)
  sockets[0].open()
  tick(5100)
  assert.equal(errors.length, 1)
  assert.equal(sockets[0].readyState, 2)
})

test('repeated failed reconnect attempts stop after the recovery budget', t => {
  const { connection, sockets, errors, tick } = fixture(t)
  connection.join(settings)
  sockets[0].open()
  sockets[0].welcome('seat')
  sockets[0].dropped()
  for (let n = 1; n <= 20; n++) {
    tick(900)
    assert.equal(sockets.length, n + 1)
    sockets[n].dropped()
  }
  assert.equal(errors.length, 1)
  tick(30000)
  assert.equal(sockets.length, 21)
})

test('manual fallback cannot loop or mask a server rejection', t => {
  const { connection, sockets, errors, tick } = fixture(t, 'old')
  connection.join(settings)
  sockets[0].open()
  sockets[0].receive({ type: 'error', message: expired })
  sockets[1].open()
  sockets[1].receive({ type: 'error', message: 'That team is full.' })
  sockets[0].dropped()
  sockets[1].dropped()
  tick(30000)
  assert.deepEqual(errors, ['That team is full.'])
  assert.equal(sockets.length, 2)
})

test('a lost reconnect welcome retries the same attempt until explicitly acknowledged', t => {
  const { connection, sockets, tick } = fixture(t)
  connection.join(settings)
  sockets[0].open()
  sockets[0].welcome('original')
  sockets[0].dropped()
  tick(900)
  sockets[1].open()
  const attempt = sockets[1].sent[0].resumeAttempt
  assert.match(attempt, /^[0-9a-f]{32}$/)
  sockets[1].dropped()
  tick(900)
  sockets[2].open()
  assert.equal(sockets[2].sent[0].resumeAttempt, attempt)
  sockets[2].welcome('rotated')
  assert.deepEqual(sockets[2].sent.at(-1), { type: 'resumeAck' })
  sockets[2].dropped()
  tick(900)
  sockets[3].open()
  assert.notEqual(sockets[3].sent[0].resumeAttempt, attempt)
  assert.equal(sockets[3].sent[0].resumeToken, 'rotated')
})

test('returning the LAN group to the launcher invalidates the seat and disarms reconnects', t => {
  const {connection,sockets,lobbies,storage,tick,errors} = fixture(t)
  connection.join(settings)
  sockets[0].open()
  sockets[0].welcome('seat')
  const message = { type:'lobby', host:false, team:'a', level:5 }
  sockets[0].receive(message)
  sockets[0].dropped()
  tick(30000)
  assert.deepEqual(lobbies, [message])
  assert.equal(storage.size, 0)
  assert.equal(sockets.length, 1)
  assert.deepEqual(errors, [])
})
