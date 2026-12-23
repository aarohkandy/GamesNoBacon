import { build } from 'vite'
import { mkdirSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/demo'
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, last, seen = 0
  const feed = () => { const fresh = demo.events.filter(e => e.n > seen); seen = demo.eventId; snapshot({ ...demo, events: fresh }) }
  const near = () => {
    const me = demo.players[0]
    return Math.min(99, ...demo.players.filter(p => p.alive && p.team !== me.team && demoSees(me.x, me.z, p.x, p.z, me.y + 1.5, p.y + 1.4))
      .map(p => Math.hypot(p.x - me.x, p.z - me.z)))
  }
  // Skip the walk: run the real simulation until player 0 meets an enemy.
  window.demoStart = (range) => {
    for (let seed = Number(window.demoSeed || 1); seed < 90; seed++) {
      demo = demoGame({ map: mapId, seed, level: 4, money: 6000 })
      demo.players[0].bot = true
      for (let i = 0; i < 2400 && demo.players[0].alive; i++) {
        demoStep(demo, new Map(), 1/30)
        if (demo.phase === 'live' && demo.players[0].alive && near() < range && demo.remaining > 40 && demo.players[0].hp > 70) {
          welcome(demo, demo.players[0].id, false)
          window.holdInspection = true
          seen = demo.eventId
          return { seed, i, near: near() }
        }
      }
    }
  }
  window.demoFrame = () => {
    for (let k = 0; k < 2; k++) {
      demoStep(demo, new Map(), 1/30)
      feed()
    }
    renderer.draw(demo, demo.players[0], 1/15, { x: 0, y: 0 })
    hitfx.update(demo.players[0].yaw)
    radar(demo, demo.players[0])
    return { near: near(), alive: demo.players[0].alive, phase: demo.phase }
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir: out + '/dist', emptyOutDir: true }, plugins: [{
    name: 'demo', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: out + '/dist' })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  const t0 = Date.now()
  page.on('pageerror', e => console.error('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  console.log('load ms', Date.now() - t0)
  await page.screenshot({ path: out + '/menu.jpg', type: 'jpeg', quality: 93 })
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  console.log(JSON.stringify(await page.evaluate(() => window.demoStart(11))))
  mkdirSync(out + '/frames', { recursive: true })
  const count = Number(process.env.FRAMES || 150)
  let after = 0
  for (let i = 0; i < count && after < 25; i++) {
    const s = await page.evaluate(() => window.demoFrame())
    await page.screenshot({ path: out + '/frames/' + String(i).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 90, timeout: 120000 })
    if (s.phase !== 'live' || !s.alive) after++
    if (i % 10 === 0) console.log(i, s.near.toFixed(1), s.alive, Math.round((Date.now() - t0) / 1000) + 's')
  }
} finally {
  await browser?.close()
  await host?.close()
}
