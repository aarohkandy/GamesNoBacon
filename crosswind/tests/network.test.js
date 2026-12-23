import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import WebSocket from 'ws'

import { startHost } from '../server/host.js'

const TIMEOUT = 2_000
let staticRoot

before(async () => {
  staticRoot = await mkdtemp(path.join(os.tmpdir(), 'crosswind-network-'))
  await writeFile(path.join(staticRoot, 'index.html'), '<!doctype html><title>Crosswind</title>')
})

after(async () => {
  await rm(staticRoot, { recursive: true, force: true })
})

function request(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: '127.0.0.1', port, path: pathname }, response => {
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8')
      }))
    })
    request.on('error', reject)
  })
}

function inbox(socket) {
  const queued = []
  const waiters = []
  let terminalError = null

  function drain() {
    for (let i = 0; i < waiters.length; i += 1) {
      const waiter = waiters[i]
      const index = queued.findIndex(waiter.predicate)
      if (index < 0) continue
      waiters.splice(i, 1)
      const [message] = queued.splice(index, 1)
      clearTimeout(waiter.timer)
      waiter.resolve(message)
      i -= 1
    }
  }

  socket.on('message', data => {
    let message
    try {
      message = JSON.parse(data.toString())
    } catch (error) {
      terminalError = new Error(`Server sent invalid JSON: ${error.message}`)
      for (const waiter of waiters.splice(0)) waiter.reject(terminalError)
      return
    }
    queued.push(message)
    drain()
  })
  socket.on('error', error => {
    terminalError = error
    for (const waiter of waiters.splice(0)) waiter.reject(error)
  })
  socket.on('close', () => {
    terminalError ??= new Error('Socket closed before the expected message arrived')
    for (const waiter of waiters.splice(0)) waiter.reject(terminalError)
  })

  return {
    next(predicate = () => true, timeout = TIMEOUT) {
      const index = queued.findIndex(predicate)
      if (index >= 0) return Promise.resolve(queued.splice(index, 1)[0])
      if (terminalError) return Promise.reject(terminalError)
      return new Promise((resolve, reject) => {
        const waiter = { predicate, resolve, reject }
        waiter.timer = setTimeout(() => {
          const index = waiters.indexOf(waiter)
          if (index >= 0) waiters.splice(index, 1)
          reject(new Error('Timed out waiting for a WebSocket message'))
        }, timeout)
        waiters.push(waiter)
      })
    }
  }
}

async function connect(port, join, options = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/match`, options)
  const messages = inbox(socket)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out opening WebSocket')), TIMEOUT)
    socket.once('open', () => {
      clearTimeout(timer)
      resolve()
    })
    socket.once('error', error => {
      clearTimeout(timer)
      reject(error)
    })
  })
  socket.send(JSON.stringify({ type: 'join', ...join }))
  const first = await messages.next(message => message.type === 'welcome' || message.type === 'error')
  return { socket, messages, first }
}

function closeSocket(socket) {
  if (socket.readyState === WebSocket.CLOSED) return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      socket.terminate()
      resolve()
    }, 250)
    socket.once('close', () => {
      clearTimeout(timer)
      resolve()
    })
    socket.close()
  })
}

function humanNames(game) {
  return game.players.filter(player => !player.bot).map(player => player.name).sort()
}

describe('loopback host', () => {
  let host
  const sockets = []

  before(async () => {
    host = await startHost({ port: 0, lan: false, root: staticRoot })
  })

  after(async () => {
    await Promise.all(sockets.map(closeSocket))
    await host.close()
  })

  test('reports LAN as disabled and serves only public files', async () => {
    const info = await request(host.port, '/api/info')
    assert.equal(info.status, 200)
    assert.match(info.headers['content-type'], /^application\/json\b/)
    const details = JSON.parse(info.body)
    assert.equal(details.lan, false)
    assert.ok(Array.isArray(details.urls))
    assert.ok(details.urls.some(url => url === `http://127.0.0.1:${host.port}`))

    const index = await request(host.port, '/')
    assert.equal(index.status, 200)
    assert.match(index.headers['content-type'], /^text\/html\b/)
    assert.match(index.body, /crosswind/i)

    assert.equal((await request(host.port, '/missing-file.js')).status, 404)
    const traversal = await request(host.port, '/..%2fpackage.json')
    assert.ok([400, 403, 404].includes(traversal.status))
    assert.doesNotMatch(traversal.body, /"dependencies"\s*:/)
  })

  test('accepts a client without Origin and rejects an untrusted Origin', async () => {
    const accepted = await connect(host.port, {
      mode: 'solo', name: 'Originless', team: 'auto', level: 3
    })
    sockets.push(accepted.socket)
    assert.equal(accepted.first.type, 'welcome')

    const rejected = new WebSocket(`ws://127.0.0.1:${host.port}/match`, {
      origin: 'https://attacker.invalid'
    })
    const outcome = await new Promise(resolve => {
      const timer = setTimeout(() => resolve('timeout'), TIMEOUT)
      rejected.once('open', () => {
        clearTimeout(timer)
        resolve('opened')
      })
      rejected.once('unexpected-response', (_request, response) => {
        clearTimeout(timer)
        response.resume()
        resolve(response.statusCode)
      })
      rejected.once('error', () => {
        clearTimeout(timer)
        resolve('rejected')
      })
    })
    rejected.terminate()
    assert.notEqual(outcome, 'opened')
    assert.notEqual(outcome, 'timeout')
  })

  test('keeps solo games isolated', async () => {
    const left = await connect(host.port, {
      mode: 'solo', name: 'Left', team: 'a', level: 2
    })
    const right = await connect(host.port, {
      mode: 'solo', name: 'Right', team: 'b', level: 9
    })
    sockets.push(left.socket, right.socket)

    assert.equal(left.first.type, 'welcome')
    assert.equal(right.first.type, 'welcome')
    assert.deepEqual(humanNames(left.first.game), ['Left'])
    assert.deepEqual(humanNames(right.first.game), ['Right'])
    assert.equal(left.first.game.level, 2)
    assert.equal(right.first.game.level, 9)
    assert.equal(left.first.game.players.find(player => player.id === left.first.id).team, 'a')
    assert.equal(right.first.game.players.find(player => player.id === right.first.id).team, 'b')
  })

  test('rejects LAN joins when opt-in LAN hosting is disabled', async () => {
    const client = await connect(host.port, {
      mode: 'lan', name: 'Guest', team: 'auto', level: 4
    })
    sockets.push(client.socket)
    assert.equal(client.first.type, 'error')
    assert.match(client.first.message, /lan|disabled|unavailable/i)
  })

  test('rejects unknown match modes before allocating a player', async () => {
    const client = await connect(host.port, {
      mode: 'public', name: 'Intruder', team: 'auto', level: 4
    })
    sockets.push(client.socket)
    assert.equal(client.first.type, 'error')
    assert.match(client.first.message, /unknown|match|type/i)
    assert.equal(client.first.game, undefined)
  })
})

