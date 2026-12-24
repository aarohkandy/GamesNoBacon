import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, bounds, sites, spawns } from '../shared/arena.js'
import { clearPath, traceShot, visible } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { LEFT } from '../shared/remembered.js'
import { lookFor } from '../shared/landmarks.js'
import { STARTS, TURNS, AT, OPEN } from '../shared/starts.js'
import { createGame, joinGame, step, NIGHT } from '../shared/game.js'
import { MATCHES, matchOptions, newSave } from '../shared/campaign.js'

const MAPS = Object.keys(STARTS), SIDES = ['a', 'b'], turns = [0, 1, 2]
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const sight = p => { const end = traceShot({ ...p, y: 0, pitch: 0 }, []); return Math.hypot(end.x - p.x, end.z - p.z) }
const way = (from, to) => {
  const route = botRoute(from, to)
  assert.ok(route.length, `no way from ${from.x},${from.z} to ${to.x},${to.z}`)
  return route.reduce((sum, b, i) => sum + dist(i ? route[i - 1] : from, b), 0)
}
// Every state of the street a round can open on: nothing done or everything, the tram still or gone.
function* streets(map) {
  for (const shift of map === 'storm' ? [0, 12] : [0]) {
    for (const mask of [0, (1 << CHANGES[map].length) - 1]) yield [map, shift, mask]
  }
}
// Ends the round and runs on to the next one's buy time.
function next(g) {
  g.phase = 'end'
  g.remaining = .01
  step(g, new Map(), 1 / 60)
}

test('three starts a side on every map, each somewhere else', () => {
  assert.equal(TURNS, 3)
  for (const map of MAPS) for (const side of SIDES) {
    const list = STARTS[map][side]
    assert.equal(list.length, TURNS)
    assert.equal(new Set(list.map(s => s.name)).size, TURNS)
    for (const i of turns) for (const j of turns) if (i < j) {
      const mean = s => ({ x: s.seats.reduce((n, p) => n + p.x / 5, 0), z: s.seats.reduce((n, p) => n + p.z / 5, 0) })
      assert.ok(dist(mean(list[i]), mean(list[j])) > 8, `${map} ${side}: ${list[i].name} and ${list[j].name} are one place`)
    }
  }
})

