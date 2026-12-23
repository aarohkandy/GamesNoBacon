import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, boxes, sites, spawns } from '../shared/arena.js'
import { clearPath, traceShot, visible } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { createGame, step } from '../shared/game.js'
import { movePlayer } from '../shared/physics.js'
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

// Where a man stands to shoot each tag on the other two maps, as an offset from it.
const FROM = { column: [4, 0], drift: [0, 4], net: [0, 8], bond: [0, 3] }
const match = map => {
  const g = createGame({ map })
  for (const p of g.players) p.bot = false
  g.phase = 'live'
  return g
}
function work(g, p, c) {
  const bitOf = 1 << CHANGES[g.map].indexOf(c)
  const { shoot, hold } = c.trigger
  if (hold) {
    Object.assign(p, { x: hold.x, y: 0, z: hold.z, vx: 0, vz: 0, grounded: true })
    for (let i = 0; i < hold.seconds * 60 + 5; i++) step(g, new Map([[p.id, { yaw: 0, pitch: 0, interact: true }]]))
    return
  }
  const [dx, dz] = FROM[c.id]
  Object.assign(p, { x: shoot.x + dx, y: 0, z: shoot.z + dz, vx: 0, vz: 0, grounded: true })
  const aim = { yaw: Math.atan2(dx, dz), pitch: Math.atan2(shoot.y - 1.55, Math.hypot(dx, dz)) }
  for (let i = 0; i < 12 && !(g.city.mask & bitOf); i++) {
    Object.assign(p, { cooldown: 0, bloom: 0, burst: 0, ammo: 14 })
    step(g, new Map([[p.id, { ...aim, fire: true, firePressed: true, seq: p.lastSeq + 1 }]]))
    step(g, new Map([[p.id, aim]]))
  }
}

test('every Cape and Frostline change fires, is the side\'s one for the round, and persists', () => {
  try {
    for (const map of ['cape', 'ridge']) {
      assert.equal(CHANGES[map].length, 3)
      for (const [i, c] of CHANGES[map].entries()) {
        const g = match(map)
        work(g, g.players[0], c)
        assert.equal(g.city.mask, 1 << i, c.id)
        assert.deepEqual(g.ledger.map(e => e.change), [c.id])
        work(g, g.players[0], CHANGES[map][(i + 1) % 3])
        assert.equal(g.city.mask, 1 << i, 'one change a side a round')
        g.remaining = .01
        wait(g, 6)
        assert.deepEqual([g.round, g.city.mask, g.city.pending], [2, 1 << i, 0], c.id)
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('with every change on, spawns are clear and both sides can still reach both sites', () => {
  try {
    for (const map of ['cape', 'ridge', 'storm']) {
      for (const shift of map === 'storm' ? [0, 12] : [0]) {
        activateMap(map, shift, (1 << CHANGES[map].length) - 1)
        for (const from of [...spawns.a, ...spawns.b]) {
          assert.ok(clearPath(from.x, from.z, from.x, from.z, .38), `${map} spawn ${from.x},${from.z} is blocked`)
          for (const site of sites) assert.ok(botRoute(from, site).length, `${map}: no way from ${from.x},${from.z} to ${site.id}`)
        }
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('the net and the snow crush, the shutter waits for a man, the bonded store opens through', () => {
  try {
    for (const [map, id] of [['cape', 'net'], ['ridge', 'drift']]) {
      const g = match(map), c = CHANGES[map].find(o => o.id === id)
      Object.assign(g.players[5], { x: c.boxes[0].x + 1, z: c.boxes[0].z })
      work(g, g.players[0], c)
      wait(g, 1)
      assert.equal(g.players[5].alive, false, id)
    }
    const g = match('ridge'), man = g.players[5]
    Object.assign(man, { x: 20.7, z: -.1 })
    work(g, g.players[0], CHANGES.ridge[0])
    wait(g, 3)
    assert.equal(man.hp, 100)
    assert.ok(g.city.pending, 'the shutter hangs over him')
    assert.ok(clearPath(20.7, 2, 20.7, -2, .36))
    Object.assign(man, { x: 0, z: 30 })
    wait(g, .1)
    assert.equal(g.city.pending, 0)
    assert.equal(clearPath(20.7, 2, 20.7, -2, .36), false)

    const store = match('cape')
    assert.equal(clearPath(-22.2, 6, -22.2, -4, .38), false)
    work(store, store.players[0], CHANGES.cape[2])
    wait(store, 12.1)
    assert.equal(clearPath(-22.2, 6, -22.2, -4, .38), true)
  } finally {
    activateMap('cape')
  }
})

test('ice takes two thirds of the grip, only where it has spread', () => {
  try {
    const speed = (mask, x, z) => {
      activateMap('ridge', 0, mask)
      const p = { x, y: 0, z, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true }
      movePlayer(p, { forward: 1, strafe: 0, yaw: 0 }, 1 / 60)
      return Math.hypot(p.vx, p.vz)
    }
    const dry = speed(0, -2, -6)
    assert.ok(Math.abs(speed(2, -2, -6) / dry - .3) < 1e-6)
    assert.equal(speed(2, -3, 29), dry)
  } finally {
    activateMap('cape')
  }
})
