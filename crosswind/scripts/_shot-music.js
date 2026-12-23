// Real matches on every map in muted headless Chrome: which score files play, and how loud against footsteps.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { startHost } from '../server/host.js'

const root = f => fileURLToPath(new URL('../' + f, import.meta.url))
const host = await startHost({ port: 4793, root: root('dist') })
const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'] })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const t0 = Date.now()
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a)
const hooks = () => {
  const names = new WeakMap()
  window.__log = []; window.__buf = {}
  const get = window.fetch.bind(window)
  window.fetch = async (...a) => {
    const res = await get(...a), url = String(a[0])
    if (url.includes('/score/') && url.endsWith('.m4a')) {
      const read = res.arrayBuffer.bind(res)
      res.arrayBuffer = async () => { const b = await read(); names.set(b, url.split('/').pop().slice(0, -4)); return b }
    }
    return res
  }
  const decode = BaseAudioContext.prototype.decodeAudioData
  BaseAudioContext.prototype.decodeAudioData = function (b, ...r) {
    const n = names.get(b)
    return decode.call(this, b, ...r).then(buf => { if (n) { names.set(buf, n); window.__buf[n] = buf } return buf })
  }
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (to, ...r) { this.__to = to; return connect.call(this, to, ...r) }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...a) {
    const n = names.get(this.buffer)
    if (n) { window.__log.push(n); if (n.startsWith('match')) window.__finale = this.__to.__to.__to }
    return start.apply(this, a)
  }
}

async function match(map) {
  const prefix = map === 'storm' ? '' : map + '-'
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  let force = null, event = null, since = 0, seen = {}
  await page.routeWebSocket(/.*/, ws => {
    const server = ws.connectToServer()
    let id
    server.onMessage(raw => {
      const msg = JSON.parse(raw.toString())
      if (msg.type === 'welcome') id = msg.id
      const g = msg.game
      if (g) {
        const me = g.players.find(p => p.id === id)
        seen = { phase: g.phase, map: g.map, team: me?.team }
        // Only the results this script injects: a real round ending would start a second sting.
        for (const e of g.events) if (e.type === 'result') say(map, 'dropped a real result at server', g.phase)
        g.events = g.events.filter(e => e.type !== 'result')
        if (force && me) {
          g.phase = force === 'last' ? 'live' : force
          g.remaining = force === 'last' ? 60 : Math.max(0, (force === 'finished' ? 10 : 5) - (Date.now() - since) / 1000)
          if (force === 'last') for (const p of g.players) if (p.team === me.team) p.alive = p.id === id
          if (event) { g.events = [...g.events, { ...event, id: 1e7 + since % 1e6, winner: event.win ? me.team : 1 - me.team }]; event = null }
        }
      }
      ws.send(JSON.stringify(msg))
    })
  })
  await page.addInitScript(hooks)
  await page.goto('http://127.0.0.1:4793/?arena=' + map)
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 150000 })
  const log = () => page.evaluate(() => window.__log.slice())
  const heard = async (name, seconds, label = name) => {
    const until = Date.now() + seconds * 1000
    while (Date.now() < until) {
      const resume = page.locator('#resume')
      if (await resume.isVisible()) { say(map, 'was paused, resuming'); await resume.click() }
      if ((await log()).includes(name)) { say(map, 'PASS', label, '(server', seen.phase + ')'); return true }
      await sleep(250)
    }
    const why = await page.evaluate(() => new Promise(done => { let n = 0; const t = performance.now(); const tick = () => { if (++n < 6) return requestAnimationFrame(tick); done({ msPerFrame: Math.round((performance.now() - t) / 5), open: [...document.querySelectorAll('.overlay:not([hidden])')].map(e => e.id).join(), decoded: Object.keys(window.__buf).join() }) }; requestAnimationFrame(tick) }))
    say(map, 'FAIL', label, 'played only', (await log()).join(','), 'server', seen.phase, JSON.stringify(why)); return false
  }
  const clear = () => page.evaluate(() => { window.__log.length = 0 })
  await page.mouse.click(5, 5)
  await heard('menu', 30, 'menu strike song at the launcher')
  await page.locator('#play').click()
  await heard(prefix + 'quiet', 60)
  const natural = await heard(prefix + 'contact', 45, prefix + 'contact from bot fire')
  if (!natural) say(map, 'phase', seen.phase)
  await clear(); force = 'last'; since = Date.now()
  await heard(prefix + 'last', 30)
  await clear(); force = 'end'; since = Date.now(); event = { type: 'result', win: true }
  await heard('won', 20, 'round won sting')
  await sleep(1500)
  await clear(); force = 'end'; since = Date.now(); event = { type: 'result', win: false }
  await heard('lost', 20, 'round lost sting')
  await sleep(1500)
  for (const [win, name] of [[true, 'matchwon'], [false, 'matchlost']]) {
    await clear(); force = 'finished'; since = Date.now(); event = { type: 'result', win }
    if (!await heard(name, 20, name + ' sting')) continue
    const early = await page.evaluate(() => window.__finale.gain.value)
    await sleep(Math.max(0, since + 10500 - Date.now()))
    const late = await page.evaluate(() => window.__finale.gain.value)
    say(map, late < 0.05 && early > 0.9 ? 'PASS' : 'FAIL', name, 'gain', early.toFixed(2), 'then', late.toFixed(3), 'as the screen closes')
    force = 'buy'; since = Date.now(); await sleep(800)
  }
  const info = await page.evaluate(() => {
    const out = {}
    for (const [n, b] of Object.entries(window.__buf)) {
      const d = b.getChannelData(0), win = Math.round(b.sampleRate * 0.4), levels = []
      for (let i = 0; i + win <= d.length; i += win) {
        let s = 0
        for (let j = i; j < i + win; j++) s += d[j] * d[j]
        levels.push(Math.sqrt(s / win))
      }
      levels.sort((a, b) => a - b)
      out[n] = { mb: Math.round(b.length * b.numberOfChannels * 4 / 1e6), p50: +levels[levels.length >> 1].toFixed(4), p90: +levels[Math.floor(levels.length * 0.9)].toFixed(4) }
    }
    return out
  })
  say(map, 'decoded', JSON.stringify(info))
  say(map, errors.length ? 'ERRORS ' + errors.slice(0, 3).join(' | ') : 'no page errors')
  await page.close()
}

