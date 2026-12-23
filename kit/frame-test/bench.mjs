// node bench.mjs '{"name":"query"}' [runs] : uncapped frame times at 1440x810
import { createRequire } from 'node:module'
import { loadavg } from 'node:os'
import { serve } from './serve.mjs'
const { chromium } = createRequire(import.meta.dirname + '/../../GamesNoBacon/afterlight/package.json')('playwright')
const [, , spec, runs = '3'] = process.argv
const server = await serve()
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  const variants = Object.entries(JSON.parse(spec)), results = {}
  for (let r = 0; r < +runs; r++) for (const [name, query] of variants) { // interleaved, so load drift hits all alike
    await page.goto(`http://127.0.0.1:${server.address().port}/kit/frame-test/quay.html?${query}`)
    await page.waitForFunction('window.ready', null, { timeout: 120000 })
    const res = await page.evaluate('bench(240)')
    ;(results[name] ??= []).push(res)
    console.log(name, r, JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v), 'load', loadavg()[0].toFixed(0))
  }
  for (const [name, list] of Object.entries(results)) {
    const mid = key => list.map(x => x[key]).sort((a, b) => a - b)[list.length >> 1].toFixed(2)
    console.log('==', name, 'median', mid('median'), 'p95', mid('p95'))
  }
} finally { await browser.close(); server.close() }
