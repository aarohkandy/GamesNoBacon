import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
import { checkUI } from './check-ui.js'
const out = process.argv[2], outDir = await mkdtemp(join(tmpdir(), 'hud-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir } })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.setDefaultTimeout(180000)
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), new URL(r.url()).pathname) })
  page.on('pageerror', e => console.error('PAGEERROR', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE', m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 300000 })
  const shot = async name => { await page.waitForTimeout(350); await page.screenshot({ path: out + '/hud-' + name + '.jpg', type: 'jpeg', quality: 88 }); console.log(name) }
  await shot('menu')
  await page.click('#options>summary'); await shot('setup'); await page.click('#options>summary')
  await page.click('#play')
  await page.locator('#hud').waitFor({ state: 'visible' })
  await page.keyboard.press('b'); await page.locator('#buy').waitFor({ state: 'visible' }); await shot('buy')
  await page.evaluate(() => document.getElementById('buy-close').click())
  await shot('buystart')
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500)
  await shot('play')
  await page.keyboard.down('Tab'); await shot('scores'); await page.keyboard.up('Tab')
  await page.goto('http://127.0.0.1:' + host.port + '/')
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 300000 })
  if (process.argv[3] === 'check') {
    try { await checkUI(page); console.log('checkUI ok') } catch (e) { console.error(e.message) }
    await page.locator('#options').evaluate(n => { n.open = false })
  }
} finally {
  await browser?.close(); await host?.close(); await rm(outDir, { recursive: true, force: true })
}
