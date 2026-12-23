// Frozen-tree check: the shipped build, started through the launcher, one round on every map.
import { createLauncher } from '../../launcher/server.mjs'
import { launch } from './chrome.js'
const launcher = createLauncher({ timeout: 240000 })
await new Promise(done => launcher.listen(4780, '127.0.0.1', done))
const api = async path => (await fetch('http://127.0.0.1:4780' + path, { method: path.endsWith('start') ? 'POST' : 'GET', body: path.endsWith('start') ? '{"mode":"solo"}' : undefined, headers: { 'content-type': 'application/json' } })).text()
console.log(await api('/api/crosswind/start'))
for (let i = 0; i < 480 && !(await api('/api/status')).includes('"running"'); i++) await new Promise(r => setTimeout(r, 500))
const browser = await launch()
try {
  await Promise.all(['storm', 'cape', 'ridge'].map(async arena => {
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } })
    const page = await context.newPage(), bad = []
    page.on('pageerror', e => bad.push(e.message))
    page.on('console', m => { if (m.type() === 'error') bad.push(m.text()) })
    page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()) })
    const t0 = Date.now()
    await page.goto('http://127.0.0.1:4781/?arena=' + arena, { timeout: 200000 })
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
    const load = Date.now() - t0
    await page.locator('#play').click({ timeout: 120000 })
    const hud = () => page.evaluate(() => document.querySelector('#hud')?.innerText.replace(/\s+/g, ' ').slice(0, 80))
    let text = ''
    for (let i = 0; i < 110 && !/ROUND [2-9]/.test(text = await hud() ?? ''); i++) await page.waitForTimeout(3000)
    console.log(arena, 'load', load, 'ms |', text, '| errors', JSON.stringify(bad.slice(0, 5)), '| after', Math.round((Date.now() - t0) / 1000), 's')
    await context.close()
  }))
} finally { await browser.close(); await launcher.shutdown(); process.exit(0) }
