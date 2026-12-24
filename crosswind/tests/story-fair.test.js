import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step, inView, NIGHT } from '../shared/game.js'
import { matchOptions, newSave } from '../shared/campaign.js'
import { spawns } from '../shared/arena.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// Tuesday, live, with the man in the seat at his start.
function night(options = matchOptions({ ...newSave(), match: 1 })) {
  const g = createGame({ ...options, seed: 3 })
  const man = joinGame(g, { team: 'b', name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  return { g, man }
}
// Everyone else is out of it but one guard, set `d` metres in front of him.
function duel(g, man, d = 8) {
  const guard = g.players.find(p => p.team !== man.team)
  for (const p of g.players) if (p !== man && p !== guard) p.alive = false, p.hp = 0
  Object.assign(man, { x: 0, z: 14, yaw: 0, pitch: 0 })
  Object.assign(guard, { x: 0, z: 14 - d, yaw: Math.PI, pitch: 0, bot: false, id: 99 })
  return guard
}
let seq = 0
const pull = (g, man, guard, seconds) => {
  const shots = []
  for (let t = 0; t < seconds && man.alive; t += 1 / 60) {
    const before = g.eventId
    step(g, new Map([[guard.id, { yaw: guard.yaw, pitch: guard.pitch, forward: 0, strafe: 0, fire: true, firePressed: true, seq: ++seq }]]), 1 / 60)
    shots.push(...g.events.filter(e => e.n > before && e.type === 'shot'))
  }
  return shots
}

test('a guard he has not seen puts the first shot past him', () => {
  const { g, man } = night()
  const guard = duel(g, man)
  man.yaw = Math.PI   // his back to it
  const [first] = pull(g, man, guard, .1)
  assert.equal(first.hit, null)
  assert.equal(man.hp, 100)
  assert.ok(Math.abs(first.tx - man.x) > .8, 'wide of him')
})

test('a guard out of his view shouts first, and cannot hurt him for seven tenths of a second', () => {
  const { g, man } = night()
  const guard = duel(g, man)
  man.yaw = Math.PI
  const from = g.time, before = g.eventId
  let harmed = null
  for (let i = 0; i < 180 && harmed == null; i++) {
    pull(g, man, guard, 1 / 60)
    if (man.hp < 100) harmed = g.time
    if (i === 0) assert.ok(g.events.some(e => e.n > before && e.type === 'say' && e.shout && e.id === guard.id), 'he shouted')
  }
  assert.ok(harmed != null && harmed - from >= .7, 'hurt after ' + (harmed - from))
  // Turned on him long enough to have seen him, then shot at from there: no second warning.
  man.yaw = 0
  man.hp = 100
  for (let i = 0; i < 30; i++) step(g, new Map(), 1 / 60)
  assert.ok(g.time - g.fair.seen[guard.id] < .1)
})

test('a body shot never kills from full health, and death waits for the grace time', () => {
  const { g, man } = night()
  const guard = duel(g, man, 4)
  g.fair.seen[guard.id] = g.time
  Object.assign(guard, { gun: 'prism', ammo: 8, inventory: { prism: { ammo: 8, reserve: 8, bloom: 0 } }, primary: 'prism' })
  guard.pitch = -.15
  man.hp = 100
  man.armor = 0
  let first = null
  for (let i = 0; i < 600 && man.alive; i++) {
    pull(g, man, guard, 1 / 60)
    if (first == null && man.hp < 100) first = g.time
    guard.ammo = 8
  }
  assert.ok(first != null && !man.alive)
  assert.ok(g.time - first >= NIGHT.grace - 1 / 60, 'lasted ' + (g.time - first))
})

test('a long quiet brings an order that says where and why, and a party with it', () => {
  const { g, man } = night()
  // The company is held far up the street, behind him, and nobody can be worn down.
  const tick = () => {
    for (const p of g.players) p.hp = 100
    // Held, with their guns idle: a shot at him from behind would end the quiet the test is about.
    for (const p of g.players) if (p.team !== man.team) p.x = 0, p.z = -30, p.cooldown = 1
    step(g, new Map([[man.id, { yaw: Math.PI, pitch: 0, forward: 0, strafe: 0 }]]), 1 / 30)
  }
  man.yaw = Math.PI
  const start = g.time
  // Nothing comes for a seat nobody has stirred from.
  while (g.time - start < 12) tick()
  assert.equal(g.order, null)
  man.acted = true
  while (!g.order && g.time - start < 30) tick()
  assert.ok(g.order, 'an order came')
  assert.match(g.order.text, /^Three coming .+ from .+: .+Site [AB]$/)
  assert.equal(g.hunt.ids.length, NIGHT.party)
  assert.ok(g.events.some(e => e.type === 'say' && e.line === 'party'))
})

test('a story round opens with two of the company already out, unseen from our start', () => {
  const { g, man } = night()
  const out = g.players.filter(p => p.team !== man.team && distance(p, spawns[man.team][0]) < NIGHT.picket + 12)
  assert.ok(out.length >= 2, out.length + ' out')
})

test('a quick match has none of it', () => {
  const g = createGame({ seed: 3 })
  const man = joinGame(g, { team: 'b', name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  for (let i = 0; i < 1200 && g.phase === 'live'; i++) step(g, new Map(), 1 / 30)
  assert.equal(g.order, null)
  assert.equal(g.hunt, null)
  const guard = duel(g, man, 4)
  assert.ok(guard && inView(man, guard))
})
