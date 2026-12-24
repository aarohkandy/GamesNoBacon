// A dead player goes on as a living team-mate, and the watching camera never looks at a wall.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buy, canTake, createGame, joinGame, leaveGame, step, takeOver } from '../shared/game.js'
import { newSave, matchOptions } from '../shared/campaign.js'
import { sites } from '../shared/arena.js'
import { GEAR } from '../shared/gear.js'
import { queueInput, snapshot } from '../server/host.js'
import { bestMate, seesEnemy, wallShare, watchEye } from '../client/watch.js'

const die = p => Object.assign(p, { alive: false, hp: 0, deaths: p.deaths + 1 })
function live(options = {}, team = 'a') {
  const g = createGame({ seed: 91, ...options }), me = joinGame(g, { team, name: 'Seat' })
  g.remaining = 0
  step(g)
  assert.equal(g.phase, 'live')
  return { g, me }
}
const mates = (g, me) => g.players.filter(p => p.team === me.team && p !== me)
const press = (me, extra) => new Map([[me.id, { forward: 0, strafe: 0, yaw: me.yaw, pitch: 0, ...extra }]])

for (const team of ['a', 'b']) test(`side ${team}: E puts the player into the bot's body; money and score stay the player's`, () => {
  const { g, me } = live({}, team)
  const bot = mates(g, me)[1]
  Object.assign(bot, { hp: 41, armor: 12, ammo: 3, reserve: 7, x: bot.x + .5, yaw: 1.2, kills: 9, money: 50 })
  Object.assign(me, { money: 1234, kills: 2 })
  die(me)
  const body = { x: bot.x, z: bot.z, yaw: bot.yaw, gun: bot.gun, name: bot.name }
  assert.equal(takeOver(g, me, bot.id), true)
  // His wounds and spares are the body's; he is never handed less than 70 health or an empty gun.
  assert.deepEqual([me.alive, me.hp, me.armor, me.ammo, me.reserve], [true, 70, 12, GEAR[me.gun].mag, 7])
  assert.deepEqual({ x: me.x, z: me.z, yaw: me.yaw, gun: me.gun, name: me.as }, body)
  assert.deepEqual([me.name, me.money, me.kills, me.deaths], ['Seat', 1234, 2, 1])
  assert.deepEqual([bot.alive, bot.taken, bot.kills], [false, true, 9])
  assert.equal(g.players.filter(p => p.team === team && p.alive).length, 4)
  const state = snapshot(g, 0, me)
  assert.equal(state.players.find(p => p.id === me.id).as, body.name)
  assert.equal(state.players.find(p => p.id === bot.id).taken, true)
  // Again and again, while a team-mate lives.
  for (const next of mates(g, me).filter(p => p.alive)) {
    die(me)
    assert.equal(takeOver(g, me, next.id), true)
  }
  die(me)
  for (const p of mates(g, me)) assert.equal(takeOver(g, me, p.id), false)
})

test('not the other side, not the dead, not while alive, not outside a live round', () => {
  const { g, me } = live()
  const [mate] = mates(g, me), foe = g.players.find(p => p.team !== me.team)
  assert.equal(takeOver(g, me, mate.id), false)
  die(me)
  assert.equal(takeOver(g, me, foe.id), false)
  assert.equal(takeOver(g, me, 999), false)
  for (const p of mates(g, me)) die(p)
  assert.equal(takeOver(g, me, mate.id), false)
  Object.assign(mate, { alive: true, hp: 50 })
  g.phase = 'end'
  assert.equal(takeOver(g, me, mate.id), false)
})

test('a man with his hands on the wire is not for taking, and loses nothing', () => {
  const { g, me } = live()
  const [mate] = mates(g, me)
  die(me)
  mate.interact = .5
  assert.equal(canTake(me, mate), false)
  assert.equal(takeOver(g, me, mate.id), false)
  assert.equal(mate.interact, .5)
})

test('the key that took him starts no hold until it is pressed again', () => {
  const { g, me } = live()
  const [mate] = mates(g, me)
  Object.assign(mate, { x: sites[0].x, y: 0, z: sites[0].z, vx: 0, vz: 0, grounded: true })
  die(me)
  assert.ok(takeOver(g, me, mate.id))
  for (let i = 0; i < 30; i++) step(g, press(me, { interact: true }))
  assert.equal(me.interact, 0)
  step(g, press(me, {}))
  for (let i = 0; i < 30; i++) step(g, press(me, { interact: true }))
  assert.ok(me.interact > 0)
})

test('the host drops what was aimed from the old body, and leaving or a new round stays whole', () => {
  const { g, me } = live({ mode: 'lan' })
  const [mate] = mates(g, me), room = { game: g, inputs: new Map() }
  die(me)
  assert.ok(takeOver(g, me, mate.id))
  assert.equal(queueInput(room, me, { yaw: 3, life: 0, round: g.round }), false)
  assert.equal(queueInput(room, me, { yaw: 3, life: 1, round: g.round }), true)
  g.phase = 'end'
  g.remaining = 0
  step(g)
  assert.ok(g.players.every(p => p.alive && !p.as && !p.taken))
  assert.equal(new Set(g.players.map(p => p.name)).size, 10)
  buy(g, me, 'armor')
  leaveGame(g, me.id)
  assert.equal(g.players.filter(p => p.bot).length, 10)
  assert.equal(new Set(g.players.map(p => p.name)).size, 10)
})

test('all seven nights go on after he takes over a comrade, the named one too', () => {
  for (let match = 0; match < 7; match++) {
    const options = matchOptions({ ...newSave(), match })
    const { g, me } = live(options, options.foeTeam === 'a' ? 'b' : 'a')
    const mate = mates(g, me).find(p => p.mate) ?? mates(g, me)[0]
    die(me)
    assert.ok(takeOver(g, me, mate.id), 'night ' + match)
    for (let i = 0; i < 1800 && g.phase === 'live'; i++) step(g)
  }
})

test('the watching eye opens on the man who sees an enemy and never on a wall', () => {
  const { g, me } = live()
  die(me)
  const [first, second] = mates(g, me)
  // Somewhere with a wall: turn a man until it fills his picture.
  const walled = []
  for (let x = -20; x <= 20 && !walled.length; x += 2) for (let z = -20; z <= 20 && !walled.length; z += 2) {
    for (let yaw = 0; yaw < 6.3; yaw += .2) {
      const p = { ...first, x, y: 0, z, yaw, id: 500 }
      if (wallShare(p) > .5 && [1.4, -1.4, Math.PI].some(t => wallShare(p, yaw + t) <= .4)) { walled.push(p); break }
    }
  }
  assert.equal(walled.length, 1)
  assert.ok(wallShare(watchEye(walled[0], 0)) <= .4)
  const foe = g.players.find(p => p.team !== me.team)
  for (const p of g.players) if (p.team !== me.team && p !== foe) die(p)
  Object.assign(foe, { x: second.x - Math.sin(second.yaw) * 2, z: second.z - Math.cos(second.yaw) * 2, y: second.y })
  assert.ok(seesEnemy(second, g.players))
  assert.equal(seesEnemy(bestMate(me, g.players), g.players), true)
})
