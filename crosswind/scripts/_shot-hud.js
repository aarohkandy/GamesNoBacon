import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = process.argv[2], outDir = await mkdtemp(join(tmpdir(), 'hud-'))
// A staged death: freeze server snapshots and hand the client one in which a near enemy shot us.
const hook = `
  window.fakeDeath = () => {
    const s = structuredClone(game)
    const me = s.players.find(p => p.id === myId), foe = s.players.find(p => p.team !== me.team)
    Object.assign(foe, { x: me.x + 4, z: me.z - 6, y: me.y, hidden: false })
    s.feed = [{ time: s.time, killer: foe.name, victim: me.name, team: foe.team, gun: 'pulse', head: true }]
    s.events = me.alive ? [{ type: 'shot', id: foe.id, hit: me.id, kill: true, head: true, gun: 'pulse', x: foe.x, y: foe.y + 1.6, z: foe.z, tx: me.x, ty: me.y + 1.5, tz: me.z }] : []
    Object.assign(me, { alive: false, hp: 0 })
    s.fake = true
    window.held = true
    snapshot(s)
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{ name: 'staged-death', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/client/ui.js')) return code.replace('export const DOWNED = 1500', 'export const DOWNED = 15000')
    if (id.endsWith('/client/main.js')) return code.replace('function snapshot(state) {', 'function snapshot(state) {\n  if (window.held && !state.fake) return') + hook
  } }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.setDefaultTimeout(180000)
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), new URL(r.url()).pathname) })
  await page.goto('http://127.0.0.1:' + host.port + '/')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 300000 })
  const shot = async name => { await page.screenshot({ path: out + '/hud-' + name + '.jpg', type: 'jpeg', quality: 88 }); console.log(name) }
  await page.click('#options>summary'); await shot('setup540')
  console.log('menu overflow', await page.locator('#menu').evaluate(n => n.scrollHeight - n.clientHeight))
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.click('#options>summary')
  await page.click('#play')
  await page.locator('#hud').waitFor({ state: 'visible' })
  await page.keyboard.press('Enter'); await page.waitForTimeout(2000)
  await page.evaluate(() => window.fakeDeath())
  await page.waitForTimeout(2500)
  await shot('downed')
  await page.waitForTimeout(14000)
  await page.evaluate(() => window.fakeDeath())
  await page.waitForTimeout(2500)
  await shot('watching')
} finally {
  await browser?.close(); await host?.close(); await rm(outDir, { recursive: true, force: true })
}
