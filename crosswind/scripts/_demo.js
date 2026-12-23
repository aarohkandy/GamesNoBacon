import { build } from 'vite'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/demo'
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, last
  const near = () => {
    const me = demo.players[0]
    return Math.min(99, ...demo.players.filter(p => p.alive && p.team !== me.team && demoSees(me.x, me.z, p.x, p.z, me.y + 1.5, p.y + 1.4))
      .map(p => Math.hypot(p.x - me.x, p.z - me.z)))
  }
  // Skip the walk: run the real simulation until player 0 meets an enemy.
  window.demoStart = (range) => {
    for (let seed = 1; seed < 80; seed++) {
      demo = demoGame({ map: mapId, seed, level: 4, money: 6000 })
      demo.players[0].bot = true
      for (let i = 0; i < 2400 && demo.players[0].alive; i++) {
        demoStep(demo, 1/30, new Map())
        if (demo.phase === 'live' && demo.players[0].alive && near() < range) {
          welcome(demo, demo.players[0].id, false)
          window.holdInspection = true
          return { seed, i, near: near() }
        }
      }
    }
  }
  window.demoRun = () => {
    const loop = now => {
      const dt = Math.min(.05, last ? (now - last) / 1000 : 1/60); last = now
      demoStep(demo, dt, new Map())
      snapshot(demo)
      renderer.draw(demo, demo.players[0], dt, { x: 0, y: 0 })
      hitfx.update(demo.players[0].yaw)
      window.demoState = { near: near(), alive: demo.players[0].alive }
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: out + '/video', size: { width: 1280, height: 720 } } })
  const page = await ctx.newPage()
  const t0 = Date.now()
  page.on('pageerror', e => console.error('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  console.log('load ms', Date.now() - t0)
  await page.screenshot({ path: out + '/menu.jpg', type: 'jpeg', quality: 93 })
  console.log(JSON.stringify(await page.evaluate(() => window.demoStart(14))))
  const start = (Date.now() - t0) / 1000
  await page.evaluate(() => window.demoRun())
  let shots = 0, lastNear = 99
  for (let i = 0; i < 48; i++) {
    await page.waitForTimeout(220)
    const s = await page.evaluate(() => window.demoState)
    if (i % 5 === 1 || (s.near < 8 && s.near < lastNear && shots < 20)) {
      await page.screenshot({ path: out + '/f' + String(i).padStart(2, '0') + '.jpg', type: 'jpeg', quality: 93 })
      shots++; lastNear = s.near
    }
    console.log(i, s.near.toFixed(1), s.alive)
  }
  await ctx.close()
  console.log('clip-start', start, 'video', await page.video().path())
} finally {
  await browser?.close()
  await host?.close()
}
