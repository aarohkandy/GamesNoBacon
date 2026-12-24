import test from 'node:test'
import assert from 'node:assert/strict'
import { botInput, botIdle } from '../shared/bots.js'
import { createGame, step } from '../shared/game.js'
import { sites, activateMap } from '../shared/arena.js'
import { visible } from '../shared/physics.js'

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// A planted wire at site A with the named numbers of attackers and defenders left.
function planted(attackers, defenders, map = 'cape') {
  const g = createGame({ seed: 5, map, level: 7 })
  g.phase = 'live'
  g.remaining = 35
  activateMap(map)
  const site = sites[0]
  g.device = { x: site.x, z: site.z, site: 'A', remaining: 35, total: 35 }
  for (const p of g.players) p.alive = p.index < (p.team === 'a' ? attackers : defenders)
  return g
}

// Run the bots with the attackers unable to shoot, and see where the defence goes.
function watch(g, seconds, each) {
  for (let i = 0; i < seconds * 60 && g.phase === 'live'; i++) {
    for (const p of g.players) if (p.team === 'a') p.ammo = p.reserve = 0
    step(g, new Map(), 1 / 60)
    each?.()
  }
}

test('a lone defender against three keeps his gun and gets out of sight of the wire', () => {
  const g = planted(4, 1)
  for (const p of g.players) if (p.team === 'a') p.alive = false, p.hp = 0
  for (const [i, p] of g.players.filter(p => p.team === 'a').slice(0, 4).entries()) Object.assign(p, { alive: true, hp: 100, x: 30, z: 30 - i })
  const b = g.players.find(p => p.team === 'b' && p.alive)
  watch(g, 20)
  assert.ok(dist(b, g.device) > 14, 'got away from the wire: ' + dist(b, g.device).toFixed(1))
  assert.equal(visible(g.device.x, g.device.z, b.x, b.z), false)
  assert.equal(b.interact, 0)
})

test('an even retake forms up short of the wire and goes in together', () => {
  const g = planted(3, 3)
  // The attackers wait far off so nobody is shot; the defence starts scattered.
  for (const [i, p] of g.players.filter(p => p.team === 'a' && p.alive).entries()) Object.assign(p, { x: 33, z: 30 - i })
  const defenders = g.players.filter(p => p.team === 'b' && p.alive)
  Object.assign(defenders[0], { x: -8, z: -23 })
  Object.assign(defenders[1], { x: 0, z: -29 })
  Object.assign(defenders[2], { x: 24, z: -12 })
  const arrived = new Map()
  watch(g, 26, () => {
    for (const p of defenders) if (!arrived.has(p) && dist(p, g.device) < 8) arrived.set(p, g.time)
  })
  assert.equal(arrived.size, 3, 'all of them came')
  const times = [...arrived.values()]
  assert.ok(Math.max(...times) - Math.min(...times) < 5, 'within a few seconds of each other: ' + times.map(t => t.toFixed(1)))
})

test('a goal that is on fire does not leave a man standing where he was', () => {
  const g = createGame({ seed: 3, map: 'storm', level: 6 })
  g.phase = 'live'
  g.remaining = 90
  // The chandlery, burning: the west lane's way in runs through the heat.
  g.city.mask |= 2
  g.city.pending |= 2
  g.city.due.push({ i: 1, at: 1000, by: null })
  const p = g.players[0]
  for (const q of g.players) if (q !== p) q.alive = false
  g.players[5].alive = true
  Object.assign(g.players[5], { x: 34, z: -34, ammo: 0, reserve: 0 })
  let at = { x: p.x, z: p.z }, since = 0, worst = 0
  for (let i = 0; i < 60 * 40; i++) {
    botInput(g, p, 1 / 60)
    step(g, new Map(), 1 / 60)
    if (p.interact > 0 || !botIdle(g, p) || dist(p, at) > .6) {
      at = { x: p.x, z: p.z }
      since = i
    } else worst = Math.max(worst, (i - since) / 60)
  }
  assert.ok(worst <= 5, 'stood ' + worst.toFixed(1) + ' s')
})

test('the company answers the man in the seat round by round, in Strike Night only', () => {
  const night = createGame({ seed: 1, foeTeam: 'b', foeLevel: 4 })
  const quick = createGame({ seed: 1, level: 4 })
  for (const g of [night, quick]) {
    g.players[0].bot = false
    g.players[0].kills = 3
    for (const p of g.players) if (p.team === 'b') p.alive = false
    g.phase = 'live'
    step(g)
    g.remaining = 0
    step(g)
    assert.equal(g.round, 2)
  }
  assert.ok(night.foeLevel > 4, 'harder for a man who is winning: ' + night.foeLevel)
  assert.equal(quick.foeLevel, 4)
  // Mercy is only for a man who took part in the round his side lost.
  const before = night.foeLevel
  Object.assign(night, { phase: 'end', remaining: 0, score: { a: 0, b: 2 }, winner: 'b' })
  Object.assign(night.players[0], { kills: 0, acted: false })
  step(night)
  assert.equal(night.foeLevel, before, 'no easier for a man who sat out')
  Object.assign(night, { phase: 'end', remaining: 0, score: { a: 0, b: 2 }, winner: 'b' })
  night.players[0].acted = true
  step(night)
  assert.ok(night.foeLevel < 4, 'easier for a man who is losing: ' + night.foeLevel)
})
