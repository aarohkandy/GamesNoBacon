import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import WebSocket from 'ws'

import { GEAR } from '../shared/gear.js'
import { RULES } from '../shared/game.js'
import { startHost } from '../server/host.js'

async function open(host, options) {
  const ws = new WebSocket('ws://127.0.0.1:' + host.port + '/match')
  const backlog = []
  let waiter
  ws.on('message', bytes => {
    const message = JSON.parse(bytes.toString())
    if (waiter?.accept(message)) {
      const current = waiter
      waiter = undefined
      clearTimeout(current.timer)
      current.resolve(message)
    } else backlog.push(message)
  })
  function receive(accept) {
    const index = backlog.findIndex(accept)
    if (index >= 0) return Promise.resolve(backlog.splice(index, 1)[0])
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for server state')), 2500)
      waiter = { resolve, accept, timer }
    })
  }
  await once(ws, 'open')
  const send = message => ws.send(JSON.stringify(message))
  send({ type: 'join', ...options })
  const first = await receive(message => message.type === 'welcome' || message.type === 'error')
  return { ws, first, send, receive, clear: () => { backlog.length = 0 } }
}

async function fixture(t) {
  const host = await startHost({ port: 0, lan: true })
  t.after(() => host.close())
  return host
}

async function barrier(client, t) {
  client.send({ type: 'ping', t })
  await client.receive(message => message.type === 'pong' && message.t === t)
  client.clear()
}

test('solo Enter starts the purchased round, while stale, paused and live requests do nothing', async t => {
  const host = await fixture(t)
  const client = await open(host, { mode: 'solo', name: 'Robin', team: 'a', level: 4, money: 3200 })
  assert.equal(client.first.type, 'welcome')
  const { id } = client.first
  const round = client.first.game.round

  client.send({ type: 'buy', id: 'vector' })
  assert.equal((await client.receive(message => message.type === 'purchase')).ok, true)
  const purchased = await client.receive(message => message.type === 'state' &&
    message.game.players.find(player => player.id === id)?.gun === 'vector')
  const balance = 3200 - GEAR.vector.price
  assert.equal(purchased.game.phase, 'buy')
  assert.equal(purchased.game.players.find(player => player.id === id).money, balance)

  for (const [requestedRound, token] of [[round - 1, 1], [round + 1, 2]]) {
    client.send({ type: 'begin', round: requestedRound })
    await barrier(client, token)
    assert.equal((await client.receive(message => message.type === 'state')).game.phase, 'buy')
  }

  client.send({ type: 'pause', value: true })
  await barrier(client, 3)
  client.send({ type: 'begin', round })
  await barrier(client, 4)
  client.send({ type: 'pause', value: false })
  await barrier(client, 5)
  assert.equal((await client.receive(message => message.type === 'state')).game.phase, 'buy')

  client.send({ type: 'begin', round })
  const live = await client.receive(message => message.type === 'state' && message.game.phase === 'live')
  const equipped = live.game.players.find(player => player.id === id)
  assert.equal(equipped.gun, 'vector')
  assert.equal(equipped.money, balance)
  assert.ok(live.game.remaining <= RULES.live && live.game.remaining > RULES.live - .5)

  client.send({ type: 'begin', round })
  await barrier(client, 6)
  const afterLiveRequest = await client.receive(message => message.type === 'state')
  assert.equal(afterLiveRequest.game.phase, 'live')
  assert.ok(afterLiveRequest.game.remaining > live.game.remaining - .5)
})

test('LAN Enter releases only the partner wait and cannot skip a shared buy timer', async t => {
  const host = await fixture(t)
  const first = await open(host, {
    mode: 'lan', name: 'Robin', team: 'a', level: 4, waitForPartner: true
  })
  const round = first.first.game.round
  assert.equal(first.first.game.awaitPartner, true)
  assert.equal(first.first.game.remaining, RULES.buy)

  first.send({ type: 'begin', round })
  const released = await first.receive(message => message.type === 'state' && message.game.time > 0)
  assert.equal(released.game.awaitPartner, false)
  assert.equal(released.game.phase, 'buy')
  assert.ok(released.game.remaining <= RULES.buy && released.game.remaining > RULES.buy - .5)

  const second = await open(host, {
    mode: 'lan', name: 'Pax', team: 'b', level: 4, waitForPartner: true
  })
  assert.equal(second.first.game.awaitPartner, false)
  const sharedRemaining = second.first.game.remaining

  for (const [client, token] of [[first, 7], [second, 8]]) {
    client.send({ type: 'begin', round })
    await barrier(client, token)
    const state = await client.receive(message => message.type === 'state')
    assert.equal(state.game.phase, 'buy')
    assert.ok(state.game.remaining > sharedRemaining - .5)
  }
})
