import { createRequire } from 'node:module'
import { serve } from './serve.mjs'
const { chromium } = createRequire(import.meta.dirname + '/../../GamesNoBacon/afterlight/package.json')('playwright')
const [, , spec] = process.argv
const server = await serve()
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  for (const [name, query] of Object.entries(JSON.parse(spec))) {
    await page.goto(`http://127.0.0.1:${server.address().port}/kit/frame-test/quay.html?${query}`)
    await page.waitForFunction('window.ready', null, { timeout: 120000 })
    console.log('==', name)
    console.log((await page.evaluate('profile(90)')).join('\n'))
  }
} finally { await browser.close(); server.close() }
