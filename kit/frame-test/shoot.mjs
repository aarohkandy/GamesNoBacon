// node shoot.mjs out-dir '{"name":"query"}' [shots] : per variant one page load; per shot: two moving frames and one still
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { serve } from './serve.mjs'
const { chromium } = createRequire(import.meta.dirname + '/../../GamesNoBacon/afterlight/package.json')('playwright')
const [, , dir, spec, shots = 'walk,hair,wire,wet'] = process.argv
mkdirSync(dir, { recursive: true })
const server = await serve()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--mute-audio'] })
const start = Date.now()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 600)) })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  for (const [name, query] of Object.entries(JSON.parse(spec))) {
    await page.goto(`http://127.0.0.1:${server.address().port}/kit/frame-test/quay.html?${query}`)
    await page.waitForFunction('window.ready', null, { timeout: 120000 })
    for (const shot of shots.split(',')) {
      const save = async suffix => writeFileSync(`${dir}/${name}-${shot}-${suffix}.png`, Buffer.from((await page.evaluate('shoot()')).split(',')[1], 'base64'))
      await page.evaluate(`go('${shot}', 40)`)
      await save('move')
      await page.evaluate('run(1)')
      await save('move2')
      if (query.includes('debug')) { await page.evaluate('debug(true); run(1)'); await save('debug'); await page.evaluate('debug(false)') }
      await page.evaluate('run(40, false)')
      await save('still')
      console.log('crawl', name, shot, JSON.stringify(await page.evaluate(`flicker('${shot}')`)))
      console.log(name, shot, ((Date.now() - start) / 1000).toFixed(0) + 's')
    }
  }
} finally { await browser.close(); server.close() }
