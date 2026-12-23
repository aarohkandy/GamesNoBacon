// Launch check: the shipped build through `npm start`, every map, menu to a live round, no console errors.
import { spawn } from 'node:child_process'
import { launch } from './chrome.js'
const server = spawn('node', ['server/start.js'], { stdio: 'pipe' })
let url = ''
for await (const chunk of server.stdout) { const m = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (m) { url = m[0]; break } }
const browser = await launch()
try {
  for (const arena of ['storm', 'cape', 'ridge']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), bad = []
    page.on('pageerror', e => bad.push(e.message))
    page.on('console', m => { if (m.type() === 'error') bad.push(m.text()) })
    page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()) })
    const t0 = Date.now()
    await page.goto(url + '/?arena=' + arena, { timeout: 120000 })
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
    const load = Date.now() - t0
    await page.locator('#play').click()
    await page.waitForTimeout(25000)
    const hud = await page.evaluate(() => document.querySelector('#hud')?.innerText.replace(/\s+/g, ' ').slice(0, 90))
    await page.screenshot({ path: 'launch-' + arena + '.jpg', timeout: 120000 })
    console.log(arena, 'load', load, 'ms |', hud, '| errors', JSON.stringify(bad.slice(0, 5)))
    await page.close()
  }
} finally { await browser.close(); server.kill() }
