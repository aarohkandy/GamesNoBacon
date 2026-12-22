import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import test from 'node:test'
import WebSocket from 'ws'
import * as simulation from '../shared/game.js'
import { visible } from '../shared/physics.js'
import { snapshot, startHost } from '../server/host.js'

const { createGame, joinGame, leaveGame, step } = simulation

async function open(host, details = {}) {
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
    } else if (message.type !== 'state') backlog.push(message)
  })
  function receive(accept) {
    const index = backlog.findIndex(accept)
    if (index >= 0) return Promise.resolve(backlog.splice(index, 1)[0])
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for ' + accept)), 2500)
      waiter = { resolve, accept, timer }
    })
  }
  const send = msg => ws.send(JSON.stringify(msg))
  await once(ws, 'open')
  send({ type: 'join', mode: 'lan', ...details })
  const first = await receive(msg => msg.type === 'welcome' || msg.type === 'error')
  return { ws, first, send, receive }
}

async function hostFor(t, options = {}) {
  const host = await startHost({ port: 0, lan: true, ...options })
  t.after(() => host.close())
  return host
}

test('resuming a closed tab preserves the seat and purchases, including after the last LAN client drops', async t => {
  const host = await hostFor(t)
  const first = await open(host, { name: 'Mistral', team: 'b', level: 8, money: 3200 })
  const { resumeToken, id } = first.first
  assert.match(resumeToken, /^[\w-]{24,}$/)
  first.send({ type: 'buy', id: 'vector' })
  assert.equal((await first.receive(m => m.type === 'purchase')).ok, true)
  first.ws.terminate()
  await once(first.ws, 'close')
  const resumed = await open(host, { resumeToken, name: 'Other', team: 'a', level: 2 })
  assert.equal(resumed.first.type, 'welcome')
  assert.equal(resumed.first.id, id)
  assert.equal(resumed.first.game.level, 8)
  const p = resumed.first.game.players.find(p => p.id === id)
  assert.equal(p.name, 'Mistral')
  assert.equal(p.team, 'b')
  assert.equal(p.gun, 'vector')
  assert.equal(p.money, 900)
  assert.equal(p.bot, false)
  assert.equal(resumed.first.game.players.filter(p => !p.bot).length, 1)
  assert.ok(!JSON.stringify(resumed.first.game).includes(resumeToken), 'tokens are never serialized into game state')
})

test('LAN keeps the dropped seat for its owner, even while another player picks the same team', async t => {
  const host = await hostFor(t)
  const observer = await open(host, { team: 'b' })
  const original = await open(host, { name: 'Zephyr', team: 'a' })
  const id = original.first.id
  original.ws.terminate()
  await observer.receive(m => m.type === 'state' && !m.game.players.some(p => p.id === id))
  const newcomer = await open(host, { team: 'a', name: 'Zephyr' })
  const newPlayer = newcomer.first.game.players.find(p => p.id === newcomer.first.id)
  assert.notEqual(newPlayer.name, 'Zephyr')
  const recovered = await open(host, { resumeToken: original.first.resumeToken })
  assert.equal(recovered.first.id, id)
  assert.equal(recovered.first.game.players.filter(p => !p.bot).length, 3)
  assert.equal(recovered.first.game.players.find(p => p.id === id).name, 'Zephyr')
  assert.equal(recovered.first.game.players.filter(p => p.name === 'Zephyr').length, 1)
})

test('explicit leave frees the seat immediately, invalidating its reconnect token', async t => {
  const host = await hostFor(t)
  const original = await open(host, { team: 'a', name: 'First' })
  const token = original.first.resumeToken
  const closed = once(original.ws, 'close')
  original.send({ type: 'leave' })
  await closed
  const retry = await open(host, { resumeToken: token })
  assert.equal(retry.first.type, 'error')
  assert.match(retry.first.message, /expired|join again/i)
  const fresh = await open(host, { name: 'First', team: 'a', level: 9 })
  assert.equal(fresh.first.game.level, 9)
})

test('expiry is bounded and an expired token never silently grants a new slot', async t => {
  const host = await hostFor(t, { resumeGraceMs: 75 })
  const original = await open(host)
  original.ws.terminate()
  await once(original.ws, 'close')
  await wait(140)
  const retry = await open(host, { resumeToken: original.first.resumeToken })
  assert.equal(retry.first.type, 'error')
  assert.match(retry.first.message, /expired|join again/i)
})

