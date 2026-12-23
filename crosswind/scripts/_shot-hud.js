import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = process.argv[2], outDir = await mkdtemp(join(tmpdir(), 'hud-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir } })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } })
  page.setDefaultTimeout(180000)
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'low' })))
  await page.goto('http://127.0.0.1:' + host.port + '/')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 300000 })
  const shot = async name => { await page.screenshot({ path: out + '/hud-' + name + '.jpg', type: 'jpeg', quality: 88 }); console.log(name) }
  await page.click('#options>summary')
  console.log('outside', JSON.stringify(await page.evaluate(() => ({
    overflow: document.getElementById('menu').scrollHeight - innerHeight,
    out: [...document.querySelectorAll('#lobby h1,#play,#campaign,#options,.menu-nav,.place')].filter(n => {
      const r = n.getBoundingClientRect()
      return r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth
    }).map(n => n.id || n.className || n.tagName)
  }))))
  await shot('setup640')
  await page.click('#options>summary')
  await page.click('#play')
  await page.locator('#hud').waitFor({ state: 'visible' })
  await page.evaluate(() => {
    const el = document.createElement('div')
    el.className = 'enamel night-lesson'
    el.innerHTML = 'The gun climbs. Pull the mouse down as you fire.'
    document.body.append(el)
  })
  await page.waitForTimeout(800)
  await shot('lesson')
  await page.waitForTimeout(7000)
  console.log('lesson after 7 s', await page.locator('.night-lesson').last().evaluate(n => getComputedStyle(n).opacity))
  await shot('lesson-gone')
} finally {
  await browser?.close(); await host?.close(); await rm(outDir, { recursive: true, force: true })
}