test('every start stands on open ground, five apart, off what last night left, and none sees an enemy', () => {
  try {
    for (const map of MAPS) for (const turn of turns) {
      for (const [, shift, mask] of streets(map)) {
        activateMap(map, shift, mask, null, turn)
        for (const side of SIDES) {
          assert.equal(spawns[side], STARTS[map][side][turn].seats)
          for (const [i, p] of spawns[side].entries()) {
            const at = `${map} ${STARTS[map][side][turn].name} seat ${i} mask ${mask}`
            assert.ok(Math.abs(p.x) < bounds.maxX - 1 && Math.abs(p.z) < bounds.maxZ - 1, at)
            assert.ok(clearPath(p.x, p.z, p.x, p.z, .45), at + ' is inside something')
            for (const q of spawns[side].slice(i + 1)) assert.ok(dist(p, q) > 1.6, at + ' stands on a mate')
            for (const site of sites) assert.ok(botRoute(p, site).length, at + ' has no way to ' + site.id)
          }
        }
        for (const a of spawns.a) for (const b of spawns.b) for (const y of [1.55, 1.79]) {
          assert.equal(visible(a.x, a.z, b.x, b.z, y, y), false, `${map} turn ${turn}: ${a.x},${a.z} sees ${b.x},${b.z}`)
        }
      }
      for (const left of Object.keys(LEFT)) {
        activateMap(map, 0, 0, left, turn)
        if (map !== 'storm' || !turn) continue
        for (const p of [...spawns.a, ...spawns.b]) assert.ok(clearPath(p.x, p.z, p.x, p.z, .45), `${left} stands on a start at ${p.x},${p.z}`)
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('no place on any start opens on a wall', () => {
  try {
    for (const map of MAPS) for (const turn of [1, 2]) {
      activateMap(map, 0, 0, null, turn)
      for (const side of SIDES) for (const [i, p] of spawns[side].entries()) {
        // A start that keeps its own facing may be a room: across it is a view, not a wall.
        const least = STARTS[map][side][turn].own ? 8 : OPEN - .1
        assert.ok(sight(p) >= least, `${map} ${STARTS[map][side][turn].name} seat ${i} sees ${sight(p).toFixed(1)} m`)
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('every start is fair: the defence can reach each site first, and no site is half the map further off', () => {
  try {
    for (const map of MAPS) for (const turn of turns) {
      activateMap(map, 0, 0, null, turn)
      const [a, b] = SIDES.map(side => sites.map(site => Math.min(...spawns[side].map(p => way(p, site)))))
      const name = `${map} turn ${turn}: strikers ${a.map(Math.round)}, defence ${b.map(Math.round)}`
      for (const [i] of sites.entries()) {
        assert.ok(b[i] <= a[i] - 3, name + ': strikers are there first')
        assert.ok(a[i] >= 34 && a[i] <= 65, name)
      }
      assert.ok(Math.max(...a) / Math.min(...a) <= 1.55, name)
    }
  } finally {
    activateMap('cape')
  }
})

test('every way in and every waiting place is open ground, whatever has been done to the street', () => {
  try {
    for (const map of MAPS) for (const turn of [1, 2]) {
      for (const [, shift, mask] of streets(map)) {
        activateMap(map, shift, mask, null, turn)
        const { ways } = STARTS[map].a[turn], { posts } = STARTS[map].b[turn]
        for (const site of sites) {
          // A start may leave the ways in to the bots (starts.js); what it names must be good.
          if (ways) assert.equal(ways[site.id].length, 3)
          assert.equal(posts[site.id].length, 5)
          for (const [x, z] of [...(ways?.[site.id].flat() ?? []), ...posts[site.id]]) {
            assert.ok(clearPath(x, z, x, z, .4), `${map} turn ${turn} ${x},${z} shift ${shift} mask ${mask}`)
          }
          for (const [x, z] of posts[site.id]) assert.ok(Math.hypot(x - site.x, z - site.z) < 15, `${map} ${x},${z} does not hold ${site.id}`)
        }
      }
    }
  } finally {
    activateMap('cape')
  }
})

test('rounds take the three starts in turn, on over a rematch, for every seat', () => {
  try {
    for (const map of MAPS) {
      const g = createGame({ map, wins: 2 })
      const man = joinGame(g, { team: 'a' })
      const where = () => SIDES.map(side => {
        const squad = g.players.filter(p => p.team === side)
        const list = STARTS[map][side]
        const turn = list.findIndex(s => squad.every(p => s.seats.some(q => q.x === p.x && q.z === p.z)))
        assert.equal(new Set(squad.map(p => p.x + ',' + p.z)).size, 5)
        return turn
      })
      const seen = [where()]
      for (let i = 0; i < 4; i++) { next(g); seen.push(where()) }
      assert.deepEqual(seen, [[0, 0], [1, 1], [2, 2], [0, 0], [1, 1]])
      g.phase = 'finished'
      g.remaining = .01
      step(g, new Map(), 1 / 60)
      assert.deepEqual([g.round, g.rematch, ...where()], [1, 1, 2, 2], 'a rematch does not repeat the last start')
      assert.ok(man.alive)
    }
  } finally {
    activateMap('cape')
  }
})

test('on a later start a person looks to the night\'s thing where any place sees it, and never into a wall', () => {
  try {
    const nights = MATCHES.map((_, i) => matchOptions({ ...newSave(), match: i }))
    const quick = MAPS.flatMap(map => SIDES.map(team => ({ map, team })))
    const off = (from, id) => Math.abs(Math.atan2(Math.sin(from.yaw - bearing(from, id)), Math.cos(from.yaw - bearing(from, id))))
    const bearing = (from, id) => Math.atan2(from.x - AT[id][0], from.z - AT[id][1])
    let turned = 0
    for (const { team, ...options } of [...nights, ...quick]) {
      const g = createGame(options)
      const man = joinGame(g, { team })
      for (const turn of [1, 2]) {
        next(g)
        const id = g.landmarks[0]
        if (!lookFor(g.landmarks, team, g.round)) continue
        activateMap(g.map, g.tram?.shift, g.city.mask, null, turn)
        if (STARTS[g.map][team][turn].own) {
          assert.ok(spawns[team].some(p => p.x === man.x && p.z === man.z && p.yaw === man.yaw), `${g.map} ${team} turn ${turn}: turned off its own facing`)
          continue
        }
        assert.ok(sight(man) >= OPEN - .1, `${g.map} ${team} turn ${turn}: ${id} from ${man.x},${man.z} is a wall`)
        const seen = spawns[team].some(p => sight({ ...p, yaw: bearing(p, id) }) >= OPEN)
        if (seen) { assert.ok(off(man, id) < .01, `${g.map} ${team} turn ${turn}: not turned to ${id}`); turned++ }
      }
    }
    assert.ok(turned >= 8, `only ${turned} later starts see the thing at all`)
  } finally {
    activateMap('cape')
  }
})

test('two of the company are still out near at the opening of every start', () => {
  try {
    for (const map of MAPS) for (const foeTeam of SIDES) {
      const g = createGame({ map, foeTeam })
      const counts = []
      for (const turn of turns) {
        const home = spawns[foeTeam], ours = spawns[foeTeam === 'a' ? 'b' : 'a']
        const out = g.players.filter(p => p.team === foeTeam && !home.some(s => s.x === p.x && s.z === p.z))
        counts.push(out.length)
        for (const p of out) {
          assert.ok(!visible(ours[0].x, ours[0].z, p.x, p.z), `${map} ${foeTeam} turn ${turn}: a picket in sight`)
          assert.ok(clearPath(p.x, p.z, p.x, p.z, .35))
          // About as far as the maps' own first starts already put them (up to 51 m).
          assert.ok(dist(p, ours[0]) < NIGHT.picket + 26, `${map} ${foeTeam} turn ${turn}: a picket ${dist(p, ours[0]).toFixed(1)} m out`)
        }
        next(g)
      }
      assert.deepEqual(counts, [2, 2, 2], `${map} ${foeTeam}`)
    }
  } finally {
    activateMap('cape')
  }
})

test('the enemy waits somewhere else each round, and takes another way in', () => {
  try {
    for (const map of MAPS) for (const seed of [1, 7, 23]) {
      const g = createGame({ map, seed, level: 6 })
      const goals = []
      for (let round = 0; round < TURNS; round++) {
        // The first ten seconds of the fight.
        g.phase = 'live'
        g.liveAt = g.time
        g.remaining = g.live
        for (let i = 0; i < 600; i++) step(g, new Map(), 1 / 60)
        goals.push(SIDES.map(side => g.players.filter(p => p.team === side).map(p => ({ x: p.x, z: p.z }))))
        next(g)
      }
      for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) for (const side of [0, 1]) {
        const moved = goals[i][side].reduce((sum, p) => sum + Math.min(...goals[j][side].map(q => dist(p, q))) / 5, 0)
        assert.ok(moved > 4, `${map} seed ${seed}: after 10 s turns ${i} and ${j} of side ${SIDES[side]} stand ${moved.toFixed(1)} m apart`)
      }
    }
  } finally {
    activateMap('cape')
  }
})