test('an eliminated player remains eliminated on reconnect and can only return next round', () => {
  const g = createGame({ mode: 'lan' })
  const p = joinGame(g, { name: 'Sol', team: 'a' })
  g.phase = 'live'
  Object.assign(p, { alive: false, hp: 0, deaths: 1, killBy: 'Storm', money: 450 })
  leaveGame(g, p.id)
  const restored = simulation.resumeGame(g, p)
  assert.equal(restored.id, p.id)
  assert.equal(restored.name, p.name)
  assert.equal(restored.alive, false)
  assert.equal(restored.deaths, 1)
  assert.equal(restored.money, 450)
  assert.equal(restored.killBy, 'Storm')
  assert.equal(restored.hp, 0)
})

test('queued mid-round player cannot take over a live bot, then gets a clean next-round slot', () => {
  const g = createGame({ mode: 'lan' })
  g.phase = 'live'
  const queued = joinGame(g, { name: 'Sol', team: 'a' })
  assert.ok(queued.waiting && !queued.alive)
  assert.equal(g.players.length, 10)
  assert.equal(g.players.filter(p => p.alive && p.bot).length, 10)
  assert.equal(simulation.resumeGame(g, queued), queued)
  g.phase = 'end'
  g.remaining = 0.01
  step(g)
  const p = simulation.resumeGame(g, queued)
  assert.equal(g.phase, 'buy')
  assert.equal(p.id, queued.id)
  assert.equal(p.name, 'Sol')
  assert.ok(!p.bot && !p.waiting && p.alive)
  assert.equal(p.money, 800)
  assert.equal(g.players.filter(q => q.team === 'a').length, 5)
})

test('malformed joins, duplicate joins and bursts of network updates cannot disrupt another client', async t => {
  const host = await hostFor(t)
  const observer = await open(host, { name: 'Observer' })
  const invalid = await open(host, { level: { toString: 3 } })
  assert.equal(invalid.first.type, 'error')
  const duplicate = await open(host)
  duplicate.send({ type: 'join', mode: 'lan' })
  assert.match((await duplicate.receive(m => m.type === 'error')).message, /already/i)
  const sender = await open(host)
  for (let i = 0; i < 500; i++) sender.send({ type: 'input', seq: i, forward: 1 })
  assert.match((await sender.receive(m => m.type === 'error')).message, /too many|rate/i)
  observer.send({ type: 'ping', t: 123 })
  assert.equal((await observer.receive(m => m.type === 'pong')).t, 123)
})

test('a token supersedes a half-open socket once and cannot replay after rotation', async t => {
  const host = await hostFor(t)
  const before = await open(host, { name: 'Sol', map: 'ridge', team: 'a' })
  const oldToken = before.first.resumeToken
  const after = await open(host, { map: 'ridge', resumeToken: oldToken })
  assert.equal(after.first.id, before.first.id)
  assert.notEqual(after.first.resumeToken, oldToken)
  assert.equal(after.first.game.players.filter(p => !p.bot).length, 1)
  const replay = await open(host, { map: 'ridge', resumeToken: oldToken })
  assert.equal(replay.first.type, 'error')
  after.send({ type: 'ping', t: 124 })
  assert.equal((await after.receive(m => m.type === 'pong')).t, 124)
})

test('a team cannot learn an unseen opponent’s coordinates or exact shot origin', () => {
  const g = createGame({ mode: 'lan' })
  const owner = joinGame(g, { name: 'Viewer', team: 'a' })
  const target = g.players.find(p => p.team === 'b')
  for (const p of g.players) p.alive = p === owner || p === target
  Object.assign(owner, { x: 0, z: 12 })
  Object.assign(target, { x: 0, z: 4 })
  g.events.push({
    type: 'shot', id: target.id, team: 'b', n: 55, gun: 'vector',
    x: 0, y: 1.55, z: 4, tx: 0, ty: 1.55, tz: 6, hit: null, head: false
  })
  const game = snapshot(g, 54, owner)
  const opponent = game.players.find(p => p.id === target.id)
  assert.equal(opponent.hidden, true)
  assert.equal(opponent.name, target.name)
  assert.equal(opponent.kills, target.kills)
  for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) assert.equal(opponent[key], null)
  for (const key of ['hp', 'money', 'ammo', 'interact', 'action']) assert.ok(!(key in opponent))
  assert.equal(game.events[0].type, 'distantShot')
  assert.equal(game.events[0].distance, 8)
  for (const key of ['x', 'y', 'z', 'tx', 'ty', 'tz']) assert.ok(!(key in game.events[0]))

  // A second teammate can see around the concrete divider. Looking away
  // should not make the opponent pop in late during a quick camera turn.
  Object.assign(g.players[1], { alive: true, x: 3, z: 4, yaw: -Math.PI / 2 })
  const shared = snapshot(g, 54, owner)
  assert.equal(shared.players.find(p => p.id === target.id).hidden, false)
  assert.equal(shared.events[0].type, 'shot')
})

