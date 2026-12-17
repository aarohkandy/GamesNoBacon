import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../shared/game.js'
import { snapshot } from '../server/host.js'

function scene() {
  const g = createGame({ mode: 'lan', map: 'storm' })
  g.phase = 'live'
  const [owner, first, second, , , opponent] = g.players
  for (const p of g.players) p.alive = p === owner || p === opponent
  Object.assign(owner, { x: -11.8, z: 15.7, yaw: 0 })
  Object.assign(opponent, { x: -3.25, z: 8.12, vx: 4.5, vz: 0 })
  g.events = []
  const shot = {
    n: 2, time: 0, type: 'shot', id: opponent.id, gun: 'gust', team: 'b',
    x: opponent.x, y: 1.55, z: opponent.z, tx: opponent.x, ty: 1.55, tz: 11.4,
    hit: null, head: false, kill: false
  }
  return { g, owner, first, second, opponent, shot }
}

test('occluded LAN sounds never identify a shooter or operator', () => {
  const { g, owner, opponent, shot } = scene()
  g.tram = { moving: true, activatedBy: opponent.id, shift: 0.02, transition: 0.022 }
  g.events = [shot, ...['tram', 'link', 'unlink', 'reload', 'swap'].map((type, i) => ({
    n: 3 + i, time: 0, type, site: 'A', id: opponent.id
  }))]
  const result = snapshot(g, 0, owner)
  assert.ok(result.players.find(p => p.id === opponent.id).hidden)
  assert.equal(result.tram.activatedBy, 0, 'Preserve a used switch without an operator ID')
  assert.equal(g.tram.activatedBy, opponent.id, 'Do not mutate simulation state')
  assert.deepEqual(result.events.map(e => e.type), ['distantShot', 'tram', 'link', 'unlink'])
  for (const event of result.events) {
    for (const key of ['id', 'team', 'x', 'y', 'z', 'tx', 'ty', 'tz', 'hit', 'kill', 'head']) {
      assert.ok(!(key in event), 'Unexpected ' + key + ' in ' + event.type)
    }
  }
  assert.equal(result.events[0].gun, 'gust')
  assert.equal(result.events[0].distance, 8)
  assert.equal(snapshot(g, 0, opponent).tram.activatedBy, opponent.id)
  g.events = [{ ...shot, hit: owner.id, kill: true, head: true }]
  const hurt = snapshot(g, 0, owner).events[0]
  assert.equal(hurt.hit, owner.id)
  assert.equal(hurt.kill, true)
  assert.ok(!('id' in hurt) && !('head' in hurt))
})

function listen(g, owner, watched = undefined) {
  const heard = []
  for (let i = 0; i <= 30; ++i) {
    g.time += 1 / 30
    heard.push(...snapshot(g, 0, owner, watched).events)
  }
  return heard
}

test('only nearby occluded runners emit anonymous footfalls at a running cadence', () => {
  const { g, owner } = scene()
  const steps = listen(g, owner)
  assert.equal(steps.length, 2)
  for (const footfall of steps) {
    assert.deepEqual(footfall, { type: 'distantStep', distance: 8, bearing: -Math.PI / 4 })
  }
  assert.deepEqual(g.events, [], 'Footfalls should not enter global event history')
  for (const override of [{ crouch: true }, { walk: true }, { grounded: false }, { alive: false },
    { vx: 0 }, { x: 34 }, { x: owner.x + 1.2, z: owner.z }]) {
    const { g, owner: viewer, opponent: source } = scene()
    Object.assign(source, override)
    assert.deepEqual(listen(g, viewer), [], 'Unexpected sound with ' + JSON.stringify(override))
  }
  g.mode = 'solo'
  assert.deepEqual(listen(g, owner), [])
})

test('coarse footsteps and shots originate relative to the chosen living teammate only', () => {
  const { g, owner, first, second, opponent, shot } = scene()
  owner.alive = false
  Object.assign(first, { alive: true, x: 7.05, z: 20.45, yaw: 0 })
  Object.assign(second, { alive: true, x: -22.85, z: 14.4, yaw: 0 })
  g.events = [shot]
  const heard = id => snapshot(g, 0, owner, id).events[0]
  assert.equal(heard(first.id).bearing, Math.PI / 4)
  assert.equal(heard(second.id).bearing, -Math.PI / 2)
  assert.equal(heard(second.id).distance, 24)
  assert.deepEqual(heard(opponent.id), heard(first.id))
  assert.deepEqual(heard(9999), heard(first.id))
  g.events = []
  const steps = listen(g, owner, second.id)
  assert.equal(steps.length, 2)
  assert.ok(steps.every(e => e.bearing === -Math.PI / 2 && e.distance === 24))
  second.alive = false
  g.events = [shot]
  assert.deepEqual(heard(second.id), heard(first.id))
})

test('simultaneous listeners hear the same cadence without new global events', () => {
  const { g, owner, first, shot } = scene()
  Object.assign(first, { alive: true, x: 7.05, z: 20.45, yaw: 0 })
  g.events = [shot]
  g.awaitPartner = true
  const opening = snapshot(g, 2, owner)
  assert.equal(opening.awaitPartner, true)
  g.awaitPartner = false
  let count = 0
  for (let i = 0; i < 30; ++i) {
    g.time += 1 / 30
    const a = snapshot(g, 2, owner, first.id)
    const b = snapshot(g, 2, first)
    assert.equal(a.awaitPartner, false)
    assert.equal(a.events.length, b.events.length)
    if (a.events.length) {
      ++count
      assert.equal(a.events[0].bearing, -Math.PI / 4, 'A living owner cannot listen from another player')
      assert.equal(b.events[0].bearing, Math.PI / 4)
    }
  }
  assert.equal(count, 2)
  assert.deepEqual(g.events, [shot])
})
