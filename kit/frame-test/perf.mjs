// slot.py perf node perf.mjs : MSAA against frame.js at .75 scale, 1440x810, three alternating runs on one load each
import { createRequire } from 'node:module'
import { loadavg } from 'node:os'
import { serve } from './serve.mjs'
const { chromium } = createRequire(import.meta.dirname + '/../../GamesNoBacon/afterlight/package.json')('playwright')
const server = await serve()
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const pages = {}
  for (const [name, query] of [['msaa', 'frame=0&shot=walk'], ['taa75', 'frame=1&scale=.75&shot=walk']]) {
    const page = pages[name] = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    page.on('pageerror', e => console.log('pageerror:', e.message))
    await page.goto(`http://127.0.0.1:${server.address().port}/kit/frame-test/quay.html?${query}`)
    await page.waitForFunction('window.ready', null, { timeout: 30000 })
  }
  for (let r = 0; r < 3; r++) for (const [name, page] of Object.entries(pages)) {
    await page.bringToFront()
    const res = await page.evaluate('bench(200)')
    console.log(name, r, JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v), 'load', loadavg()[0].toFixed(0))
  }
} finally { await browser.close(); server.close() }
