import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, boxes, sites, spawns } from '../shared/arena.js'
import { clearPath, traceShot, visible } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { createGame, step } from '../shared/game.js'
import { startHost } from '../server/host.js'
import { once } from 'node:events'
import { WebSocket } from 'ws'

const bit = id => 1 << CHANGES.storm.findIndex(c => c.id === id)

test('the chandlery opens a passage, the crane load shuts Dock Lane, and each layout is built once', () => {
  try {
    const passage = () => clearPath(-13.9, 9.5, -13.9, 3, .38)
    const lane = () => clearPath(23.2, 20, 23.2, 16.6, .38)
    activateMap('storm')
    const base = boxes
    assert.equal(passage(), false)
    assert.equal(lane(), true)
    activateMap('storm', 0, bit('chandlery') | bit('crane'))
    const both = boxes
    assert.equal(passage(), true)
    assert.equal(lane(), false)
    for (const s of [...spawns.a, ...spawns.b]) assert.ok(clearPath(s.x, s.z, s.x, s.z, .38))
    activateMap('storm')
    assert.equal(boxes, base)
    assert.equal(passage(), false)
    activateMap('storm', 0, bit('crane') | bit('chandlery'))
    assert.equal(boxes, both)
    activateMap('storm', 0, bit('hydrant') | 16)
    assert.equal(boxes, base, 'water and the tram bit add no walls')
  } finally {
    activateMap('cape')
  }
})

const live = options => {
  const g = createGame({ map: 'storm', ...options })
  for (const p of g.players) Object.assign(p, { bot: false, x: -30, z: 30 })
  g.phase = 'live'
  return g
}
// Stand south of a target and fire at it until it gives or the magazine is empty.
function shootAt(g, p, id, back = id === 'chandlery' ? 2 : 4, shots = 12) {
  const t = CHANGES.storm.find(c => c.id === id).trigger.shoot
  Object.assign(p, { x: t.x, y: 0, z: t.z + back, vx: 0, vz: 0, grounded: true, ammo: 14 })
  const aim = { yaw: 0, pitch: Math.atan2(t.y - 1.55, back) }
  for (let i = 0; i < shots && !(g.city.mask & bit(id)); i++) {
    Object.assign(p, { cooldown: 0, bloom: 0, ammo: 14 })
    step(g, new Map([[p.id, { ...aim, fire: true, firePressed: true, seq: p.lastSeq + 1 }]]))
    step(g, new Map([[p.id, aim]]))
  }
}
const wait = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) step(g) }

test('every Blackwater change fires from a shot, once a side a round, and stays for the match', () => {
  try {
    for (const c of CHANGES.storm) {
      const g = live()
      shootAt(g, g.players[0], c.id)
      assert.ok(g.city.mask & bit(c.id), c.id)
      assert.deepEqual(g.ledger.map(e => [e.round, e.change]), [[1, c.id]])
      const other = CHANGES.storm.find(o => o !== c)
      shootAt(g, g.players[0], other.id)
      assert.equal(g.city.mask, bit(c.id), 'one change a side a round')
      g.remaining = .01
      wait(g, 6)
      assert.equal(g.round, 2)
      assert.equal(g.city.mask, bit(c.id))
      assert.equal(g.city.pending, 0)
    }
  } finally {
    activateMap('cape')
  }
})

test('the chandlery burns before it opens, and a falling load kills whoever is under it', () => {
  try {
    const g = live()
    shootAt(g, g.players[0], 'chandlery')
    assert.equal(clearPath(-13.9, 9.5, -13.9, 3, .38), false)
    Object.assign(g.players[5], { x: -13.9, z: 9.4 })
    wait(g, 1)
    assert.ok(g.players[5].hp < 80, 'the fire bites')
    Object.assign(g.players[5], { x: -30, z: 30 })
    wait(g, 11.5)
    assert.equal(clearPath(-13.9, 9.5, -13.9, 3, .38), true)

    const trap = live()
    const [shooter, friend] = trap.players, foe = trap.players[5]
    Object.assign(friend, { x: 22, z: 17.9 })
    Object.assign(foe, { x: 24, z: 17.5 })
    shootAt(trap, shooter, 'crane', 8)
    assert.ok(friend.alive, 'the chain creaks first')
    wait(trap, 1)
    assert.equal(friend.alive, false)
    assert.equal(foe.alive, false)
    assert.equal(shooter.kills, 1, 'no credit for a friend')
    assert.deepEqual(trap.ledger[0].crushed, [friend.name, foe.name])
  } finally {
    activateMap('cape')
  }
})

test('a backlog of inputs does not throw the solo player out of their own game', async () => {
  const host = await startHost({ port: 0 })
  try {
    const ws = new WebSocket('ws://127.0.0.1:' + host.port + '/match')
    await once(ws, 'open')
    let kicked = false, ponged
    const done = new Promise(resolve => { ponged = resolve })
    ws.on('message', data => {
      const msg = JSON.parse(data.toString())
      if (msg.type === 'error') { kicked = true; ponged() }
      if (msg.type === 'pong') ponged()
    })
    ws.send(JSON.stringify({ type: 'join', mode: 'solo' }))
    for (let i = 0; i < 900; i++) ws.send(JSON.stringify({ type: 'input', seq: i }))
    ws.send(JSON.stringify({ type: 'ping', t: 1 }))
    await done
    ws.close()
    assert.equal(kicked, false)
  } finally {
    await host.close()
    activateMap('cape')
  }
})

test('no start opens on a wall: each looks a good way down a lane', () => {
  try {
    activateMap('storm')
    for (const s of [...spawns.a, ...spawns.b]) {
      const end = traceShot({ ...s, y: 0, pitch: 0 }, [])
      const reach = Math.hypot(end.x - s.x, end.z - s.z)
      assert.ok(reach >= 13.9, `${s.x},${s.z} sees only ${reach.toFixed(1)} m`)
    }
  } finally {
    activateMap('cape')
  }
})

test('neither start can see the other, tram standing or sent east, and both can still get out', () => {
  try {
    for (const shift of [0, 12]) {
      activateMap('storm', shift)
      for (const a of spawns.a) for (const b of spawns.b) {
        // Eyes and the top of a cap.
        for (const y of [1.55, 1.79]) assert.equal(visible(a.x, a.z, b.x, b.z, y, y), false, `${a.x},${a.z} sees ${b.x},${b.z}`)
      }
      for (const from of [...spawns.a, ...spawns.b]) for (const site of sites) {
        assert.ok(botRoute(from, site).length, `no way from ${from.x},${from.z} to ${site.id}`)
      }
    }
  } finally {
    activateMap('cape')
  }
})
