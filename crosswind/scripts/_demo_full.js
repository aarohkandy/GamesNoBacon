import { build } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/full'
const map = process.env.MAP || 'storm'
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, seen = 0, idx = 0
  const log = []
  const feed = () => { const fresh = demo.events.filter(e => e.n > seen); seen = demo.eventId; snapshot({ ...demo, events: fresh }) }
  const make = seed => { const g = demoGame({ map: mapId, seed, level: 4, money: 6000 }); g.players[0].bot = true; return g }
  window.demoStart = () => {
    demo = make(7)
    welcome(demo, demo.players[0].id, false)
    window.holdInspection = true
  }
  // Ten seconds of real simulation, fed to the client every third of a second, one drawn frame.
  window.demoChunk = () => {
    for (let i = 0; i < 300 && demo.phase !== 'finished'; i++) { demoStep(demo, new Map(), 1/30); if (i % 10 === 9 || demo.phase === 'finished') feed() }
    feed()
    renderer.draw(demo, demo.players[0], 0.1, { x: 0, y: 0 })
    hitfx.update(demo.players[0].yaw)
    radar(demo, demo.players[0])
    return { phase: demo.phase, round: demo.round, score: JSON.stringify(demo.score || demo.wins) }
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir: out + '/dist-' + map, emptyOutDir: true }, plugins: [{
    name: 'demo', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: out + '/dist-' + map })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  page.on('pageerror', e => console.log('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.log(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map, { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  mkdirSync(out, { recursive: true })
  await page.screenshot({ path: out + '/' + map + '-menu.jpg' })
  await page.evaluate(() => window.demoStart())
  let s, last = 0
  for (let i = 0; i < 400; i++) {
    s = await page.evaluate(() => window.demoChunk())
    if (s.round !== last) { last = s.round; console.log(map, 'round', s.round, s.score); await page.screenshot({ path: out + '/' + map + '-r' + s.round + '.jpg', timeout: 120000 }) }
    if (s.phase === 'finished') break
  }
  await page.waitForTimeout(3000)
  await page.screenshot({ path: out + '/' + map + '-end.jpg', timeout: 120000 })
  console.log(map, 'RESULT', s.phase, s.round, s.score)
} finally {
  await browser?.close()
  await host?.close()
}
