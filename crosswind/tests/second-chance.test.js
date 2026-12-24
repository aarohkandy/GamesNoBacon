// Nobody plays a short night with a pistol, and taking over a team-mate is a second chance.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buy, createGame, joinGame, step, takeOver } from '../shared/game.js'
import { newSave, matchOptions } from '../shared/campaign.js'
import { ARMOR_PRICE, GEAR } from '../shared/gear.js'
import { matchOptions as fromClient } from '../server/host.js'

const night = match => {
  const options = matchOptions({ ...newSave(), match })
  const g = createGame({ ...fromClient(options), map: options.map, seed: 7717 + match })
  return { g, me: joinGame(g, { team: options.team, name: 'Seat' }) }
}
const carbineOrBetter = p => GEAR[p.primary]?.price >= GEAR.vector.price && p.gun === p.primary && p.ammo > 0
const nextRound = g => {
  Object.assign(g, { phase: 'end', remaining: 0 })
  step(g)
}

test('from Tuesday both sides start every round with at least the Relief Carbine, after dying too', () => {
  for (let match = 1; match < 7; match++) {
    const { g, me } = night(match)
    assert.ok(g.players.every(carbineOrBetter), 'night ' + match + ' round 1')
    assert.ok(me.money >= ARMOR_PRICE && buy(g, me, 'armor'), 'night ' + match + ' waistcoat in round 1')
    for (const id of ['gust', 'coach']) assert.equal(buy(g, me, id), false, 'night ' + match + ' sells nothing below it')
    for (const p of g.players) Object.assign(p, { alive: false, hp: 0 })
    nextRound(g)
    assert.ok(g.players.every(carbineOrBetter), 'night ' + match + ' after dying')
  }
})

test('Monday may open with pistols and a quick match is as it was', () => {
  const monday = night(0)
  assert.equal(monday.me.primary, 'gust')
  assert.ok(monday.g.players.filter(p => p.bot).every(p => p.gun === 'pulse'))
  // A played round pays either side enough for a long gun in round 2.
  monday.g.remaining = 0
  step(monday.g)
  for (const p of monday.g.players) if (p.team === 'b') Object.assign(p, { alive: false, hp: 0 })
  step(monday.g)
  assert.equal(monday.g.phase, 'end')
  assert.ok(monday.g.players.every(p => p.money >= GEAR.gust.price), 'a long gun within reach in round 2')
  const quick = createGame({ seed: 3 }), me = joinGame(quick, { team: 'a', name: 'Seat' })
  assert.ok(quick.players.every(p => p.gun === 'pulse' && !p.primary))
  assert.ok(quick.gear.includes('gust') && quick.gear.includes('coach'))
  assert.equal(me.money, 800)
})

function live() {
  const g = createGame({ seed: 91 }), me = joinGame(g, { team: 'a', name: 'Seat' })
  g.remaining = 0
  step(g)
  return { g, me, mate: g.players.find(p => p.team === 'a' && p !== me) }
}

test('a man taken over has at least 70 health and a loaded gun', () => {
  const { g, me, mate } = live()
  Object.assign(me, { alive: false, hp: 0 })
  Object.assign(mate, { hp: 3, ammo: 0, reserve: 0, reload: 1 })
  assert.ok(takeOver(g, me, mate.id))
  assert.deepEqual([me.hp, me.ammo, me.reload], [70, GEAR[me.gun].mag, 0])
})

test('a person under 25 health and unhit for 5 s gets back to 40; a bot does not', () => {
  const { g, me, mate } = live()
  const hurt = since => {
    for (const p of [me, mate]) Object.assign(p, { hp: 24, lastHurt: g.time - since })
    step(g)
    return [me.hp, mate.hp]
  }
  assert.deepEqual(hurt(4), [24, 24])
  assert.deepEqual(hurt(5), [40, 24])
  me.hp = 25
  step(g)
  assert.equal(me.hp, 25)
})
