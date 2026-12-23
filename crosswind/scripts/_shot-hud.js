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
  // Real server, real client. Once `ending` is set the round is reported over from that
  // snapshot on, which is what your own death looks like when it loses the round.
  let id, team, ending = false, started = Date.now()
  await page.routeWebSocket(/.*/, ws => {
    const server = ws.connectToServer()
    ws.onMessage(m => server.send(m))
    server.onMessage(m => {
      const msg = JSON.parse(m)
      if (msg.id && msg.game) id = msg.id
      const me = msg.game?.players.find(p => p.id === id)
      if (me) team = me.team
      if (ending && msg.game) Object.assign(msg.game, { phase: 'end', winner: team === 'a' ? 'b' : 'a', reason: 'Team eliminated', remaining: 4 })
      ws.send(JSON.stringify(msg))
    })
  })
  await page.addInitScript(() => {
    localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'low' }))
    window.__deaths = []
    addEventListener('DOMContentLoaded', () => {
      const card = document.getElementById('downed')
      new MutationObserver(() => {
        if (card.hidden || window.__frozen) return
        window.__deaths.push({ text: card.innerText.replace(/\n+/g, ' | '), bannerHidden: document.getElementById('banner').hidden })
        // Hold the clock so a slow software renderer can still photograph the beat.
        const at = performance.now()
        window.__now = performance.now.bind(performance)
        performance.now = () => at
        window.__frozen = true
      }).observe(card, { attributes: true, attributeFilter: ['hidden'] })
    })
  })
  await page.goto('http://127.0.0.1:' + host.port + '/')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 300000 })
  const shot = async name => { await page.screenshot({ path: out + '/hud-' + name + '.jpg', type: 'jpeg', quality: 88 }); console.log(name) }
  const state = () => page.evaluate(() => JSON.stringify(Object.fromEntries(['downed', 'banner', 'spectating'].map(n => {
    const el = document.getElementById(n), r = el.getBoundingClientRect()
    return [n, el.hidden ? 'hidden' : [r.left, r.top, r.right, r.bottom].map(Math.round)]
  }))))
  await page.click('#options>summary')
  await page.locator('#level').fill('10')
  await page.click('#play')
  await page.locator('#hud').waitFor({ state: 'visible' })
  started = Date.now()
  await page.waitForFunction(() => window.__deaths.length, null, { timeout: 330000, polling: 250 })
  console.log('natural death after', Math.round((Date.now() - started) / 1000), 's', JSON.stringify(await page.evaluate(() => window.__deaths[0])))
  // The same death, now also the end of the round.
  ending = true
  await page.waitForTimeout(1500)
  console.log('beat', await state())
  await shot('death-beat')
  await page.evaluate(() => { performance.now = window.__now })
  await page.waitForTimeout(3500)
  console.log('after', await state())
  await shot('death-lost')
} finally {
  await browser?.close(); await host?.close(); await rm(outDir, { recursive: true, force: true })
}
