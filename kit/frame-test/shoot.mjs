// node shoot.mjs out-dir '{"name":"query"}' [frames] : stills (static) and motion frames per variant
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { serve } from './serve.mjs'
const { chromium } = createRequire(import.meta.dirname + '/../../GamesNoBacon/afterlight/package.json')('playwright')
const [, , dir, spec, frames = '48'] = process.argv
mkdirSync(dir, { recursive: true })
const server = await serve()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 600)) })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  for (const [name, query] of Object.entries(JSON.parse(spec))) {
    await page.goto(`http://127.0.0.1:${server.address().port}/kit/frame-test/quay.html?${query}`)
    await page.waitForFunction('window.ready', null, { timeout: 120000 })
    const save = async suffix => writeFileSync(`${dir}/${name}-${suffix}.png`, Buffer.from((await page.evaluate('shoot()')).split(',')[1], 'base64'))
    await page.evaluate(`run(${frames}, true)`)
    await save('move')
    await page.evaluate('run(1, true)')
    await save('move2')
    await page.evaluate('run(40, false)')
    await save('still')
    console.log(name, await page.evaluate('gpu + " timer=" + timer'))
  }
} finally { await browser.close(); server.close() }
