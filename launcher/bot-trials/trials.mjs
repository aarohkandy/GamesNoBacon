import { isMainThread, parentPort } from 'node:worker_threads'
import { parseOptions, report, schedule } from './tournament.mjs'
import { parallel, consume } from './pool.mjs'
import { auditTotals } from './audit.mjs'
import { play } from './crosswind.mjs'

if (isMainThread) {
  const start = performance.now()
  const opts = parseOptions(process.argv.slice(2))
  if (GAME_VARIANT === 'parallax' && opts.map === 'storm') throw new Error('Blackwater is Crosswind-only')
  if (GAME_VARIANT === 'crosswind' && ['bay','quad'].includes(opts.map)) throw new Error('This arena is Parallax-only')
  const work = schedule(opts)
  const rows = await parallel(new URL(import.meta.url), work, opts)
  const summary = report(opts, rows)
  summary.game = GAME_VARIANT
  summary.audit = auditTotals(rows)
  summary.workers = Math.min(opts.workers, work.length)
  summary.elapsedMs = Math.round(performance.now() - start)
  const json = JSON.stringify(summary)
  if (Buffer.byteLength(json) >= 2800) throw new Error('Result exceeds transfer budget')
  console.log(json)
} else {
  parentPort.postMessage(consume(play))
}
