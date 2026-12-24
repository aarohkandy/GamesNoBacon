// Monday's first minute: a gun in hand, and one man who comes for the player alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { LONE, buy, createGame, inView, joinGame, step } from '../shared/game.js'
import { newSave, matchOptions } from '../shared/campaign.js'
import { buyPrompt } from '../client/ui.js'
import { matchOptions as fromClient } from '../server/host.js'

const monday = () => {
  const options = matchOptions(newSave())
  const g = createGame({ ...options, seed: 7717 })
  return { g, options, me: joinGame(g, { team: options.team, name: 'Seat' }) }
}

test('nights 1 and 2 start him with a good gun and one thing to buy; from Wednesday the stores', () => {
  // Monday issues the Dockyard SMG; from Tuesday nobody has less than the Relief Carbine.
  for (const [match, gun] of [[0, 'gust'], [1, 'vector']]) {
    const options = matchOptions({ ...newSave(), match })
    assert.equal(fromClient(options).issue, gun)
    const g = createGame({ ...options, seed: 7717 }), me = joinGame(g, { team: options.team, name: 'Seat' })
    assert.equal(me.primary, gun)
    assert.equal(me.gun, gun)
    assert.ok(me.ammo > 0)
    assert.match(buyPrompt(me, true, 'solo', g.gear, options), /<kbd>Q<\/kbd> Waistcoat: you last longer, £650/)
    assert.doesNotMatch(buyPrompt(me, true, 'solo', g.gear, options), /Buy gear/)
    assert.ok(buy(g, me, 'armor'))
    assert.match(buyPrompt(me, true, 'solo', g.gear, options), /Waistcoat on/)
  }
  const wednesday = matchOptions({ ...newSave(), match: 2 })
  assert.equal(wednesday.issue, undefined)
  const g = createGame(wednesday), me = joinGame(g, { team: wednesday.team, name: 'Seat' })
  assert.equal(me.primary, 'vector')
  assert.match(buyPrompt(me, true, 'solo', g.gear, wednesday), /Buy gear/)
})

test('a man who only stands still sees one foe come from in front and has time to answer', () => {
  const { g, me } = monday()
  let at = 0, arrived = null, first = null, others = null, shout = null, died = null, range = null
  for (let i = 0; i < 60 * 70 && g.round === 1 && !died; i++) {
    step(g, new Map(), 1 / 60)
    const v = g.visit, foe = v?.id && g.players.find(p => p.id === v.id)
    for (const e of g.events) {
      if (e.n <= at) continue
      at = e.n
      if (e.type === 'say' && e.shout && e.id === v?.id) shout ??= g.time
      if (e.type === 'shot' && e.id === v?.id) first ??= g.time
      if (e.type === 'death' && e.id === me.id) died = { at: g.time, by: e.by }
    }
    if (arrived == null && v?.arrived != null) {
      arrived = v.arrived
      range = Math.hypot(foe.x - me.x, foe.z - me.z)
      assert.ok(inView(me, foe), 'in front of him')
      others = g.players.filter(q => q.team === g.foeTeam && q !== foe && q.alive && inView(me, q)).length
    }
  }
  assert.ok(arrived != null && arrived - g.liveAt <= 30, 'within 45 s of the round, stores included')
  assert.ok(range >= 8 && range <= 15, 'arrives at ' + range)
  assert.equal(others, 0)
  assert.ok(shout != null && shout <= arrived)
  assert.ok(first - arrived >= LONE.aim - .05)
  assert.ok(!died || died.at - arrived >= 4, 'not dead in under four seconds')
})

test('the lone man is Monday round one only', () => {
  const { g } = monday()
  assert.deepEqual(g.visit, {})
  assert.equal(createGame({ ...matchOptions({ ...newSave(), match: 1 }) }).visit, null)
  assert.equal(createGame({ map: 'storm' }).visit, null)
})