test('a visible shoulder or helmet suffices when the centre line is blocked', () => {
  const g = createGame({ mode: 'lan' })
  const owner = g.players[0], target = g.players[5]
  for (const p of g.players) p.alive = p === owner || p === target
  for (const [ox, oz, tx, tz] of [[1.4, 12, 1.4, 5], [-5.1, 4, -5.1, -2]]) {
    Object.assign(owner, { x: ox, z: oz })
    Object.assign(target, { x: tx, z: tz })
    assert.equal(visible(ox, oz, tx, tz), false)
    assert.equal(snapshot(g, 0, owner).players[5].hidden, false)
  }
})

test('a substitute never inherits a callsign another human can claim', () => {
  const g = createGame({ mode: 'lan' })
  const originalName = g.players[0].name
  const original = joinGame(g, { name: 'North', team: 'a' })
  const second = joinGame(g, { name: originalName, team: 'b' })
  leaveGame(g, original.id)
  assert.notEqual(second.name, originalName)
  assert.equal(new Set(g.players.map(p => p.name)).size, 10)
})

test('a substitute losing a live slot cannot be undone with a reconnect', () => {
  const g = createGame({ mode: 'lan' })
  const original = joinGame(g, { name: 'West', team: 'a' })
  g.phase = 'live'
  leaveGame(g, original.id)
  const substitute = g.players[0]
  assert.ok(substitute.bot && substitute.alive)
  Object.assign(substitute, { hp: 0, alive: false, deaths: 1, ammo: 3 })
  const restored = simulation.resumeGame(g, original)
  assert.equal(restored.id, original.id)
  assert.equal(restored.alive, false)
  assert.equal(restored.deaths, 1)
  assert.equal(restored.ammo, 3)
  assert.equal(restored.name, 'West')
})

test('a fresh LAN owner starts clean during any buy phase, including a first-round rejoin', () => {
  for (const round of [1, 4]) {
    const game = createGame({ mode: 'lan', map: 'ridge', money: 3200 })
    game.round = round
    const slot = round === 1 ? joinGame(game, { name: 'Wind', team: 'a' }) : game.players[0]
    assert.ok(simulation.buy(game, slot, 'vector'))
    assert.ok(simulation.buy(game, slot, 'armor'))
    if (round === 1) leaveGame(game, slot.id)
    else Object.assign(slot, { kills: 8, assists: 2, deaths: 3, money: 10400 })
    const { id, x, z } = slot
    // Another room may have stepped most recently on the shared host.
    createGame({ mode: 'solo', map: 'cape' })
    const owner = joinGame(game, { name: 'Wind', team: 'a' })
    assert.equal(owner.index, 0)
    assert.notEqual(owner.id, id)
    assert.equal(owner.money, 3200)
    assert.deepEqual([owner.kills, owner.assists, owner.deaths], [0, 0, 0])
    assert.equal(owner.armor, 0)
    assert.equal(owner.primary, null)
    assert.deepEqual(Object.keys(owner.inventory), ['pulse'])
    assert.equal(owner.gun, 'pulse')
    assert.equal(owner.x, x)
    assert.equal(owner.z, z)
  }
})

test('browser LAN host can take time buying before a sibling arrives', async t => {
  const host = await hostFor(t)
  const first = await open(host, { map:'storm', team:'a', waitForPartner:true, money:3200 })
  assert.equal(first.first.game.awaitPartner,true)
  const budget = first.first.game.remaining
  first.send({ type:'buy', id:'vector' })
  assert.equal((await first.receive(m => m.type === 'purchase')).ok, true)
  await wait(200)
  const held = await first.receive(m => m.type === 'state')
  assert.equal(held.game.time, 0)
  assert.equal(held.game.remaining, budget)
  assert.equal(held.game.players.find(p => p.id === first.first.id).gun, 'vector')
  const second = await open(host, { map:'storm', team:'b', waitForPartner:true })
  assert.equal(second.first.game.awaitPartner,false)
  const started = await first.receive(m => m.type === 'state' && m.game.remaining < budget)
  assert.equal(started.game.awaitPartner,false)
  assert.equal(started.game.players.filter(p => !p.bot).length,2)
  second.ws.terminate()
  assert.equal((await first.receive(m => m.type === 'state')).game.awaitPartner,false)
})

test('a LAN host can release the starting clock with bots alone', async t => {
  const host = await hostFor(t)
  const first = await open(host, { waitForPartner:true })
  assert.equal(first.first.game.awaitPartner,true)
  first.send({ type:'begin' })
  const started = await first.receive(m => m.type === 'state' && m.game.time > 0)
  assert.equal(started.game.awaitPartner,false)
})

