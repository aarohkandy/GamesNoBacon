import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step } from '../shared/game.js'
import { matchOptions, newSave, MATCHES, FAIR_UP_TO } from '../shared/campaign.js'

// A night live, everyone out but the man in the seat and one company bot `d` metres ahead of him.
// He stands still, watching it, and never fires.
function facing(night, seed, d = 8) {
  const options = matchOptions({ ...newSave(), match: night })
  const g = createGame({ ...options, seed })
  const man = joinGame(g, { team: options.team, name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  const guard = g.players.find(p => p.team === g.foeTeam)
  for (const p of g.players) if (p !== man && p !== guard) p.alive = false, p.hp = 0
  Object.assign(man, { x: 0, z: 14, yaw: 0, pitch: 0 })
  Object.assign(guard, { x: 0, z: 14 - d, yaw: Math.PI, pitch: 0 })
  g.visit = null
  return { g, man, guard }
}
function run({ g, man, guard }, d) {
  const shots = [], from = g.eventId
  let first = null, dead = null, last = from
  for (let i = 0; i < 60 * 12 && dead == null && g.phase === 'live'; i++) {
    step(g, new Map(), 1 / 60)
    // Both stay where they were put.
    Object.assign(man, { x: 0, z: 14, vx: 0, vz: 0 })
    Object.assign(guard, { x: 0, z: 14 - d, vx: 0, vz: 0 })
    for (const e of g.events) if (e.n > last && e.type === 'shot' && e.id === guard.id) shots.push(e)
    last = g.eventId
    if (first == null && man.hp < 100) first = g.time
    if (!man.alive) dead = g.time
  }
  return { shots, first, dead }
}

test('every story night is Easy or Medium', () => {
  assert.ok(MATCHES.every(m => m.level <= FAIR_UP_TO))
})

test('the first burst at a man nobody has hit goes past him', () => {
  let seen = 0
  for (let night = 0; night < MATCHES.length; night++) {
    for (let seed = 1; seed <= 4; seed++) {
      const { shots } = run(facing(night, seed), 8)
      if (!shots.length) continue
      seen++
      assert.equal(shots[0].hit, null, 'night ' + night + ' seed ' + seed)
      assert.ok(Math.hypot(shots[0].tx - 0, shots[0].tz - 14) > .7, 'wide of him')
    }
  }
  assert.ok(seen >= 12, 'guards fired: ' + seen)
})

test('beyond 6 m, first hit to death takes at least a second and a half', () => {
  let deaths = 0
  for (let night = 0; night < MATCHES.length; night++) {
    for (let seed = 1; seed <= 8; seed++) {
      const { first, dead } = run(facing(night, seed, 9), 9)
      if (dead == null) continue
      deaths++
      assert.ok(dead - first >= 1.5, 'night ' + night + ' seed ' + seed + ': ' + (dead - first))
    }
  }
  assert.ok(deaths > 20, 'he fell: ' + deaths)
})

test('a comrade in the man\'s line of view steps 1.6 m out of it', () => {
  const options = matchOptions({ ...newSave(), match: 1 })
  const g = createGame({ ...options, seed: 2 })
  const man = joinGame(g, { team: options.team, name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  const mate = g.players.find(p => p !== man && p.team === man.team)
  // One foe stays, far off, or the round is over.
  const foe = g.players.find(p => p.team === g.foeTeam)
  for (const p of g.players) if (p !== man && p !== mate && p !== foe) p.alive = false, p.hp = 0
  Object.assign(man, { x: 0, z: 14, yaw: 0 })
  Object.assign(mate, { x: .1, z: 11 })
  let clear = false
  for (let i = 0; i < 90 && !clear; i++) {
    step(g, new Map(), 1 / 60)
    Object.assign(man, { x: 0, z: 14, yaw: 0, hp: 100, alive: true })
    clear = Math.abs(mate.x - man.x) >= 1.55 || man.z - mate.z > 7 || man.z - mate.z < -.3
  }
  assert.ok(clear, 'mate at ' + mate.x.toFixed(2) + ', ' + mate.z.toFixed(2))
})
