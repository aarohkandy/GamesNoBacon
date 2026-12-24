import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, spawns, sites } from '../shared/arena.js'
import { clearPath } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { CHANGES, TRAM_BIT } from '../shared/changes.js'
import { createGame, step } from '../shared/game.js'
import { EVENTS, cratePlace, flareLit, FLARE_SECONDS } from '../shared/round-events.js'
import { snapshot } from '../server/host.js'
import { matchOptions, newSave, MATCHES } from '../shared/campaign.js'

const run = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) step(g) }
// Nobody shoots and nobody walks: only the street moves.
const still = g => { for (const p of g.players) p.bot = false }
const toLive = g => { while (g.phase !== 'live') step(g); still(g) }
const nextRound = g => {
  const round = g.round
  g.remaining = .01
  while (g.round === round && g.phase !== 'finished') step(g)
}
const happenings = g => g.events.filter(e => e.type === 'happening' && e.what !== 'taken')
const game = (map, more = {}) => createGame({ map, happenings: true, wins: 13, seed: 7, ...more })
// Put one chosen event in the round, as if the match had drawn it.
function force(g, id) {
  if (g.posted) g.site = null, g.posted = false
  g.city.round = { id, phase: 'wait', since: 0 }
  if (id === 'post') g.site = g.city.round.site = 'A', g.posted = true
  toLive(g)
}

test('every map has at least three events, and no match sees one twice', () => {
  try {
    for (const map of ['storm', 'ridge', 'cape']) {
      assert.ok(Object.keys(EVENTS[map]).length >= 6, map)
      for (const seed of [1, 7, 99]) {
        const g = game(map, { seed }), seen = [], want = Object.keys(EVENTS[map]).length
        still(g)
        for (let round = 1; round <= want; round++) {
          assert.ok(g.city.round, map + ' round ' + round + ' has an event')
          toLive(g)
          const before = g.eventId
          run(g, 14)
          const said = happenings(g).filter(e => e.n > before)
          assert.equal(said.length, 1, map + ' round ' + round + ' says one line')
          assert.ok(said[0].text.length > 10)
          seen.push(said[0].what)
          nextRound(g)
        }
        assert.equal(new Set(seen).size, seen.length, map + ': ' + seen)
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('what a round borrows is given back, and what a player did stays', () => {
  try {
    for (const map of ['storm', 'ridge', 'cape']) {
      for (const id of Object.keys(EVENTS[map])) {
        const g = game(map)
        force(g, id)
        run(g, 28)
        const i = CHANGES[map].findIndex(c => c.id === id)
        if (i >= 0) {
          assert.ok(g.city.mask & (1 << i), id + ' happened')
          assert.equal(g.city.pending, 0, id + ' is in the walls')
          assert.deepEqual(g.ledger, [], id + ' is nobody\'s mark')
        }
        if (id === 'tram') assert.ok(g.tram.shift > 11.9)
        if (id === 'post') assert.equal(g.site, 'A')
        g.city.used = Object.keys(EVENTS[map])
        nextRound(g)
        assert.equal(g.city.mask, 0, id + ' given back')
        assert.equal(g.city.lent, 0)
        assert.equal(g.site, null)
        if (map === 'storm') assert.equal(g.tram.shift, 0)
      }
    }
    const g = game('storm', { mask: 1 })
    force(g, 'fusebox')
    run(g, 12)
    nextRound(g)
    assert.equal(g.city.mask, 1)
  } finally {
    activateMap('cape')
  }
})

test('the flare shows a man in the open, to both sides of a LAN match, and burns out', () => {
  try {
    const g = game('storm', { mode: 'lan' })
    force(g, 'flare')
    const a = g.players.find(p => p.team === 'a'), b = g.players.find(p => p.team === 'b')
    const hidden = () => snapshot(g, 0, a).players.find(p => p.id === b.id).hidden
    run(g, 11)
    assert.equal(flareLit(g, b), false)
    assert.ok(hidden())
    run(g, 3)
    assert.ok(flareLit(g, b))
    assert.ok(!hidden())
    const sent = JSON.parse(JSON.stringify(snapshot(g, 0, a)))
    assert.equal(sent.city.round.id, 'flare')
    assert.equal(sent.city.round.phase, 'on')
    assert.equal(sent.events.filter(e => e.type === 'happening').length, 1)
    assert.deepEqual(snapshot(g, 0, b).city.round, snapshot(g, 0, a).city.round)
    run(g, FLARE_SECONDS)
    assert.ok(hidden())
  } finally {
    activateMap('cape')
  }
})

test('the crate lands where both starts can walk, bots go for it, and it arms one side', () => {
  try {
    for (const map of ['storm', 'ridge', 'cape']) {
      activateMap(map)
      const at = cratePlace(map)
      assert.ok(clearPath(at.x, at.z, at.x, at.z, .38), map + ' crate is in the open')
      for (const s of [spawns.a[0], spawns.b[0]]) assert.ok(botRoute(s, at).length, map + ' crate can be reached')
      const g = game(map, { seed: 3 })
      g.city.round = { id: 'crate', phase: 'wait', since: 0 }
      while (g.phase !== 'live') step(g)
      // Nobody is hurt: this asks only whether they get there.
      for (let i = 0; i < 30 * 60 && !g.city.round.taken && g.phase === 'live'; i++) {
        step(g)
        for (const p of g.players) p.hp = 100
      }
      const team = g.city.round.taken
      assert.ok(team, map + ' a bot took the crate')
      for (const p of g.players) if (p.team === team && p.alive) assert.equal(p.gun, 'vector')
    }
  } finally {
    activateMap('cape')
  }
})

test('with a street change lent, bots still find their way to both sites', () => {
  try {
    for (const map of ['storm', 'ridge', 'cape']) {
      for (const c of CHANGES[map]) {
        const g = game(map)
        force(g, c.id)
        run(g, 28)
        activateMap(map, 0, g.city.mask)
        for (const s of [spawns.a[0], spawns.b[0]]) for (const site of sites) assert.ok(botRoute(s, site).length, map + ' ' + c.id + ' ' + site.id)
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('a story night keeps its own story, and its saved city never holds a borrowed change', () => {
  try {
    for (let night = 0; night < MATCHES.length; night++) {
      const options = matchOptions({ ...newSave(), match: night })
      const g = createGame({ ...options, happenings: true, seed: 5 }), seen = []
      still(g)
      // As long as the night can run: the same side taking every round here must not end it early.
      const rounds = 2 * options.wins - 1
      g.wins = 13
      for (let round = 1; round <= rounds; round++) {
        const id = g.city.round?.id
        if (id) seen.push(id)
        if (g.rule === 'crate') assert.notEqual(id, 'crate')
        if (g.rule === 'clock') assert.notEqual(id, 'post')
        if (g.lastTram) assert.notEqual(id, 'tram')
        if (g.fund) assert.notEqual(id, 'bond')
        toLive(g)
        run(g, 16)
        if (round < rounds) nextRound(g)
      }
      assert.equal(new Set(seen).size, seen.length, MATCHES[night].day + ' ' + seen)
      assert.equal(seen.length, rounds, MATCHES[night].day + ' has one for every round: ' + seen)
      assert.equal(g.city.lent & ~(g.city.mask | TRAM_BIT), 0)
    }
  } finally {
    activateMap('cape')
  }
})
