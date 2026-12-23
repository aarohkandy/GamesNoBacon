import { build } from 'vite'
import { mkdirSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { chromium } from 'playwright'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/perf2'
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, last, seen = 0
  const feed = () => { const fresh = demo.events.filter(e => e.n > seen); seen = demo.eventId; (window.__ev ||= []).push(...fresh.map(e => e.type + (e.kill ? '!' : ''))); snapshot({ ...demo, events: fresh }) }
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
  window.demoLive = dt => {
    demoStep(demo, new Map(), dt); feed()
    renderer.draw(demo, demo.players[0], dt, { x: 0, y: 0 }); hitfx.update(demo.players[0].yaw)
  }
  window.demoFrame = () => {
    for (let k = 0; k < 2; k++) {
      demoStep(demo, new Map(), 1/30)
      feed()
    }
    renderer.draw(demo, demo.players[0], 1/15, { x: 0, y: 0 })
    hitfx.update(demo.players[0].yaw)
    return { near: near(), alive: demo.players[0].alive, phase: demo.phase }
  }
`
let browser, host
try {
  if (process.env.BUILD) await build({ logLevel: 'error', publicDir: false, build: { outDir: out + '/dist', emptyOutDir: true }, plugins: [{
    name: 'demo', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/client/render.js')) return code.replace(/(const renderer = new THREE\.WebGLRenderer\([^\n]*\))/, '$1; window.__gl = renderer')
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  if (process.env.BUILD) process.exit(0)
  host = await startHost({ port: 0, root: out + '/dist' })
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu','--use-angle=metal','--disable-frame-rate-limit','--disable-gpu-vsync','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  const t0 = Date.now()
  page.on('pageerror', e => console.error('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  console.log('load ms', Date.now() - t0)
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  console.log(JSON.stringify(await page.evaluate(() => window.demoStart(30))))
  const r = await page.evaluate(() => new Promise(done => {
    const f = [], rows = []; let last = 0, total = 0
    const gl = window.__gl; gl.info.autoReset = false
    let programs = gl.info.programs.length
    const loop = now => {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60
      if (last) {
        const ms = now - last; f.push(ms); total += ms
        // This interval holds the work done in the previous callback.
        const n = gl.info.programs.length
        rows.push({ ms: +ms.toFixed(1), at: +(total / 1000).toFixed(1), ...prev, newPrograms: n - programs })
        programs = n
      }
      last = now
      gl.info.reset()
      window.__ev = []
      const t = performance.now()
      window.demoLive(dt)
      prev = { cpu: +(performance.now() - t).toFixed(1), calls: gl.info.render.calls, tris: gl.info.render.triangles, events: [...new Set(window.__ev)].join(','), textures: gl.info.memory.textures }
      if (total < 20000) requestAnimationFrame(loop)
      else {
        const s = [...f].sort((a, b) => a - b)
        done({ n: f.length, seconds: total / 1000, median: s[s.length >> 1], p95: s[Math.floor(s.length * .95)], max: s[s.length - 1], over16: s.filter(x => x > 16.6).length, over50: s.filter(x => x > 50).length, worst: rows.slice(1).sort((a, b) => b.ms - a.ms).slice(0, 6), typical: rows[rows.length >> 1] })
      }
    }
    let prev = {}
    requestAnimationFrame(loop)
  }))
  console.log('perf', JSON.stringify(r))
} finally {
  await browser?.close()
  await host?.close()
}
