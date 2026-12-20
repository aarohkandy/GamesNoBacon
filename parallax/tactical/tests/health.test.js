import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, buy, step, RULES } from '../shared/game.js'
import { GEAR } from '../shared/gear.js'
import { takeHit } from '../shared/health.js'
import { snapshot } from '../server/host.js'

function lane(weapon, armor = false, mode = 'solo') {
  const game = createGame({ mode })
  const [shooter, target] = [game.players[0], game.players[5]]
  game.players = [shooter, target]
  if (weapon !== 'pulse') assert.ok(buy(game, shooter, weapon))
  if (armor) assert.ok(buy(game, target, 'armor'))
  Object.assign(shooter, { bot: false, x: 0, z: 29, cooldown: 0 })
  Object.assign(target, { bot: false, x: 0, z: 25 })
  game.phase = 'live'
  function fire(pitch = 0) {
    step(game, new Map([[shooter.id, { fire: true, aim: true, yaw: 0, pitch }]]))
    const shot = game.events.findLast(e => e.type === 'shot' && e.time === game.time)
    assert.equal(shot.hit, target.id)
    return shot
  }
  return { game, shooter, target, fire }
}

test('every weapon needs at least four hits from full health including headshots without armor', () => {
  for (const gun of Object.keys(GEAR)) {
    for (const armor of [false, true]) {
      for (const head of [true, false]) {
        const { target, shooter, fire } = lane(gun, armor)
        assert.equal(target.hp, 200)
        const shot = fire(head ? 0 : -.14)
        assert.equal(shot.head, head)
        assert.equal(shot.kill, false)
        assert.ok(target.hp >= 150 && target.hp < 200, gun)
        assert.equal(shooter.ammo, GEAR[gun].mag - 1)
        for (const bot of [true, false]) {
          const victim = { bot, hp: 200, armor: armor ? 100 : 0, hitsTaken: 0 }
          for (let i = 0; i < 3; i++) takeHit(victim, GEAR[gun].damage, head, i)
          assert.ok(victim.hp > 0)
        }
      }
    }
  }
})

test('the strongest headshots still score a kill and recap after four hits in solo and LAN', () => {
  for (const mode of ['solo', 'lan']) {
    const { game, target, shooter, fire } = lane('prism', false, mode)
    for (const hp of [150, 100, 50, 0]) {
      const shot = fire()
      assert.equal(shot.head, true)
      assert.equal(shot.kill, hp === 0)
      assert.equal(target.hp, hp)
      if (hp) for (let tick = 0; tick < 50; tick++) step(game, new Map())
    }
    assert.equal(shooter.kills, 1)
    const me = snapshot(game, 0, target).players.find(p => p.id === target.id)
    assert.deepEqual([me.hitsTaken, me.killBy, me.killGun], [4, shooter.name, 'prism'])
  }
})

test('even five simultaneous hits per tick leave a human 1.5 seconds to react', () => {
  const { target } = lane('prism')
  for (let t = 0; t <= 90; t++) {
    for (let hit = 0; hit < 5; hit++) takeHit(target, 10000, true, t / 60)
    if (t === 0) assert.equal(target.hp, 150)
    if (t < 90) assert.ok(target.hp > 0)
  }
  assert.equal(target.hp, 0)
})

test('healing starts after five quiet seconds, resets on damage and restores the reaction window', () => {
  const { game, target, fire } = lane('prism')
  const advance = ticks => { for (let n = 0; n < ticks; n++) step(game, new Map()) }
  fire()
  advance(300)
  assert.equal(target.hp, 150)
  advance(60)
  assert.equal(target.hp, 175)
  fire()
  advance(300)
  assert.equal(target.hp, 125)
  advance(180)
  assert.equal(target.hp, RULES.maxHealth)
  assert.equal(target.hitsTaken, 0)
  assert.deepEqual(target.attackers, {})
  fire()
  takeHit(target, 100, true, game.time)
  assert.equal(target.hp, 150)
})

test('armor still absorbs part of a full hit and cannot prevent a finish at one HP', () => {
  const { target, fire } = lane('prism', true)
  fire()
  assert.equal(target.hp, 164)
  assert.equal(target.armor, 86)
  target.hp = 1
  takeHit(target, 42, false, 3)
  assert.equal(target.hp, 0)
})

test('five simultaneous Prism headshots share a single damage limit in the host simulation', () => {
  const game = createGame({ mode: 'lan' })
  const squad = game.players.slice(0, 5)
  const target = game.players[5]
  game.players = [...squad, target]
  Object.assign(target, { bot: false, x: 0, z: 25 })
  const inputs = new Map()
  for (const [index, shooter] of squad.entries()) {
    assert.ok(buy(game, shooter, 'prism'))
    Object.assign(shooter, { bot: false, x: index - 2, z: 29, cooldown: 0 })
    inputs.set(shooter.id, { fire: true, aim: true, yaw: Math.atan2(shooter.x, 4), pitch: 0 })
  }
  game.phase = 'live'
  step(game, inputs)
  const hits = game.events.filter(e => e.type === 'shot' && e.hit === target.id && e.head)
  assert.equal(hits.length, 5)
  assert.equal(target.hp, 150)
  assert.equal(target.deaths, 0)
})

test('each larger magazine can fire to empty and reload from its expanded reserve', () => {
  for (const [id, mag, reserve] of [
    ['pulse', 24, 120], ['gust', 48, 192], ['vector', 40, 160], ['prism', 12, 60]
  ]) {
    const { game, shooter } = lane(id)
    assert.deepEqual([shooter.ammo, shooter.reserve], [mag, reserve])
    const command = { yaw: Math.PI, pitch: 0, fire: false }
    const inputs = new Map([[shooter.id, command]])
    // Hold automatic fire and tap single-shot weapons when their cooldown ends.
    for (let tick = 0; tick < 900 && shooter.ammo; tick++) {
      command.fire = GEAR[id].auto || shooter.cooldown <= 0
      step(game, inputs)
    }
    assert.equal(game.events.filter(e => e.type === 'shot').length, mag, id)
    assert.equal(shooter.ammo, 0)
    command.fire = false
    step(game, inputs)
    assert.ok(shooter.reload > 0)
    for (let tick = 0; tick < 150 && shooter.reload; tick++) step(game, inputs)
    assert.deepEqual([shooter.ammo, shooter.reserve], [mag, reserve - mag])
  }
})
