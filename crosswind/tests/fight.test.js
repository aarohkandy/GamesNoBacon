import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, RULES } from '../shared/game.js'
import { MATCHES, newSave, matchOptions, finishMatch } from '../shared/campaign.js'
import { sites } from '../shared/arena.js'
import { objectiveLine, objectiveMarks } from '../client/ui.js'
import { snapshot } from '../server/host.js'

const live = (seed = 3) => {
  const g = createGame({ seed })
  g.phase = 'live'
  g.remaining = 90
  for (const p of g.players) p.bot = false
  return g
}

test('the wire is heard every second it is worked, and takes the whole cut', () => {
  const g = live()
  const p = g.players[0]
  Object.assign(p, { x: sites[0].x, z: sites[0].z, grounded: true })
  const heard = []
  let seen = g.eventId
  for (let i = 0; i < 60 * (RULES.link + 1) && !g.device; i++) {
    step(g, new Map([[p.id, { interact: true }]]), 1 / 60)
    for (const e of g.events) if (e.n > seen) { seen = e.n; if (e.type === 'planting') heard.push(e.left) }
  }
  assert.ok(g.device)
  assert.ok(heard.length >= RULES.link, 'once a second: ' + heard.length)
  assert.equal(g.device.total, g.device.remaining)
})

test('a hit and a death say which way the blow went', () => {
  const g = live()
  const [shooter, target] = [g.players[0], g.players[5]]
  Object.assign(shooter, { x: 0, z: 29, yaw: 0, pitch: 0, grounded: true, cooldown: 0 })
  Object.assign(target, { x: 0, z: 25, y: 0, hp: 1, grounded: true })
  for (const p of g.players) if (p !== shooter && p !== target) p.x += 200
  step(g, new Map([[shooter.id, { fire: true, seq: 1 }]]), 1 / 60)
  const hit = g.events.find(e => e.type === 'hit'), death = g.events.find(e => e.type === 'death')
  assert.equal(hit.id, target.id)
  assert.equal(hit.kill, true)
  assert.ok(hit.dz < -.99 && death.dz < -.99, 'thrown away from the muzzle')
})

test('squad talk never crosses to the other side', () => {
  const g = live()
  g.events.push({ n: ++g.eventId, type: 'say', id: 2, team: 'a', text: 'Man down.' })
  assert.equal(snapshot(g, 0, g.players[0]).events.filter(e => e.type === 'say').length, 1)
  assert.equal(snapshot(g, 0, g.players[5]).events.filter(e => e.type === 'say').length, 0)
  // But a guard's shout before he shoots is for the man he is shouting at.
  g.events.push({ n: ++g.eventId, type: 'say', id: 2, team: 'a', text: 'All together. Advance.', shout: true })
  assert.equal(snapshot(g, 0, g.players[5]).events.filter(e => e.shout).length, 1)
})

test('the company plays up to a sharp striker and down to a new one', () => {
  const night = save => matchOptions(save).foeLevel
  const report = (kills, winner) => ({ winner, score: { a: 3, b: 2 }, players: [{ bot: false, team: 'a', kills, deaths: 2 }] })
  const sharp = finishMatch(newSave(), report(12, 'a')), green = finishMatch(newSave(), report(1, 'b'))
  assert.ok(sharp.skill > green.skill)
  assert.ok(night({ ...newSave(), skill: 9 }) > night(newSave()))
  assert.ok(night({ ...newSave(), skill: 1 }) < night(newSave()))
  for (let match = 0; match < MATCHES.length; match++) {
    for (const skill of [0, 10]) {
      const level = night({ ...newSave(), match, skill })
      assert.ok(level >= 1 && level <= 10)
    }
  }
})

test('one line says what to do, and the street is marked to match', () => {
  const g = live()
  assert.match(objectiveLine(g, g.players[0]), /Site A or Site B/)
  assert.deepEqual(objectiveMarks(g).map(m => m.tag), ['A', 'B'])
  g.device = { x: 1, z: 1, site: 'B', remaining: 3, total: 35 }
  assert.match(objectiveLine(g, g.players[0]), /Guard the wire at Site B/)
  assert.match(objectiveLine(g, g.players[5]), /Too late/)
  assert.deepEqual(objectiveMarks(g).map(m => m.tag), ['B'])
})
