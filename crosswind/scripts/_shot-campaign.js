import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'

const out = process.argv[2]
const outDir = await mkdtemp(join(tmpdir(), 'cw-camp-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{ name: 'peek', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/client/main.js')) return code + '\nwindow.__peek = () => game\nwindow.__feed = s => snapshot(s)\n'
  } }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
  await page.addInitScript(() => { localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium', volume: 0 })) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  const shot = async name => { await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 88 }); console.log(name) }
  await page.waitForTimeout(500)
  await shot('1-menu')
  await page.click('#campaign')
  await page.waitForTimeout(500)
  await shot('2-brief')
  await page.click('dialog.campaign .go')
  await page.waitForFunction(() => window.__peek(), null, { timeout: 30000 })
  await page.waitForTimeout(1500)
  await shot('3-buy')
  const info = () => page.evaluate(() => { const g = window.__peek(); return g && { phase: g.phase, map: g.map, level: g.level, wins: g.wins, gear: g.gear, mask: g.city?.mask, money: g.players.find(p => !p.bot)?.money } })
  console.log(await info())
  await page.keyboard.press('b')
  await page.waitForTimeout(500)
  await shot('4-shop')
  await page.click('[data-buy=armor]').catch(e => console.log('no armour', e.message))
  await page.waitForTimeout(300)
  await page.keyboard.press('b')
  await page.waitForTimeout(400)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  await shot('5-live')
  console.log(await info(), await page.evaluate(() => [document.querySelector('.night-lesson')?.textContent, localStorage.getItem('crosswind.campaign')]))
  await page.evaluate(() => {
    const g = structuredClone(window.__peek())
    const me = g.players.find(p => !p.bot)
    Object.assign(g, { phase: 'finished', winner: me.team, events: [], score: { a: 3, b: 1 }, city: { ...g.city, mask: 16 | 2 },
      ledger: [{ round: 2, name: 'Osei', team: 'a', change: 'tram' }, { round: 3, name: 'Kite', team: 'a', change: 'chandlery' }] })
    window.__feed(g)
  })
  await page.locator('dialog.campaign[open]').waitFor({ timeout: 9000 })
  await page.waitForTimeout(500)
  await shot('6-debrief')
  await page.click('dialog.campaign .go')
  await page.waitForTimeout(500)
  await shot('7-night2')
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  await page.click('#campaign')
  await page.waitForTimeout(400)
  await shot('8-resumed')
  await page.click('dialog.campaign .go')
  await page.waitForFunction(() => window.__peek(), null, { timeout: 30000 })
  await page.waitForTimeout(1500)
  await shot('9-match2')
  console.log(await info())
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
