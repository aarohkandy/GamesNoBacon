import assert from 'node:assert/strict'
import { parallel } from './pool.mjs'
import { parseOptions, schedule, report } from './tournament.mjs'
import { auditTotals } from './audit.mjs'

// Exactly one real opening round per arena, sequential, in a single worker.
for (const [game, file, map] of [['crosswind', 'trials', 'storm'], ['parallax', 'parallax', 'cape'],
  ['parallax', 'parallax', 'ridge'], ['parallax', 'parallax', 'bay'], ['parallax', 'parallax', 'quad']]) {
  const opts = parseOptions(['--map', map, '--workers', '1', '--mode', 'paired'])
  const work = schedule(opts)
  const [row] = await parallel(new URL('./dist/' + file + '.mjs', import.meta.url), [work[8]], opts)
  assert.equal(row.map, map)
  assert.ok(row.audit.shots > 0)
  assert.ok(row.audit.shots === row.stats.a.shots + row.stats.b.shots)
  console.log(game, map, row.live, row.audit)
  // Stress the compact-report budget with high counts and a full stall example.
  const cfg = { ...opts, pairs: 20, rounds: 3 }
  const rows = schedule(cfg).flatMap(w => Array.from({length: 3}, () => ({...row,...w})))
  const summary = report(cfg, rows)
  const audit = auditTotals(rows)
  audit.worst = { seconds: 120.5, type: 'stranded', seed: 1234567890, round: 3, bot: 10, x: -23.2, z: -25.1 }
  const bytes = Buffer.byteLength(JSON.stringify({ ...summary, game, audit, workers: 40, elapsedMs: 99999 }))
  console.log('Report budget check', bytes)
  assert.ok(bytes < 2800)
}
