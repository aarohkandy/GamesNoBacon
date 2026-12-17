import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseOptions, schedule, seeded, report } from '../tournament.mjs'

test('safe worker cap and strict integer inputs', () => {
  assert.ok(parseOptions([]).workers <= 2)
  for (const args of [['--workers','49'], ['--workers','0'], ['--pairs','-1'],
    ['--pairs','1.8'], ['--seed','5e8'], ['--seed'], ['--mode','staged'],
    ['--level','10'], ['--pairs','1','--pairs','2']]) {
    assert.throws(() => parseOptions(args))
  }
})

test('all 10 tiers face equal teams on common, repeatable seed sets', () => {
  const cfg = parseOptions(['--pairs', '3', '--seed', '142'])
  const games = schedule(cfg)
  assert.equal(games.length, 60)
  assert.deepEqual(games, schedule({...cfg, workers: 2}))
  const expectedSeeds = games.filter(g => g.level === 1).map(g => g.seed)
  assert.equal(new Set(expectedSeeds).size, 6)
  for (let n = 1; n <= 10; n++) {
    const tier = games.filter(g => g.level === n)
    assert.ok(tier.every(g => g.a === n && g.b === n))
    assert.deepEqual(tier.map(g => g.seed), expectedSeeds)
  }
  assert.notDeepEqual(games, schedule({...cfg, seed: 11}))
})

test('paired experiments swap the same opposing levels and seeds', () => {
  const games = schedule(parseOptions(['--mode', 'paired', '--pairs', '2']))
  for (let n = 0; n < games.length; n += 2) {
    const [x, y] = games.slice(n, n + 2)
    assert.equal(x.a, y.b)
    assert.equal(x.b, y.a)
    assert.equal(x.b, 5)
    assert.equal(x.seed, y.seed)
    assert.equal(x.subject, 'a')
    assert.equal(y.subject, 'b')
  }
})

test('seeded generator is reproducible with unique streams, including seed zero', () => {
  const sequence = seed => Array.from({ length: 20 }, seeded(seed))
  assert.deepEqual(sequence(0), sequence(0))
  assert.notDeepEqual(sequence(0), sequence(1))
  assert.ok(sequence(0).every(x => x >= 0 && x < 1))
})

const result = (g) => ({
  ...g, winner: 'a', live: 60, deployed: true, recovered: false, timedOut: false,
  stats: {
    a: { distance: 20, shots: 10, hits: 5, kills: 1, idle: 1 },
    b: { distance: 30, shots: 10, hits: 1, kills: 0, idle: 0 },
  }
})

test('self-play measures both sides and reports attack bias separately', () => {
  const opts = parseOptions(['--pairs','2'])
  const metrics = report(opts, schedule(opts).map(result))
  assert.equal(metrics.games, 40)
  assert.equal(metrics.tiers.length, 10)
  assert.deepEqual(metrics.tiers[0], { level: 1, attackWins: 4, deployments: 4,
    recoveries: 0, timeouts: 0, seconds: 60, shots: 80, hits: 24, kills: 4,
    hitPct: 30, metersPerBot: 5, idleBots: 4 })
  assert.ok(!('wins' in metrics.tiers[0]))
  assert.ok(JSON.stringify(metrics).length < 2800)
})

test('paired trials aggregate only the tier under test on both sides', () => {
  const opts = parseOptions(['--pairs','2', '--mode','paired'])
  const metrics = report(opts, schedule(opts).map(result))
  const tier = metrics.tiers[0]
  assert.equal(tier.shots, 40)
  assert.equal(tier.hits, 12)
  assert.equal(tier.wins, 2)
  assert.equal(tier.attackWins, 4)
  assert.equal(tier.metersPerBot, 5)
  assert.ok(JSON.stringify(metrics).length < 2800)
})

test('invalid data and incomplete games must fail rather than fake wins', () => {
  const opts = parseOptions(['--pairs','1'])
  const all = schedule(opts).map(result)
  assert.throws(() => report(opts, all.slice(1)))
  for (const invalid of [{ winner: null }, { live: NaN }, { stats: null },
    { stats: { ...all[0].stats, a: { ...all[0].stats.a, shots: 1 } } }]) {
    assert.throws(() => report(opts, [{ ...all[0], ...invalid }, ...all.slice(1)]))
  }
})

test('one arena per report, with identical seeds between arenas', () => {
  assert.throws(() => parseOptions(['--map', 'unknown']))
  const cape = parseOptions(['--map', 'cape'])
  const ridge = parseOptions(['--map', 'ridge'])
  const left = schedule(cape), right = schedule(ridge)
  assert.equal(left[0].map, 'cape')
  assert.equal(right[0].map, 'ridge')
  assert.deepEqual(left.map(x => x.seed), right.map(x => x.seed))
  assert.equal(report(ridge, right.map(result)).map, 'ridge')
  assert.throws(() => report(ridge, left.map(result)))
})

test('adjacent matchups mirror each of the nine consecutive tier pairs', () => {
  const opts = parseOptions(['--map', 'ridge', '--mode', 'adjacent', '--pairs', '2'])
  const games = schedule(opts)
  assert.equal(games.length, 36)
  for (let i = 0; i < games.length; i += 2) {
    const [x, y] = games.slice(i, i + 2)
    assert.equal(x.a, x.b + 1)
    assert.equal(x.a, y.b)
    assert.equal(x.b, y.a)
    assert.equal(x.seed, y.seed)
    assert.equal(x.subject, 'a')
    assert.equal(y.subject, 'b')
  }
  const stats = report(opts, games.map(result))
  assert.equal(stats.tiers.length, 9)
  assert.equal(stats.tiers[0].level, 2)
  assert.equal(stats.tiers[8].level, 10)
  assert.ok(stats.tiers.every(t => t.wins === 2 && t.opponent === t.level - 1))
  assert.ok(JSON.stringify(stats).length < 2800)
})