describe('opt-in LAN host', () => {
  let host
  const sockets = []

  before(async () => {
    host = await startHost({ port: 0, lan: true, root: staticRoot })
  })

  after(async () => {
    await Promise.all(sockets.map(closeSocket))
    await host.close()
  })

  test('puts simultaneous clients in one match, respects teams, and disambiguates names', async () => {
    const ember = await connect(host.port, {
      mode: 'lan', name: 'Brother', team: 'a', level: 6, money: 3200
    })
    const tide = await connect(host.port, {
      mode: 'lan', name: 'Brother', team: 'b', level: 10
    })
    sockets.push(ember.socket, tide.socket)

    assert.equal(ember.first.type, 'welcome')
    assert.equal(tide.first.type, 'welcome')
    assert.notEqual(ember.first.id, tide.first.id)

    const shared = await ember.messages.next(message =>
      message.type === 'state' && humanNames(message.game).length === 2)
    const humans = shared.game.players.filter(player => !player.bot)
    assert.equal(humans.length, 2)
    assert.equal(new Set(humans.map(player => player.name)).size, 2)
    assert.equal(humans.find(player => player.id === ember.first.id).team, 'a')
    assert.equal(humans.find(player => player.id === tide.first.id).team, 'b')
    assert.equal(shared.game.level, 6, 'the first LAN client owns the shared match settings')

    const tideView = await tide.messages.next(message =>
      message.type === 'state' && humanNames(message.game).length === 2)
    assert.equal(tideView.game.round, shared.game.round)
    assert.deepEqual(humanNames(tideView.game), humanNames(shared.game))
  })

  test('processes buys authoritatively and broadcasts the purchased loadout', async () => {
    const buyer = await connect(host.port, {
      mode: 'lan', name: 'Buyer', team: 'auto', level: 4, money: 3200
    })
    sockets.push(buyer.socket)
    assert.equal(buyer.first.type, 'welcome')

    buyer.socket.send(JSON.stringify({ type: 'buy', id: 'vector' }))
    const result = await buyer.messages.next(message => message.type === 'purchase')
    assert.deepEqual({ ok: result.ok, id: result.id }, { ok: true, id: 'vector' })

    const updated = await buyer.messages.next(message => message.type === 'state' &&
      message.game.players.some(player => player.id === buyer.first.id && player.gun === 'vector'))
    const player = updated.game.players.find(player => player.id === buyer.first.id)
    assert.equal(player.gun, 'vector')
    assert.equal(player.primary, 'vector')
    assert.ok(player.money < 3200)

    buyer.socket.send(JSON.stringify({ type: 'buy', id: 'prism' }))
    const unaffordable = await buyer.messages.next(message => message.type === 'purchase')
    assert.equal(unaffordable.ok, false)
    assert.equal(unaffordable.id, 'prism')
  })

  test('replaces a disconnected LAN player with a bot', async () => {
    const observer = await connect(host.port, {
      mode: 'lan', name: 'Observer', team: 'b', level: 5
    })
    const leaving = await connect(host.port, {
      mode: 'lan', name: 'Leaving', team: 'a', level: 5
    })
    sockets.push(observer.socket, leaving.socket)
    assert.equal(leaving.first.type, 'welcome')

    await observer.messages.next(message => message.type === 'state' &&
      message.game.players.some(player => player.id === leaving.first.id && !player.bot))
    await closeSocket(leaving.socket)

    const afterLeave = await observer.messages.next(message => message.type === 'state' &&
      !message.game.players.some(player => player.id === leaving.first.id))
    assert.equal(afterLeave.game.players.length, 10)
    assert.equal(afterLeave.game.players.filter(player => !player.bot).length >= 1, true)
    assert.equal(afterLeave.game.players.filter(player => player.team === 'a').length, 5)
    assert.equal(afterLeave.game.players.filter(player => player.team === 'b').length, 5)
  })
})