test('a lost replacement welcome can only be retried by its original attempt before acknowledgement', async t => {
  const host = await hostFor(t)
  const first = await open(host, { name: 'Robin', waitForPartner: true })
  const retry = { resumeToken: first.first.resumeToken, resumeAttempt: 'a'.repeat(32) }
  const dropped = await open(host, retry)
  assert.equal(dropped.first.id, first.first.id)
  const stolen = await open(host, { ...retry, resumeAttempt: '1'.repeat(32) })
  assert.equal(stolen.first.type, 'error')
  const remembered = await open(host, retry)
  assert.equal(remembered.first.id, first.first.id)
  assert.equal(remembered.first.game.players.filter(p => !p.bot).length, 1)
  assert.notEqual(remembered.first.resumeToken, dropped.first.resumeToken)
  remembered.send({ type:'resumeAck' })
  remembered.send({ type:'ping', t:125 })
  await remembered.receive(msg => msg.type === 'pong')
  const replay = await open(host, retry)
  assert.equal(replay.first.type, 'error')
  const fresh = await open(host, { resumeToken: remembered.first.resumeToken })
  assert.equal(fresh.first.id, first.first.id)
  assert.equal(fresh.first.game.awaitPartner, true)
})

test('site calls stay on the caller’s team and stale or invalid requests cannot overwrite them', async t => {
  const host = await hostFor(t)
  const first = await open(host, { name:'Robin', map:'storm', team:'a' })
  const second = await open(host, { name:'Pax', map:'storm', team:'a' })
  const other = await open(host, { name:'Echo', map:'storm', team:'b' })
  const round = first.first.game.round
  first.send({ type:'call', site:'A', round })
  const called = await second.receive(m => m.game?.call?.site === 'A' || m.type === 'error')
  assert.equal(called.game.call.by, 'Robin')
  assert.equal(called.game.calls, undefined)
  const privateView = await other.receive(m => m.type === 'state')
  assert.equal(privateView.game.call, null)
  assert.equal(privateView.game.calls, undefined)
  other.send({ type:'call', site:'B', round })
  const reply = await other.receive(m => m.game?.call?.site === 'B')
  assert.equal(reply.game.call.by, 'Echo')
  for (const request of [{ site:'C', round }, { site:'B', round:round-1 }, {site:'B',round}]) {
    second.send({ type:'call', ...request })
  }
  assert.equal((await first.receive(m => m.type === 'state')).game.call.site, 'A')
})

test('LAN match setup is host-only, preserves choices and releases every active and reserved seat', async t => {
  const host = await hostFor(t)
  const robin = await open(host,{ name:'Robin',team:'a',map:'storm',level:6 })
  assert.equal(robin.first.game.host,true)
  const pax = await open(host,{ name:'Pax',team:'b',map:'storm' })
  assert.equal(pax.first.game.host,false)
  pax.send({ type:'matchSetup' })
  pax.send({ type:'ping',t:777 })
  await pax.receive(msg => msg.type === 'pong')
  const old = await open(host,{ name:'Chalk',team:'b',map:'storm' })
  old.ws.terminate()
  await once(old.ws,'close')
  robin.send({ type:'matchSetup' })
  const own = await robin.receive(msg => msg.type === 'lobby')
  const other = await pax.receive(msg => msg.type === 'lobby')
  assert.deepEqual([own.host,own.team,own.level],[true,'a',6])
  assert.deepEqual([other.host,other.team,other.level],[false,'b',6])
  for (const former of [robin,pax,old]) {
    const stale = await open(host,{map:'storm',resumeToken:former.first.resumeToken})
    assert.equal(stale.first.type,'error')
  }
  const next = await open(host,{name:'Robin',team:'b',map:'ridge',level:2})
  assert.equal(next.first.game.host,true)
  assert.equal(next.first.game.map,'ridge')
  assert.equal(next.first.game.level,2)
  assert.equal(next.first.game.players.find(p => p.id === next.first.id).team,'b')
})

test('host privileges survive a short disconnect and pass to the next player on explicit leave', async t => {
  const host = await hostFor(t)
  const leader = await open(host)
  const partner = await open(host)
  leader.ws.terminate()
  await once(leader.ws,'close')
  assert.equal((await partner.receive(m => m.type === 'state')).game.host,false)
  const back = await open(host, { resumeToken:leader.first.resumeToken })
  assert.equal(back.first.game.host,true)
  back.send({ type:'leave' })
  await partner.receive(m => m.type === 'state' && m.game.host)
})
