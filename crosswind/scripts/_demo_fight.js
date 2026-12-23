import { build } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/fight'
const half = Number(process.env.HALF || 0)
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, seen = 0, idx = 0
  const log = []
  const feed = () => { const fresh = demo.events.filter(e => e.n > seen); seen = demo.eventId; snapshot(structuredClone({ ...demo, events: fresh })) }
  const make = seed => { const g = demoGame({ map: mapId, seed, level: 4, money: 6000 }); g.players[0].bot = true; return g }
  // Find a real stretch of a bot match where player 0 gets a kill and then dies.
  window.demoPlan = () => {
    let best = null
    for (let seed = 1; seed < 260; seed++) {
      const g = make(seed), me = g.players[0]
      let last = 0, kill = null, still = 0, at = ''
      for (let i = 0; i < 4500; i++) {
        demoStep(g, new Map(), 1/30)
        for (const e of g.events) {
          if (e.n <= last) continue
          last = e.n
          if (e.type !== 'shot' || !e.kill) continue
          const d = Math.hypot(e.tx - e.x, e.tz - e.z)
          if (e.id === me.id) kill = { i, d }
          else if (e.hit === me.id && kill && i - kill.i > 45 && i - kill.i < 600) {
            const score = kill.d + d + (i - kill.i) / 40
            if (!best || score < best.score) best = { seed, kill: kill.i, death: i, score, start: Math.max(0, kill.i - 120), end: i + 80 }
          }
        }
        const now = me.x.toFixed(1) + me.z.toFixed(1) + me.yaw.toFixed(1)
        still = g.phase === 'live' && now === at ? still + 1 : 0
        at = now
        if (still > 45) kill = null
        if (!me.alive) break
      }
      if (best && best.score < 30) break
    }
    return best
  }
  window.demoStart = plan => {
    demo = make(plan.seed)
    for (let i = 0; i < plan.start; i++) demoStep(demo, new Map(), 1/30)
    welcome(demo, demo.players[0].id, false)
    window.holdInspection = true
    seen = demo.eventId
    let virt = performance.now()
    performance.now = () => virt
    window.__tick = () => { virt += 100 }
    audio.play = (name, opts) => log.push([idx, 'play', name, opts])
  }
  window.demoFrame = (i, draw) => {
    idx = i
    window.__tick()
    for (let k = 0; k < 3; k++) { demoStep(demo, new Map(), 1/30); feed() }
    const me = demo.players[0]
    log.push([i, 'update', null, { phase: demo.phase === 'buy' ? 'buy' : 'live', speed: Math.hypot(me.vx || 0, me.vz || 0), grounded: true, walk: false, alive: me.alive, surface: 'stone', device: null }])
    if (draw) {
      renderer.draw(demo, me, 0.1, { x: 0, y: 0 })
      hitfx.update(me.yaw)
      radar(demo, me)
    }
    const d = document.getElementById('downed')
    return { alive: me.alive, card: d && [d.hidden, d.className, d.textContent.slice(0, 40), getComputedStyle(d).display] }
  }
  window.demoSound = async seconds => {
    const real = window.fetch
    window.fetch = (u, o) => String(u).includes('/score/') ? Promise.reject(new Error('score is muxed separately')) : real(u, o)
    let off
    window.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, Math.ceil(48000 * seconds), 48000); off = this }
      get state() { return 'running' }
      resume() { return super.resume().catch(() => {}) }
    }
    const a = createAudio(mapId)
    a.unlock().catch(() => {})
    await new Promise(r => setTimeout(r, 15000))
    const frames = new Map()
    for (const row of log) (frames.get(row[0]) || frames.set(row[0], []).get(row[0])).push(row)
    for (const [i, rows] of frames) {
      off.suspend(i / 10 + 0.02).then(() => {
        for (const [, kind, name, opts] of rows) {
          try { kind === 'play' ? a.play(name, opts) : a.update(opts, 0.1) } catch (e) { console.error(e.message) }
        }
        off.resume()
      })
    }
    const buf = await off.startRendering()
    const n = buf.length, pcm = new Int16Array(n * 2)
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) pcm[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767 }
    const bytes = new Uint8Array(pcm.buffer)
    let s = ''
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(s)
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir: out + '/dist' + half, emptyOutDir: true }, plugins: [{
    name: 'demo', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: out + '/dist' + half })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  page.on('pageerror', e => console.log('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.log(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  const plan = await page.evaluate(() => window.demoPlan())
  console.log('plan', JSON.stringify(plan))
  await page.evaluate(p => window.demoStart(p), plan)
  mkdirSync(out + '/frames', { recursive: true })
  const count = Math.floor((plan.end - plan.start) / 3), mid = Math.ceil(count / 2)
  const [from, to] = half ? [mid, count] : [0, mid]
  for (let i = 0; i < (half ? to : count); i++) {
    const shoot = i >= from && i < to && !process.env.SOUND
    const s = await page.evaluate(([i, d]) => window.demoFrame(i, d), [i, !process.env.SOUND && i >= from - 6 && i < to])
    if (process.env.SOUND && i >= 130 && i < 138) console.log(i, JSON.stringify(s))
    if (!shoot) continue
    await page.screenshot({ path: out + '/frames/' + String(i).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 90, timeout: 120000 })
    if (i % 10 === 0) console.log(i, count, s.alive)
  }
  if (!half) {
    writeFileSync(out + '/sfx.json', JSON.stringify(await page.evaluate(s => window.demoSound(s), count / 10)))
    console.log('sound done')
  }
} finally {
  await browser?.close()
  await host?.close()
}
