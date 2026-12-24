import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step } from '../shared/game.js'
import { matchOptions, newSave } from '../shared/campaign.js'
import { FLARE, WINCH, BOYS, deedView } from '../shared/night-rules.js'

// A story night, live, with the man in the seat.
function night(match, seed = 3) {
  const options = matchOptions({ ...newSave(), match })
  const g = createGame({ ...options, seed })
  const man = joinGame(g, { team: options.team, name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  return { g, man }
}
// Run `seconds` with the man's hands as given; `calm` keeps everyone from dying meanwhile.
function run(g, man, seconds, input = {}, calm = true) {
  for (let t = 0; t < seconds && g.phase === 'live'; t += 1 / 30) {
    if (calm) for (const p of g.players) if (p.alive) p.hp = Math.max(p.hp, 60), p.trigger = false, p.cooldown = 1
    step(g, new Map([[man.id, { yaw: man.yaw, pitch: 0, forward: 0, strafe: 0, ...input }]]), 1 / 30)
  }
}

test('a quick match has no rule', () => {
  const g = createGame({ map: 'storm', seed: 1 })
  assert.equal(g.deed, null)
  assert.equal(deedView(g, 'a'), undefined)
})

test('a flare shoots the man who runs and leaves the man who stands, and never kills', () => {
  for (const [forward, hurt] of [[1, true], [0, false]]) {
    const { g, man } = night(3)
    // Alone in the open, the others nowhere near.
    for (const p of g.players) if (p !== man) p.alive = p.team !== man.team
    for (const p of g.players) if (p.team !== man.team) Object.assign(p, { x: 30, z: 30 })
    Object.assign(man, { x: 0, z: 28, yaw: 0 })
    const tick = () => {
      for (const p of g.players) if (p !== man) p.cooldown = 1
      man.z = 8
      man.x = 0
      step(g, new Map([[man.id, { yaw: 0, pitch: 0, forward, strafe: 0 }]]), 1 / 30)
    }
    while (g.time - g.liveAt < FLARE.first + FLARE.lit) tick()
    assert.equal(man.hp < 100, hurt, 'forward ' + forward)
    assert.ok(man.hp >= FLARE.floor && man.alive)
  }
})

test('our men stand still under the flare', () => {
  const { g, man } = night(3)
  run(g, man, FLARE.first + 1)
  assert.equal(g.deed.phase, 'lit')
  const moving = g.players.filter(p => p.team === man.team && p.alive && p.bot && Math.hypot(p.vx, p.vz) > FLARE.speed)
  assert.equal(moving.length, 0, moving.map(p => p.name).join())
})

test('the balloon lights the avenue until its cable is cut at the winch', () => {
  const { g, man } = night(2)
  run(g, man, .2)
  assert.equal(g.city.lamps.lit, true)
  Object.assign(man, { x: WINCH.x, z: WINCH.z, y: 0 })
  run(g, man, .1)
  assert.equal(man.action, 'Cut the balloon cable')
  run(g, man, WINCH.seconds + .3, { interact: true })
  assert.ok(g.deed.cut != null, 'cut')
  assert.equal(g.city.lamps.lit, false)
  run(g, man, WINCH.period)
  assert.equal(g.city.lamps.lit, false)
  assert.equal(deedView(g, 'a').marks.length, 0)
})

test('a boy sent home walks, is out of the round and is not dead', () => {
  const { g, man } = night(5)
  const boy = g.players.find(p => p.id === g.deed.boys[0].id)
  run(g, man, 1)
  assert.deepEqual([boy.x, boy.z], BOYS.at[0], 'he waits')
  Object.assign(man, { x: boy.x, z: boy.z - 2, y: 0 })
  run(g, man, .1)
  assert.equal(man.action, 'Tell him to go home')
  run(g, man, BOYS.seconds + .2, { interact: true })
  assert.equal(g.deed.boys[0].state, 'going')
  run(g, man, BOYS.walk + .5)
  assert.equal(boy.alive, false)
  assert.equal(boy.deaths, 0)
  assert.equal(g.night.home, 1)
})

test('the whistle turns the boys nobody went to', () => {
  const { g, man } = night(5)
  // Nobody of ours goes either.
  for (const p of g.players) if (p.team === man.team && p !== man) p.alive = false
  run(g, man, BOYS.patience + 1)
  assert.ok(g.deed.boys.every(b => b.state === 'turned'))
  assert.equal(deedView(g, man.team).marks.length, 0)
})