// Footsteps as the game mixes them, rendered offline: own run, own walk, and a runner 12 m away.
async function steps(map) {
  const page = await browser.newPage()
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>steps</title>' })
    return route.fulfill({ path: root((/^\/(sound|score)\//.test(path) ? 'public' : '.') + path) })
  })
  await page.goto('http://steps.test/')
  const out = await page.evaluate(async map => {
    const { createAudio } = await import('/client/audio.js')
    let clock = 0, context
    globalThis.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, 48000 * 14, 48000); context = this }
      get currentTime() { return clock }
      get state() { return 'running' }
      resume() { return Promise.resolve() }
    }
    const game = createAudio(map)
    game.setVolume(0.65)
    await game.unlock()
    await new Promise(r => setTimeout(r, 2500))
    const surface = { storm: 'asphalt', cape: 'stone', ridge: 'snow' }[map]
    const play = async (at, opts) => { clock = at; game.play('step', { surface, ...opts }); await new Promise(r => setTimeout(r, 60)) }
    for (let i = 0; i < 6; i++) await play(2 + i * 0.5, { pan: 0.1, foot: i % 2 ? 1 : -1 })
    for (let i = 0; i < 6; i++) await play(6 + i * 0.5, { walk: true, pan: 0.1, foot: i % 2 ? 1 : -1 })
    for (let i = 0; i < 6; i++) await play(10 + i * 0.5, { at: [0, 0.1, -12], distance: 12, pan: 0 })
    const d = (await context.startRendering()).getChannelData(0)
    const peak = from => {
      let best = 0
      for (let i = from * 48000; i < (from + 0.4) * 48000; i += 480) {
        let s = 0
        for (let j = i; j < i + 2400; j++) s += d[j] * d[j]
        best = Math.max(best, Math.sqrt(s / 2400))
      }
      return best
    }
    const mean = from => +([0, 1, 2, 3, 4, 5].reduce((s, i) => s + peak(from + i * 0.5), 0) / 6).toFixed(4)
    return { run: mean(2), walk: mean(6), enemy12m: mean(10), bed: +peak(13.4).toFixed(4) }
  }, map)
  say(map, 'footstep peaks (50 ms rms at volume .65)', JSON.stringify(out))
  await page.close()
}

await match(process.argv[2]).catch(e => say(process.argv[2], 'FAIL', e.message.split('\n')[0]))
await browser.close()
await host.close()
